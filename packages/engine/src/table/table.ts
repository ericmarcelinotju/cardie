import { Board, turn, type PlacedCard, type PlayerId } from '../board/board';
import type { BoardLayout, ZoneId } from '../board/board-layout';
import { hideCard, showCard, type Card, type CardId, type CardSide } from '../card/card';
import { Deck, type DeckId } from '../deck/deck';
import type { DeckDefinition } from '../deck/deck-definition';
import { Hand } from '../hand/hand';
import { LIMITS } from '../shared/limits';
import type { RandomSource } from '../shared/random';
import { fail, ok, type Result } from '../shared/result';
import type { DealRequest } from './deal-request';
import type { TableError } from './table-errors';
import type { BoardCardView, BoardView, TablePhase, TableView } from './table-view';
import { TurnOrder } from './turn-order';
import { AssetStore } from './asset-store';
import type { TurnConfig } from '../board/turn-config';
import { hasAttributes, lowestBy } from '../trigger/trigger-rules';

interface Player {
  id: PlayerId;
  nickname: string;
  hand: Hand;
  connected: boolean;
}

type TableResult = Result<TableError>;
type Receiver = (card: Card) => void;

/**
 * A shared play area: players with private hands, face-down decks and a board whose zones
 * the host defines during setup. Game-specific rules live outside the table.
 */
export class Table {
  private phase: TablePhase = 'setup';
  private hostId: PlayerId | null = null;
  private readonly players = new Map<PlayerId, Player>();
  private readonly decks = new Map<DeckId, Deck>();
  private board: Board | null = null;
  private turns: TurnOrder | null = null;
  private winner: PlayerId | null = null;
  private readonly assets = new AssetStore();

  constructor(private readonly random: RandomSource) {}

  addPlayer(id: PlayerId, nickname: string): TableResult {
    if (this.players.has(id)) return fail('PLAYER_EXISTS');
    if (this.players.size >= LIMITS.maxPlayers) return fail('TABLE_FULL');
    this.players.set(id, { id, nickname, hand: new Hand(), connected: true });
    this.hostId ??= id;
    return ok();
  }

  removePlayer(id: PlayerId): void {
    this.players.delete(id);
    this.turns?.remove(id);
    if (this.hostId === id) this.hostId = this.players.keys().next().value ?? null;
  }

  setConnected(id: PlayerId, connected: boolean): void {
    const player = this.players.get(id);
    if (player) player.connected = connected;
  }

  get playerCount(): number {
    return this.players.size;
  }

  configureBoard(actor: PlayerId, layout: BoardLayout): TableResult {
    const denied = this.requireHostIn(actor, 'setup');
    if (denied) return denied;
    this.board = new Board(layout);
    return ok();
  }

  registerDeck(actor: PlayerId, definition: DeckDefinition): TableResult {
    const denied = this.requireHost(actor);
    if (denied) return denied;
    if (this.decks.has(definition.id)) return fail('DECK_EXISTS');
    if (this.decks.size >= LIMITS.decksPerTable) return fail('TOO_MANY_DECKS');
    const stored = this.storeImages(definition);
    if (!stored) return fail('TOO_MANY_IMAGES');
    this.decks.set(definition.id, Deck.fromDefinition(stored, this.random));
    return ok();
  }

  shuffleDeck(actor: PlayerId, deckId: DeckId): TableResult {
    const denied = this.requireHost(actor);
    if (denied) return denied;
    const deck = this.decks.get(deckId);
    if (!deck) return fail('UNKNOWN_DECK');
    deck.shuffle(this.random);
    return ok();
  }

  startGame(actor: PlayerId): TableResult {
    const denied = this.requireHostIn(actor, 'setup');
    if (denied) return denied;
    if (!this.board) return fail('BOARD_NOT_CONFIGURED');
    this.phase = 'playing';
    return ok();
  }

  /** Deals round-robin to players' hands or onto zones; stops early if the deck runs out. */
  deal(actor: PlayerId, { deckId, to, mode }: DealRequest): TableResult {
    const denied = this.requireHostIn(actor, 'playing');
    if (denied) return denied;
    const deck = this.decks.get(deckId);
    if (!deck) return fail('UNKNOWN_DECK');
    if (deck.size === 0) return fail('DECK_EMPTY');
    const receivers =
      to.kind === 'players' ? this.handReceivers(to.playerIds) : this.zoneReceivers(to.zoneIds, to.faceUp, actor);
    if (!receivers) return fail(to.kind === 'players' ? 'UNKNOWN_PLAYER' : 'UNKNOWN_ZONE');

    const rounds = mode.kind === 'count' ? mode.count : Number.POSITIVE_INFINITY;
    for (let round = 0; round < rounds && deck.size > 0; round++) {
      for (const receive of receivers) {
        const card = deck.draw();
        if (card) receive(card);
      }
    }
    return ok();
  }

