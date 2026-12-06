import { describe, expect, it } from 'vitest';
import { cardLabel, shuffledDeck } from './playing-card';

const seededRandom = (seed: number) => ({
  int: (max: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31;
    return seed % max;
  },
});

describe('playing cards', () => {
  it('builds 52 distinct cards with unique ids', () => {
    const deck = shuffledDeck(seededRandom(1));
    expect(new Set(deck.map(cardLabel)).size).toBe(52);
    expect(new Set(deck.map((card) => card.id)).size).toBe(52);
  });

  it('uses ids that are not tied to the card', () => {
    const labelOfC1 = (seed: number) => cardLabel(shuffledDeck(seededRandom(seed)).find((c) => c.id === 'c1')!);
    expect(new Set([1, 2, 3, 4, 5].map(labelOfC1)).size).toBeGreaterThan(1);
  });
});
