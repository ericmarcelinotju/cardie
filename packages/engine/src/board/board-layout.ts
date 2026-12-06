import { z } from 'zod';
import { TagSchema } from '../card/card';
import { IdSchema } from '../deck/deck-definition';
import { LIMITS } from '../shared/limits';
import { TriggerSchema } from '../trigger/trigger';

const GridCoordinateSchema = z
  .int()
  .min(0)
  .max(LIMITS.boardGridSize - 1);

export const ZonePermissionSchema = z.enum(['anyone', 'host']);
export type ZonePermission = z.infer<typeof ZonePermissionSchema>;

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
});
export type Zone = z.infer<typeof ZoneSchema>;
export type ZoneInput = z.input<typeof ZoneSchema>;
export type ZoneId = string;

export const BoardLayoutSchema = z
  .object({
    zones: z.array(ZoneSchema).min(1).max(LIMITS.zonesPerBoard),
    triggers: z.array(TriggerSchema).max(LIMITS.triggersPerBoard).default([]),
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
    for (const trigger of layout.triggers) {
      const targets = [...trigger.zones, ...trigger.then.flatMap((e) => (e.effect === 'collectRun' ? [e.toZone] : []))];
      for (const zoneId of targets.filter((id) => !ids.has(id))) {
        ctx.addIssue({ code: 'custom', message: `trigger "${trigger.name}" names unknown zone "${zoneId}"` });
      }
    }
  });
export type BoardLayout = z.infer<typeof BoardLayoutSchema>;
export type BoardLayoutInput = z.input<typeof BoardLayoutSchema>;
