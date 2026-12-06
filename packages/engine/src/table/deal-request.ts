import { z } from 'zod';
import { IdSchema } from '../deck/deck-definition';
import { LIMITS } from '../shared/limits';

export const DealModeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('count'), count: z.int().min(1).max(LIMITS.cardsPerDeck) }),
  z.object({ kind: z.literal('untilEmpty') }),
]);
export type DealMode = z.infer<typeof DealModeSchema>;

export const DealTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('players'), playerIds: z.array(z.string().min(1)).min(1).max(LIMITS.maxPlayers) }),
  z.object({
    kind: z.literal('zones'),
    zoneIds: z.array(IdSchema).min(1).max(LIMITS.zonesPerBoard),
    faceUp: z.boolean(),
  }),
]);
export type DealTarget = z.infer<typeof DealTargetSchema>;

export const DealRequestSchema = z.object({
  deckId: IdSchema,
  to: DealTargetSchema,
  mode: DealModeSchema,
});
export type DealRequest = z.infer<typeof DealRequestSchema>;
export type DealRequestInput = z.input<typeof DealRequestSchema>;
