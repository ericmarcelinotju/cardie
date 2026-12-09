import { describe, expect, it } from 'vitest';
import { BoardLayoutSchema, type ZoneInput } from '../board/board-layout';
import { DeckDefinitionSchema } from '../deck/deck-definition';
import { Table } from '../table/table';
import { GUEST, HOST, firstIndexRandom, zone } from '../table/table.fixtures';
import type { TriggerInput } from './trigger';

/** One-suit cards whose ranks come off the deck in the order given. */
function rankedDeck(id: string, ranks: number[], suit = 'spades') {
  return DeckDefinitionSchema.parse({
    id,
    name: id,
    cards: [...ranks].reverse().map((rank) => ({
      back: 'Back',
      face: { title: `${rank}`, attributes: { rank, suit } },
    })),
  });
}

const descendingSameSuit: TriggerInput = {
  name: 'One lower, same suit',
  on: 'onCard',
  require: [
    { check: 'compareWithCovered', attribute: 'rank', relation: 'oneLower' },
    { check: 'compareWithCovered', attribute: 'suit', relation: 'same' },
    { check: 'movedAsRun', attribute: 'rank', step: -1, sameAttribute: 'suit' },
  ],
  then: [{ effect: 'revealSourceTop' }],
};

function tableWith(zones: ZoneInput[], triggers: TriggerInput[], ranks: number[]) {
  const table = new Table(firstIndexRandom);
  table.addPlayer(HOST, 'Host');
  table.addPlayer(GUEST, 'Guest');
  table.registerDeck(HOST, rankedDeck('main', ranks));
  table.configureBoard(HOST, BoardLayoutSchema.parse({ zones, triggers }));
  table.startGame(HOST);
  return table;
}

const cardsIn = (table: Table, zoneId: string) => table.viewFor(HOST).board?.cards[zoneId] ?? [];
const titles = (table: Table, zoneId: string) => cardsIn(table, zoneId).map((card) => card.face?.title);
const handIds = (table: Table) => table.viewFor(HOST).hand.map((card) => card.id);

describe('card put on another card', () => {
  it('refuses a card that breaks the trigger, naming the rule', () => {
    const table = tableWith([zone({ id: 'pile', col: 0 })], [descendingSameSuit], [9, 7]);
    table.deal(HOST, { deckId: 'main', to: { kind: 'players', playerIds: [HOST] }, mode: { kind: 'untilEmpty' } });
    const [nine, seven] = handIds(table);
    expect(table.playCards(HOST, [nine!], 'pile')).toEqual({ ok: true });
    expect(table.playCards(HOST, [seven!], 'pile')).toEqual({
      ok: false,
      error: 'RULE_BROKEN',
      detail: 'One lower, same suit',
    });
  });

  it('allows a card that satisfies every requirement', () => {
    const table = tableWith([zone({ id: 'pile', col: 0 })], [descendingSameSuit], [9, 8]);
    table.deal(HOST, { deckId: 'main', to: { kind: 'players', playerIds: [HOST] }, mode: { kind: 'untilEmpty' } });
    const [nine, eight] = handIds(table);
    table.playCards(HOST, [nine!], 'pile');
    expect(table.playCards(HOST, [eight!], 'pile')).toEqual({ ok: true });
    expect(titles(table, 'pile')).toEqual(['9', '8']);
  });

  it('moves a run with the cards on top of it and reveals the card left behind', () => {
    const zones = [zone({ id: 'a', col: 0, display: 'cascade' }), zone({ id: 'b', col: 1, display: 'cascade' })];
    const table = tableWith(zones, [descendingSameSuit], [1, 6, 5, 7]);
    const deal = (zoneId: string, count: number, faceUp: boolean) =>
      table.deal(HOST, {
        deckId: 'main',
        to: { kind: 'zones', zoneIds: [zoneId], faceUp },
        mode: { kind: 'count', count },
      });
    deal('a', 1, false);
    deal('a', 2, true);
    deal('b', 1, true);
    const six = cardsIn(table, 'a')[1]!.id;

    expect(table.moveCard(GUEST, six, 'b')).toEqual({ ok: true });
    expect(titles(table, 'b')).toEqual(['7', '6', '5']);
    expect(cardsIn(table, 'a')[0]?.faceUp).toBe(true);
  });

  it('refuses to move a group that is not a run', () => {
    const zones = [zone({ id: 'a', col: 0, display: 'cascade' }), zone({ id: 'b', col: 1, display: 'cascade' })];
    const table = tableWith(zones, [descendingSameSuit], [6, 2, 7]);
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'zones', zoneIds: ['a', 'a', 'b'], faceUp: true },
      mode: { kind: 'count', count: 1 },
    });
    expect(table.moveCard(HOST, cardsIn(table, 'a')[0]!.id, 'b')).toMatchObject({ error: 'RULE_BROKEN' });
  });

  it('collects a completed run into another zone', () => {
    const collect: TriggerInput = {
      name: 'Full run',
      on: 'onCard',
      zones: ['pile'],
      then: [{ effect: 'collectRun', attribute: 'rank', step: -1, sameAttribute: 'suit', length: 3, toZone: 'done' }],
    };
    const zones = [zone({ id: 'pile', col: 0 }), zone({ id: 'done', col: 1 })];
    const table = tableWith(zones, [descendingSameSuit, collect], [3, 2, 1]);
    table.deal(HOST, { deckId: 'main', to: { kind: 'players', playerIds: [HOST] }, mode: { kind: 'untilEmpty' } });
    for (const id of handIds(table)) table.playCards(HOST, [id], 'pile');
    expect(titles(table, 'pile')).toEqual([]);
    expect(titles(table, 'done')).toEqual(['3', '2', '1']);
  });
});

