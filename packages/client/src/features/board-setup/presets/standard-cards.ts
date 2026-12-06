import type { GameDefinitionInput } from '@tabletop/engine';

const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export const standardCards: GameDefinitionInput = {
  name: 'Standard 52 cards',
  board: {
    zones: [
      { id: 'discard', name: 'Discard', col: 1, row: 0, capacity: null, faceUp: true, placeableBy: 'anyone' },
      { id: 'center', name: 'Center', col: 2, row: 0, capacity: null, faceUp: true, placeableBy: 'anyone' },
      { id: 'face-down', name: 'Face-down pile', col: 3, row: 0, capacity: null, faceUp: false, placeableBy: 'anyone' },
    ],
  },
  decks: [
    {
      id: 'standard',
      name: 'Standard deck',
      cards: SUITS.flatMap((suit) =>
        RANKS.map((rank) => ({ back: 'Playing card', face: { title: `${rank}${suit}` } })),
      ),
    },
  ],
};

export const blankTable: GameDefinitionInput = {
  name: 'Blank table',
  board: {
    zones: [{ id: 'center', name: 'Center', col: 0, row: 0, capacity: null, faceUp: true, placeableBy: 'anyone' }],
  },
  decks: [],
};
