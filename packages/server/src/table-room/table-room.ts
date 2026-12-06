import { GAMES, GameSession, SessionCommandSchema, type RandomSource } from '@tabletop/engine';
import { Room, ServerError, type Client } from 'colyseus';
import {
  CreateOptionsSchema,
  JoinOptionsSchema,
  MESSAGE,
  type AssetsMessage,
  type ErrorMessage,
  type ViewMessage,
} from './messages';
import { releaseRoomCode, reserveRoomCode } from './room-code';

export interface TableRoomDeps {
  random: RandomSource;
  reconnectSeconds: number;
}

const MAX_MESSAGES_PER_SECOND = 20;
const NICKNAME_REQUIRED = 'A nickname of 1–24 characters is required.';

/** Builds the room class with its dependencies, since Colyseus instantiates rooms itself. */
export function createTableRoom({ random, reconnectSeconds }: TableRoomDeps) {
  return class TableRoom extends Room {
    override maxMessagesPerSecond = MAX_MESSAGES_PER_SECOND;
    private session!: GameSession;
    private readonly sentAssets = new Map<string, Set<string>>();

    override async onCreate(options: unknown) {
      const parsed = CreateOptionsSchema.safeParse(options);
      if (!parsed.success) throw new ServerError(400, NICKNAME_REQUIRED);
      const game = GAMES[parsed.data.game];
      this.session = new GameSession(game, random);
      this.maxClients = game.players.max;
      this.roomId = await reserveRoomCode(this.presence);
      this.onMessage(MESSAGE.command, (client, message: unknown) => this.handleCommand(client, message));
    }

    override onJoin(client: Client, options: unknown) {
      const parsed = JoinOptionsSchema.safeParse(options);
      if (!parsed.success) throw new ServerError(400, NICKNAME_REQUIRED);
      const joined = this.session.join(client.sessionId, parsed.data.nickname);
      if (!joined.ok) throw new ServerError(409, joined.error);
      this.broadcastViews();
    }

    override async onDrop(client: Client) {
      this.session.setConnected(client.sessionId, false);
      this.broadcastViews();
      await this.allowReconnection(client, reconnectSeconds);
    }

    override onReconnect(client: Client) {
      this.session.setConnected(client.sessionId, true);
      this.sentAssets.delete(client.sessionId);
      this.broadcastViews();
    }

    override onLeave(client: Client) {
      this.session.leave(client.sessionId);
      this.sentAssets.delete(client.sessionId);
      this.broadcastViews();
    }

    override async onDispose() {
      await releaseRoomCode(this.presence, this.roomId);
    }

    private handleCommand(client: Client, message: unknown) {
      const command = SessionCommandSchema.safeParse(message);
      if (!command.success) {
        client.send(MESSAGE.error, { code: 'INVALID_COMMAND' } satisfies ErrorMessage);
        return;
      }
      const result = this.session.execute(client.sessionId, command.data);
      if (!result.ok) {
        client.send(MESSAGE.error, { code: result.error, detail: result.detail } satisfies ErrorMessage);
        return;
      }
      this.broadcastViews();
    }

    /** Each player receives only what they are allowed to see; new pictures go first so views can use them. */
    private broadcastViews() {
      const assets = Object.entries(this.session.assets());
      for (const client of this.clients) {
        const sent = this.sentAssets.get(client.sessionId) ?? new Set<string>();
        const fresh = assets.filter(([id]) => !sent.has(id));
        if (fresh.length) client.send(MESSAGE.assets, Object.fromEntries(fresh) satisfies AssetsMessage);
        fresh.forEach(([id]) => sent.add(id));
        this.sentAssets.set(client.sessionId, sent);
        client.send(MESSAGE.view, this.session.viewFor(client.sessionId) satisfies ViewMessage);
      }
    }
  };
}
