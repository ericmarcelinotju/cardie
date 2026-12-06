import type { Client, Room } from '@colyseus/sdk';
import type { TableCommandInput, TableView } from '@tabletop/engine';
import type { ErrorCode } from './i18n';

const ROOM_NAME = 'table';
const MESSAGE = { command: 'command', view: 'view', error: 'error' } as const;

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

  onView(listener: (view: TableView) => void): void {
    this.room.onMessage(MESSAGE.view, listener);
  }

  onError(listener: (code: ErrorCode) => void): void {
    this.room.onMessage(MESSAGE.error, (message: { code: ErrorCode }) => listener(message.code));
  }

  onClosed(listener: () => void): void {
    this.room.onLeave(listener);
  }

  send(command: TableCommandInput): void {
    this.room.send(MESSAGE.command, command);
  }

  async leave(): Promise<void> {
    await this.room.leave();
  }
}

export class TableNetwork {
  constructor(private readonly client: Client) {}

  async createTable(nickname: string): Promise<TableConnection> {
    return new TableConnection(await this.client.create(ROOM_NAME, { nickname }));
  }

  async joinTable(code: string, nickname: string): Promise<TableConnection> {
    return new TableConnection(await this.client.joinById(code.trim().toUpperCase(), { nickname }));
  }
}
