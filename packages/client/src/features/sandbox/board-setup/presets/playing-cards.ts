import type { DeckDefinitionInput } from '@tabletop/engine';

export const SUITS = [
  { name: 'spades', symbol: '♠', color: 'black' },
  { name: 'hearts', symbol: '♥', color: 'red' },
  { name: 'diamonds', symbol: '♦', color: 'red' },
  { name: 'clubs', symbol: '♣', color: 'black' },
] as const;
export type SuitInfo = (typeof SUITS)[number];

const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** One card per rank of each suit, `copies` times, with rank/suit/color attributes for triggers. */
export function playingCardDeck(id: string, name: string, suits: readonly SuitInfo[], copies = 1): DeckDefinitionInput {
  return {
    id,
    name,
    cards: suits.flatMap((suit) =>
      RANK_LABELS.map((label, index) => ({
        back: 'Playing card',
        face: {
          title: `${label}${suit.symbol}`,
          tags: [suit.name, suit.color],
          attributes: { rank: index + 1, suit: suit.name, color: suit.color },
        },
        copies,
      })),
    ),
  };
}
