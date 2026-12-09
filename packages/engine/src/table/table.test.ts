import { describe, expect, it } from 'vitest';
import { BoardLayoutSchema } from '../board/board-layout';
import { DeckDefinitionSchema } from '../deck/deck-definition';
import { Table } from './table';
import { TableCommandSchema, executeCommand } from './table-command';
import { GUEST, HOST, firstIndexRandom, layout, numberedDeck, playingTable, zone } from './table.fixtures';

const handOf = (table: Table, player: string) => table.viewFor(player).hand;

describe('setup', () => {
  it('makes the first player the host', () => {
    const table = new Table(firstIndexRandom);
    table.addPlayer(HOST, 'Host');
    table.addPlayer(GUEST, 'Guest');
    expect(table.viewFor(GUEST).players.find((p) => p.isHost)?.id).toBe(HOST);
  });

  it('passes host to the next player when the host leaves', () => {
    const table = playingTable();
    table.removePlayer(HOST);
    expect(table.viewFor(GUEST).players[0]?.isHost).toBe(true);
  });

  it('only lets the host configure the board, register decks and start', () => {
    const table = new Table(firstIndexRandom);
    table.addPlayer(HOST, 'Host');
    table.addPlayer(GUEST, 'Guest');
    expect(table.configureBoard(GUEST, layout(zone({ id: 'a', col: 0 })))).toEqual({ ok: false, error: 'NOT_HOST' });
    expect(table.registerDeck(GUEST, numberedDeck('d', 1))).toEqual({ ok: false, error: 'NOT_HOST' });
    expect(table.startGame(GUEST)).toEqual({ ok: false, error: 'NOT_HOST' });
  });

  it('cannot start before the board is set up', () => {
    const table = new Table(firstIndexRandom);
    table.addPlayer(HOST, 'Host');
    expect(table.startGame(HOST)).toEqual({ ok: false, error: 'BOARD_NOT_CONFIGURED' });
  });

  it('locks the board layout once the game starts', () => {
    const table = playingTable();
    expect(table.configureBoard(HOST, layout(zone({ id: 'x', col: 1 })))).toEqual({ ok: false, error: 'WRONG_PHASE' });
  });

  it('rejects a board where two zones share a grid cell', () => {
    const result = BoardLayoutSchema.safeParse({ zones: [zone({ id: 'a', col: 0 }), zone({ id: 'b', col: 0 })] });
    expect(result.success).toBe(false);
  });

  it('rejects a second deck with the same id', () => {
    const table = playingTable();
    expect(table.registerDeck(HOST, numberedDeck('main', 1))).toEqual({ ok: false, error: 'DECK_EXISTS' });
  });
});

describe('dealing', () => {
  it('deals a given number of cards to each player, round-robin', () => {
    const table = playingTable();
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'players', playerIds: [HOST, GUEST] },
      mode: { kind: 'count', count: 2 },
    });
    expect(handOf(table, HOST).map((c) => c.face?.title)).toEqual(['main 10', 'main 8']);
    expect(handOf(table, GUEST)).toHaveLength(2);
    expect(table.viewFor(HOST).decks[0]?.count).toBe(6);
  });

  it('stops early when the deck runs out', () => {
    const table = playingTable();
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'players', playerIds: [HOST] },
      mode: { kind: 'count', count: 50 },
    });
    expect(handOf(table, HOST)).toHaveLength(10);
  });

  it('deals until the deck is empty', () => {
    const table = playingTable();
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'players', playerIds: [HOST, GUEST] },
      mode: { kind: 'untilEmpty' },
    });
    expect(handOf(table, HOST)).toHaveLength(5);
    expect(handOf(table, GUEST)).toHaveLength(5);
    expect(
      table.deal(HOST, { deckId: 'main', to: { kind: 'players', playerIds: [HOST] }, mode: { kind: 'untilEmpty' } }),
    ).toEqual({
      ok: false,
      error: 'DECK_EMPTY',
    });
  });

  it('refuses unknown players and non-hosts', () => {
    const table = playingTable();
    const request = {
      deckId: 'main',
      to: { kind: 'players' as const, playerIds: ['ghost'] },
      mode: { kind: 'untilEmpty' as const },
    };
    expect(table.deal(HOST, request)).toEqual({ ok: false, error: 'UNKNOWN_PLAYER' });
    expect(table.deal(GUEST, { ...request, to: { kind: 'players', playerIds: [GUEST] } })).toEqual({
      ok: false,
      error: 'NOT_HOST',
    });
  });
});

