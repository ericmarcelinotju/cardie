import type { GameModule } from '../../session/game-module';
import { Table } from '../../table/table';
import { executeCommand, TableCommandSchema, type TableCommand } from '../../table/table-command';
import type { TableView } from '../../table/table-view';

/** The free-form table: the host lays out a board and decks, players move cards with no rules enforced. */
export const sandbox: GameModule<Table, TableCommand, TableView> = {
  id: 'sandbox',
  name: 'Sandbox table',
  players: { min: 1, max: 6 },
  actionSchema: TableCommandSchema,
  setup: (seats, random) => {
    const table = new Table(random);
    for (const seat of seats) table.addPlayer(seat.id, seat.nickname);
    return table;
  },
  act: (table, actor, command) => executeCommand(table, actor, command),
  viewFor: (table, viewer) => table.viewFor(viewer),
  outcome: (table) => (table.winnerId ? { winners: [table.winnerId] } : null),
  removePlayer: (table, player) => table.removePlayer(player),
  assets: (table) => table.imageAssets(),
};
