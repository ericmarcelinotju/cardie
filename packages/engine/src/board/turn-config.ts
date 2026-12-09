import { z } from 'zod';
import { AttributeNameSchema, AttributesSchema, AttributeValueSchema } from '../card/card';
import { IdSchema } from '../deck/deck-definition';
import { LIMITS } from '../shared/limits';

/**
 * Trick-taking: everyone plays one card to `zone`; players must follow the lead card's `follow` attribute
 * if they can; the highest `rank` of the trump (if any was played) or else of the lead wins. The winner
 * scores the trick (and the sum of `points`, if set), the cards go to `toZone`, and the winner leads next.
 */
export const TricksConfigSchema = z.object({
  zone: IdSchema,
  toZone: IdSchema,
  follow: AttributeNameSchema,
  rank: AttributeNameSchema,
  trump: z.object({ attribute: AttributeNameSchema, value: AttributeValueSchema }).optional(),
  points: AttributeNameSchema.optional(),
});
export type TricksConfig = z.infer<typeof TricksConfigSchema>;

/** Optional turn order: players act one at a time, in seat order, once the host starts turns. */
export const TurnConfigSchema = z.object({
  /** Who goes first: the host, whoever holds a given card, or whoever holds the lowest card by an attribute. */
  firstPlayer: z
    .discriminatedUnion('rule', [
      z.object({ rule: z.literal('host') }),
      z.object({ rule: z.literal('holding'), attributes: AttributesSchema }),
      z.object({ rule: z.literal('lowest'), attribute: AttributeNameSchema }),
    ])
    .default({ rule: 'host' }),
  allowPass: z.boolean().default(true),
  /** The player who played last (or starts a round) may not pass. */
  leaderMustPlay: z.boolean().default(true),
  /** When everyone else passes in a row, these zones are cleared and the last player leads again. */
  whenAllPass: z.object({ clearZones: z.array(IdSchema).max(LIMITS.zonesPerBoard), toZone: IdSchema }).optional(),
  /** The first player to empty their hand wins and the game ends. */
  winWhenHandEmpty: z.boolean().default(false),
  /** afterPlay: a play ends your turn. manual: draw, play several times, then press End turn (e.g. rummy). */
  endTurn: z.enum(['afterPlay', 'manual']).default('afterPlay'),
  /** Most cards a player may draw or take into their hand per turn; unset = no limit. */
  drawsPerTurn: z.int().min(1).max(LIMITS.cardsPerPlay).optional(),
  tricks: TricksConfigSchema.optional(),
});
export type TurnConfig = z.infer<typeof TurnConfigSchema>;
export type TurnConfigInput = z.input<typeof TurnConfigSchema>;
