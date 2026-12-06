import { describe, expect, it } from 'vitest';
import type { PlayingCard, Rank } from '../playing-cards/playing-card';
import { dealRow, moveRun, setupSpider, type SpiderState } from './spider-game';
import { spider } from './spider-module';

const firstIndexRandom = { int: () => 0 };
let nextId = 0;
const spade = (rank: number): PlayingCard => ({ id: `s${nextId++}`, rank: rank as Rank, suit: 'spades' });
const heart = (rank: number): PlayingCard => ({ id: `h${nextId++}`, rank: rank as Rank, suit: 'hearts' });
const pile = (cards: PlayingCard[], faceUpFrom = 0) => ({ cards, faceUpFrom });
const emptyPiles = (count: number) => Array.from({ length: count }, () => pile([spade(13)]));

function game(tableau: SpiderState['tableau'], stock: PlayingCard[] = []): SpiderState {
  return { player: 'me', tableau: [...tableau, ...emptyPiles(10 - tableau.length)], stock, completedRuns: 0, moves: 0 };
}

describe('Spider setup', () => {
  it('deals 54 cards to 10 piles with only the top card face up, and keeps 50 in stock', () => {
    const state = setupSpider('me', firstIndexRandom);
    expect(state.tableau.map((p) => p.cards.length)).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
    expect(state.tableau.every((p) => p.faceUpFrom === p.cards.length - 1)).toBe(true);
    expect(state.stock).toHaveLength(50);
  });
});

describe('Spider moves', () => {
  it('moves a card onto one rank higher and flips the card underneath', () => {
    const hidden = spade(2);
    const five = spade(5);
    const state = game([pile([hidden, five], 1), pile([spade(6)])]);
    expect(moveRun(state, 'me', five.id, 1)).toEqual({ ok: true });
    expect(state.tableau[1]?.cards.at(-1)).toBe(five);
    expect(state.tableau[0]?.faceUpFrom).toBe(0);
  });

  it('moves an ordered same-suit run together', () => {
    const seven = spade(7);
    const state = game([pile([seven, spade(6), spade(5)]), pile([spade(8)])]);
    expect(moveRun(state, 'me', seven.id, 1)).toEqual({ ok: true });
    expect(state.tableau[1]?.cards).toHaveLength(4);
  });

  it('refuses face-down cards, broken runs and wrong ranks', () => {
    const down = spade(9);
    const broken = spade(7);
    const state = game([pile([down, spade(8)], 1), pile([broken, heart(6)]), pile([spade(3)])]);
    expect(moveRun(state, 'me', down.id, 2)).toEqual({ ok: false, error: 'CARD_NOT_MOVABLE' });
    expect(moveRun(state, 'me', broken.id, 0)).toEqual({ ok: false, error: 'CARD_NOT_MOVABLE' });
    expect(moveRun(state, 'me', state.tableau[0]!.cards[1]!.id, 2)).toEqual({ ok: false, error: 'ILLEGAL_MOVE' });
  });

  it('allows any card onto an empty pile', () => {
    const four = spade(4);
    const state = game([pile([four]), pile([])]);
    expect(moveRun(state, 'me', four.id, 1)).toEqual({ ok: true });
  });

  it('clears a completed King-to-Ace run and wins after eight', () => {
    const run = Array.from({ length: 12 }, (_, i) => spade(13 - i));
    const ace = spade(1);
    const state = game([pile(run), pile([ace])]);
    state.completedRuns = 7;
    expect(moveRun(state, 'me', ace.id, 0)).toEqual({ ok: true });
    expect(state.tableau[0]?.cards).toHaveLength(0);
    expect(spider.outcome(state)).toEqual({ winners: ['me'] });
  });
});

describe('Spider dealing', () => {
  it('deals one card onto every pile', () => {
    const stock = Array.from({ length: 10 }, () => spade(1));
    const state = game([], stock);
    expect(dealRow(state, 'me')).toEqual({ ok: true });
    expect(state.tableau.every((p) => p.cards.length === 2)).toBe(true);
    expect(dealRow(state, 'me')).toEqual({ ok: false, error: 'STOCK_EMPTY' });
  });

  it('cannot deal while a pile is empty', () => {
    const state = game([pile([])], [spade(1)]);
    expect(dealRow(state, 'me')).toEqual({ ok: false, error: 'EMPTY_PILE_BLOCKS_DEAL' });
  });
});

describe('Spider view', () => {
  it('hides face-down cards', () => {
    const state = setupSpider('me', firstIndexRandom);
    const view = spider.viewFor(state, 'me');
    expect(view.tableau[0]?.cards[0]?.face).toBeNull();
    expect(view.tableau[0]?.cards.at(-1)?.face).not.toBeNull();
    expect(view.dealsLeft).toBe(5);
  });
});
