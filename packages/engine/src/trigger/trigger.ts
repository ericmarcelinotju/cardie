import { z } from 'zod';
import { AttributeNameSchema, AttributesSchema, AttributeValueSchema } from '../card/card';
import { IdSchema } from '../deck/deck-definition';
import { LIMITS } from '../shared/limits';

/** onTable: a card lands in an empty zone. onCard: a card lands on top of another card. */
export const TriggerEventSchema = z.enum(['onTable', 'onCard']);
export type TriggerEvent = z.infer<typeof TriggerEventSchema>;

export const RelationSchema = z.enum([
  'oneLower',
  'oneHigher',
  'lower',
  'higher',
  'atMost',
  'atLeast',
  'same',
  'different',
]);
export type Relation = z.infer<typeof RelationSchema>;

const StepSchema = z.union([z.literal(1), z.literal(-1)]);

const basicConditions = [
  /**
   * The placed card's attribute compared with the card it covers (onCard only); `coveredAttribute` compares with a
   * different attribute of the covered card, e.g. attack at least defense.
   */
  z.object({
    check: z.literal('compareWithCovered'),
    attribute: AttributeNameSchema,
    relation: RelationSchema,
    coveredAttribute: AttributeNameSchema.optional(),
  }),
  /** The player can pay: the placed cards' `attribute` (e.g. cost) adds up to at most their `resource` (e.g. mana). */
  z.object({ check: z.literal('canAfford'), attribute: AttributeNameSchema, resource: IdSchema }),
  z.object({ check: z.literal('attributeIs'), attribute: AttributeNameSchema, value: AttributeValueSchema }),
  /** The covered card's attribute equals a value, e.g. anything may follow an 8 (onCard only). */
  z.object({ check: z.literal('coveredIs'), attribute: AttributeNameSchema, value: AttributeValueSchema }),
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
] as const;

export const BasicConditionSchema = z.discriminatedUnion('check', basicConditions);
export type BasicCondition = z.infer<typeof BasicConditionSchema>;

export const ConditionSchema = z.discriminatedUnion('check', [
  ...basicConditions,
  /** At least one of these must hold, e.g. same suit, or same rank, or an 8. One level deep. */
  z.object({ check: z.literal('anyOf'), options: z.array(BasicConditionSchema).min(2).max(LIMITS.rulesPerTrigger) }),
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
  /** Moves the cards that just landed to another zone, e.g. a spell to the graveyard once it has worked. */
  z.object({ effect: z.literal('moveLandedTo'), toZone: IdSchema }),
  /** The player who played the cards draws from a deck. */
  z.object({ effect: z.literal('draw'), deckId: IdSchema, count: z.int().min(1).max(LIMITS.cardsPerPlay) }),
  /** Changes a resource of the player who played the cards (`self`) or of every other player (`others`). */
  z.object({
    effect: z.literal('changeResource'),
    resource: IdSchema,
    amount: z.int().min(-LIMITS.scoreStep).max(LIMITS.scoreStep),
    who: z.enum(['self', 'others']).default('self'),
  }),
  /** The player pays the placed cards' `attribute` (e.g. cost) from their `resource` (e.g. mana). */
  z.object({ effect: z.literal('pay'), attribute: AttributeNameSchema, resource: IdSchema }),
  /** Turn effects (need a turn setup): the next player loses their turn, or play changes direction. */
  z.object({ effect: z.literal('skipNextPlayer') }),
  z.object({ effect: z.literal('reverseTurnOrder') }),
  /** The next player draws cards from a deck, and optionally loses their turn too. */
  z.object({
    effect: z.literal('nextPlayerDraws'),
    deckId: IdSchema,
    count: z.int().min(1).max(LIMITS.cardsPerPlay),
    andSkips: z.boolean().default(false),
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
    /** Effects fire only when these also hold; unlike `require`, they never refuse a move (e.g. "if it is a Queen"). */
    when: z.array(ConditionSchema).max(LIMITS.rulesPerTrigger).default([]),
    then: z.array(EffectSchema).max(LIMITS.rulesPerTrigger).default([]),
    /** Which side's values the checks read: the side showing (default), or always the front or back. */
    side: z.enum(['shown', 'front', 'back']).default('shown'),
  })
  .refine(
    (trigger) => trigger.on === 'onCard' || ![...trigger.require, ...trigger.when].flatMap(flatten).some(readsCovered),
    {
      message: 'only onCard triggers can read the covered card',
    },
  );
export type Trigger = z.infer<typeof TriggerSchema>;
export type TriggerInput = z.input<typeof TriggerSchema>;

/** Every basic condition inside a condition, including those inside anyOf. */
export const flatten = (condition: Condition): BasicCondition[] =>
  condition.check === 'anyOf' ? condition.options : [condition];

const readsCovered = (condition: BasicCondition) =>
  condition.check === 'compareWithCovered' || condition.check === 'coveredIs';

/** Effects on players and turns rather than on the board; the table applies them. */
export type PlayerEffect = Extract<Effect, { effect: 'pay' | 'draw' | 'changeResource' }>;
export type TableEffect =
  PlayerEffect | Extract<Effect, { effect: 'skipNextPlayer' | 'reverseTurnOrder' | 'nextPlayerDraws' }>;
const TABLE_EFFECTS: ReadonlySet<Effect['effect']> = new Set([
  'skipNextPlayer',
  'reverseTurnOrder',
  'nextPlayerDraws',
  'draw',
  'changeResource',
  'pay',
]);
export const isTableEffect = (effect: Effect): effect is TableEffect => TABLE_EFFECTS.has(effect.effect);
