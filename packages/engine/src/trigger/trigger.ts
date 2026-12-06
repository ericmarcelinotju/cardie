import { z } from 'zod';
import { AttributeNameSchema, AttributeValueSchema } from '../card/card';
import { IdSchema } from '../deck/deck-definition';
import { LIMITS } from '../shared/limits';

/** onTable: a card lands in an empty zone. onCard: a card lands on top of another card. */
export const TriggerEventSchema = z.enum(['onTable', 'onCard']);
export type TriggerEvent = z.infer<typeof TriggerEventSchema>;

export const RelationSchema = z.enum(['oneLower', 'oneHigher', 'lower', 'higher', 'same', 'different']);
export type Relation = z.infer<typeof RelationSchema>;

const StepSchema = z.union([z.literal(1), z.literal(-1)]);

export const ConditionSchema = z.discriminatedUnion('check', [
  /** The placed card's attribute compared with the card it covers (onCard only). */
  z.object({ check: z.literal('compareWithCovered'), attribute: AttributeNameSchema, relation: RelationSchema }),
  z.object({ check: z.literal('attributeIs'), attribute: AttributeNameSchema, value: AttributeValueSchema }),
  /** Cards moved together must climb or fall by `step`, optionally sharing another attribute. */
  z.object({
    check: z.literal('movedAsRun'),
    attribute: AttributeNameSchema,
    step: StepSchema,
    sameAttribute: AttributeNameSchema.optional(),
  }),
]);
export type Condition = z.infer<typeof ConditionSchema>;

export const EffectSchema = z.discriminatedUnion('effect', [
  /** Turns face up the card left on top of the zone the cards came from. */
  z.object({ effect: z.literal('revealSourceTop') }),
  /** When the zone's top `length` cards form a face-up run, moves them to another zone. */
  z.object({
    effect: z.literal('collectRun'),
    attribute: AttributeNameSchema,
    step: StepSchema,
    sameAttribute: AttributeNameSchema.optional(),
    length: z.int().min(2).max(LIMITS.cardsPerZone),
    toZone: IdSchema,
  }),
]);
export type Effect = z.infer<typeof EffectSchema>;

export const TriggerSchema = z
  .object({
    name: z.string().trim().min(1).max(LIMITS.nameLength),
    on: TriggerEventSchema,
    /** Zones this trigger watches; empty = every zone. */
    zones: z.array(IdSchema).max(LIMITS.zonesPerBoard).default([]),
    /** All must hold, or a player's move is refused. */
    require: z.array(ConditionSchema).max(LIMITS.rulesPerTrigger).default([]),
    then: z.array(EffectSchema).max(LIMITS.rulesPerTrigger).default([]),
  })
  .refine((trigger) => trigger.on === 'onCard' || trigger.require.every((c) => c.check !== 'compareWithCovered'), {
    message: 'only onCard triggers can compare with the covered card',
  });
export type Trigger = z.infer<typeof TriggerSchema>;
export type TriggerInput = z.input<typeof TriggerSchema>;
