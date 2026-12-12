import { z } from 'zod';

export const SessionCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('configure'), config: z.unknown() }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('action'), action: z.unknown() }),
]);
export type SessionCommand = z.infer<typeof SessionCommandSchema>;

export type SessionError =
  | 'NOT_HOST'
  | 'WRONG_PHASE'
  | 'TABLE_FULL'
  | 'PLAYER_EXISTS'
  | 'PLAYER_COUNT'
  | 'INVALID_ACTION'
  | 'INVALID_CONFIG'
  | 'NOT_CONFIGURABLE';
