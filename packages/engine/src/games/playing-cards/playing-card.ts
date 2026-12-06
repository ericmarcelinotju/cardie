import type { CardView } from '../../card/card';
import { shuffleInPlace, type RandomSource } from '../../shared/random';

export const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
export type Suit = (typeof SUITS)[number];

/** 1 = Ace … 11 = Jack, 12 = Queen, 13 = King */
export type Rank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
const RANKS: Rank[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export interface PlayingCard {
  /** Opaque: never derived from rank or suit, so hidden cards stay hidden. */
  id: string;
  rank: Rank;
  suit: Suit;
}

const SUIT_SYMBOL: Record<Suit, string> = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠' };
const RANK_LABEL: Record<Rank, string> = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
};
export const PLAYING_CARD_BACK = 'Playing card';

export const isRed = (card: PlayingCard): boolean => card.suit === 'hearts' || card.suit === 'diamonds';
const colorOf = (card: PlayingCard): string => (isRed(card) ? 'red' : 'black');
export const cardLabel = (card: PlayingCard): string => `${RANK_LABEL[card.rank]}${SUIT_SYMBOL[card.suit]}`;

/** A shuffled 52-card deck; the last card is the top. */
export function shuffledDeck(random: RandomSource): PlayingCard[] {
  return shuffleWithOpaqueIds(
    SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit }))),
    random,
  );
}

/** Full rank runs (A–K) of the given suits, e.g. 8 × spades for one-suit Spider. */
export function suitRuns(suits: Suit[]): Omit<PlayingCard, 'id'>[] {
  return suits.flatMap((suit) => RANKS.map((rank) => ({ rank, suit })));
}

export function shuffleWithOpaqueIds(faces: Omit<PlayingCard, 'id'>[], random: RandomSource): PlayingCard[] {
  const idNumbers = faces.map((_, index) => index + 1);
  shuffleInPlace(idNumbers, random);
  const cards = faces.map((face, index) => ({ ...face, id: `c${idNumbers[index]}` }));
  shuffleInPlace(cards, random);
  return cards;
}

export function showPlayingCard(card: PlayingCard): CardView {
  return {
    id: card.id,
    back: PLAYING_CARD_BACK,
    face: {
      title: cardLabel(card),
      text: '',
      tags: [card.suit, colorOf(card)],
      attributes: { rank: card.rank, suit: card.suit, color: colorOf(card) },
    },
  };
}

export const hidePlayingCard = (card: PlayingCard): CardView => ({ id: card.id, back: PLAYING_CARD_BACK, face: null });
