import { GameDefinitionSchema, Table } from '@tabletop/engine';
import { describe, expect, it } from 'vitest';
import { PRESETS } from '.';
import { arcaneClash } from './arcane-clash';
import { bigTwo } from './big-two';
import { crazyEights } from './crazy-eights';
import { creatureDuel } from './creature-duel';
import { hearts } from './hearts';
import { spiderSolitaire } from './spider';

const firstIndexRandom = { int: () => 0 };

describe('presets', () => {
  it.each(PRESETS)('$id is a valid game definition', (preset) => {
    expect(GameDefinitionSchema.safeParse(preset.load()).success).toBe(true);
  });
});

describe('Spider preset triggers', () => {
  function spiderTable() {
    const definition = GameDefinitionSchema.parse(spiderSolitaire);
    const table = new Table(firstIndexRandom);
    table.addPlayer('me', 'Me');
    table.configureBoard('me', definition.board);
    definition.decks.forEach((deck) => table.registerDeck('me', deck));
    table.startGame('me');
    return table;
  }

  it('only lets a card go onto one rank higher', () => {
    const table = spiderTable();
    const deal = (zoneIds: string[]) =>
      table.deal('me', {
        deckId: 'stock',
        to: { kind: 'zones', zoneIds, faceUp: true },
        mode: { kind: 'count', count: 1 },
      });
    deal(['pile-1', 'pile-2', 'pile-3']);
    const cards = table.viewFor('me').board!.cards;
    const [a, b, c] = [cards['pile-1']![0]!, cards['pile-2']![0]!, cards['pile-3']![0]!];
    const rank = (card: typeof a) => card.face!.attributes.rank as number;

    const [lower, higher] = rank(a) < rank(b) ? [a, b] : [b, a];
    const expected =
      rank(lower) === rank(higher) - 1
        ? { ok: true }
        : { ok: false, error: 'RULE_BROKEN', detail: 'Build down in suit' };
    const target = Object.entries(cards).find(([, pile]) => pile[0]?.id === higher.id)![0];
    expect(table.moveCard('me', lower.id, target)).toEqual(expected);
    expect(table.moveCard('me', c.id, 'pile-9')).toEqual({ ok: true });
  });
});

describe('Big Two preset', () => {
  const PLAYERS = ['p1', 'p2', 'p3', 'p4'];

  function bigTwoTable() {
    const definition = GameDefinitionSchema.parse(bigTwo);
    const table = new Table(firstIndexRandom);
    PLAYERS.forEach((id) => table.addPlayer(id, id));
    table.configureBoard('p1', definition.board);
    definition.decks.forEach((deck) => table.registerDeck('p1', deck));
    table.startGame('p1');
    table.deal('p1', { deckId: 'cards', to: { kind: 'players', playerIds: PLAYERS }, mode: { kind: 'untilEmpty' } });
    table.startTurns('p1');
    return table;
  }

  const handOf = (table: Table, player: string) => table.viewFor(player).hand;
  const attr = (card: { face: { attributes: Record<string, unknown> } | null }, name: string) =>
    card.face?.attributes[name];

  it('plays a round: 3♦ opens, singles must beat it, everyone passes, the leader starts fresh', () => {
    const table = bigTwoTable();
    const first = table.viewFor('p1').turns!.current!;
    const threeOfDiamonds = handOf(table, first).find((c) => attr(c, 'rank') === 3 && attr(c, 'suit') === 'diamonds')!;
    const otherCard = handOf(table, first).find((c) => c.id !== threeOfDiamonds.id)!;
    expect(table.playCards(first, [otherCard.id], 'table')).toMatchObject({ detail: 'Lead a combination' });
    expect(table.playCards(first, [threeOfDiamonds.id], 'table')).toEqual({ ok: true });

    const second = table.viewFor('p1').turns!.current!;
    const hand = handOf(table, second);
    const pair = hand
      .map((card) => hand.filter((other) => attr(other, 'order') === attr(card, 'order')))
      .find((cards) => cards.length >= 2);
    if (pair) {
      expect(table.playCards(second, [pair[0]!.id, pair[1]!.id], 'table')).toMatchObject({
        detail: 'Beat the last play',
      });
    }
    expect(table.playCards(second, [handOf(table, second)[0]!.id], 'table')).toEqual({ ok: true });
    expect(table.viewFor('p1').board?.cards.table).toHaveLength(1);
    expect(table.viewFor('p1').board?.cards.discard).toHaveLength(1);

    for (let i = 0; i < 3; i++) expect(table.pass(table.viewFor('p1').turns!.current!)).toEqual({ ok: true });
    const view = table.viewFor('p1');
    expect(view.turns).toMatchObject({ current: second, lastPlayer: null });
    expect(view.board?.cards.table).toHaveLength(0);
    expect(table.pass(second)).toEqual({ ok: false, error: 'LEADER_MUST_PLAY' });
  });
});