describe('card put on the table', () => {
  it('can require an attribute on an empty zone, and ignores zones it does not watch', () => {
    const kingsOnly: TriggerInput = {
      name: 'Only a King on an empty pile',
      on: 'onTable',
      zones: ['pile'],
      require: [{ check: 'attributeIs', attribute: 'rank', value: 13 }],
    };
    const zones = [zone({ id: 'pile', col: 0 }), zone({ id: 'free', col: 1 })];
    const table = tableWith(zones, [kingsOnly], [5, 13]);
    table.deal(HOST, { deckId: 'main', to: { kind: 'players', playerIds: [HOST] }, mode: { kind: 'untilEmpty' } });
    const [five, king] = handIds(table);
    expect(table.playCards(HOST, [five!], 'pile')).toMatchObject({ error: 'RULE_BROKEN' });
    expect(table.playCards(HOST, [five!], 'free')).toEqual({ ok: true });
    expect(table.playCards(HOST, [king!], 'pile')).toEqual({ ok: true });
  });
});

describe('trigger setup', () => {
  it('rejects triggers that name unknown zones', () => {
    const result = BoardLayoutSchema.safeParse({
      zones: [zone({ id: 'a', col: 0 })],
      triggers: [{ name: 'X', on: 'onCard', zones: ['nowhere'] }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects comparing with a covered card when the zone is empty', () => {
    const result = BoardLayoutSchema.safeParse({
      zones: [zone({ id: 'a', col: 0 })],
      triggers: [
        { name: 'X', on: 'onTable', require: [{ check: 'compareWithCovered', attribute: 'rank', relation: 'same' }] },
      ],
    });
    expect(result.success).toBe(false);
  });
});

describe('playing groups against the previous group', () => {
  const combinations = [
    { name: 'single', size: 1, key: { attribute: 'rank' } },
    { name: 'pair', size: 2, groups: { attribute: 'rank', counts: [2] }, key: { attribute: 'rank' } },
  ];
  const beatTheLast: TriggerInput[] = [
    {
      name: 'Beat the last play',
      on: 'onCard',
      require: [{ check: 'combination' }, { check: 'beatsCoveredGroup' }],
      then: [{ effect: 'moveCoveredTo', toZone: 'discard' }],
    },
    {
      name: 'Open with the 2',
      on: 'onTable',
      zones: ['center'],
      require: [{ check: 'combination' }, { check: 'firstInZoneIncludes', attributes: { rank: 2 } }],
    },
  ];

  function pairTable(ranks: number[]) {
    const table = new Table(firstIndexRandom);
    table.addPlayer(HOST, 'Host');
    table.registerDeck(HOST, rankedDeck('main', ranks));
    table.configureBoard(
      HOST,
      BoardLayoutSchema.parse({
        zones: [zone({ id: 'center', col: 0 }), zone({ id: 'discard', col: 1 })],
        triggers: beatTheLast,
        combinations,
      }),
    );
    table.startGame(HOST);
    table.deal(HOST, { deckId: 'main', to: { kind: 'players', playerIds: [HOST] }, mode: { kind: 'untilEmpty' } });
    return table;
  }

  it('needs the opening card, a valid combination, and a higher same-size group', () => {
    const table = pairTable([3, 3, 2, 2, 5, 9]);
    const ids = (rank: number) =>
      table
        .viewFor(HOST)
        .hand.filter((card) => card.face?.attributes.rank === rank)
        .map((card) => card.id);
    expect(table.playCards(HOST, ids(3), 'center')).toMatchObject({ detail: 'Open with the 2' });
    expect(table.playCards(HOST, [...ids(5), ...ids(9)], 'center')).toMatchObject({ detail: 'Open with the 2' });
    expect(table.playCards(HOST, ids(2), 'center')).toEqual({ ok: true });
    expect(table.playCards(HOST, ids(5), 'center')).toMatchObject({ detail: 'Beat the last play' });
    expect(table.playCards(HOST, ids(3), 'center')).toEqual({ ok: true });

    expect(titles(table, 'center')).toEqual(['3', '3']);
    expect(titles(table, 'discard')).toEqual(['2', '2']);
  });
});

describe('which side a trigger reads', () => {
  /** Rooms are face down: the back shows a tier, the face hides the monster. */
  const tieredDeck = DeckDefinitionSchema.parse({
    id: 'rooms',
    name: 'Rooms',
    cards: [
      { back: { title: 'Tier I', attributes: { tier: 1 } }, face: { title: 'Imp', attributes: { tier: 9 } } },
      { back: { title: 'Tier II', attributes: { tier: 2 } }, face: { title: 'Ogre', attributes: { tier: 1 } } },
    ],
  });

  function roomTable(side: 'shown' | 'front' | 'back') {
    const table = new Table(firstIndexRandom);
    table.addPlayer(HOST, 'Host');
    table.registerDeck(HOST, tieredDeck);
    table.configureBoard(
      HOST,
      BoardLayoutSchema.parse({
        zones: [zone({ id: 'room', col: 0, faceUp: false })],
        triggers: [
          {
            name: 'Rising tiers',
            on: 'onCard',
            side,
            require: [{ check: 'compareWithCovered', attribute: 'tier', relation: 'higher' }],
          },
        ],
      }),
    );
    table.startGame(HOST);
    table.deal(HOST, { deckId: 'rooms', to: { kind: 'players', playerIds: [HOST] }, mode: { kind: 'untilEmpty' } });
    const [ogre, imp] = handIds(table);
    table.playCards(HOST, [imp!], 'room');
    return { table, ogre: ogre! };
  }

  it('reads the back of face-down cards when using the shown side', () => {
    const { table, ogre } = roomTable('shown');
    expect(table.playCards(HOST, [ogre], 'room')).toEqual({ ok: true });
  });

  it('can always read the front instead', () => {
    const { table, ogre } = roomTable('front');
    expect(table.playCards(HOST, [ogre], 'room')).toMatchObject({ error: 'RULE_BROKEN' });
  });

  it('can always read the back', () => {
    const { table, ogre } = roomTable('back');
    expect(table.playCards(HOST, [ogre], 'room')).toEqual({ ok: true });
  });
});
