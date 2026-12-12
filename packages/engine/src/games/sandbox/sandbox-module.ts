import type { GameModule } from '../../session/game-module';
import { PlayableDefinitionSchema, type GameDefinition } from '../../table/game-definition';
import { Table } from '../../table/table';
import { executeCommand, TableCommandSchema, type TableCommand } from '../../table/table-command';
import type { TableView } from '../../table/table-view';

/**
 * The table every game runs on: a game definition (picked before the room is made) lays out the board and decks,
 * then players move cards under that board's triggers. Without one the host sets the table up by hand.
 */
export const sandbox: GameModule<Table, TableCommand, TableView, GameDefinition> = {
  id: 'sandbox',
  name: 'Sandbox table',
  players: { min: 1, max: 6 },
  actionSchema: TableCommandSchema,
  configSchema: PlayableDefinitionSchema,
  describe: ({ name, description }) => ({ name, description }),
  setup: (seats, random, definition) => {
    const table = new Table(random);
    for (const seat of seats) table.addPlayer(seat.id, seat.nickname);
    // The config schema already refused anything the table would, so this cannot fail.
    if (definition) table.setUpFrom(definition);
    return table;
  },
  act: (table, actor, command) => executeCommand(table, actor, command),
  viewFor: (table, viewer) => table.viewFor(viewer),
  outcome: (table) => (table.winnerId ? { winners: [table.winnerId] } : null),
  removePlayer: (table, player) => table.removePlayer(player),
  assets: (table) => table.imageAssets(),
};
