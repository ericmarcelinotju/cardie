import { describe, expect, it } from 'vitest';
import { numberedDeck } from '../table/table.fixtures';
import { Deck } from './deck';
import { DeckDefinitionSchema } from './deck-definition';

describe('Deck', () => {
  it('creates one card per copy, each with a unique id', () => {
    const deck = Deck.fromDefinition(
      DeckDefinitionSchema.parse({ id: 'd', name: 'D', cards: [{ back: 'B', face: { title: 'Imp' }, copies: 3 }] }),
    );
    const ids = [deck.draw(), deck.draw(), deck.draw()].map((card) => card?.id);
    expect(new Set(ids).size).toBe(3);
    expect(deck.size).toBe(0);
  });

  it('draws from the top', () => {
    const deck = Deck.fromDefinition(numberedDeck('d', 3));
    expect(deck.draw()?.face.title).toBe('d 3');
  });

  it('reorders cards when shuffled', () => {
    const deck = Deck.fromDefinition(numberedDeck('d', 3));
    deck.shuffle({ int: () => 0 });
    expect(deck.draw()?.face.title).toBe('d 1');
  });

  it('rejects definitions over the deck size limit', () => {
    const result = DeckDefinitionSchema.safeParse({
      id: 'd',
      name: 'D',
      cards: Array.from({ length: 10 }, () => ({ back: 'B', face: { title: 'X' }, copies: 60 })),
    });
    expect(result.success).toBe(false);
  });
});
