import { z } from 'zod';
import { IdSchema } from '../deck/deck-definition';
import { LIMITS } from '../shared/limits';

export const DealModeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('count'), count: z.int().min(1).max(LIMITS.cardsPerDeck) }),
  z.object({ kind: z.literal('untilEmpty') }),
]);
export type DealMode = z.infer<typeof DealModeSchema>;

export const DealRequestSchema = z.object({
  deckId: IdSchema,
  playerIds: z.array(z.string().min(1)).min(1).max(LIMITS.maxPlayers),
  mode: DealModeSchema,
});
export type DealRequest = z.infer<typeof DealRequestSchema>;
