import type { GameDefinitionInput } from '@tabletop/engine';
import { playingCardDeck, SUITS, type SuitInfo } from './playing-cards';

/** Aces are high; every heart costs a point and the Queen of spades costs 13. */
const heartsAttributes = (rank: number, suit: SuitInfo) => ({
  order: rank === 1 ? 14 : rank,
  points: suit.name === 'hearts' ? 1 : suit.name === 'spades' && rank === 12 ? 13 : 0,
});

/** Hearts for 4 players, written as data: a trick zone, follow suit, penalty points. */
export const hearts: GameDefinitionInput = {
  name: 'Hearts',
  description:
    'For 4 players. Apply the board, register the deck and start. Shuffle and deal 13 to each player. ' +
    'Pass three cards: select them in your hand and use Give (left, right, across, then no pass, by hand). ' +
    'Then Start turns: whoever holds the 2♣ leads it. Play one card to the Trick on your turn; follow the led ' +
    'suit if you can. The highest card of the led suit takes the trick and leads next. Each heart taken costs ' +
    "1 point and the Q♠ costs 13 (added to the taker's score automatically). Hearts may not be led until one has " +
    'been discarded, which players check themselves. When the hands are empty, the host gathers the cards ' +
    '(move Taken back, or reload the board) and deals again; at 100 points the lowest score wins.',
  board: {
    zones: [
      { id: 'trick', name: 'Trick', col: 1, row: 0, capacity: 4, faceUp: true, placeableBy: 'anyone' },
      {
        id: 'taken',
        name: 'Taken',
        col: 3,
        row: 0,
        capacity: null,
        faceUp: false,
        placeableBy: 'host',
        display: 'stack',
      },
    ],
    triggers: [
      {
        name: 'Open with the 2♣',
        on: 'onTable',
        zones: ['trick'],
        require: [{ check: 'firstInZoneIncludes', attributes: { rank: 2, suit: 'clubs' } }],
      },
    ],
    turns: {
      firstPlayer: { rule: 'holding', attributes: { rank: 2, suit: 'clubs' } },
      allowPass: false,
      leaderMustPlay: true,
      tricks: { zone: 'trick', toZone: 'taken', follow: 'suit', rank: 'order', points: 'points' },
    },
  },
  decks: [playingCardDeck('cards', 'Playing cards', SUITS, 1, heartsAttributes)],
};
