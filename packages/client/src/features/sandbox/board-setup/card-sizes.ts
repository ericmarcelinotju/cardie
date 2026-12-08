import type { CardSize } from '@tabletop/engine';

/** Common printed card sizes in centimetres (portrait unless named otherwise). */
export const CARD_SIZES = {
  poker: { width: 6.3, height: 8.8 },
  bridge: { width: 5.7, height: 8.9 },
  standardAmerican: { width: 5.6, height: 8.7 },
  standardEuro: { width: 5.9, height: 9.2 },
  miniAmerican: { width: 4.1, height: 6.3 },
  miniEuro: { width: 4.4, height: 6.8 },
  tarot: { width: 7, height: 12 },
  jumbo: { width: 8.9, height: 12.7 },
  square: { width: 7, height: 7 },
  landscape: { width: 8.8, height: 6.3 },
  wideLandscape: { width: 12, height: 7 },
} as const satisfies Record<string, CardSize>;

export type CardSizeName = keyof typeof CARD_SIZES;

export function sizeName(size: CardSize): CardSizeName | null {
  const match = Object.entries(CARD_SIZES).find(([, s]) => s.width === size.width && s.height === size.height);
  return match ? (match[0] as CardSizeName) : null;
}
