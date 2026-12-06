import { describe, expect, it } from 'vitest';
import type { PlayingCard, Rank, Suit } from '../playing-cards/playing-card';
import { beats, classify } from './combination';

const SUIT: Record<string, Suit> = { D: 'diamonds', C: 'clubs', H: 'hearts', S: 'spades' };
const RANK: Record<string, Rank> = { A: 1, J: 11, Q: 12, K: 13 };
/** "10H 3D" → cards */
const cards = (spec: string): PlayingCard[] =>
  spec.split(' ').map((code, i) => ({
    id: `t${i}`,
    rank: (RANK[code.slice(0, -1)] ?? Number(code.slice(0, -1))) as Rank,
    suit: SUIT[code.slice(-1)] as Suit,
  }));
const combo = (spec: string) => classify(cards(spec));

describe('classify', () => {
  it.each([
    ['3D', 'single'],
    ['7H 7S', 'pair'],
    ['QD QC QS', 'triple'],
    ['3D 4C 5H 6S 7D', 'straight'],
    ['10D JC QH KS AD', 'straight'],
    ['AD 2C 3H 4S 5D', 'straight'],
    ['2H 5H 9H JH KH', 'flush'],
    ['4D 4C 4H 9S 9D', 'fullHouse'],
    ['8D 8C 8H 8S 3D', 'fourOfAKind'],
    ['5S 6S 7S 8S 9S', 'straightFlush'],
  ])('%s is a %s', (spec, kind) => {
    expect(combo(spec)?.kind).toBe(kind);
  });

  it.each(['3D 4D', '3D 3C 4H', '3D 3C 3H 3S', 'JD QC KH AS 2D', '3D 5C 7H 9S JD'])(
    '%s is not a combination',
    (spec) => {
      expect(combo(spec)).toBeNull();
    },
  );
});

describe('beats', () => {
  const beatsSpec = (next: string, current: string) => beats(combo(next)!, combo(current)!);

  it('ranks 2 highest and 3 lowest', () => {
    expect(beatsSpec('2D', 'AS')).toBe(true);
    expect(beatsSpec('3S', '4D')).toBe(false);
  });

  it('breaks rank ties by suit: diamonds < clubs < hearts < spades', () => {
    expect(beatsSpec('9S', '9H')).toBe(true);
    expect(beatsSpec('9C', '9H')).toBe(false);
    expect(beatsSpec('KC KS', 'KD KH')).toBe(true);
  });

  it('requires the same number of cards', () => {
    expect(beatsSpec('2S 2H', '3D')).toBe(false);
  });

  it('orders five-card hands by category, then strength', () => {
    expect(beatsSpec('2H 5H 9H JH KH', 'AD 2C 3H 4S 5D')).toBe(true);
    expect(beatsSpec('4D 4C 4H 9S 9D', '2H 5H 9H JH KH')).toBe(true);
    expect(beatsSpec('5D 5C 5H 3S 3D', '4D 4C 4H 9S 9D')).toBe(true);
    expect(beatsSpec('5S 6S 7S 8S 9S', '8D 8C 8H 8S 3D')).toBe(true);
    expect(beatsSpec('3D 4C 5H 6S 7D', '3C 4D 5D 6D 7S')).toBe(false);
  });
});
