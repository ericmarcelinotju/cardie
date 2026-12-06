import { GameDefinitionSchema, Table } from '@tabletop/engine';
import { describe, expect, it } from 'vitest';
import { PRESETS } from '.';
import { bigTwo } from './big-two';
import { spiderSolitaire } from './spider';

const firstIndexRandom = { int: () => 0 };

describe('presets', () => {
  it.each(PRESETS)('$id is a valid game definition', (preset) => {
    expect(GameDefinitionSchema.safeParse(preset.load()).success).toBe(true);
  });
});

describe('Spider preset triggers', () => {
  function spiderTable() {
    const definition = GameDefinitionSchema.parse(spiderSolitaire);
    const table = new Table(firstIndexRandom);
    table.addPlayer('me', 'Me');
    table.configureBoard('me', definition.board);
    definition.decks.forEach((deck) => table.registerDeck('me', deck));
    table.startGame('me');
    return table;
  }

  it('only lets a card go onto one rank higher', () => {
    const table = spiderTable();
    const deal = (zoneIds: string[]) =>
      table.deal('me', {
        deckId: 'stock',
        to: { kind: 'zones', zoneIds, faceUp: true },
        mode: { kind: 'count', count: 1 },
      });
    deal(['pile-1', 'pile-2', 'pile-3']);
    const cards = table.viewFor('me').board!.cards;
    const [a, b, c] = [cards['pile-1']![0]!, cards['pile-2']![0]!, cards['pile-3']![0]!];
    const rank = (card: typeof a) => card.face!.attributes.rank as number;

    const [lower, higher] = rank(a) < rank(b) ? [a, b] : [b, a];
    const expected =
      rank(lower) === rank(higher) - 1
        ? { ok: true }
        : { ok: false, error: 'RULE_BROKEN', detail: 'Build down in suit' };
    const target = Object.entries(cards).find(([, pile]) => pile[0]?.id === higher.id)![0];
    expect(table.moveCard('me', lower.id, target)).toEqual(expected);
    expect(table.moveCard('me', c.id, 'pile-9')).toEqual({ ok: true });
  });
});

describe('Big Two preset', () => {
  const PLAYERS = ['p1', 'p2', 'p3', 'p4'];

  function bigTwoTable() {
    const definition = GameDefinitionSchema.parse(bigTwo);
    const table = new Table(firstIndexRandom);
    PLAYERS.forEach((id) => table.addPlayer(id, id));
    table.configureBoard('p1', definition.board);
    definition.decks.forEach((deck) => table.registerDeck('p1', deck));
    table.startGame('p1');
    table.deal('p1', { deckId: 'cards', to: { kind: 'players', playerIds: PLAYERS }, mode: { kind: 'untilEmpty' } });
    table.startTurns('p1');
    return table;
  }

  const handOf = (table: Table, player: string) => table.viewFor(player).hand;
  const attr = (card: { face: { attributes: Record<string, unknown> } | null }, name: string) =>
    card.face?.attributes[name];

  it('plays a round: 3♦ opens, singles must beat it, everyone passes, the leader starts fresh', () => {
    const table = bigTwoTable();
    const first = table.viewFor('p1').turns!.current!;
    const threeOfDiamonds = handOf(table, first).find((c) => attr(c, 'rank') === 3 && attr(c, 'suit') === 'diamonds')!;
    const otherCard = handOf(table, first).find((c) => c.id !== threeOfDiamonds.id)!;
    expect(table.playCards(first, [otherCard.id], 'table')).toMatchObject({ detail: 'Lead a combination' });
    expect(table.playCards(first, [threeOfDiamonds.id], 'table')).toEqual({ ok: true });

    const second = table.viewFor('p1').turns!.current!;
    const hand = handOf(table, second);
    const pair = hand
      .map((card) => hand.filter((other) => attr(other, 'order') === attr(card, 'order')))
      .find((cards) => cards.length >= 2);
    if (pair) {
      expect(table.playCards(second, [pair[0]!.id, pair[1]!.id], 'table')).toMatchObject({
        detail: 'Beat the last play',
      });
    }
    expect(table.playCards(second, [handOf(table, second)[0]!.id], 'table')).toEqual({ ok: true });
    expect(table.viewFor('p1').board?.cards.table).toHaveLength(1);
    expect(table.viewFor('p1').board?.cards.discard).toHaveLength(1);

    for (let i = 0; i < 3; i++) expect(table.pass(table.viewFor('p1').turns!.current!)).toEqual({ ok: true });
    const view = table.viewFor('p1');
    expect(view.turns).toMatchObject({ current: second, lastPlayer: null });
    expect(view.board?.cards.table).toHaveLength(0);
    expect(table.pass(second)).toEqual({ ok: false, error: 'LEADER_MUST_PLAY' });
  });
});
