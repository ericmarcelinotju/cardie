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
import type { GameDefinition } from './game-definition';
import type { TableError } from './table-errors';
import type { BoardCardView, BoardView, TablePhase, TableView } from './table-view';
import { TurnOrder } from './turn-order';
import { AssetStore } from './asset-store';
import type { TurnConfig } from '../board/turn-config';
import { hasAttributes, lowestBy, sumOf } from '../trigger/trigger-rules';
import type { TableEffect } from '../trigger/trigger';
import { trickWinner } from './tricks';
import { battle, canAttack } from './combat';

interface Player {
  id: PlayerId;
  nickname: string;
  hand: Hand;
  connected: boolean;
  score: number;
  tricks: number;
  resources: Record<string, number>;
}

/** What the current player has done this turn. */
interface TurnProgress {
  played: boolean;
  draws: number;
  /** Turn effects of plays made this turn, applied when a manual turn ends. */
  effects: TableEffect[];
  /** Cards that have attacked this turn; each attacks once. */
  attacked: CardId[];
}

const freshTurn = (): TurnProgress => ({ played: false, draws: 0, effects: [], attacked: [] });

/** An attack waiting to be resolved, so the defender can answer first (e.g. flip a trap). */
export interface PendingBattle {
  attackerId: CardId;
  /** A table card, or null for an attack on the player. */
  targetId: CardId | null;
  targetPlayer: PlayerId;
  by: PlayerId;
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
  private progress: TurnProgress = freshTurn();
  private pendingBattle: PendingBattle | null = null;
  private readonly lost = new Set<PlayerId>();
  private readonly assets = new AssetStore();

  constructor(private readonly random: RandomSource) {}

  addPlayer(id: PlayerId, nickname: string): TableResult {
    if (this.players.has(id)) return fail('PLAYER_EXISTS');
    if (this.players.size >= LIMITS.maxPlayers) return fail('TABLE_FULL');
    const resources = this.startingResources();
    this.players.set(id, { id, nickname, hand: new Hand(), connected: true, score: 0, tricks: 0, resources });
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

  /** Lays out a game chosen before the room was made, so play begins with no setup step. */
  setUpFrom(definition: GameDefinition): TableResult {
    const host = this.hostId;
    if (!host) return fail('NOT_HOST');
    const board = this.configureBoard(host, definition.board);
    if (!board.ok) return board;
    for (const deck of definition.decks) {
      const registered = this.registerDeck(host, deck);
      if (!registered.ok) return registered;
    }
    return this.startGame(host);
  }

  configureBoard(actor: PlayerId, layout: BoardLayout): TableResult {
    const denied = this.requireHostIn(actor, 'setup');
    if (denied) return denied;
    this.board = new Board(layout);
    this.players.forEach((player) => (player.resources = this.startingResources()));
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
    const trickRefusal = this.trickRefusal(group, zoneId, hand);
    if (trickRefusal) return fail(trickRefusal);

    const faceUp = board.findZone(zoneId)?.faceUp ?? true;
    const placed = group.map((card) => ({ card, faceUp, placedBy: actor, rotation: 0 as const, counters: {} }));
    const resources = this.players.get(actor)?.resources ?? {};
    const allowed = board.checkPlacement({
      cards: placed,
      zoneId,
      byHost: actor === this.hostId,
      hand: [...hand.list()],
      resources,
    });
    if (!allowed.ok) return allowed;
    group.forEach((card) => hand.take(card.id));
    const effects = board.land(zoneId, placed, null, resources);
    this.afterPlay(actor, effects, group);
    this.resolveTrick(zoneId);
    return ok();
  }

  /** Draws cards from a deck into the actor's own hand, refilling the deck from its discard zone if it runs out. */
  drawCards(actor: PlayerId, deckId: DeckId, count: number): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const deck = this.decks.get(deckId);
    const hand = this.players.get(actor)?.hand;
    if (!deck) return fail('UNKNOWN_DECK');
    if (!hand) return fail('UNKNOWN_PLAYER');
    if (actor !== this.hostId && deck.rules.drawableBy !== 'anyone') return fail('NOT_ALLOWED_TO_DRAW');
    const denied = this.requireTurn(actor) ?? this.requireDrawAllowance(count);
    if (denied) return denied;
    let drawn = 0;
    for (; drawn < count; drawn++) {
      const card = this.drawFrom(deck);
      if (!card) break;
      hand.add(card);
    }
    if (drawn === 0) return fail('DECK_EMPTY');
    this.progress.draws += drawn;
    return ok();
  }

