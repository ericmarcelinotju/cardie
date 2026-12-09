import { describe, expect, it } from 'vitest';
import { BoardLayoutSchema, type BoardLayoutInput } from '../board/board-layout';
import type { Attributes } from '../card/card';
import type { EffectInput } from '../trigger/trigger';
import { DeckDefinitionSchema, type DeckDefinitionInput } from '../deck/deck-definition';
import { Table } from './table';
import { firstIndexRandom, zone } from './table.fixtures';

const [A, B, C] = ['a', 'b', 'c'];
const players = [A, B, C];

interface Setup {
  board?: Partial<BoardLayoutInput>;
  /** Cards in the order they are dealt round-robin (a, b, c, a, …). */
  dealt?: Attributes[];
  /** Cards left in the draw pile after dealing, the first one on top. */
  pile?: Attributes[];
  deck?: Partial<DeckDefinitionInput>;
}

const title = (attributes: Attributes) => Object.values(attributes).join(' ');

/** Three players, a dealt hand each, a "pile" deck and zones play / discard / tricks / won. */
function cardTable({ board = {}, dealt = [], pile = [], deck = {} }: Setup) {
  const table = new Table(firstIndexRandom);
  players.forEach((id) => table.addPlayer(id, id.toUpperCase()));
  const order = [...dealt, ...pile].reverse();
  table.registerDeck(
    A,
    DeckDefinitionSchema.parse({
      id: 'pile',
      name: 'Pile',
      cards: order.map((attributes) => ({ back: 'B', face: { title: title(attributes), attributes } })),
      ...deck,
    }),
  );
  table.configureBoard(
    A,
    BoardLayoutSchema.parse({
      zones: [
        zone({ id: 'play', col: 0 }),
        zone({ id: 'discard', col: 1, takeable: 'top' }),
        zone({ id: 'trick', col: 2 }),
        zone({ id: 'won', col: 3, faceUp: false }),
      ],
      ...board,
    }),
  );
  table.startGame(A);
  if (dealt.length) {
    table.deal(A, {
      deckId: 'pile',
      to: { kind: 'players', playerIds: players },
      mode: { kind: 'count', count: dealt.length / players.length },
    });
  }
  return table;
}

const handOf = (table: Table, player: string) => table.viewFor(player).hand;
const cardIn = (table: Table, player: string, wanted: Attributes) =>
  handOf(table, player).find((card) => title(card.face?.attributes ?? {}) === title(wanted))!.id;
const current = (table: Table) => table.viewFor(A).turns?.current;
const player = (table: Table, id: string) => table.viewFor(A).players.find((p) => p.id === id)!;

describe('drawing from a deck', () => {
  it('lets only the host draw unless the deck is drawable by anyone', () => {
    const hostOnly = cardTable({ pile: [{ n: 1 }] });
    expect(hostOnly.drawCards(B, 'pile', 1)).toEqual({ ok: false, error: 'NOT_ALLOWED_TO_DRAW' });
    expect(hostOnly.drawCards(A, 'pile', 1)).toEqual({ ok: true });

    const open = cardTable({ pile: [{ n: 1 }, { n: 2 }], deck: { drawableBy: 'anyone' } });
    expect(open.drawCards(B, 'pile', 2)).toEqual({ ok: true });
    expect(handOf(open, B)).toHaveLength(2);
    expect(open.drawCards(B, 'pile', 1)).toEqual({ ok: false, error: 'DECK_EMPTY' });
  });

  it('limits draws per turn and keeps turn order', () => {
    const table = cardTable({
      pile: [{ n: 1 }, { n: 2 }, { n: 3 }],
      deck: { drawableBy: 'anyone' },
      board: { turns: { drawsPerTurn: 1, leaderMustPlay: false } },
    });
    table.startTurns(A);
    expect(table.drawCards(B, 'pile', 1)).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
    expect(table.drawCards(A, 'pile', 1)).toEqual({ ok: true });
    expect(table.drawCards(A, 'pile', 1)).toEqual({ ok: false, error: 'DRAW_LIMIT' });
    table.pass(A);
    expect(table.drawCards(B, 'pile', 1)).toEqual({ ok: true });
  });

  it('shuffles the discard pile back in, leaving its top card, when the deck runs out', () => {
    const table = cardTable({
      dealt: [{ n: 1 }, { n: 2 }, { n: 3 }],
      deck: { drawableBy: 'anyone', refillFrom: { zone: 'discard' } },
    });
    table.playCards(A, [cardIn(table, A, { n: 1 })], 'discard');
    table.playCards(B, [cardIn(table, B, { n: 2 })], 'discard');
    expect(table.drawCards(C, 'pile', 1)).toEqual({ ok: true });
    expect(handOf(table, C).map((card) => card.face?.title)).toEqual(['3', '1']);
    expect(table.viewFor(A).board?.cards.discard?.map((card) => card.face?.title)).toEqual(['2']);
  });
});

