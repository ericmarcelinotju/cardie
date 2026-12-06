import type { Card } from '../card/card';
import { shuffleInPlace, type RandomSource } from '../shared/random';
import type { DeckDefinition } from './deck-definition';

export type DeckId = string;

/** A face-down pile. The last card in `cards` is the top. */
export class Deck {
  private constructor(
    readonly id: DeckId,
    readonly name: string,
    private readonly cards: Card[],
  ) {}

  static fromDefinition(definition: DeckDefinition): Deck {
    const cards: Card[] = [];
    for (const entry of definition.cards) {
      for (let copy = 0; copy < entry.copies; copy++) {
        cards.push({ id: `${definition.id}:${cards.length + 1}`, back: entry.back, face: entry.face });
      }
    }
    return new Deck(definition.id, definition.name, cards);
  }

  get size(): number {
    return this.cards.length;
  }

  get topBack(): string | null {
    return this.cards.at(-1)?.back ?? null;
  }

  shuffle(random: RandomSource): void {
    shuffleInPlace(this.cards, random);
  }

  draw(): Card | undefined {
    return this.cards.pop();
  }
}
