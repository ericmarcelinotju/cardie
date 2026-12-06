import { z } from 'zod';
import { AttributeNameSchema, type AttributeValue, type Attributes } from '../card/card';
import { LIMITS } from '../shared/limits';

/**
 * A named set of cards played together, e.g. a pair or a full house. A group matches when every
 * given requirement holds; the matching combination with the highest tier wins.
 */
export const CombinationSchema = z.object({
  name: z.string().trim().min(1).max(LIMITS.nameLength),
  size: z.int().min(1).max(LIMITS.cardsPerPlay),
  /** Every card shares this attribute, e.g. suit for a flush. */
  sameAttribute: AttributeNameSchema.optional(),
  /** How many cards share each value, largest first: [2] = pair, [3, 2] = full house. */
  groups: z
    .object({ attribute: AttributeNameSchema, counts: z.array(z.int().min(1)).min(1).max(LIMITS.cardsPerPlay) })
    .optional(),
  /** Values climb by one with no repeats, e.g. a straight. */
  run: AttributeNameSchema.optional(),
  /** Between combinations of the same size, a higher tier beats a lower one. */
  tier: z.int().min(0).max(100).default(0),
  /** Same combination: the highest value of this attribute wins, among all cards or only the largest group. */
  key: z.object({ attribute: AttributeNameSchema, from: z.enum(['all', 'largestGroup']).default('all') }),
});
export type Combination = z.infer<typeof CombinationSchema>;
export type CombinationInput = z.input<typeof CombinationSchema>;

export interface Classified {
  combination: Combination;
  key: number;
}

/** `cards` are the attributes of the side being read, one per card. */
export function classify(combinations: Combination[], cards: Attributes[]): Classified | null {
  const matches = combinations.filter((combination) => fits(combination, cards));
  const best = matches.sort((a, b) => b.tier - a.tier)[0];
  return best ? { combination: best, key: keyOf(best, cards) } : null;
}

/** Same size required; then tier, then key. */
export function beats(next: Classified, current: Classified): boolean {
  if (next.combination.size !== current.combination.size) return false;
  if (next.combination.tier !== current.combination.tier) return next.combination.tier > current.combination.tier;
  return next.key > current.key;
}

function fits(combination: Combination, cards: Attributes[]): boolean {
  if (cards.length !== combination.size) return false;
  const { sameAttribute, groups, run } = combination;
  if (sameAttribute && new Set(cards.map((card) => valueOf(card, sameAttribute))).size !== 1) return false;
  if (groups && !sameCounts(countsBy(cards, groups.attribute), groups.counts)) return false;
  return !run || isConsecutive(cards, run);
}

function keyOf(combination: Combination, cards: Attributes[]): number {
  const { attribute, from } = combination.key;
  const pool =
    from === 'largestGroup' && combination.groups ? largestGroup(cards, combination.groups.attribute) : cards;
  return Math.max(...pool.map((card) => numberOf(card, attribute)));
}

function largestGroup(cards: Attributes[], attribute: string): Attributes[] {
  const byValue = new Map<AttributeValue | undefined, Attributes[]>();
  for (const card of cards)
    byValue.set(valueOf(card, attribute), [...(byValue.get(valueOf(card, attribute)) ?? []), card]);
  return [...byValue.values()].sort((a, b) => b.length - a.length)[0] ?? [];
}

function countsBy(cards: Attributes[], attribute: string): number[] {
  const counts = new Map<AttributeValue | undefined, number>();
  for (const card of cards) counts.set(valueOf(card, attribute), (counts.get(valueOf(card, attribute)) ?? 0) + 1);
  return [...counts.values()].sort((a, b) => b - a);
}

const sameCounts = (actual: number[], expected: number[]) =>
  actual.length === expected.length && actual.every((count, i) => count === expected[i]);

function isConsecutive(cards: Attributes[], attribute: string): boolean {
  const values = cards.map((card) => valueOf(card, attribute));
  if (values.some((value) => typeof value !== 'number')) return false;
  const sorted = (values as number[]).sort((a, b) => a - b);
  return sorted.every((value, i) => i === 0 || value === (sorted[i - 1] ?? 0) + 1);
}

const valueOf = (card: Attributes, attribute: string): AttributeValue | undefined => card[attribute];
const numberOf = (card: Attributes, attribute: string): number => {
  const value = valueOf(card, attribute);
  return typeof value === 'number' ? value : Number.NEGATIVE_INFINITY;
};