describe('taking and giving cards', () => {
  it('takes only the top card of a "top" zone, and nothing from a closed zone', () => {
    const table = cardTable({ dealt: [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }, { n: 5 }, { n: 6 }] });
    table.playCards(A, [cardIn(table, A, { n: 1 }), cardIn(table, A, { n: 4 })], 'discard');
    table.playCards(B, [cardIn(table, B, { n: 2 })], 'play');
    const [bottom, top] = table.viewFor(C).board!.cards.discard!;
    expect(table.takeCard(C, bottom!.id)).toEqual({ ok: false, error: 'ONLY_TOP_CARD' });
    expect(table.takeCard(C, top!.id)).toEqual({ ok: true });
    expect(handOf(table, C)).toHaveLength(3);
    const played = table.viewFor(C).board!.cards.play![0]!;
    expect(table.takeCard(C, played.id)).toEqual({ ok: false, error: 'ZONE_NOT_TAKEABLE' });
  });

  it('gives cards to another player', () => {
    const table = cardTable({ dealt: [{ n: 1 }, { n: 2 }, { n: 3 }] });
    expect(table.giveCards(A, [cardIn(table, A, { n: 1 })], A)).toEqual({ ok: false, error: 'CANNOT_GIVE_TO_SELF' });
    expect(table.giveCards(A, [cardIn(table, A, { n: 1 })], B)).toEqual({ ok: true });
    expect(handOf(table, A)).toHaveLength(0);
    expect(handOf(table, B)).toHaveLength(2);
  });
});

describe('either-or rules', () => {
  const crazyEights = {
    name: 'Match suit or rank, or play an 8',
    on: 'onCard' as const,
    zones: ['discard'],
    require: [
      {
        check: 'anyOf' as const,
        options: [
          { check: 'compareWithCovered' as const, attribute: 'suit', relation: 'same' as const },
          { check: 'compareWithCovered' as const, attribute: 'rank', relation: 'same' as const },
          { check: 'attributeIs' as const, attribute: 'rank', value: 8 },
          { check: 'coveredIs' as const, attribute: 'rank', value: 8 },
        ],
      },
    ],
  };

  it('accepts a card that meets any one of the options', () => {
    const table = cardTable({
      board: { triggers: [crazyEights] },
      dealt: [
        { suit: 'h', rank: 5 },
        { suit: 'h', rank: 9 },
        { suit: 's', rank: 5 },
        { suit: 'c', rank: 8 },
        { suit: 'd', rank: 2 },
        { suit: 'c', rank: 3 },
      ],
    });
    table.playCards(A, [cardIn(table, A, { suit: 'h', rank: 5 })], 'discard');
    expect(table.playCards(B, [cardIn(table, B, { suit: 'd', rank: 2 })], 'discard')).toMatchObject({
      error: 'RULE_BROKEN',
    });
    expect(table.playCards(B, [cardIn(table, B, { suit: 'h', rank: 9 })], 'discard')).toEqual({ ok: true });
    expect(table.playCards(A, [cardIn(table, A, { suit: 'c', rank: 8 })], 'discard')).toEqual({ ok: true });
    expect(table.playCards(B, [cardIn(table, B, { suit: 'd', rank: 2 })], 'discard')).toEqual({ ok: true });
  });

  it('refuses to read the covered card in an onTable trigger', () => {
    const parsed = BoardLayoutSchema.safeParse({
      zones: [zone({ id: 'play', col: 0 })],
      triggers: [{ ...crazyEights, on: 'onTable', zones: ['play'] }],
    });
    expect(parsed.success).toBe(false);
  });
});

