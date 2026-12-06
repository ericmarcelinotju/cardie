import { z } from 'zod';
import { AttributeNameSchema, AttributesSchema, AttributeValueSchema } from '../card/card';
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
  /** Cards played together form one of the board's combinations (any, or one of `names`). */
  z.object({
    check: z.literal('combination'),
    names: z.array(z.string().trim().min(1).max(LIMITS.nameLength)).max(LIMITS.combinationsPerBoard).default([]),
  }),
  /** Same-size combination that beats the group it lands on; always true on an empty zone. */
  z.object({ check: z.literal('beatsCoveredGroup') }),
  /** The first cards ever put in this zone must include a card with these attributes, e.g. the 3♦. */
  z.object({ check: z.literal('firstInZoneIncludes'), attributes: AttributesSchema }),
  /** The first cards ever put in this zone must include the player's lowest card by this attribute. */
  z.object({ check: z.literal('firstInZoneIncludesLowest'), attribute: AttributeNameSchema }),
]);
export type Condition = z.infer<typeof ConditionSchema>;
export type ConditionInput = z.input<typeof ConditionSchema>;

export const EffectSchema = z.discriminatedUnion('effect', [
  /** Turns face up the card left on top of the zone the cards came from. */
  z.object({ effect: z.literal('revealSourceTop') }),
  /** Moves the cards that were already in the zone to another zone, so only the new play shows. */
  z.object({ effect: z.literal('moveCoveredTo'), toZone: IdSchema }),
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
export type EffectInput = z.input<typeof EffectSchema>;

export const TriggerSchema = z
  .object({
    name: z.string().trim().min(1).max(LIMITS.nameLength),
    on: TriggerEventSchema,
    /** Zones this trigger watches; empty = every zone. */
    zones: z.array(IdSchema).max(LIMITS.zonesPerBoard).default([]),
    /** All must hold, or a player's move is refused. */
    require: z.array(ConditionSchema).max(LIMITS.rulesPerTrigger).default([]),
    then: z.array(EffectSchema).max(LIMITS.rulesPerTrigger).default([]),
    /** Which side's values the checks read: the side showing (default), or always the front or back. */
    side: z.enum(['shown', 'front', 'back']).default('shown'),
  })
  .refine((trigger) => trigger.on === 'onCard' || trigger.require.every((c) => c.check !== 'compareWithCovered'), {
    message: 'only onCard triggers can compare with the covered card',
  });
export type Trigger = z.infer<typeof TriggerSchema>;
export type TriggerInput = z.input<typeof TriggerSchema>;
