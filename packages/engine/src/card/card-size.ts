import { z } from 'zod';
import { LIMITS } from '../shared/limits';

const Centimetres = z.number().min(LIMITS.cardSideCm.min).max(LIMITS.cardSideCm.max);

/** A card's printed size in centimetres, so the table can show decks of different shapes side by side. */
export const CardSizeSchema = z.object({ width: Centimetres, height: Centimetres });
export type CardSize = z.infer<typeof CardSizeSchema>;

/** Poker size, the most common playing card. */
export const DEFAULT_CARD_SIZE: CardSize = { width: 6.3, height: 8.8 };