describe('turn effects', () => {
  const effectTrigger = (value: number, then: EffectInput[]) => ({
    name: `Card ${value}`,
    on: 'onTable' as const,
    zones: ['play'],
    when: [{ check: 'attributeIs' as const, attribute: 'n', value }],
    then,
  });
  const dealt = [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }, { n: 5 }, { n: 6 }];

  it('skips the next player', () => {
    const table = cardTable({
      dealt,
      board: { turns: {}, triggers: [effectTrigger(1, [{ effect: 'skipNextPlayer' }])] },
    });
    table.startTurns(A);
    table.playCards(A, [cardIn(table, A, { n: 1 })], 'play');
    expect(current(table)).toBe(C);
  });

  it('reverses the direction of play', () => {
    const table = cardTable({
      dealt,
      board: { turns: {}, triggers: [effectTrigger(1, [{ effect: 'reverseTurnOrder' }])] },
    });
    table.startTurns(A);
    table.playCards(A, [cardIn(table, A, { n: 1 })], 'play');
    expect(current(table)).toBe(C);
    expect(table.viewFor(A).turns?.direction).toBe(-1);
  });

  it('makes the next player draw and lose their turn', () => {
    const table = cardTable({
      dealt,
      pile: [{ n: 7 }, { n: 8 }],
      board: {
        turns: {},
        triggers: [effectTrigger(1, [{ effect: 'nextPlayerDraws', deckId: 'pile', count: 2, andSkips: true }])],
      },
    });
    table.startTurns(A);
    table.playCards(A, [cardIn(table, A, { n: 1 })], 'play');
    expect(handOf(table, B)).toHaveLength(4);
    expect(current(table)).toBe(C);
  });

  it('applies effects when a manual turn ends, and lets the player play several times', () => {
    const table = cardTable({
      dealt,
      board: { turns: { endTurn: 'manual' }, triggers: [effectTrigger(1, [{ effect: 'skipNextPlayer' }])] },
    });
    table.startTurns(A);
    table.playCards(A, [cardIn(table, A, { n: 1 })], 'play');
    table.playCards(A, [cardIn(table, A, { n: 4 })], 'discard');
    expect(current(table)).toBe(A);
    expect(table.pass(A)).toEqual({ ok: false, error: 'PASS_NOT_ALLOWED' });
    expect(table.endTurn(A)).toEqual({ ok: true });
    expect(current(table)).toBe(C);
  });

  it('only offers End turn on boards with manual turns', () => {
    const table = cardTable({ dealt, board: { turns: {} } });
    table.startTurns(A);
    expect(table.endTurn(A)).toEqual({ ok: false, error: 'END_TURN_NOT_USED' });
  });
});

describe('tricks', () => {
  const tricks = (trump?: { attribute: string; value: string }) => ({
    turns: {
      allowPass: false,
      tricks: { zone: 'trick', toZone: 'won', follow: 'suit', rank: 'rank', points: 'points', trump },
    },
  });
  // a: h5 s2 · b: h9 hQ(3 points) · c: d14 h2
  const dealt: Attributes[] = [
    { suit: 'h', rank: 5 },
    { suit: 'h', rank: 9 },
    { suit: 'd', rank: 14 },
    { suit: 's', rank: 2 },
    { suit: 'h', rank: 12, points: 3 },
    { suit: 'h', rank: 2 },
  ];

  it('makes players follow suit when they can, one card at a time', () => {
    const table = cardTable({ dealt, board: tricks() });
    table.startTurns(A);
    expect(
      table.playCards(A, [cardIn(table, A, { suit: 'h', rank: 5 }), cardIn(table, A, { suit: 's', rank: 2 })], 'trick'),
    ).toEqual({ ok: false, error: 'ONE_CARD_PER_TRICK' });
    table.playCards(A, [cardIn(table, A, { suit: 'h', rank: 5 })], 'trick');
    table.playCards(B, [cardIn(table, B, { suit: 'h', rank: 9 })], 'trick');
    expect(table.playCards(C, [cardIn(table, C, { suit: 'd', rank: 14 })], 'trick')).toEqual({
      ok: false,
      error: 'MUST_FOLLOW',
    });
  });

  it('gives the trick to the highest card of the led suit, scores its points, and lets the winner lead', () => {
    const table = cardTable({ dealt, board: tricks() });
    table.startTurns(A);
    table.playCards(A, [cardIn(table, A, { suit: 's', rank: 2 })], 'trick');
    table.playCards(B, [cardIn(table, B, { suit: 'h', rank: 12, points: 3 })], 'trick');
    table.playCards(C, [cardIn(table, C, { suit: 'd', rank: 14 })], 'trick');
    expect(player(table, A)).toMatchObject({ tricks: 1, score: 3 });
    expect(current(table)).toBe(A);
    const board = table.viewFor(A).board!.cards;
    expect(board.trick).toHaveLength(0);
    expect(board.won).toHaveLength(3);
  });

  it('lets a trump beat the led suit', () => {
    const table = cardTable({ dealt, board: tricks({ attribute: 'suit', value: 'd' }) });
    table.startTurns(A);
    table.playCards(A, [cardIn(table, A, { suit: 's', rank: 2 })], 'trick');
    table.playCards(B, [cardIn(table, B, { suit: 'h', rank: 9 })], 'trick');
    table.playCards(C, [cardIn(table, C, { suit: 'd', rank: 14 })], 'trick');
    expect(player(table, C).tricks).toBe(1);
    expect(current(table)).toBe(C);
  });
});