  /** Puts one or more cards from the actor's hand into a zone, as one group. */
  playCards(actor: PlayerId, cardIds: CardId[], zoneId: ZoneId): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const board = this.board;
    if (!board) return fail('BOARD_NOT_CONFIGURED');
    const denied = this.requireTurn(actor);
    if (denied) return denied;
    const hand = this.players.get(actor)?.hand;
    if (!hand) return fail('UNKNOWN_PLAYER');
    const cards = cardIds.map((id) => hand.list().find((candidate) => candidate.id === id));
    if (new Set(cardIds).size !== cardIds.length || cards.some((card) => !card)) return fail('CARD_NOT_IN_HAND');
    const group = cards as Card[];

    const faceUp = board.findZone(zoneId)?.faceUp ?? true;
    const placed = group.map((card) => ({ card, faceUp, placedBy: actor, rotation: 0 as const }));
    const allowed = board.checkPlacement({
      cards: placed,
      zoneId,
      byHost: actor === this.hostId,
      hand: [...hand.list()],
    });
    if (!allowed.ok) return allowed;
    group.forEach((card) => hand.take(card.id));
    board.land(zoneId, placed, null);
    this.afterPlay(actor);
    return ok();
  }

  /** Begins seat-order turns, as configured by the board; the host may restart them. */
  startTurns(actor: PlayerId): TableResult {
    const denied = this.requireHostIn(actor, 'playing');
    if (denied) return denied;
    const config = this.board?.layout.turns;
    if (!config) return fail('TURNS_NOT_CONFIGURED');
    const first = this.firstPlayer(config.firstPlayer) ?? this.hostId ?? actor;
    this.turns = new TurnOrder([...this.players.keys()], first);
    this.winner = null;
    return ok();
  }

  pass(actor: PlayerId): TableResult {
    const turns = this.turns;
    const config = this.board?.layout.turns;
    if (!turns || !config) return fail('TURNS_NOT_STARTED');
    const denied = this.requireTurn(actor);
    if (denied) return denied;
    if (!config.allowPass) return fail('PASS_NOT_ALLOWED');
    if (config.leaderMustPlay && turns.isLeading(actor)) return fail('LEADER_MUST_PLAY');
    const roundOver = turns.passed();
    const clearing = config.whenAllPass;
    if (roundOver && clearing) clearing.clearZones.forEach((zoneId) => this.board?.clear(zoneId, clearing.toZone));
    return ok();
  }

  /** Every registered picture by asset id; card sides refer to these ids. */
  imageAssets(): Record<string, string> {
    return this.assets.all();
  }

  get winnerId(): PlayerId | null {
    return this.winner;
  }

  /** Moves a board card, with every card on top of it, to another zone. */
  moveCard(actor: PlayerId, cardId: CardId, zoneId: ZoneId): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const board = this.board;
    const from = board?.locate(cardId);
    if (!board || !from) return fail('CARD_NOT_ON_BOARD');
    if (!from.placed.faceUp && from.placed.placedBy !== actor) return fail('NOT_ALLOWED_TO_MOVE');
    if (from.zoneId === zoneId) return fail('SAME_ZONE');
    const denied = this.requireTurn(actor);
    if (denied) return denied;

    const moving = board.cardsIn(from.zoneId).slice(from.index);
    const allowed = board.checkPlacement({
      cards: [...moving],
      zoneId,
      byHost: actor === this.hostId,
    });
    if (!allowed.ok) return allowed;
    board.land(zoneId, board.takeFrom(from.zoneId, from.index), from.zoneId);
    this.afterPlay(actor);
    return ok();
  }

  /** Turns a board card over. Only the host or the player who placed it may flip it. */
  flipCard(actor: PlayerId, cardId: CardId): TableResult {
    const found = this.handledCard(actor, cardId);
    if ('error' in found) return fail(found.error);
    found.placed.faceUp = !found.placed.faceUp;
    return ok();
  }

  /** Turns a board card a quarter turn on the table, e.g. to mark it used. Same permission as flipping. */
  rotateCard(actor: PlayerId, cardId: CardId, direction: 1 | -1): TableResult {
    const found = this.handledCard(actor, cardId);
    if ('error' in found) return fail(found.error);
    found.placed.rotation = turn(found.placed.rotation, direction);
    return ok();
  }

  /** A board card the actor may flip or rotate: the host's, or the player's who placed it. */
  private handledCard(actor: PlayerId, cardId: CardId): { placed: PlacedCard } | { error: TableError } {
    if (this.phase !== 'playing') return { error: 'WRONG_PHASE' };
    const placed = this.board?.locate(cardId)?.placed;
    if (!placed) return { error: 'CARD_NOT_ON_BOARD' };
    if (actor !== this.hostId && actor !== placed.placedBy) return { error: 'NOT_ALLOWED_TO_HANDLE' };
    return { placed };
  }

  viewFor(viewer: PlayerId): TableView {
    return {
      you: viewer,
      phase: this.phase,
      players: [...this.players.values()].map((player) => ({
        id: player.id,
        nickname: player.nickname,
        handCount: player.hand.size,
        connected: player.connected,
        isHost: player.id === this.hostId,
      })),
      hand: (this.players.get(viewer)?.hand.list() ?? []).map(showCard),
      decks: [...this.decks.values()].map((deck) => ({
        id: deck.id,
        name: deck.name,
        count: deck.size,
        topBack: deck.topBack,
        cardSize: deck.cardSize,
      })),
      board: this.board ? this.boardViewFor(viewer, this.board) : null,
      turns: this.turns?.view() ?? null,
      winner: this.winner,
    };
  }

  private boardViewFor(viewer: PlayerId, board: Board): BoardView {
    const cards: Record<ZoneId, BoardCardView[]> = {};
    for (const zone of board.layout.zones) {
      cards[zone.id] = board.cardsIn(zone.id).map((placed) => {
        const visible = placed.faceUp || placed.placedBy === viewer;
        return {
          ...(visible ? showCard(placed.card) : hideCard(placed.card)),
          faceUp: placed.faceUp,
          placedBy: placed.placedBy,
          rotation: placed.rotation,
        };
      });
    }
    return { layout: board.layout, cards };
  }

  /** Swaps each side's picture for an asset id; null when the table cannot hold more pictures. */
  private storeImages(definition: DeckDefinition): DeckDefinition | null {
    let full = false;
    const store = (side: CardSide): CardSide => {
      if (!side.image) return side;
      const id = this.assets.add(side.image);
      if (id === null) full = true;
      return { ...side, image: id ?? undefined };
    };
    const cards = definition.cards.map((entry) => ({ ...entry, face: store(entry.face), back: store(entry.back) }));
    return full ? null : { ...definition, cards };
  }

  private handReceivers(playerIds: PlayerId[]): Receiver[] | null {
    const hands = playerIds.map((id) => this.players.get(id)?.hand);
    if (hands.some((hand) => !hand)) return null;
    return hands.map((hand) => (card: Card) => hand?.add(card));
  }

  /** Deals land like any placement (triggers fire) but skip zone permissions; full zones are skipped. */
  private zoneReceivers(zoneIds: ZoneId[], faceUp: boolean, dealer: PlayerId): Receiver[] | null {
    const board = this.board;
    const zones = zoneIds.map((id) => board?.findZone(id));
    if (!board || zones.some((zone) => !zone)) return null;
    return zones.map((zone) => (card: Card) => {
      if (zone && board.hasRoom(zone, 1)) board.land(zone.id, [{ card, faceUp, placedBy: dealer, rotation: 0 }], null);
    });
  }

  private firstPlayer(rule: TurnConfig['firstPlayer']): PlayerId | undefined {
    const players = [...this.players.values()];
    switch (rule.rule) {
      case 'host':
        return undefined;
      case 'holding':
        return players.find((p) => p.hand.list().some((card) => hasAttributes(card.face.attributes, rule.attributes)))
          ?.id;
      case 'lowest': {
        const lowest = lowestBy(
          players.flatMap((p) => p.hand.list()),
          rule.attribute,
        );
        return players.find((p) => lowest && p.hand.list().includes(lowest))?.id;
      }
    }
  }

  /** Once turns have started, only the current player may put cards down. */
  private requireTurn(actor: PlayerId): TableResult | null {
    if (this.winner) return fail('GAME_OVER');
    if (this.turns && this.turns.current !== actor) return fail('NOT_YOUR_TURN');
    return null;
  }

  private afterPlay(actor: PlayerId): void {
    if (!this.turns) return;
    this.turns.played(actor);
    const emptied = this.players.get(actor)?.hand.size === 0;
    if (this.board?.layout.turns?.winWhenHandEmpty && emptied) this.winner = actor;
  }

  private requireHost(actor: PlayerId): TableResult | null {
    return actor === this.hostId ? null : fail('NOT_HOST');
  }

  private requireHostIn(actor: PlayerId, phase: TablePhase): TableResult | null {
    return this.requireHost(actor) ?? (this.phase === phase ? null : fail('WRONG_PHASE'));
  }
}