function presetTable(definitionInput: unknown, players: string[]) {
  const definition = GameDefinitionSchema.parse(definitionInput);
  const table = new Table(firstIndexRandom);
  players.forEach((id) => table.addPlayer(id, id));
  const [host] = players as [string];
  table.configureBoard(host, definition.board);
  definition.decks.forEach((deck) => table.registerDeck(host, deck));
  table.startGame(host);
  return table;
}

type Shown = { face: { attributes: Record<string, string | number> } | null };
const valueOf = (card: Shown, name: string) => card.face?.attributes[name];

describe('Crazy Eights preset', () => {
  const PLAYERS = ['p1', 'p2', 'p3'];

  it('only accepts a matching card or an 8, and lets players draw', () => {
    const table = presetTable(crazyEights, PLAYERS);
    table.deal('p1', {
      deckId: 'cards',
      to: { kind: 'players', playerIds: PLAYERS },
      mode: { kind: 'count', count: 5 },
    });
    table.deal('p1', {
      deckId: 'cards',
      to: { kind: 'zones', zoneIds: ['discard'], faceUp: true },
      mode: { kind: 'count', count: 1 },
    });
    table.startTurns('p1');
    const top = table.viewFor('p1').board!.cards.discard![0]!;
    const matches = (card: Shown) =>
      valueOf(card, 'suit') === valueOf(top, 'suit') ||
      valueOf(card, 'rank') === valueOf(top, 'rank') ||
      valueOf(card, 'rank') === 8 ||
      valueOf(top, 'rank') === 8;
    const hand = table.viewFor('p1').hand;
    const wrong = hand.find((card) => !matches(card));
    if (wrong) expect(table.playCards('p1', [wrong.id], 'discard')).toMatchObject({ error: 'RULE_BROKEN' });
    expect(table.drawCards('p1', 'cards', 1)).toEqual({ ok: true });
    expect(table.viewFor('p1').hand).toHaveLength(6);
    const right = table.viewFor('p1').hand.find(matches);
    if (right) expect(table.playCards('p1', [right.id], 'discard')).toEqual({ ok: true });
    else expect(table.pass('p1')).toEqual({ ok: true });
    expect(table.drawCards('p1', 'cards', 1)).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
  });
});

describe('Hearts preset', () => {
  const PLAYERS = ['p1', 'p2', 'p3', 'p4'];

  it('opens with the 2♣, makes players follow suit and gives the trick to the highest club', () => {
    const table = presetTable(hearts, PLAYERS);
    table.deal('p1', { deckId: 'cards', to: { kind: 'players', playerIds: PLAYERS }, mode: { kind: 'untilEmpty' } });
    table.startTurns('p1');
    const played: { player: string; card: Shown }[] = [];
    for (let i = 0; i < 4; i++) {
      const player = table.viewFor('p1').turns!.current!;
      const hand = table.viewFor(player).hand;
      const clubs = hand.filter((card) => valueOf(card, 'suit') === 'clubs');
      const card = i === 0 ? clubs.find((c) => valueOf(c, 'rank') === 2)! : (clubs[0] ?? hand[0]!);
      if (i > 0 && clubs.length > 0) {
        const offSuit = hand.find((c) => valueOf(c, 'suit') !== 'clubs');
        if (offSuit)
          expect(table.playCards(player, [offSuit.id], 'trick')).toEqual({ ok: false, error: 'MUST_FOLLOW' });
      }
      expect(table.playCards(player, [card.id], 'trick')).toEqual({ ok: true });
      played.push({ player, card });
    }
    const best = played
      .filter(({ card }) => valueOf(card, 'suit') === 'clubs')
      .sort((a, b) => (valueOf(b.card, 'order') as number) - (valueOf(a.card, 'order') as number))[0]!;
    const points = played.reduce((sum, { card }) => sum + (valueOf(card, 'points') as number), 0);
    const view = table.viewFor('p1');
    expect(view.players.find((p) => p.id === best.player)).toMatchObject({ tricks: 1, score: points });
    expect(view.turns?.current).toBe(best.player);
    expect(view.board?.cards.taken).toHaveLength(4);
  });
});

