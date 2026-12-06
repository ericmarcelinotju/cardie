import { randomInt } from 'node:crypto';
import type { RandomSource } from '@tabletop/engine';

/** Unpredictable shuffles, so no player can guess the deck order. */
export const cryptoRandom: RandomSource = { int: (maxExclusive) => randomInt(maxExclusive) };