describe('scores', () => {
  it('lets the host adjust any score', () => {
    const table = cardTable({ pile: [{ n: 1 }] });
    expect(table.adjustScore(B, B, 5)).toEqual({ ok: false, error: 'NOT_HOST' });
    expect(table.adjustScore(A, B, 5)).toEqual({ ok: true });
    expect(table.adjustScore(A, B, -2)).toEqual({ ok: true });
    expect(player(table, B).score).toBe(3);
  });
});

describe('cost, attack and defense cards', () => {
  const creatures: Attributes[] = [
    { name: 'imp', cost: 1, attack: 1, defense: 1 },
    { name: 'wolf', cost: 2, attack: 2, defense: 2 },
    { name: 'ogre', cost: 4, attack: 4, defense: 5 },
    { name: 'knight', cost: 3, attack: 3, defense: 3 },
    { name: 'bat', cost: 1, attack: 2, defense: 1 },
    { name: 'golem', cost: 5, attack: 1, defense: 6 },
  ];
  const board: Partial<BoardLayoutInput> = {
    resources: [
      { id: 'mana', name: 'Mana', start: 0, eachTurn: { mode: 'add', amount: 2 } },
      { id: 'life', name: 'Life', start: 20 },
    ],
    defeat: [{ counter: 'damage', attribute: 'defense', toZone: 'discard' }],
    turns: { leaderMustPlay: false },
    triggers: [
      {
        name: 'Pay the cost',
        on: 'onTable',
        zones: ['play'],
        require: [{ check: 'canAfford', attribute: 'cost', resource: 'mana' }],
        then: [{ effect: 'pay', attribute: 'cost', resource: 'mana' }],
      },
      {
        name: 'Pay the cost',
        on: 'onCard',
        zones: ['play'],
        require: [{ check: 'canAfford', attribute: 'cost', resource: 'mana' }],
        then: [{ effect: 'pay', attribute: 'cost', resource: 'mana' }],
      },
      {
        name: 'Only a strong enough attacker',
        on: 'onCard',
        zones: ['trick'],
        require: [
          { check: 'compareWithCovered', attribute: 'attack', relation: 'atLeast', coveredAttribute: 'defense' },
        ],
      },
    ],
  };
  const resourcesOf = (table: Table, id: string) => player(table, id).resources;

  it('gives each player their starting resources and the turn income', () => {
    const table = cardTable({ board, dealt: creatures });
    table.startTurns(A);
    expect(resourcesOf(table, A)).toEqual({ mana: 2, life: 20 });
    expect(resourcesOf(table, B)).toEqual({ mana: 0, life: 20 });
  });

  it('refuses a card the player cannot afford, and pays for one they can', () => {
    const table = cardTable({ board, dealt: creatures });
    table.startTurns(A);
    expect(table.playCards(A, [cardIn(table, A, creatures[3]!)], 'play')).toMatchObject({ detail: 'Pay the cost' });
    expect(table.playCards(A, [cardIn(table, A, creatures[0]!)], 'play')).toEqual({ ok: true });
    expect(resourcesOf(table, A).mana).toBe(1);
    expect(resourcesOf(table, B).mana).toBe(2);
  });

  it('compares the attacker’s attack with the covered card’s defense', () => {
    const table = cardTable({ board, dealt: creatures });
    table.giveCards(C, [cardIn(table, C, creatures[5]!)], A);
    expect(table.playCards(B, [cardIn(table, B, creatures[1]!)], 'trick')).toEqual({ ok: true });
    expect(table.playCards(A, [cardIn(table, A, creatures[5]!)], 'trick')).toMatchObject({
      detail: 'Only a strong enough attacker',
    });
    expect(table.playCards(A, [cardIn(table, A, creatures[3]!)], 'trick')).toEqual({ ok: true });
  });

  it('lets players change their own resources and the host anyone’s', () => {
    const table = cardTable({ board, dealt: creatures });
    expect(table.adjustResource(B, B, 'life', -3)).toEqual({ ok: true });
    expect(table.adjustResource(B, C, 'life', -3)).toEqual({ ok: false, error: 'NOT_ALLOWED_TO_ADJUST' });
    expect(table.adjustResource(A, C, 'life', -5)).toEqual({ ok: true });
    expect(table.adjustResource(A, C, 'gold', 1)).toEqual({ ok: false, error: 'UNKNOWN_RESOURCE' });
    expect(resourcesOf(table, B).life).toBe(17);
    expect(resourcesOf(table, C).life).toBe(15);
  });

  it('puts damage on a card and removes it once the damage reaches its defense', () => {
    const table = cardTable({ board, dealt: creatures });
    table.adjustResource(A, B, 'mana', 5);
    table.playCards(B, [cardIn(table, B, creatures[1]!)], 'play');
    const wolf = table.viewFor(A).board!.cards.play![0]!;
    expect(table.adjustCounter(C, wolf.id, 'damage', 1)).toEqual({ ok: true });
    expect(table.viewFor(A).board!.cards.play![0]!.counters).toEqual({ damage: 1 });
    table.adjustCounter(C, wolf.id, 'damage', 1);
    const cards = table.viewFor(A).board!.cards;
    expect(cards.play).toHaveLength(0);
    expect(cards.discard!.at(-1)).toMatchObject({ id: wolf.id, counters: {} });
  });

  it('rejects a trigger that names an unknown resource', () => {
    const parsed = BoardLayoutSchema.safeParse({
      zones: [zone({ id: 'play', col: 0 })],
      triggers: [{ name: 'x', on: 'onTable', require: [{ check: 'canAfford', attribute: 'cost', resource: 'gold' }] }],
    });
    expect(parsed.success).toBe(false);
  });
});

