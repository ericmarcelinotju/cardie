import { BoardLayoutSchema, type BoardLayoutInput, type ZoneInput } from '../board/board-layout';
import { DeckDefinitionSchema, type DeckDefinition } from '../deck/deck-definition';
import type { RandomSource } from '../shared/random';
import { Table } from './table';

/** Always picks index 0, so shuffles are predictable in tests. */
export const firstIndexRandom: RandomSource = { int: () => 0 };

export const HOST = 'host';
export const GUEST = 'guest';

export function numberedDeck(id: string, count: number, tags: string[] = []): DeckDefinition {
  return DeckDefinitionSchema.parse({
    id,
    name: id,
    cards: Array.from({ length: count }, (_, i) => ({ back: 'Back', face: { title: `${id} ${i + 1}`, tags } })),
  });
}

export function zone(overrides: Partial<ZoneInput> & Pick<ZoneInput, 'id' | 'col'>): ZoneInput {
  return { name: overrides.id, row: 0, capacity: null, faceUp: true, placeableBy: 'anyone', ...overrides };
}

export function layout(...zones: ZoneInput[]) {
  return BoardLayoutSchema.parse({ zones } satisfies BoardLayoutInput);
}

/** Host + guest at a table that is already playing, with one deck registered. */
export function playingTable(boardZones: ZoneInput[] = [zone({ id: 'center', col: 0 })]) {
  const table = new Table(firstIndexRandom);
  table.addPlayer(HOST, 'Host');
  table.addPlayer(GUEST, 'Guest');
  table.registerDeck(HOST, numberedDeck('main', 10));
  table.configureBoard(HOST, layout(...boardZones));
  table.startGame(HOST);
  return table;
}
