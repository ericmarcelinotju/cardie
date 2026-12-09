import type { GameDefinitionInput, TriggerInput } from '@tabletop/engine';

/** [name, cost, attack, defense, copies] */
const CREATURES: [string, number, number, number, number][] = [
  ['Mud Sprite', 1, 1, 1, 4],
  ['Cave Bat', 1, 2, 1, 3],
  ['Ash Hound', 2, 2, 2, 3],
  ['Thorn Beetle', 2, 1, 4, 3],
  ['Bog Lurker', 3, 3, 3, 3],
  ['Iron Ram', 3, 2, 5, 2],
  ['Storm Hawk', 4, 4, 3, 2],
  ['Hill Troll', 5, 5, 6, 2],
  ['Old Wyrm', 7, 7, 7, 1],
];

const FIELDS = ['field-1', 'field-2'];

const payToPlay = (on: TriggerInput['on']): TriggerInput => ({
  name: 'Pay the cost',
  on,
  zones: FIELDS,
  require: [{ check: 'canAfford', attribute: 'cost', resource: 'energy' }],
  then: [{ effect: 'pay', attribute: 'cost', resource: 'energy' }],
});

/** An original two-player creature battle: cards have cost, attack and defense instead of suit and rank. */
export const creatureDuel: GameDefinitionInput = {
  name: 'Creature Duel',
  description:
    'For 2 players. Apply the board, register the deck and start. Shuffle, deal 4 to each player, then Start turns. ' +
    'Each turn you gain 2 Energy, may Draw one card, and may play creatures to your own field (Field 1 is the host’s) ' +
    'by paying their cost in Energy. To attack, select an enemy creature and add damage counters equal to your ' +
    'creature’s attack; a creature whose damage reaches its defense goes to the Graveyard by itself. ' +
    'A creature that attacks is rotated sideways (rotate it back at the start of your turn). With no enemy creatures ' +
    'left, attack the player instead: they lower their Life. Press End turn when done. Life 0 loses.',
  board: {
    zones: [
      { id: 'field-2', name: 'Field 2', col: 1, row: 0, capacity: 6, faceUp: true, placeableBy: 'anyone' },
      {
        id: 'graveyard',
        name: 'Graveyard',
        col: 3,
        row: 0,
        capacity: null,
        faceUp: true,
        placeableBy: 'anyone',
        display: 'stack',
      },
      { id: 'field-1', name: 'Field 1', col: 1, row: 1, capacity: 6, faceUp: true, placeableBy: 'anyone' },
    ],
    triggers: [payToPlay('onTable'), payToPlay('onCard')],
    resources: [
      { id: 'energy', name: 'Energy', start: 0, eachTurn: { mode: 'add', amount: 2 } },
      { id: 'life', name: 'Life', start: 20 },
    ],
    defeat: [{ counter: 'damage', attribute: 'defense', toZone: 'graveyard' }],
    turns: {
      firstPlayer: { rule: 'host' },
      allowPass: true,
      leaderMustPlay: false,
      endTurn: 'manual',
      drawsPerTurn: 1,
    },
  },
  decks: [
    {
      id: 'creatures',
      name: 'Creatures',
      drawableBy: 'anyone',
      refillFrom: { zone: 'graveyard', keepTop: 0 },
      cards: CREATURES.map(([title, cost, attack, defense, copies]) => ({
        back: 'Creature Duel',
        face: {
          title,
          text: `Cost ${cost} · Attack ${attack} · Defense ${defense}`,
          tags: ['creature'],
          attributes: { cost, attack, defense },
        },
        copies,
      })),
    },
  ],
};
