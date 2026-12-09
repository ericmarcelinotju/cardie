import type { DeckCardEntryInput, GameDefinitionInput, TriggerInput, ZoneInput } from '@tabletop/engine';

/** [name, attack, defense, copies] */
const MONSTERS: [string, number, number, number][] = [
  ['Lantern Moth', 2, 1, 3],
  ['Pebble Golem', 1, 5, 3],
  ['Brass Hound', 3, 2, 3],
  ['Reed Archer', 4, 1, 2],
  ['Moss Warden', 2, 4, 2],
  ['Ember Fox', 4, 3, 2],
  ['Tide Serpent', 5, 4, 2],
  ['Gloom Knight', 6, 5, 1],
  ['Sky Leviathan', 7, 6, 1],
];

/** Spells work by themselves through triggers, then go to the Graveyard. */
const SPELLS: { title: string; text: string; then: TriggerInput['then']; copies: number }[] = [
  {
    title: 'Second Wind',
    text: 'You gain 5 Life.',
    then: [{ effect: 'changeResource', resource: 'life', amount: 5, who: 'self' }],
    copies: 2,
  },
  {
    title: 'Ember Rain',
    text: 'Your opponent loses 4 Life.',
    then: [{ effect: 'changeResource', resource: 'life', amount: -4, who: 'others' }],
    copies: 2,
  },
  {
    title: "Scholar's Lamp",
    text: 'Draw 2 cards.',
    then: [{ effect: 'draw', deckId: 'arcana', count: 2 }],
    copies: 2,
  },
];

/** Traps are set face down and answered by hand: flip, do what the card says, send it to the Graveyard. */
const TRAPS: { title: string; text: string; copies: number }[] = [
  {
    title: 'Pitfall Snare',
    text: 'When an enemy monster attacks: flip this and send the attacker to the Graveyard. The attack fizzles.',
    copies: 2,
  },
  { title: 'Mirror Ward', text: 'When you are attacked: flip this and cancel the attack.', copies: 2 },
  {
    title: 'Sudden Gale',
    text: 'When an enemy monster attacks: flip this and turn the attacker sideways. Cancel the attack.',
    copies: 2,
  },
];

const zone = (id: string, name: string, col: number, row: number, extra: Partial<ZoneInput> = {}): ZoneInput => ({
  id,
  name,
  col,
  row,
  capacity: 5,
  faceUp: true,
  placeableBy: 'anyone',
  ...extra,
});

const FIELDS = ['monsters-1', 'monsters-2'];

const cards: DeckCardEntryInput[] = [
  ...MONSTERS.map(([title, attack, defense, copies]) => ({
    back: 'Arcane Clash',
    face: {
      title,
      text: `Monster · Attack ${attack} · Defense ${defense}`,
      tags: ['monster'],
      attributes: { kind: 'monster', attack, defense, summon: 1 },
    },
    copies,
  })),
  ...SPELLS.map(({ title, text, copies }) => ({
    back: 'Arcane Clash',
    face: { title, text: `Spell · ${text}`, tags: ['spell'], attributes: { kind: 'spell', name: title } },
    copies,
  })),
  ...TRAPS.map(({ title, text, copies }) => ({
    back: 'Arcane Clash',
    face: { title, text: `Trap · ${text}`, tags: ['trap'], attributes: { kind: 'trap' } },
    copies,
  })),
];

/**
 * An original two-player monster battle with attack and defense positions, spells and face-down traps.
 * Positions are card rotations: upright attacks, sideways defends.
 */
export const arcaneClash: GameDefinitionInput = {
  name: 'Arcane Clash',
  description:
    'For 2 players; the host plays the rows marked 1. Apply the board, register the deck and start. Shuffle, deal 5 ' +
    'to each player, then Start turns. On your turn: Draw one card, then summon one monster to your Monsters row ' +
    '(upright = attack position; rotate it sideways for defense position, or Flip it face down and rotate it to set ' +
    'it hidden). Cast spells on Cast: they work by themselves and go to the Graveyard. Set traps face down in your ' +
    'Traps row. To battle, select one of your upright monsters and pick a target: an attacker beats an upright ' +
    'monster with higher Attack (the difference comes off the loser’s Life; a tie destroys both) and a sideways one ' +
    'with Attack higher than its Defense (no Life lost; lower Attack hurts the attacker). With no monsters left, ' +
    'attack the player directly. Before the battle resolves, the defender may flip a trap and do what it says, ' +
    'then press Resolve battle or Cancel attack. Each monster attacks once a turn; press End turn when done. ' +
    'At 0 Life you lose.',
  board: {
    zones: [
      zone('traps-2', 'Traps 2', 1, 0, { faceUp: false, acceptsTags: ['trap'] }),
      zone('monsters-2', 'Monsters 2', 1, 1, { acceptsTags: ['monster'] }),
      zone('cast', 'Cast', 3, 1, { capacity: null, acceptsTags: ['spell'], display: 'stack' }),
      zone('graveyard', 'Graveyard', 3, 2, { capacity: null, display: 'stack' }),
      zone('monsters-1', 'Monsters 1', 1, 2, { acceptsTags: ['monster'] }),
      zone('traps-1', 'Traps 1', 1, 3, { faceUp: false, acceptsTags: ['trap'] }),
    ],
    triggers: [
      {
        name: 'One summon a turn',
        on: 'onTable',
        zones: FIELDS,
        require: [{ check: 'canAfford', attribute: 'summon', resource: 'summons' }],
        then: [{ effect: 'pay', attribute: 'summon', resource: 'summons' }],
      },
      {
        name: 'One summon a turn',
        on: 'onCard',
        zones: FIELDS,
        require: [{ check: 'canAfford', attribute: 'summon', resource: 'summons' }],
        then: [{ effect: 'pay', attribute: 'summon', resource: 'summons' }],
      },
      ...SPELLS.map(({ title, then }): TriggerInput => ({
        name: title,
        on: 'onTable',
        zones: ['cast'],
        when: [{ check: 'attributeIs', attribute: 'name', value: title }],
        then,
      })),
      {
        name: 'Spent spells',
        on: 'onTable',
        zones: ['cast'],
        then: [{ effect: 'moveLandedTo', toZone: 'graveyard' }],
      },
    ],
    resources: [
      { id: 'life', name: 'Life', start: 20, loseAt: 0 },
      { id: 'summons', name: 'Summons left', start: 0, eachTurn: { mode: 'set', amount: 1 } },
    ],
    combat: {
      zones: FIELDS,
      attack: 'attack',
      defense: { upright: 'attack', turned: 'defense' },
      destroyTo: 'graveyard',
      damage: 'life',
    },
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
      id: 'arcana',
      name: 'Arcana',
      drawableBy: 'anyone',
      refillFrom: { zone: 'graveyard', keepTop: 0 },
      cards,
    },
  ],
};
