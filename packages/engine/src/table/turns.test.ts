import { describe, expect, it } from 'vitest';
import { BoardLayoutSchema, type BoardLayoutInput } from '../board/board-layout';
import { DeckDefinitionSchema } from '../deck/deck-definition';
import { Table } from './table';
import { firstIndexRandom, zone } from './table.fixtures';

const [A, B, C] = ['a', 'b', 'c'];

/** Cards numbered 1..n, dealt round-robin: with 3 players a gets 1,4,7…, b gets 2,5,8…, c gets 3,6,9… */
function turnTable(board: Partial<BoardLayoutInput>, cards = 9) {
  const table = new Table(firstIndexRandom);
  [A, B, C].forEach((id) => table.addPlayer(id, id.toUpperCase()));
  table.registerDeck(
    A,
    DeckDefinitionSchema.parse({
      id: 'main',
      name: 'Main',
      cards: Array.from({ length: cards }, (_, i) => ({
        back: 'B',
        face: { title: `${cards - i}`, attributes: { value: cards - i } },
      })),
    }),
  );
  table.configureBoard(
    A,
    BoardLayoutSchema.parse({
      zones: [zone({ id: 'center', col: 0 }), zone({ id: 'discard', col: 1 })],
      ...board,
    }),
  );
  table.startGame(A);
  table.deal(A, { deckId: 'main', to: { kind: 'players', playerIds: [A, B, C] }, mode: { kind: 'untilEmpty' } });
  return table;
}

const cardWorth = (table: Table, player: string, value: number) =>
  table.viewFor(player).hand.find((card) => card.face?.attributes.value === value)!.id;
const current = (table: Table) => table.viewFor(A).turns?.current;

describe('turns', () => {
  it('needs a turn setup on the board', () => {
    const table = turnTable({});
    expect(table.startTurns(A)).toEqual({ ok: false, error: 'TURNS_NOT_CONFIGURED' });
  });

  it('starts with the holder of a given card and enforces seat order', () => {
    const table = turnTable({ turns: { firstPlayer: { rule: 'holding', attributes: { value: 2 } } } });
    expect(table.startTurns(A)).toEqual({ ok: true });
    expect(current(table)).toBe(B);
    expect(table.playCards(A, [cardWorth(table, A, 1)], 'center')).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
    expect(table.playCards(B, [cardWorth(table, B, 2)], 'center')).toEqual({ ok: true });
    expect(current(table)).toBe(C);
  });

  it('does not let the leader pass, and clears the round when everyone else passes', () => {
    const table = turnTable({
      turns: { whenAllPass: { clearZones: ['center'], toZone: 'discard' } },
    });
    table.startTurns(A);
    expect(table.pass(A)).toEqual({ ok: false, error: 'LEADER_MUST_PLAY' });
    table.playCards(A, [cardWorth(table, A, 1)], 'center');
    expect(table.pass(B)).toEqual({ ok: true });
    expect(table.viewFor(A).board?.cards.center).toHaveLength(1);
    expect(table.pass(C)).toEqual({ ok: true });

    const view = table.viewFor(A);
    expect(view.board?.cards.center).toHaveLength(0);
    expect(view.board?.cards.discard).toHaveLength(1);
    expect(view.turns).toMatchObject({ current: A, lastPlayer: null });
  });

  it('ends the game when a player empties their hand', () => {
    const table = turnTable({ turns: { winWhenHandEmpty: true } }, 3);
    table.startTurns(A);
    table.playCards(A, [cardWorth(table, A, 1)], 'center');
    expect(table.viewFor(B).winner).toBe(A);
    expect(table.playCards(B, [cardWorth(table, B, 2)], 'center')).toEqual({ ok: false, error: 'GAME_OVER' });
  });

  it('skips a player who leaves', () => {
    const table = turnTable({ turns: {} });
    table.startTurns(A);
    table.removePlayer(B);
    table.playCards(A, [cardWorth(table, A, 1)], 'center');
    expect(current(table)).toBe(C);
  });
});

describe('lowest card starts', () => {
  it('gives the first turn to the holder of the lowest card, who must open with it', () => {
    const table = turnTable({
      turns: { firstPlayer: { rule: 'lowest', attribute: 'value' } },
      triggers: [
        {
          name: 'Open with your lowest',
          on: 'onTable',
          zones: ['center'],
          require: [{ check: 'firstInZoneIncludesLowest', attribute: 'value' }],
        },
      ],
    });
    table.startTurns(A);
    expect(current(table)).toBe(A);
    expect(table.playCards(A, [cardWorth(table, A, 4)], 'center')).toMatchObject({ detail: 'Open with your lowest' });
    expect(table.playCards(A, [cardWorth(table, A, 1)], 'center')).toEqual({ ok: true });
  });
});
