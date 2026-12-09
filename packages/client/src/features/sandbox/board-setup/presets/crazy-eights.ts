import type { GameDefinitionInput, TriggerInput } from '@tabletop/engine';
import { playingCardDeck, SUITS } from './playing-cards';

const playedCard = (name: string, rank: number, then: TriggerInput['then']): TriggerInput => ({
  name,
  on: 'onCard',
  zones: ['discard'],
  when: [{ check: 'attributeIs', attribute: 'rank', value: rank }],
  then,
});

/** Crazy Eights for 2–5 players with three common house rules, written as data. */
export const crazyEights: GameDefinitionInput = {
  name: 'Crazy Eights',
  description:
    'Apply the board, register the deck and start. Shuffle, deal 5 to each player (7 with two players), ' +
    'then deal 1 face up to Discard and Start turns. On your turn play one card onto Discard that matches its ' +
    'suit or rank, or any 8. When you play an 8, name a suit out loud; anything may follow an 8, so play the named ' +
    'suit honestly. If you cannot or will not play, Draw from the deck (as many as you like) and Pass. ' +
    'When the deck runs out, the discard pile is shuffled back in. House rules: a Queen skips the next player, ' +
    'an Ace reverses the order (no effect with two players), a 2 makes the next player draw 2 and miss their turn. ' +
    'First to empty their hand wins.',
  board: {
    zones: [
      {
        id: 'discard',
        name: 'Discard',
        col: 1,
        row: 0,
        capacity: null,
        faceUp: true,
        placeableBy: 'anyone',
        display: 'stack',
      },
    ],
    triggers: [
      {
        name: 'Match suit or rank, or play an 8',
        on: 'onCard',
        zones: ['discard'],
        require: [
          {
            check: 'anyOf',
            options: [
              { check: 'compareWithCovered', attribute: 'suit', relation: 'same' },
              { check: 'compareWithCovered', attribute: 'rank', relation: 'same' },
              { check: 'attributeIs', attribute: 'rank', value: 8 },
              { check: 'coveredIs', attribute: 'rank', value: 8 },
            ],
          },
        ],
      },
      playedCard('Queen skips', 12, [{ effect: 'skipNextPlayer' }]),
      playedCard('Ace reverses', 1, [{ effect: 'reverseTurnOrder' }]),
      playedCard('Two: draw 2', 2, [{ effect: 'nextPlayerDraws', deckId: 'cards', count: 2, andSkips: true }]),
    ],
    turns: {
      firstPlayer: { rule: 'host' },
      allowPass: true,
      leaderMustPlay: false,
      winWhenHandEmpty: true,
    },
  },
  decks: [
    {
      ...playingCardDeck('cards', 'Playing cards', SUITS),
      drawableBy: 'anyone',
      refillFrom: { zone: 'discard', keepTop: 1 },
    },
  ],
};
