import { executeCommand, LIMITS, Table, TableCommandSchema, type RandomSource } from '@tabletop/engine';
import { Room, ServerError, type Client } from 'colyseus';
import { JoinOptionsSchema, MESSAGE, type ErrorMessage, type ViewMessage } from './messages';
import { releaseRoomCode, reserveRoomCode } from './room-code';

export interface TableRoomDeps {
  random: RandomSource;
  reconnectSeconds: number;
}

const MAX_MESSAGES_PER_SECOND = 20;

/** Builds the room class with its dependencies, since Colyseus instantiates rooms itself. */
export function createTableRoom({ random, reconnectSeconds }: TableRoomDeps) {
  return class TableRoom extends Room {
    override maxClients = LIMITS.maxPlayers;
    override maxMessagesPerSecond = MAX_MESSAGES_PER_SECOND;
    private readonly table = new Table(random);

    override async onCreate() {
      this.roomId = await reserveRoomCode(this.presence);
      this.onMessage(MESSAGE.command, (client, message: unknown) => this.handleCommand(client, message));
    }

    override onJoin(client: Client, options: unknown) {
      const parsed = JoinOptionsSchema.safeParse(options);
      if (!parsed.success) throw new ServerError(400, 'A nickname of 1–24 characters is required.');
      const joined = this.table.addPlayer(client.sessionId, parsed.data.nickname);
      if (!joined.ok) throw new ServerError(409, joined.error);
      this.broadcastViews();
    }

    override async onDrop(client: Client) {
      this.table.setConnected(client.sessionId, false);
      this.broadcastViews();
      await this.allowReconnection(client, reconnectSeconds);
    }

    override onReconnect(client: Client) {
      this.table.setConnected(client.sessionId, true);
      this.broadcastViews();
    }

    override onLeave(client: Client) {
      this.table.removePlayer(client.sessionId);
      this.broadcastViews();
    }

    override async onDispose() {
      await releaseRoomCode(this.presence, this.roomId);
    }

    private handleCommand(client: Client, message: unknown) {
      const command = TableCommandSchema.safeParse(message);
      if (!command.success) {
        client.send(MESSAGE.error, { code: 'INVALID_COMMAND' } satisfies ErrorMessage);
        return;
      }
      const result = executeCommand(this.table, client.sessionId, command.data);
      if (!result.ok) {
        client.send(MESSAGE.error, { code: result.error } satisfies ErrorMessage);
        return;
      }
      this.broadcastViews();
    }

    /** Each player receives only what they are allowed to see. */
    private broadcastViews() {
      for (const client of this.clients) {
        client.send(MESSAGE.view, this.table.viewFor(client.sessionId) satisfies ViewMessage);
      }
    }
  };
}
