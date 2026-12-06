import { GameDefinitionSchema, Table } from '@tabletop/engine';
import { describe, expect, it } from 'vitest';
import { PRESETS } from '.';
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
