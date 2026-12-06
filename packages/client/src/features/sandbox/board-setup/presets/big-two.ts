import type { CombinationInput, GameDefinitionInput } from '@tabletop/engine';
import { playingCardDeck, SUITS, type SuitInfo } from './playing-cards';

const SUIT_ORDER = ['diamonds', 'clubs', 'hearts', 'spades'];
/** 3 is lowest, then 4 … K, A, and 2 is highest. */
const orderOf = (rank: number) => ((rank + 10) % 13) + 1;

const bigTwoAttributes = (rank: number, suit: SuitInfo) => {
  const order = orderOf(rank);
  return { order, power: order * 4 + SUIT_ORDER.indexOf(suit.name) };
};

const byPower = { attribute: 'power' };
const combinations: CombinationInput[] = [
  { name: 'single', size: 1, key: byPower },
  { name: 'pair', size: 2, groups: { attribute: 'order', counts: [2] }, key: byPower },
  { name: 'triple', size: 3, groups: { attribute: 'order', counts: [3] }, key: byPower },
  { name: 'straight', size: 5, run: 'order', tier: 1, key: byPower },
  { name: 'flush', size: 5, sameAttribute: 'suit', tier: 2, key: byPower },
  {
    name: 'full house',
    size: 5,
    groups: { attribute: 'order', counts: [3, 2] },
    tier: 3,
    key: { attribute: 'power', from: 'largestGroup' },
  },
  {
    name: 'four of a kind',
    size: 5,
    groups: { attribute: 'order', counts: [4, 1] },
    tier: 4,
    key: { attribute: 'power', from: 'largestGroup' },
  },
  { name: 'straight flush', size: 5, run: 'order', sameAttribute: 'suit', tier: 5, key: byPower },
];

/** Big Two for 2–4 players, written as data: combinations, two triggers and a turn setup. */
export const bigTwo: GameDefinitionInput = {
  name: 'Big Two',
  description:
    'Apply the board, register the deck and start. Shuffle, deal 13 to each player, then Start turns. ' +
    'Whoever holds the lowest card (3♦ with 4 players) leads with it. ' +
    'Select cards in your hand and play them to the Table; Pass if you cannot beat the last play. ' +
    'Order: 3 low … A, 2 high; suits ♦ < ♣ < ♥ < ♠. Straights follow that order (3-4-5-6-7 lowest, J-Q-K-A-2 highest).',
  board: {
    zones: [
      { id: 'table', name: 'Table', col: 1, row: 0, capacity: null, faceUp: true, placeableBy: 'anyone' },
      {
        id: 'discard',
        name: 'Played',
        col: 2,
        row: 0,
        capacity: null,
        faceUp: true,
        placeableBy: 'host',
        display: 'stack',
      },
    ],
    combinations,
    triggers: [
      {
        name: 'Lead a combination',
        on: 'onTable',
        zones: ['table'],
        require: [{ check: 'combination' }, { check: 'firstInZoneIncludesLowest', attribute: 'power' }],
      },
      {
        name: 'Beat the last play',
        on: 'onCard',
        zones: ['table'],
        require: [{ check: 'combination' }, { check: 'beatsCoveredGroup' }],
        then: [{ effect: 'moveCoveredTo', toZone: 'discard' }],
      },
    ],
    turns: {
      firstPlayer: { rule: 'lowest', attribute: 'power' },
      allowPass: true,
      leaderMustPlay: true,
      whenAllPass: { clearZones: ['table'], toZone: 'discard' },
      winWhenHandEmpty: true,
    },
  },
  decks: [playingCardDeck('cards', 'Playing cards', SUITS, 1, bigTwoAttributes)],
};
