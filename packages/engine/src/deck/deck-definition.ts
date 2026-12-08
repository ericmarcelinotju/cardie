import { z } from 'zod';
import { CardBackSchema, CardFaceSchema } from '../card/card';
import { CardSizeSchema, DEFAULT_CARD_SIZE } from '../card/card-size';
import { LIMITS } from '../shared/limits';

export const IdSchema = z
  .string()
  .min(1)
  .max(LIMITS.idLength)
  .regex(/^[a-z0-9-]+$/, 'use lowercase letters, digits and dashes');

export const DeckCardEntrySchema = z.object({
  back: CardBackSchema,
  face: CardFaceSchema,
  copies: z.int().min(1).max(LIMITS.copiesPerCard).default(1),
});

export const DeckDefinitionSchema = z
  .object({
    id: IdSchema,
    name: z.string().trim().min(1).max(LIMITS.nameLength),
    size: CardSizeSchema.default(DEFAULT_CARD_SIZE),
    cards: z.array(DeckCardEntrySchema).min(1),
  })
  .refine((deck) => countCards(deck.cards) <= LIMITS.cardsPerDeck, {
    message: `a deck may hold at most ${LIMITS.cardsPerDeck} cards`,
  });

export type DeckDefinition = z.infer<typeof DeckDefinitionSchema>;
export type DeckDefinitionInput = z.input<typeof DeckDefinitionSchema>;

function countCards(entries: { copies: number }[]): number {
  return entries.reduce((sum, entry) => sum + entry.copies, 0);
}