describe('Creature Duel preset', () => {
  const PLAYERS = ['p1', 'p2'];

  it('pays creature costs from energy and sends a creature to the graveyard when damage reaches its defense', () => {
    const table = presetTable(creatureDuel, PLAYERS);
    table.deal('p1', {
      deckId: 'creatures',
      to: { kind: 'players', playerIds: PLAYERS },
      mode: { kind: 'count', count: 4 },
    });
    table.startTurns('p1');
    const energy = () => table.viewFor('p1').players.find((p) => p.id === 'p1')!.resources.energy;
    expect(energy()).toBe(2);
    const hand = table.viewFor('p1').hand;
    const tooDear = hand.find((card) => (valueOf(card, 'cost') as number) > 2);
    if (tooDear) expect(table.playCards('p1', [tooDear.id], 'field-1')).toMatchObject({ detail: 'Pay the cost' });
    table.adjustResource('p1', 'p1', 'energy', 10);
    const creature = hand[0]!;
    expect(table.playCards('p1', [creature.id], 'field-1')).toEqual({ ok: true });
    expect(energy()).toBe(12 - (valueOf(creature, 'cost') as number));
    expect(table.adjustCounter('p2', creature.id, 'damage', valueOf(creature, 'defense') as number)).toEqual({
      ok: true,
    });
    const cards = table.viewFor('p1').board!.cards;
    expect(cards['field-1']).toHaveLength(0);
    expect(cards.graveyard!.map((card) => card.id)).toEqual([creature.id]);
    expect(table.endTurn('p1')).toEqual({ ok: true });
    expect(table.viewFor('p1').players.find((p) => p.id === 'p2')!.resources.energy).toBe(2);
  });
});

describe('Arcane Clash preset', () => {
  const PLAYERS = ['p1', 'p2'];

  function clash() {
    const table = presetTable(arcaneClash, PLAYERS);
    table.deal('p1', {
      deckId: 'arcana',
      to: { kind: 'players', playerIds: PLAYERS },
      mode: { kind: 'count', count: 20 },
    });
    table.startTurns('p1');
    return table;
  }
  const ofKind = (table: Table, player: string, kind: string) =>
    table.viewFor(player).hand.filter((card) => valueOf(card, 'kind') === kind);
  const life = (table: Table, player: string) =>
    table.viewFor('p1').players.find((p) => p.id === player)!.resources.life;

  it('allows one summon a turn, battles between monsters and a direct attack', () => {
    const table = clash();
    const [first, second] = ofKind(table, 'p1', 'monster');
    expect(table.playCards('p1', [first!.id], 'monsters-1')).toEqual({ ok: true });
    expect(table.playCards('p1', [second!.id], 'monsters-1')).toMatchObject({ detail: 'One summon a turn' });
    expect(table.declareAttack('p1', first!.id, { playerId: 'p2' })).toEqual({ ok: true });
    table.resolveAttack('p2');
    expect(life(table, 'p2')).toBe(20 - (valueOf(first!, 'attack') as number));
    table.endTurn('p1');

    const defender = ofKind(table, 'p2', 'monster')[0]!;
    expect(table.playCards('p2', [defender.id], 'monsters-2')).toEqual({ ok: true });
    table.rotateCard('p2', defender.id, 1);
    table.endTurn('p2');
    table.declareAttack('p1', first!.id, { cardId: defender.id });
    table.resolveAttack('p1');
    const [atk, def] = [valueOf(first!, 'attack') as number, valueOf(defender, 'defense') as number];
    const graveyard = table.viewFor('p1').board!.cards.graveyard!.map((card) => card.id);
    expect(graveyard.includes(defender.id)).toBe(atk > def);
  });

  it('casts a spell by itself and sends it to the graveyard', () => {
    const table = clash();
    const ember = table.viewFor('p1').hand.find((card) => card.face?.title === 'Ember Rain');
    if (!ember) return;
    expect(table.playCards('p1', [ember.id], 'cast')).toEqual({ ok: true });
    expect(life(table, 'p2')).toBe(16);
    expect(table.viewFor('p1').board!.cards.graveyard!.map((card) => card.id)).toEqual([ember.id]);
  });

  it('keeps a set trap hidden from the opponent until it is flipped', () => {
    const table = clash();
    const trap = ofKind(table, 'p1', 'trap')[0];
    if (!trap) return;
    expect(table.playCards('p1', [trap.id], 'traps-1')).toEqual({ ok: true });
    expect(table.viewFor('p2').board!.cards['traps-1']![0]!.face).toBeNull();
    table.flipCard('p1', trap.id);
    expect(table.viewFor('p2').board!.cards['traps-1']![0]!.face?.title).toBe(trap.face?.title);
  });
});