describe('monster battles, spells and traps', () => {
  // a: lion(5/2) spark(spell) · b: wall(1/6) wolf(3/3) · c: imp(1/1) bear(4/4)
  const dealt: Attributes[] = [
    { name: 'lion', attack: 5, defense: 2 },
    { name: 'wall', attack: 1, defense: 6 },
    { name: 'imp', attack: 1, defense: 1 },
    { name: 'spark', kind: 'spell' },
    { name: 'wolf', attack: 3, defense: 3 },
    { name: 'bear', attack: 4, defense: 4 },
  ];
  const board: Partial<BoardLayoutInput> = {
    resources: [{ id: 'life', name: 'Life', start: 10, loseAt: 0 }],
    combat: {
      zones: ['play'],
      attack: 'attack',
      defense: { upright: 'attack', turned: 'defense' },
      destroyTo: 'discard',
      damage: 'life',
    },
    triggers: [
      {
        name: 'Spark',
        on: 'onTable',
        zones: ['trick'],
        when: [{ check: 'attributeIs', attribute: 'name', value: 'spark' }],
        then: [
          { effect: 'changeResource', resource: 'life', amount: -3, who: 'others' },
          { effect: 'draw', deckId: 'pile', count: 1 },
          { effect: 'moveLandedTo', toZone: 'won' },
        ],
      },
    ],
  };
  const lifeOf = (table: Table, id: string) => player(table, id).resources.life;
  const onBoard = (table: Table, name: string) =>
    Object.values(table.viewFor(A).board!.cards)
      .flat()
      .find((card) => card.face?.attributes.name === name)!;
  const zoneOf = (table: Table, name: string) =>
    Object.entries(table.viewFor(A).board!.cards).find(([, cards]) =>
      cards.some((c) => c.face?.attributes.name === name),
    )?.[0];
  function summon(table: Table, owner: string, name: string) {
    const card = handOf(table, owner).find((c) => c.face?.attributes.name === name)!;
    expect(table.playCards(owner, [card.id], 'play')).toEqual({ ok: true });
    return card.id;
  }

  it('destroys the weaker attacker-position card and deals the difference', () => {
    const table = cardTable({ board, dealt });
    const lion = summon(table, A, 'lion');
    summon(table, B, 'wolf');
    expect(table.declareAttack(A, lion, { cardId: onBoard(table, 'wolf').id })).toEqual({ ok: true });
    expect(table.viewFor(B).battle).toMatchObject({ attackerId: lion, targetPlayer: B, by: A });
    expect(table.resolveAttack(B)).toEqual({ ok: true });
    expect(zoneOf(table, 'wolf')).toBe('discard');
    expect(lifeOf(table, B)).toBe(8);
    expect(table.declareAttack(A, lion, { playerId: B })).toEqual({ ok: false, error: 'CANNOT_ATTACK' });
  });

  it('lets a defending (turned) card survive and bounces damage back on the attacker', () => {
    const table = cardTable({ board, dealt });
    const lion = summon(table, A, 'lion');
    const wall = summon(table, B, 'wall');
    table.rotateCard(B, wall, 1);
    table.declareAttack(A, lion, { cardId: wall });
    table.resolveAttack(A);
    expect(zoneOf(table, 'wall')).toBe('play');
    expect(zoneOf(table, 'lion')).toBe('play');
    expect(lifeOf(table, A)).toBe(9);
  });

  it('turns a face-down defender face up when it is attacked', () => {
    const table = cardTable({ board, dealt });
    const bear = summon(table, C, 'bear');
    const wolf = summon(table, B, 'wolf');
    table.flipCard(B, wolf);
    table.rotateCard(B, wolf, 1);
    expect(table.viewFor(C).board!.cards.play!.find((c) => c.id === wolf)?.face).toBeNull();
    table.declareAttack(C, bear, { cardId: wolf });
    table.resolveAttack(C);
    expect(zoneOf(table, 'wolf')).toBe('discard');
    expect(lifeOf(table, B)).toBe(10);
  });

  it('allows a direct attack only when the player has no cards to defend', () => {
    const table = cardTable({ board, dealt });
    const lion = summon(table, A, 'lion');
    summon(table, B, 'wolf');
    expect(table.declareAttack(A, lion, { playerId: B })).toEqual({ ok: false, error: 'TARGET_HAS_DEFENDERS' });
    expect(table.declareAttack(A, lion, { playerId: C })).toEqual({ ok: true });
    table.resolveAttack(C);
    expect(lifeOf(table, C)).toBe(5);
  });

  it('lets a trap answer first: the attack fizzles if the attacker is gone, or can be cancelled', () => {
    const table = cardTable({ board, dealt });
    const lion = summon(table, A, 'lion');
    const wolf = summon(table, B, 'wolf');
    table.declareAttack(A, lion, { cardId: wolf });
    expect(table.declareAttack(A, lion, { cardId: wolf })).toEqual({ ok: false, error: 'BATTLE_PENDING' });
    expect(table.cancelAttack(C)).toEqual({ ok: false, error: 'NOT_IN_BATTLE' });
    expect(table.moveCard(B, lion, 'discard')).toEqual({ ok: true });
    table.resolveAttack(B);
    expect(zoneOf(table, 'wolf')).toBe('play');
    expect(lifeOf(table, B)).toBe(10);
  });

  it('refuses attacks with a turned card or on your own card', () => {
    const table = cardTable({ board, dealt });
    const lion = summon(table, A, 'lion');
    expect(table.declareAttack(A, lion, { cardId: lion })).toEqual({ ok: false, error: 'TARGET_NOT_ENEMY' });
    const wolf = summon(table, B, 'wolf');
    table.rotateCard(A, lion, 1);
    expect(table.declareAttack(A, lion, { cardId: wolf })).toEqual({ ok: false, error: 'CANNOT_ATTACK' });
    expect(table.declareAttack(B, lion, { cardId: wolf })).toEqual({ ok: false, error: 'NOT_YOUR_CARD' });
  });

  it('runs a spell: others lose life, its player draws, and the spell leaves the zone', () => {
    const table = cardTable({ board, dealt, pile: [{ name: 'fresh' }] });
    const spark = handOf(table, A).find((c) => c.face?.attributes.name === 'spark')!;
    table.playCards(A, [spark.id], 'trick');
    expect([lifeOf(table, A), lifeOf(table, B), lifeOf(table, C)]).toEqual([10, 7, 7]);
    expect(handOf(table, A).map((c) => c.face?.attributes.name)).toContain('fresh');
    expect(zoneOf(table, 'spark')).toBe('won');
  });

  it('ends the game when only one player still has life', () => {
    const table = cardTable({ board, dealt });
    table.adjustResource(A, B, 'life', -10);
    expect(table.viewFor(A).winner).toBeNull();
    table.adjustResource(A, C, 'life', -10);
    expect(table.viewFor(A).winner).toBe(A);
  });
});
