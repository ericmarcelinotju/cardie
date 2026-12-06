import type { PlayingCard, Rank, Suit } from '../playing-cards/playing-card';

/** 3 is lowest, then 4 … K, A, and 2 is highest. */
export function rankValue(rank: Rank): number {
  return (rank + 10) % 13;
}

const SUIT_VALUE: Record<Suit, number> = { diamonds: 0, clubs: 1, hearts: 2, spades: 3 };

/** Unique strength of a single card: rank first, then suit. */
export function cardPower(card: PlayingCard): number {
  return rankValue(card.rank) * 4 + SUIT_VALUE[card.suit];
}

export const byPower = (a: PlayingCard, b: PlayingCard): number => cardPower(a) - cardPower(b);

export function lowestCard(cards: PlayingCard[]): PlayingCard | undefined {
  return [...cards].sort(byPower)[0];
}
