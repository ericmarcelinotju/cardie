import type { Card, CardId } from '../card/card';

export class Hand {
  private readonly cards: Card[] = [];

  get size(): number {
    return this.cards.length;
  }

  list(): readonly Card[] {
    return this.cards;
  }

  add(card: Card): void {
    this.cards.push(card);
  }

  has(cardId: CardId): boolean {
    return this.cards.some((card) => card.id === cardId);
  }

  /** Removes and returns the card, or undefined if it is not in this hand. */
  take(cardId: CardId): Card | undefined {
    const index = this.cards.findIndex((card) => card.id === cardId);
    return index === -1 ? undefined : this.cards.splice(index, 1)[0];
  }
}
