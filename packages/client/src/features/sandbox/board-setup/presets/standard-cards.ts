import type { GameDefinitionInput } from '@tabletop/engine';
import { playingCardDeck, SUITS } from './playing-cards';

export const standardCards: GameDefinitionInput = {
  name: 'Standard 52 cards',
  board: {
    zones: [
      { id: 'discard', name: 'Discard', col: 1, row: 0, capacity: null, faceUp: true, placeableBy: 'anyone' },
      { id: 'center', name: 'Center', col: 2, row: 0, capacity: null, faceUp: true, placeableBy: 'anyone' },
      { id: 'face-down', name: 'Face-down pile', col: 3, row: 0, capacity: null, faceUp: false, placeableBy: 'anyone' },
    ],
  },
  decks: [playingCardDeck('standard', 'Standard deck', SUITS)],
};

export const blankTable: GameDefinitionInput = {
  name: 'Blank table',
  board: {
    zones: [{ id: 'center', name: 'Center', col: 0, row: 0, capacity: null, faceUp: true, placeableBy: 'anyone' }],
  },
  decks: [],
};
