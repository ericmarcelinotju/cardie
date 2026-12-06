import { GAME_IDS, LIMITS, type SessionView } from '@tabletop/engine';
import { z } from 'zod';

export const ROOM_NAME = 'table';

export const JoinOptionsSchema = z.object({
  nickname: z.string().trim().min(1).max(LIMITS.nicknameLength),
});
export type JoinOptions = z.infer<typeof JoinOptionsSchema>;

export const CreateOptionsSchema = JoinOptionsSchema.extend({
  game: z.enum(GAME_IDS).default('sandbox'),
});
export type CreateOptions = z.input<typeof CreateOptionsSchema>;

/** Message types exchanged between client and server. */
export const MESSAGE = {
  command: 'command',
  view: 'view',
  error: 'error',
  assets: 'assets',
} as const;

/** Pictures the player has not received yet, by asset id. */
export type AssetsMessage = Record<string, string>;

export type ViewMessage = SessionView;
/** A rule or session error code from the engine, or INVALID_COMMAND for malformed messages. */
export interface ErrorMessage {
  code: string;
  /** e.g. the name of the trigger that refused a move */
  detail?: string;
}
