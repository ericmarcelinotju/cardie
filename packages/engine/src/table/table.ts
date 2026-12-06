import { Board, type PlayerId } from '../board/board';
import type { BoardLayout, ZoneId } from '../board/board-layout';
import { hideCard, showCard, type Card, type CardId } from '../card/card';
import { Deck, type DeckId } from '../deck/deck';
import type { DeckDefinition } from '../deck/deck-definition';
import { Hand } from '../hand/hand';
import { LIMITS } from '../shared/limits';
import type { RandomSource } from '../shared/random';
import { fail, ok, type Result } from '../shared/result';
import type { DealRequest } from './deal-request';
import type { TableError } from './table-errors';
import type { BoardCardView, BoardView, TablePhase, TableView } from './table-view';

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
    this.decks.set(definition.id, Deck.fromDefinition(definition, this.random));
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

  playCard(actor: PlayerId, cardId: CardId, zoneId: ZoneId): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const board = this.board;
    if (!board) return fail('BOARD_NOT_CONFIGURED');
    const hand = this.players.get(actor)?.hand;
    if (!hand) return fail('UNKNOWN_PLAYER');
    const card = hand.list().find((candidate) => candidate.id === cardId);
    if (!card) return fail('CARD_NOT_IN_HAND');

    const allowed = board.checkPlacement({ cards: [card], zoneId, byHost: actor === this.hostId });
    if (!allowed.ok) return allowed;
    hand.take(cardId);
    board.land(zoneId, [{ card, faceUp: board.findZone(zoneId)?.faceUp ?? true, placedBy: actor }], null);
    return ok();
  }

  /** Moves a board card, with every card on top of it, to another zone. */
  moveCard(actor: PlayerId, cardId: CardId, zoneId: ZoneId): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const board = this.board;
    const from = board?.locate(cardId);
    if (!board || !from) return fail('CARD_NOT_ON_BOARD');
    if (!from.placed.faceUp && from.placed.placedBy !== actor) return fail('NOT_ALLOWED_TO_MOVE');
    if (from.zoneId === zoneId) return fail('SAME_ZONE');

    const moving = board.cardsIn(from.zoneId).slice(from.index);
    const allowed = board.checkPlacement({
      cards: moving.map((placed) => placed.card),
      zoneId,
      byHost: actor === this.hostId,
    });
    if (!allowed.ok) return allowed;
    board.land(zoneId, board.takeFrom(from.zoneId, from.index), from.zoneId);
    return ok();
  }

  /** Turns a board card over. Only the host or the player who placed it may flip it. */
  flipCard(actor: PlayerId, cardId: CardId): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const placed = this.board?.locate(cardId)?.placed;
    if (!placed) return fail('CARD_NOT_ON_BOARD');
    if (actor !== this.hostId && actor !== placed.placedBy) return fail('NOT_ALLOWED_TO_FLIP');
    placed.faceUp = !placed.faceUp;
    return ok();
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
      })),
      board: this.board ? this.boardViewFor(viewer, this.board) : null,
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
        };
      });
    }
    return { layout: board.layout, cards };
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
      if (zone && board.hasRoom(zone, 1)) board.land(zone.id, [{ card, faceUp, placedBy: dealer }], null);
    });
  }

  private requireHost(actor: PlayerId): TableResult | null {
    return actor === this.hostId ? null : fail('NOT_HOST');
  }

  private requireHostIn(actor: PlayerId, phase: TablePhase): TableResult | null {
    return this.requireHost(actor) ?? (this.phase === phase ? null : fail('WRONG_PHASE'));
  }
}