  /** Takes a board card into the actor's hand, if its zone allows it (e.g. the top of a discard pile). */
  takeCard(actor: PlayerId, cardId: CardId): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const board = this.board;
    const from = board?.locate(cardId);
    const hand = this.players.get(actor)?.hand;
    if (!board || !from) return fail('CARD_NOT_ON_BOARD');
    if (!hand) return fail('UNKNOWN_PLAYER');
    const take = board.findZone(from.zoneId)?.takeable ?? 'no';
    if (take === 'no') return fail('ZONE_NOT_TAKEABLE');
    if (take === 'top' && from.index !== board.cardsIn(from.zoneId).length - 1) return fail('ONLY_TOP_CARD');
    const denied = this.requireTurn(actor) ?? this.requireDrawAllowance(1);
    if (denied) return denied;
    const taken = board.removeAt(from.zoneId, from.index);
    if (taken) hand.add(taken.card);
    this.progress.draws += 1;
    return ok();
  }

  /** Hands cards to another player, e.g. passing three in Hearts or giving up the asked-for rank in Go Fish. */
  giveCards(actor: PlayerId, cardIds: CardId[], toPlayer: PlayerId): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    if (this.winner) return fail('GAME_OVER');
    const hand = this.players.get(actor)?.hand;
    const receiver = this.players.get(toPlayer)?.hand;
    if (!hand || !receiver) return fail('UNKNOWN_PLAYER');
    if (actor === toPlayer) return fail('CANNOT_GIVE_TO_SELF');
    if (new Set(cardIds).size !== cardIds.length || !cardIds.every((id) => hand.has(id))) {
      return fail('CARD_NOT_IN_HAND');
    }
    cardIds.forEach((id) => {
      const card = hand.take(id);
      if (card) receiver.add(card);
    });
    return ok();
  }

  /** Ends a manual turn: after playing it moves on (applying turn effects), otherwise it counts as a pass. */
  endTurn(actor: PlayerId): TableResult {
    const config = this.board?.layout.turns;
    if (!this.turns || !config) return fail('TURNS_NOT_STARTED');
    if (config.endTurn !== 'manual') return fail('END_TURN_NOT_USED');
    if (this.pendingBattle) return fail('BATTLE_PENDING');
    const denied = this.requireTurn(actor);
    if (denied) return denied;
    if (!this.progress.played) return this.pass(actor);
    this.finishTurn(actor, this.progress.effects);
    return ok();
  }

  /** Changes a player's resource (mana, life…): the host for anyone, a player for themselves. */
  adjustResource(actor: PlayerId, playerId: PlayerId, resourceId: string, delta: number): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    if (actor !== this.hostId && actor !== playerId) return fail('NOT_ALLOWED_TO_ADJUST');
    const player = this.players.get(playerId);
    if (!player) return fail('UNKNOWN_PLAYER');
    if (!(resourceId in player.resources)) return fail('UNKNOWN_RESOURCE');
    player.resources[resourceId] = (player.resources[resourceId] ?? 0) + delta;
    this.checkLosers();
    return ok();
  }

  /**
   * Declares an attack by one of the actor's upright, face-up cards on another player's card (or, with `targetId`
   * null, on that player directly, allowed only when they have no cards in the battle zones). It resolves later,
   * so the defender can answer first.
   */
  declareAttack(actor: PlayerId, attackerId: CardId, target: { cardId: CardId } | { playerId: PlayerId }): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const board = this.board;
    const combat = board?.layout.combat;
    if (!board || !combat) return fail('NO_COMBAT');
    if (this.pendingBattle) return fail('BATTLE_PENDING');
    const denied = this.requireTurn(actor);
    if (denied) return denied;
    const attacker = board.locate(attackerId);
    if (!attacker || !combat.zones.includes(attacker.zoneId)) return fail('CARD_NOT_ON_BOARD');
    if (attacker.placed.placedBy !== actor) return fail('NOT_YOUR_CARD');
    if (!canAttack(attacker.placed) || this.progress.attacked.includes(attackerId)) return fail('CANNOT_ATTACK');

    if ('cardId' in target) {
      const defender = board.locate(target.cardId);
      if (!defender || !combat.zones.includes(defender.zoneId)) return fail('CARD_NOT_ON_BOARD');
      if (defender.placed.placedBy === actor) return fail('TARGET_NOT_ENEMY');
      this.pendingBattle = { attackerId, targetId: target.cardId, targetPlayer: defender.placed.placedBy, by: actor };
    } else {
      if (target.playerId === actor || !this.players.has(target.playerId)) return fail('TARGET_NOT_ENEMY');
      const guarded = combat.zones.some((zoneId) =>
        board.cardsIn(zoneId).some((placed) => placed.placedBy === target.playerId),
      );
      if (guarded) return fail('TARGET_HAS_DEFENDERS');
      this.pendingBattle = { attackerId, targetId: null, targetPlayer: target.playerId, by: actor };
    }
    this.progress.attacked.push(attackerId);
    return ok();
  }

  /**
   * Resolves the pending attack: a face-down target is turned face up, then the battle is fought. If either card
   * left the battle zones meanwhile (a trap destroyed it), the attack fizzles.
   */
  resolveAttack(actor: PlayerId): TableResult {
    const pending = this.pendingBattle;
    const board = this.board;
    const combat = board?.layout.combat;
    if (!pending || !board || !combat) return fail('NO_BATTLE');
    if (![pending.by, pending.targetPlayer, this.hostId].includes(actor)) return fail('NOT_IN_BATTLE');
    this.pendingBattle = null;
    const inBattle = (cardId: CardId) => {
      const found = board.locate(cardId);
      return found && combat.zones.includes(found.zoneId) ? found.placed : undefined;
    };
    const attacker = inBattle(pending.attackerId);
    if (!attacker) return ok();
    if (pending.targetId === null) {
      const attack = attacker.card.face.attributes[combat.attack];
      this.damage(pending.targetPlayer, typeof attack === 'number' ? attack : 0);
      return ok();
    }
    const target = inBattle(pending.targetId);
    if (!target) return ok();
    target.faceUp = true;
    const outcome = battle(attacker, target, combat);
    outcome.destroyed.forEach((cardId) => board.sendTo(cardId, combat.destroyTo));
    outcome.damage.forEach(({ player, amount }) => this.damage(player, amount));
    return ok();
  }

  /** The attacker or the defender calls the attack off (e.g. a trap that stops an attack). */
  cancelAttack(actor: PlayerId): TableResult {
    const pending = this.pendingBattle;
    if (!pending) return fail('NO_BATTLE');
    if (![pending.by, pending.targetPlayer, this.hostId].includes(actor)) return fail('NOT_IN_BATTLE');
    this.pendingBattle = null;
    return ok();
  }

  /** Adds or removes tokens on a table card (damage, +1/+1…); a defeat rule may then remove the card. */
  adjustCounter(actor: PlayerId, cardId: CardId, counter: string, delta: number): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    if (!this.players.has(actor)) return fail('UNKNOWN_PLAYER');
    const board = this.board;
    const placed = board?.locate(cardId)?.placed;
    if (!board || !placed) return fail('CARD_NOT_ON_BOARD');
    const next = Math.max(0, (placed.counters[counter] ?? 0) + delta);
    const known = Object.keys(placed.counters).length;
    if (!(counter in placed.counters) && known >= LIMITS.countersPerCard) return fail('TOO_MANY_COUNTERS');
    if (next === 0) delete placed.counters[counter];
    else placed.counters[counter] = next;
    board.applyDefeat(cardId);
    return ok();
  }

  /** The host keeps score for any game: points, chips, penalty cards… */
  adjustScore(actor: PlayerId, playerId: PlayerId, delta: number): TableResult {
    const denied = this.requireHostIn(actor, 'playing');
    if (denied) return denied;
    const player = this.players.get(playerId);
    if (!player) return fail('UNKNOWN_PLAYER');
    player.score += delta;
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
    this.progress = freshTurn();
    this.players.forEach((player) => {
      player.tricks = 0;
      player.resources = this.startingResources();
    });
    this.lost.clear();
    this.pendingBattle = null;
    this.beginTurn();
    return ok();
  }

  pass(actor: PlayerId): TableResult {
    const turns = this.turns;
    const config = this.board?.layout.turns;
    if (!turns || !config) return fail('TURNS_NOT_STARTED');
    const denied = this.requireTurn(actor);
    if (denied) return denied;
    if (!config.allowPass || (config.endTurn === 'manual' && this.progress.played)) return fail('PASS_NOT_ALLOWED');
    if (config.leaderMustPlay && turns.isLeading(actor)) return fail('LEADER_MUST_PLAY');
    const roundOver = turns.passed();
    this.progress = freshTurn();
    this.beginTurn();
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

  /** Moves a board card to another zone; in a cascade, every card on top of it goes along. */
  moveCard(actor: PlayerId, cardId: CardId, zoneId: ZoneId): TableResult {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const board = this.board;
    const from = board?.locate(cardId);
    if (!board || !from) return fail('CARD_NOT_ON_BOARD');
    if (!from.placed.faceUp && from.placed.placedBy !== actor) return fail('NOT_ALLOWED_TO_MOVE');
    if (from.zoneId === zoneId) return fail('SAME_ZONE');
    const denied = this.requireTurn(actor);
    if (denied) return denied;

    // Only solitaire-style cascades carry the cards on top along; elsewhere a card moves on its own.
    const carries = board.findZone(from.zoneId)?.display === 'cascade';
    const moving = carries ? board.cardsIn(from.zoneId).slice(from.index) : [from.placed];
    const allowed = board.checkPlacement({
      cards: [...moving],
      zoneId,
      byHost: actor === this.hostId,
    });
    if (!allowed.ok) return allowed;
    const moved = carries ? board.takeFrom(from.zoneId, from.index) : [board.removeAt(from.zoneId, from.index)!];
    const effects = board.land(zoneId, moved, from.zoneId, this.players.get(actor)?.resources ?? {});
    this.afterPlay(
      actor,
      effects,
      moved.map((placed) => placed.card),
    );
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
        score: player.score,
        tricks: player.tricks,
        resources: { ...player.resources },
      })),
      hand: (this.players.get(viewer)?.hand.list() ?? []).map(showCard),
      decks: [...this.decks.values()].map((deck) => ({
        id: deck.id,
        name: deck.name,
        count: deck.size,
        topBack: deck.topBack,
        cardSize: deck.cardSize,
        drawableBy: deck.rules.drawableBy,
      })),
      board: this.board ? this.boardViewFor(viewer, this.board) : null,
      turns: this.turns ? { ...this.turns.view(), draws: this.progress.draws, played: this.progress.played } : null,
      winner: this.winner,
      battle: this.pendingBattle ? { ...this.pendingBattle } : null,
      attacked: [...this.progress.attacked],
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
          counters: { ...placed.counters },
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
      if (zone && board.hasRoom(zone, 1))
        board.land(zone.id, [{ card, faceUp, placedBy: dealer, rotation: 0, counters: {} }], null);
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

  private afterPlay(actor: PlayerId, effects: TableEffect[], cards: Card[]): void {
    this.pay(actor, effects, cards);
    const config = this.board?.layout.turns;
    if (!this.turns || !config) return;
    const emptied = this.players.get(actor)?.hand.size === 0;
    if (config.winWhenHandEmpty && emptied) this.winner = actor;
    this.progress.played = true;
    if (config.endTurn === 'manual') this.progress.effects.push(...effects);
    else this.finishTurn(actor, effects);
  }

  /** Reversal changes who is next; skips and draws hit the player after the turn has moved on. */
  private finishTurn(actor: PlayerId, effects: TableEffect[]): void {
    const turns = this.turns;
    if (!turns) return;
    effects.filter((e) => e.effect === 'reverseTurnOrder').forEach(() => turns.reverse());
    turns.played(actor);
    for (const effect of effects) {
      if (effect.effect === 'skipNextPlayer') turns.skip();
      if (effect.effect === 'nextPlayerDraws') {
        const victim = this.players.get(turns.current ?? '');
        const deck = this.decks.get(effect.deckId);
        for (let i = 0; victim && deck && i < effect.count; i++) {
          const card = this.drawFrom(deck);
          if (card) victim.hand.add(card);
        }
        if (effect.andSkips) turns.skip();
      }
    }
    this.progress = freshTurn();
    this.beginTurn();
  }

  /** Costs, draws and resource changes happen as the card lands, whether or not the turn then ends. */
  private pay(actor: PlayerId, effects: TableEffect[], cards: Card[]): void {
    const player = this.players.get(actor);
    if (!player) return;
    for (const effect of effects) {
      if (effect.effect === 'draw') {
        const deck = this.decks.get(effect.deckId);
        for (let i = 0; deck && i < effect.count; i++) {
          const card = this.drawFrom(deck);
          if (card) player.hand.add(card);
        }
      }
      if (effect.effect === 'changeResource') {
        const targets = effect.who === 'self' ? [player] : [...this.players.values()].filter((p) => p !== player);
        targets.forEach((target) => {
          if (effect.resource in target.resources) {
            target.resources[effect.resource] = (target.resources[effect.resource] ?? 0) + effect.amount;
          }
        });
      }
      if (effect.effect !== 'pay' || !(effect.resource in player.resources)) continue;
      const cost = sumOf(
        cards.map((card) => card.face.attributes),
        effect.attribute,
      );
      player.resources[effect.resource] = (player.resources[effect.resource] ?? 0) - cost;
    }
    this.checkLosers();
  }

  private damage(playerId: PlayerId, amount: number): void {
    const resource = this.board?.layout.combat?.damage;
    const player = this.players.get(playerId);
    if (!resource || !player || !(resource in player.resources)) return;
    player.resources[resource] = (player.resources[resource] ?? 0) - amount;
    this.checkLosers();
  }

  /** Players at or below a resource's `loseAt` are out; when one player is left, they win. */
  private checkLosers(): void {
    for (const resource of this.board?.layout.resources ?? []) {
      if (resource.loseAt === undefined) continue;
      for (const player of this.players.values()) {
        if ((player.resources[resource.id] ?? 0) <= resource.loseAt) this.lost.add(player.id);
      }
    }
    const standing = [...this.players.keys()].filter((id) => !this.lost.has(id));
    if (this.players.size > 1 && this.lost.size > 0 && standing.length === 1) this.winner = standing[0] ?? null;
  }

  /** Each resource with an `eachTurn` rule tops up for the player whose turn it now is. */
  private beginTurn(): void {
    const player = this.players.get(this.turns?.current ?? '');
    if (!player) return;
    for (const resource of this.board?.layout.resources ?? []) {
      const rule = resource.eachTurn;
      if (!rule) continue;
      const now = player.resources[resource.id] ?? resource.start;
      player.resources[resource.id] = rule.mode === 'set' ? rule.amount : now + rule.amount;
    }
  }

  private startingResources(): Record<string, number> {
    return Object.fromEntries((this.board?.layout.resources ?? []).map((resource) => [resource.id, resource.start]));
  }

  private drawFrom(deck: Deck): Card | undefined {
    const refill = deck.rules.refillFrom;
    if (deck.size === 0 && refill && this.board?.findZone(refill.zone)) {
      const cards = this.board.takeAllBut(refill.zone, refill.keepTop).map((placed) => placed.card);
      deck.refill(cards, this.random);
    }
    return deck.draw();
  }

  private requireDrawAllowance(count: number): TableResult | null {
    const limit = this.board?.layout.turns?.drawsPerTurn;
    if (!this.turns || limit === undefined) return null;
    return this.progress.draws + count > limit ? fail('DRAW_LIMIT') : null;
  }

  /** In the trick zone: one card at a time, following the lead if the hand can. */
  private trickRefusal(cards: Card[], zoneId: ZoneId, hand: Hand): TableError | null {
    const tricks = this.board?.layout.turns?.tricks;
    if (!tricks || tricks.zone !== zoneId) return null;
    const [card] = cards;
    if (!card || cards.length !== 1) return 'ONE_CARD_PER_TRICK';
    const lead = this.board?.cardsIn(zoneId)[0]?.card.face.attributes[tricks.follow];
    if (lead === undefined || card.face.attributes[tricks.follow] === lead) return null;
    const canFollow = hand.list().some((held) => held.face.attributes[tricks.follow] === lead);
    return canFollow ? 'MUST_FOLLOW' : null;
  }

  /** Once everyone has played to the trick, the winner scores it, the cards go away and the winner leads. */
  private resolveTrick(zoneId: ZoneId): void {
    const tricks = this.board?.layout.turns?.tricks;
    const board = this.board;
    if (!tricks || !board || tricks.zone !== zoneId) return;
    const seats = this.turns?.view().order.length ?? this.players.size;
    const played = board.cardsIn(zoneId);
    if (played.length < seats) return;
    const winnerId = trickWinner(played, tricks);
    const winner = winnerId ? this.players.get(winnerId) : undefined;
    if (winner) {
      winner.tricks += 1;
      winner.score += played.reduce((sum, { card }) => {
        const points = tricks.points ? card.face.attributes[tricks.points] : undefined;
        return sum + (typeof points === 'number' ? points : 0);
      }, 0);
      this.turns?.leadWith(winner.id);
    }
    board.clear(zoneId, tricks.toZone);
    this.progress = freshTurn();
    this.beginTurn();
  }

  private requireHost(actor: PlayerId): TableResult | null {
    return actor === this.hostId ? null : fail('NOT_HOST');
  }

  private requireHostIn(actor: PlayerId, phase: TablePhase): TableResult | null {
    return this.requireHost(actor) ?? (this.phase === phase ? null : fail('WRONG_PHASE'));
  }
}
