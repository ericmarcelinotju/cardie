import { z } from 'zod';
import { AttributeNameSchema, TagSchema } from '../card/card';
import { IdSchema } from '../deck/deck-definition';
import { LIMITS } from '../shared/limits';
import { CombinationSchema } from '../trigger/combination';
import { flatten, TriggerSchema } from '../trigger/trigger';
import { TurnConfigSchema } from './turn-config';

const GridCoordinateSchema = z
  .int()
  .min(0)
  .max(LIMITS.boardGridSize - 1);

export const ZonePermissionSchema = z.enum(['anyone', 'host']);
export type ZonePermission = z.infer<typeof ZonePermissionSchema>;

/** Whether players may take cards from this zone into their hand: never, only the top card, or any card. */
export const ZoneTakeSchema = z.enum(['no', 'top', 'any']);
export type ZoneTake = z.infer<typeof ZoneTakeSchema>;

export const ZoneDisplaySchema = z.enum(['stack', 'fan', 'cascade']);
export type ZoneDisplay = z.infer<typeof ZoneDisplaySchema>;

export const ZoneSchema = z.object({
  id: IdSchema,
  name: z.string().trim().min(1).max(LIMITS.nameLength),
  col: GridCoordinateSchema,
  row: GridCoordinateSchema,
  /** null = unlimited */
  capacity: z.int().min(1).max(LIMITS.cardsPerZone).nullable(),
  faceUp: z.boolean(),
  placeableBy: ZonePermissionSchema,
  /** Empty = accepts any card; otherwise the card needs at least one of these tags. */
  acceptsTags: z.array(TagSchema).max(LIMITS.tagsPerCard).default([]),
  /** How the zone's cards are drawn: piled up, spread sideways, or overlapping downwards like solitaire. */
  display: ZoneDisplaySchema.default('fan'),
  takeable: ZoneTakeSchema.default('no'),
});
export type Zone = z.infer<typeof ZoneSchema>;
export type ZoneInput = z.input<typeof ZoneSchema>;
export type ZoneId = string;

/** A number every player has, e.g. mana or life; shown to everyone. */
export const ResourceSchema = z.object({
  id: IdSchema,
  name: z.string().trim().min(1).max(LIMITS.nameLength),
  start: z.int().min(-LIMITS.scoreStep).max(LIMITS.scoreStep).default(0),
  /** A player whose resource falls to this or below is out; the last player left wins. */
  loseAt: z.int().min(-LIMITS.scoreStep).max(LIMITS.scoreStep).optional(),
  /** At the start of each of a player's turns: add `amount`, or set the resource to `amount`. */
  eachTurn: z
    .object({ mode: z.enum(['add', 'set']), amount: z.int().min(-LIMITS.scoreStep).max(LIMITS.scoreStep) })
    .optional(),
});
export type Resource = z.infer<typeof ResourceSchema>;

/** A table card whose `counter` (e.g. damage) reaches its `attribute` (e.g. defense) moves to `toZone`. */
export const DefeatRuleSchema = z.object({
  counter: AttributeNameSchema,
  attribute: AttributeNameSchema,
  toZone: IdSchema,
});
export type DefeatRule = z.infer<typeof DefeatRuleSchema>;

/**
 * Battles between table cards in `zones`: a card upright (rotated 0° or 180°) fights with `defense.upright`, a card
 * turned sideways with `defense.turned`. See `table/combat.ts` for who is destroyed and who takes damage.
 */
export const CombatSchema = z.object({
  zones: z.array(IdSchema).min(1).max(LIMITS.zonesPerBoard),
  attack: AttributeNameSchema,
  defense: z.object({ upright: AttributeNameSchema, turned: AttributeNameSchema }),
  destroyTo: IdSchema,
  /** Battle damage comes off this resource (e.g. life); unset = no damage. */
  damage: IdSchema.optional(),
});
export type Combat = z.infer<typeof CombatSchema>;

export const BoardLayoutSchema = z
  .object({
    zones: z.array(ZoneSchema).min(1).max(LIMITS.zonesPerBoard),
    triggers: z.array(TriggerSchema).max(LIMITS.triggersPerBoard).default([]),
    combinations: z.array(CombinationSchema).max(LIMITS.combinationsPerBoard).default([]),
    turns: TurnConfigSchema.optional(),
    resources: z.array(ResourceSchema).max(LIMITS.resourcesPerBoard).default([]),
    defeat: z.array(DefeatRuleSchema).max(LIMITS.resourcesPerBoard).default([]),
    combat: CombatSchema.optional(),
  })
  .superRefine((layout, ctx) => {
    const ids = new Set<string>();
    const cells = new Set<string>();
    for (const zone of layout.zones) {
      if (ids.has(zone.id)) ctx.addIssue({ code: 'custom', message: `duplicate zone id "${zone.id}"` });
      const cell = `${zone.col},${zone.row}`;
      if (cells.has(cell)) ctx.addIssue({ code: 'custom', message: `two zones share grid cell ${cell}` });
      ids.add(zone.id);
      cells.add(cell);
    }
    const resourceIds = new Set(layout.resources.map((resource) => resource.id));
    const named = layout.triggers.flatMap((trigger) => [
      ...[...trigger.require, ...trigger.when]
        .flatMap(flatten)
        .flatMap((c) => (c.check === 'canAfford' ? [c.resource] : [])),
      ...trigger.then.flatMap((e) => (e.effect === 'pay' || e.effect === 'changeResource' ? [e.resource] : [])),
    ]);
    if (layout.combat?.damage) named.push(layout.combat.damage);
    for (const id of named.filter((resource) => !resourceIds.has(resource))) {
      ctx.addIssue({ code: 'custom', message: `a trigger names unknown resource "${id}"` });
    }
    const combinationNames = new Set(layout.combinations.map((combination) => combination.name));
    for (const trigger of layout.triggers) {
      const targets = [...trigger.zones, ...trigger.then.flatMap((e) => ('toZone' in e ? [e.toZone] : []))];
      for (const zoneId of targets.filter((id) => !ids.has(id))) {
        ctx.addIssue({ code: 'custom', message: `trigger "${trigger.name}" names unknown zone "${zoneId}"` });
      }
      const names = [...trigger.require, ...trigger.when]
        .flatMap(flatten)
        .flatMap((c) => (c.check === 'combination' ? c.names : []));
      for (const name of names.filter((n) => !combinationNames.has(n))) {
        ctx.addIssue({ code: 'custom', message: `trigger "${trigger.name}" names unknown combination "${name}"` });
      }
    }
    const allPass = layout.turns?.whenAllPass;
    const tricks = layout.turns?.tricks;
    const turnZones = [
      ...(allPass ? [...allPass.clearZones, allPass.toZone] : []),
      ...(tricks ? [tricks.zone, tricks.toZone] : []),
    ];
    const combatZones = layout.combat ? [...layout.combat.zones, layout.combat.destroyTo] : [];
    for (const zoneId of [...turnZones, ...combatZones, ...layout.defeat.map((rule) => rule.toZone)]) {
      if (!ids.has(zoneId)) ctx.addIssue({ code: 'custom', message: `turns name unknown zone "${zoneId}"` });
    }
  });
export type BoardLayout = z.infer<typeof BoardLayoutSchema>;
export type BoardLayoutInput = z.input<typeof BoardLayoutSchema>;
