import type { GameDefinitionInput, ZoneInput } from '@tabletop/engine';
import { playingCardDeck, SUITS } from './playing-cards';

const PILES = 10;
const SPADES = SUITS.filter((suit) => suit.name === 'spades');

const pile = (index: number): ZoneInput => ({
  id: `pile-${index + 1}`,
  name: `Pile ${index + 1}`,
  col: index,
  row: 0,
  capacity: null,
  faceUp: true,
  placeableBy: 'anyone',
  display: 'cascade',
});

/** One-suit Spider Solitaire, with its rules written as triggers instead of code. */
export const spiderSolitaire: GameDefinitionInput = {
  name: 'Spider Solitaire (one suit)',
  description:
    'Apply the board, register the deck and start. Then deal from the stock onto zones: 4 face down to all piles, ' +
    '1 face down to piles 1–4, then 1 face up to all piles. Each later deal: 1 face up to all piles. ' +
    'Clear 8 King-to-Ace runs to win.',
  board: {
    zones: [
      ...Array.from({ length: PILES }, (_, index) => pile(index)),
      {
        id: 'done',
        name: 'Completed runs',
        col: PILES,
        row: 0,
        capacity: null,
        faceUp: true,
        placeableBy: 'host',
        display: 'stack',
      },
    ],
    triggers: [
      {
        name: 'Build down in suit',
        on: 'onCard',
        zones: Array.from({ length: PILES }, (_, index) => `pile-${index + 1}`),
        require: [
          { check: 'compareWithCovered', attribute: 'rank', relation: 'oneLower' },
          { check: 'movedAsRun', attribute: 'rank', step: -1, sameAttribute: 'suit' },
        ],
        then: [
          { effect: 'revealSourceTop' },
          { effect: 'collectRun', attribute: 'rank', step: -1, sameAttribute: 'suit', length: 13, toZone: 'done' },
        ],
      },
      {
        name: 'Any run fills an empty pile',
        on: 'onTable',
        zones: Array.from({ length: PILES }, (_, index) => `pile-${index + 1}`),
        require: [{ check: 'movedAsRun', attribute: 'rank', step: -1, sameAttribute: 'suit' }],
        then: [{ effect: 'revealSourceTop' }],
      },
    ],
  },
  decks: [playingCardDeck('stock', 'Stock', SPADES, 8)],
};
