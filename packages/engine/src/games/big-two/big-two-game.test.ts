import { describe, expect, it } from 'vitest';
import type { PlayingCard, Rank, Suit } from '../playing-cards/playing-card';
import { pass, playCards, removeSeat, setupBigTwo, type BigTwoState } from './big-two-game';
import { bigTwo } from './big-two-module';

const SEATS = [
  { id: 'ann', nickname: 'Ann' },
  { id: 'ben', nickname: 'Ben' },
  { id: 'cat', nickname: 'Cat' },
];
const card = (id: string, rank: number, suit: Suit): PlayingCard => ({ id, rank: rank as Rank, suit });

/** A small hand-built game so each rule can be tested directly. */
function game(): BigTwoState {
  return {
    seats: SEATS,
    hands: new Map([
      ['ann', [card('a3d', 3, 'diamonds'), card('a9h', 9, 'hearts'), card('a9s', 9, 'spades')]],
      ['ben', [card('b5c', 5, 'clubs'), card('b2s', 2, 'spades')]],
      ['cat', [card('c7d', 7, 'diamonds'), card('ckd', 13, 'diamonds'), card('ckh', 13, 'hearts')]],
    ]),
    turn: 0,
    lastPlay: null,
    openingCardId: 'a3d',
    winner: null,
  };
}

describe('Big Two setup', () => {
  it('deals 13 cards each and starts with the holder of the lowest card', () => {
    const state = setupBigTwo(SEATS.concat({ id: 'dan', nickname: 'Dan' }), { int: (max) => (max * 7) % max });
    expect([...state.hands.values()].map((hand) => hand.length)).toEqual([13, 13, 13, 13]);
    const starter = state.hands.get(state.seats[state.turn]!.id)!;
    expect(starter.some((c) => c.id === state.openingCardId && c.rank === 3 && c.suit === 'diamonds')).toBe(true);
  });
});

describe('Big Two turns', () => {
  it('requires the opening card in the first play', () => {
    expect(playCards(game(), 'ann', ['a9h'])).toEqual({ ok: false, error: 'MUST_PLAY_OPENING_CARD' });
    expect(playCards(game(), 'ann', ['a3d'])).toEqual({ ok: true });
  });

  it('only lets the current player act', () => {
    expect(playCards(game(), 'ben', ['b5c'])).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
  });

  it('rejects cards you do not hold and invalid combinations', () => {
    const state = game();
    expect(playCards(state, 'ann', ['b5c'])).toEqual({ ok: false, error: 'CARDS_NOT_IN_HAND' });
    expect(playCards(state, 'ann', ['a3d', 'a9h'])).toEqual({ ok: false, error: 'INVALID_COMBINATION' });
  });

  it('requires each play to beat the last one', () => {
    const state = game();
    playCards(state, 'ann', ['a3d']);
    playCards(state, 'ben', ['b5c']);
    expect(playCards(state, 'cat', ['ckd', 'ckh'])).toEqual({ ok: false, error: 'DOES_NOT_BEAT' });
    expect(playCards(state, 'cat', ['c7d'])).toEqual({ ok: true });
  });

  it('cannot pass when leading', () => {
    expect(pass(game(), 'ann')).toEqual({ ok: false, error: 'CANNOT_PASS_WHEN_LEADING' });
  });

  it('gives the lead back when everyone else passes', () => {
    const state = game();
    playCards(state, 'ann', ['a3d']);
    pass(state, 'ben');
    pass(state, 'cat');
    expect(state.turn).toBe(0);
    expect(state.lastPlay).toBeNull();
    expect(playCards(state, 'ann', ['a9h', 'a9s'])).toEqual({ ok: true });
  });

  it('ends the game when a player empties their hand', () => {
    const state = game();
    playCards(state, 'ann', ['a3d']);
    playCards(state, 'ben', ['b5c']);
    pass(state, 'cat');
    pass(state, 'ann');
    playCards(state, 'ben', ['b2s']);
    expect(bigTwo.outcome(state)).toEqual({ winners: ['ben'] });
    expect(playCards(state, 'cat', ['c7d'])).toEqual({ ok: false, error: 'GAME_OVER' });
  });

  it('continues when a player leaves', () => {
    const state = game();
    playCards(state, 'ann', ['a3d']);
    removeSeat(state, 'ben');
    expect(state.seats[state.turn]?.id).toBe('cat');
    removeSeat(state, 'ann');
    expect(bigTwo.outcome(state)).toEqual({ winners: ['cat'] });
  });
});

describe('Big Two view', () => {
  it('shows your hand but only card counts for others', () => {
    const view = bigTwo.viewFor(game(), 'ben');
    expect(view.hand.map((c) => c.face?.title)).toEqual(['5♣', '2♠']);
    expect(view.handCounts).toEqual({ ann: 3, ben: 2, cat: 3 });
    expect(JSON.stringify(view)).not.toContain('a9h');
    expect(view.openingCard).toBeNull();
  });
});