describe('hidden information', () => {
  it('shows your own hand but only the size of other hands', () => {
    const table = playingTable();
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'players', playerIds: [HOST, GUEST] },
      mode: { kind: 'count', count: 1 },
    });
    const guestView = table.viewFor(GUEST);
    expect(guestView.hand[0]?.face).not.toBeNull();
    expect(guestView.players.find((p) => p.id === HOST)?.handCount).toBe(1);
    expect(JSON.stringify(guestView)).not.toContain(handOf(table, HOST)[0]?.face?.title);
  });

  it('never reveals deck contents, only count, top back and card size', () => {
    const view = playingTable().viewFor(GUEST);
    expect(view.decks[0]).toEqual({
      id: 'main',
      name: 'main',
      count: 10,
      topBack: expect.objectContaining({ title: 'Back' }),
      cardSize: { width: 6.3, height: 8.8 },
      drawableBy: 'host',
    });
  });

  it('hides face-down board cards from everyone except the player who placed them', () => {
    const table = playingTable([zone({ id: 'room', col: 0, faceUp: false })]);
    table.deal(HOST, { deckId: 'main', to: { kind: 'players', playerIds: [HOST] }, mode: { kind: 'count', count: 1 } });
    const cardId = handOf(table, HOST)[0]?.id ?? '';
    table.playCards(HOST, [cardId], 'room');
    expect(table.viewFor(HOST).board?.cards.room?.[0]?.face).not.toBeNull();
    expect(table.viewFor(GUEST).board?.cards.room?.[0]?.face).toBeNull();
    expect(table.viewFor(GUEST).board?.cards.room?.[0]?.back.title).toBe('Back');
  });
});

describe('putting cards on the board', () => {
  function tableWithCardInGuestHand(zones = [zone({ id: 'center', col: 0 })]) {
    const table = playingTable(zones);
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'players', playerIds: [GUEST] },
      mode: { kind: 'count', count: 2 },
    });
    const [first, second] = handOf(table, GUEST).map((card) => card.id);
    return { table, first: first ?? '', second: second ?? '' };
  }

  it('moves a card from the hand to a zone', () => {
    const { table, first } = tableWithCardInGuestHand();
    expect(table.playCards(GUEST, [first], 'center')).toEqual({ ok: true });
    expect(handOf(table, GUEST)).toHaveLength(1);
    expect(table.viewFor(HOST).board?.cards.center?.[0]?.id).toBe(first);
  });

  it('only allows zones that were set up', () => {
    const { table, first } = tableWithCardInGuestHand();
    expect(table.playCards(GUEST, [first], 'nowhere')).toEqual({ ok: false, error: 'UNKNOWN_ZONE' });
  });

  it('respects zone capacity', () => {
    const { table, first, second } = tableWithCardInGuestHand([zone({ id: 'slot', col: 0, capacity: 1 })]);
    table.playCards(GUEST, [first], 'slot');
    expect(table.playCards(GUEST, [second], 'slot')).toEqual({ ok: false, error: 'ZONE_FULL' });
    expect(handOf(table, GUEST)).toHaveLength(1);
  });

  it('respects host-only zones', () => {
    const { table, first } = tableWithCardInGuestHand([zone({ id: 'dk', col: 0, placeableBy: 'host' })]);
    expect(table.playCards(GUEST, [first], 'dk')).toEqual({ ok: false, error: 'ZONE_HOST_ONLY' });
  });

  it('only accepts cards with a matching tag when the zone lists tags', () => {
    const { table, first } = tableWithCardInGuestHand([zone({ id: 'enemy-slot', col: 0, acceptsTags: ['enemy'] })]);
    expect(table.playCards(GUEST, [first], 'enemy-slot')).toEqual({ ok: false, error: 'ZONE_REJECTS_CARD' });
  });

  it('cannot play a card you do not hold', () => {
    const { table, first } = tableWithCardInGuestHand();
    expect(table.playCards(HOST, [first], 'center')).toEqual({ ok: false, error: 'CARD_NOT_IN_HAND' });
  });

  it('lets only the host or the placer flip a card', () => {
    const table = playingTable([zone({ id: 'room', col: 0, faceUp: false })]);
    table.addPlayer('third', 'Third');
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'players', playerIds: [GUEST] },
      mode: { kind: 'count', count: 1 },
    });
    const cardId = handOf(table, GUEST)[0]?.id ?? '';
    table.playCards(GUEST, [cardId], 'room');
    expect(table.flipCard('third', cardId)).toEqual({ ok: false, error: 'NOT_ALLOWED_TO_HANDLE' });
    expect(table.flipCard(HOST, cardId)).toEqual({ ok: true });
    expect(table.viewFor('third').board?.cards.room?.[0]?.face).not.toBeNull();
  });

  it('rotates a board card in quarter turns, either way, for the host or the placer only', () => {
    const table = playingTable([zone({ id: 'room', col: 0 }), zone({ id: 'other', col: 1 })]);
    table.addPlayer('third', 'Third');
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'players', playerIds: [GUEST] },
      mode: { kind: 'count', count: 1 },
    });
    const cardId = handOf(table, GUEST)[0]?.id ?? '';
    table.playCards(GUEST, [cardId], 'room');
    const rotation = () =>
      Object.values(table.viewFor(HOST).board?.cards ?? {})
        .flat()
        .find((card) => card.id === cardId)?.rotation;
    expect(table.rotateCard('third', cardId, 1)).toEqual({ ok: false, error: 'NOT_ALLOWED_TO_HANDLE' });
    expect(rotation()).toBe(0);
    table.rotateCard(GUEST, cardId, 1);
    expect(rotation()).toBe(90);
    table.rotateCard(HOST, cardId, -1);
    table.rotateCard(HOST, cardId, -1);
    expect(rotation()).toBe(270);
    table.moveCard(GUEST, cardId, 'other');
    expect(rotation()).toBe(270);
  });

  it('rotates through the command boundary, clockwise by default', () => {
    expect(TableCommandSchema.parse({ type: 'rotateCard', cardId: 'main:1' })).toMatchObject({ direction: 1 });
    expect(TableCommandSchema.safeParse({ type: 'rotateCard', cardId: 'main:1', direction: 2 }).success).toBe(false);
  });
});

