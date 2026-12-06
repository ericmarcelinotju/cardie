import { z } from 'zod';
import { LIMITS } from '../shared/limits';

export const TagSchema = z.string().trim().min(1).max(LIMITS.nameLength);

export const AttributeNameSchema = z
  .string()
  .min(1)
  .max(LIMITS.idLength)
  .regex(/^[a-z][a-z0-9-]*$/, 'use lowercase letters, digits and dashes');
export const AttributeValueSchema = z.union([z.number().finite(), z.string().trim().min(1).max(LIMITS.nameLength)]);
export type AttributeValue = z.infer<typeof AttributeValueSchema>;

export const AttributesSchema = z
  .record(AttributeNameSchema, AttributeValueSchema)
  .refine((attributes) => Object.keys(attributes).length <= LIMITS.attributesPerCard, {
    message: `at most ${LIMITS.attributesPerCard} attributes per card`,
  });
export type Attributes = z.infer<typeof AttributesSchema>;

export const CardFaceSchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.cardTitleLength),
  text: z.string().max(LIMITS.cardTextLength).default(''),
  tags: z.array(TagSchema).max(LIMITS.tagsPerCard).default([]),
  /** Values that triggers can compare, e.g. { rank: 7, suit: 'spades' }. */
  attributes: AttributesSchema.default({}),
});
export type CardFace = z.infer<typeof CardFaceSchema>;

export type CardId = string;

export interface Card {
  id: CardId;
  /** What everyone can see on the back, e.g. "Tier II". */
  back: string;
  face: CardFace;
}

/** A card as seen by one player: the face is missing when that player may not see it. */
export interface CardView {
  id: CardId;
  back: string;
  face: CardFace | null;
}

export const showCard = (card: Card): CardView => ({ id: card.id, back: card.back, face: card.face });
export const hideCard = (card: Card): CardView => ({ id: card.id, back: card.back, face: null });
