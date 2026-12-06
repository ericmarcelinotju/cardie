import { describe, expect, it } from 'vitest';
import type { Card } from '../card/card';
import { beats, classify, CombinationSchema, type CombinationInput } from './combination';

let nextId = 0;
const card = (order: number, suit: string): Card => ({
  id: `c${nextId++}`,
  back: 'B',
  face: {
    title: `${order}${suit}`,
    text: '',
    tags: [],
    attributes: { order, suit, power: order * 4 + 'dchs'.indexOf(suit) },
  },
});

const COMBINATIONS = (
  [
    { name: 'single', size: 1, key: { attribute: 'power' } },
    { name: 'pair', size: 2, groups: { attribute: 'order', counts: [2] }, key: { attribute: 'power' } },
    { name: 'straight', size: 5, run: 'order', tier: 1, key: { attribute: 'power' } },
    { name: 'flush', size: 5, sameAttribute: 'suit', tier: 2, key: { attribute: 'power' } },
    {
      name: 'full house',
      size: 5,
      groups: { attribute: 'order', counts: [3, 2] },
      tier: 3,
      key: { attribute: 'power', from: 'largestGroup' },
    },
    { name: 'straight flush', size: 5, run: 'order', sameAttribute: 'suit', tier: 5, key: { attribute: 'power' } },
  ] satisfies CombinationInput[]
).map((input) => CombinationSchema.parse(input));

const named = (cards: Card[]) => classify(COMBINATIONS, cards)?.combination.name ?? null;

describe('combinations', () => {
  it('recognises groups by size, shared values, runs and suits', () => {
    expect(named([card(4, 'd')])).toBe('single');
    expect(named([card(4, 'd'), card(4, 's')])).toBe('pair');
    expect(named([card(4, 'd'), card(5, 's')])).toBeNull();
    expect(named([card(1, 'd'), card(2, 's'), card(3, 'h'), card(4, 'c'), card(5, 'd')])).toBe('straight');
    expect(named([card(1, 'h'), card(3, 'h'), card(5, 'h'), card(7, 'h'), card(9, 'h')])).toBe('flush');
    expect(named([card(2, 'h'), card(2, 'd'), card(2, 's'), card(9, 'h'), card(9, 'c')])).toBe('full house');
  });

  it('picks the highest tier when several match', () => {
    expect(named([card(1, 'h'), card(2, 'h'), card(3, 'h'), card(4, 'h'), card(5, 'h')])).toBe('straight flush');
  });

  it('compares by tier, then by key, and only within the same size', () => {
    const classified = (cards: Card[]) => classify(COMBINATIONS, cards)!;
    const lowPair = classified([card(4, 'd'), card(4, 'c')]);
    const highPair = classified([card(4, 'h'), card(4, 's')]);
    const straight = classified([card(1, 'd'), card(2, 's'), card(3, 'h'), card(4, 'c'), card(5, 's')]);
    const fullHouse = classified([card(2, 'h'), card(2, 'd'), card(2, 's'), card(9, 'h'), card(9, 'c')]);
    const biggerHouse = classified([card(3, 'h'), card(3, 'd'), card(3, 's'), card(1, 'h'), card(1, 'c')]);

    expect(beats(highPair, lowPair)).toBe(true);
    expect(beats(lowPair, highPair)).toBe(false);
    expect(beats(fullHouse, straight)).toBe(true);
    expect(beats(biggerHouse, fullHouse)).toBe(true);
    expect(beats(highPair, classified([card(1, 'd')]))).toBe(false);
  });
});
