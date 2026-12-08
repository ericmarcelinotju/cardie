import { z } from 'zod';
import { LIMITS } from '../shared/limits';
import type { CardSize } from './card-size';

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

/** A picture for a card side: an uploaded PNG/JPEG/WebP data URL or an https address. */
export const ImageSourceSchema = z
  .string()
  .max(LIMITS.imageLength)
  .regex(
    /^(data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+|https:\/\/[^\s"'<>]+)$/,
    'use an uploaded image or an https URL',
  );

/** One side of a card. Both sides have the same shape, so rules can read either. */
export const CardSideSchema = z.object({
  title: z.string().trim().min(1).max(LIMITS.cardTitleLength),
  text: z.string().max(LIMITS.cardTextLength).default(''),
  tags: z.array(TagSchema).max(LIMITS.tagsPerCard).default([]),
  /** Values that triggers can compare, e.g. { rank: 7, suit: 'spades' }. */
  attributes: AttributesSchema.default({}),
  /** In a definition: the picture itself. On a table: the id of a registered asset. */
  image: z.string().max(LIMITS.imageLength).optional(),
});
export type CardSide = z.infer<typeof CardSideSchema>;
export type CardSideInput = z.input<typeof CardSideSchema>;

/** A definition's side: a picture must be a valid image source. */
export const DefinedSideSchema = CardSideSchema.extend({ image: ImageSourceSchema.optional() });

/** A back may be written as just its title, e.g. "Tier I". */
export const CardBackSchema = z
  .union([z.string().trim().min(1).max(LIMITS.cardBackLength), DefinedSideSchema])
  .transform((back): CardSide => (typeof back === 'string' ? DefinedSideSchema.parse({ title: back }) : back));

export const CardFaceSchema = DefinedSideSchema;
export type CardFace = CardSide;

export type CardId = string;

export interface Card {
  id: CardId;
  /** Public to everyone, e.g. "Tier II" with { tier: 2 }. */
  back: CardSide;
  face: CardSide;
  /** Every card of a deck shares its deck's size; public like the back. */
  size: CardSize;
}

/** A card as seen by one player: the face is missing when that player may not see it. */
export interface CardView {
  id: CardId;
  back: CardSide;
  face: CardSide | null;
  size: CardSize;
}

export type SideChoice = 'shown' | 'front' | 'back';

/** The side whose values a rule reads: the one showing, or a fixed one. */
export function sideOf(card: Card, faceUp: boolean, choice: SideChoice): CardSide {
  if (choice === 'front') return card.face;
  if (choice === 'back') return card.back;
  return faceUp ? card.face : card.back;
}

export const showCard = ({ id, back, face, size }: Card): CardView => ({ id, back, face, size });
export const hideCard = ({ id, back, size }: Card): CardView => ({ id, back, face: null, size });
