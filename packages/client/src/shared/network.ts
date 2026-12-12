import type { Client, Room } from '@colyseus/sdk';
import type { GameId, SessionView } from '@tabletop/engine';

const ROOM_NAME = 'table';
const MESSAGE = { command: 'command', view: 'view', error: 'error', assets: 'assets' } as const;

export interface ServerError {
  code: string;
  detail?: string;
}

export function serverUrl(): string {
  const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (configured) return configured;
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws';
  const host = import.meta.env.DEV ? `${location.hostname}:2567` : location.host;
  return `${protocol}://${host}`;
}

/** One player's live connection to a table. */
export class TableConnection {
  constructor(private readonly room: Room) {}

  get code(): string {
    return this.room.roomId;
  }

  onView(listener: (view: SessionView) => void): void {
    this.room.onMessage(MESSAGE.view, listener);
  }

  /** Card pictures, each sent once and before the first view that uses it. */
  onAssets(listener: (assets: Record<string, string>) => void): void {
    this.room.onMessage(MESSAGE.assets, listener);
  }

  onError(listener: (error: ServerError) => void): void {
    this.room.onMessage(MESSAGE.error, listener);
  }

  onClosed(listener: () => void): void {
    this.room.onLeave(listener);
  }

  start(): void {
    this.room.send(MESSAGE.command, { type: 'start' });
  }

  /** Each game screen sends its own action type; the server validates it. */
  act(action: unknown): void {
    this.room.send(MESSAGE.command, { type: 'action', action });
  }

  async leave(): Promise<void> {
    await this.room.leave();
  }
}

export class TableNetwork {
  constructor(private readonly client: Client) {}

  /** The game's configuration follows the create over the socket, which carries far bigger messages (pictures). */
  async createTable(nickname: string, game: GameId, config: unknown = null): Promise<TableConnection> {
    const room = await this.client.create(ROOM_NAME, { nickname, game });
    if (config !== null) room.send(MESSAGE.command, { type: 'configure', config });
    return new TableConnection(room);
  }

  async joinTable(code: string, nickname: string): Promise<TableConnection> {
    return new TableConnection(await this.client.joinById(code.trim().toUpperCase(), { nickname }));
  }
}
