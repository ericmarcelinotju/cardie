import type { Card, CardSide } from '../card/card';
import type { CardSize } from '../card/card-size';
import { shuffleInPlace, type RandomSource } from '../shared/random';
import type { DeckDefinition } from './deck-definition';

type DeckRules = Pick<DeckDefinition, 'drawableBy' | 'refillFrom'>;

export type DeckId = string;

/** A face-down pile. The last card in `cards` is the top. */
export class Deck {
  private constructor(
    readonly id: DeckId,
    readonly name: string,
    readonly cardSize: CardSize,
    readonly rules: DeckRules,
    private readonly cards: Card[],
  ) {}

  /** Card ids are a random permutation so an id never reveals which card it is. */
  static fromDefinition(definition: DeckDefinition, random: RandomSource): Deck {
    const faces = definition.cards.flatMap((entry) => Array.from({ length: entry.copies }, () => entry));
    const idNumbers = faces.map((_, index) => index + 1);
    shuffleInPlace(idNumbers, random);
    const cards = faces.map((entry, index) => ({
      id: `${definition.id}:${idNumbers[index]}`,
      back: entry.back,
      face: entry.face,
      size: definition.size,
    }));
    const { drawableBy, refillFrom } = definition;
    return new Deck(definition.id, definition.name, definition.size, { drawableBy, refillFrom }, cards);
  }

  get size(): number {
    return this.cards.length;
  }

  get topBack(): CardSide | null {
    return this.cards.at(-1)?.back ?? null;
  }

  shuffle(random: RandomSource): void {
    shuffleInPlace(this.cards, random);
  }

  /** Puts cards back under the deck and shuffles, e.g. a discard pile when the deck runs out. */
  refill(cards: Card[], random: RandomSource): void {
    this.cards.unshift(...cards);
    this.shuffle(random);
  }

  draw(): Card | undefined {
    return this.cards.pop();
  }
}
