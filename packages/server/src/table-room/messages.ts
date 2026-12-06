import { LIMITS, type TableError, type TableView } from '@tabletop/engine';
import { z } from 'zod';

export const ROOM_NAME = 'table';

export const JoinOptionsSchema = z.object({
  nickname: z.string().trim().min(1).max(LIMITS.nicknameLength),
});
export type JoinOptions = z.infer<typeof JoinOptionsSchema>;

/** Message types exchanged between client and server. */
export const MESSAGE = {
  command: 'command',
  view: 'view',
  error: 'error',
} as const;

export type ViewMessage = TableView;
export interface ErrorMessage {
  code: TableError | 'INVALID_COMMAND';
}