describe('commands', () => {
  it('rejects malformed commands at the boundary', () => {
    expect(TableCommandSchema.safeParse({ type: 'deal', request: { deckId: 'main' } }).success).toBe(false);
    expect(TableCommandSchema.safeParse({ type: 'hack' }).success).toBe(false);
  });

  it('routes a valid command to the table', () => {
    const table = playingTable();
    const command = TableCommandSchema.parse({ type: 'shuffleDeck', deckId: 'main' });
    expect(executeCommand(table, HOST, command)).toEqual({ ok: true });
  });
});

describe('dealing onto zones', () => {
  it('deals round-robin onto zones, face up or down, and refuses unknown zones', () => {
    const table = playingTable([zone({ id: 'a', col: 0 }), zone({ id: 'b', col: 1 })]);
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'zones', zoneIds: ['a', 'b'], faceUp: false },
      mode: { kind: 'count', count: 2 },
    });
    const board = table.viewFor(GUEST).board;
    expect(board?.cards.a).toHaveLength(2);
    expect(board?.cards.b?.every((card) => !card.faceUp && card.face === null)).toBe(true);
    expect(
      table.deal(HOST, {
        deckId: 'main',
        to: { kind: 'zones', zoneIds: ['x'], faceUp: true },
        mode: { kind: 'count', count: 1 },
      }),
    ).toEqual({ ok: false, error: 'UNKNOWN_ZONE' });
  });
});

describe('moving board cards', () => {
  it('refuses to move another player’s face-down card or to the same zone', () => {
    const table = playingTable([zone({ id: 'a', col: 0 }), zone({ id: 'b', col: 1 })]);
    table.deal(HOST, {
      deckId: 'main',
      to: { kind: 'zones', zoneIds: ['a'], faceUp: false },
      mode: { kind: 'count', count: 1 },
    });
    const hidden = table.viewFor(GUEST).board!.cards.a![0]!.id;
    expect(table.moveCard(GUEST, hidden, 'b')).toEqual({ ok: false, error: 'NOT_ALLOWED_TO_MOVE' });
    expect(table.moveCard(HOST, hidden, 'a')).toEqual({ ok: false, error: 'SAME_ZONE' });
    expect(table.moveCard(HOST, hidden, 'b')).toEqual({ ok: true });
  });
});

describe('card pictures', () => {
  const PICTURE = 'data:image/png;base64,iVBORw0KGgo=';

  it('stores each picture once as an asset and refers to it by id', () => {
    const table = playingTable();
    const deck = DeckDefinitionSchema.parse({
      id: 'art',
      name: 'Art',
      cards: [
        { back: { title: 'Back', image: PICTURE }, face: { title: 'A', image: PICTURE }, copies: 2 },
        { back: 'Back', face: { title: 'B' } },
      ],
    });
    expect(table.registerDeck(HOST, deck)).toEqual({ ok: true });
    expect(table.imageAssets()).toEqual({ 'asset-1': PICTURE });
    expect(table.viewFor(GUEST).decks.find((d) => d.id === 'art')?.topBack).toMatchObject({ title: 'Back' });
  });

  it('only accepts uploaded PNG/JPEG/WebP pictures or https links', () => {
    const withImage = (image: string) =>
      DeckDefinitionSchema.safeParse({ id: 'x', name: 'X', cards: [{ back: 'B', face: { title: 'A', image } }] })
        .success;
    expect(withImage(PICTURE)).toBe(true);
    expect(withImage('https://example.com/goblin.png')).toBe(true);
    expect(withImage('javascript:alert(1)')).toBe(false);
    expect(withImage('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
  });
});
