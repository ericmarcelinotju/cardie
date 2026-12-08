import { CardSizeSchema } from '@tabletop/engine';
import { describe, expect, it } from 'vitest';
import { CARD_SIZES, sizeName } from './card-sizes';

describe('card size presets', () => {
  it('are all sizes a deck accepts', () => {
    for (const size of Object.values(CARD_SIZES)) expect(CardSizeSchema.safeParse(size).success).toBe(true);
  });

  it('include square and landscape cards', () => {
    expect(Object.values(CARD_SIZES).some((s) => s.width === s.height)).toBe(true);
    expect(Object.values(CARD_SIZES).some((s) => s.width > s.height)).toBe(true);
  });

  it('name a matching size and leave custom sizes unnamed', () => {
    expect(sizeName({ width: 6.3, height: 8.8 })).toBe('poker');
    expect(sizeName({ width: 6.4, height: 8.8 })).toBeNull();
  });
});
