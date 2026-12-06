import type { PlayingCard } from '../playing-cards/playing-card';
import { byPower, cardPower, rankValue } from './big-two-ranking';

export const FIVE_CARD_KINDS = ['straight', 'flush', 'fullHouse', 'fourOfAKind', 'straightFlush'] as const;
export type CombinationKind = 'single' | 'pair' | 'triple' | (typeof FIVE_CARD_KINDS)[number];

export interface Combination {
  kind: CombinationKind;
  size: number;
  /** Compares combinations of the same kind. */
  power: number;
}

/** The combination these cards form, or null if they form none. */
export function classify(cards: PlayingCard[]): Combination | null {
  const sorted = [...cards].sort(byPower);
  const highest = sorted.at(-1);
  if (!highest) return null;
  switch (sorted.length) {
    case 1:
      return { kind: 'single', size: 1, power: cardPower(highest) };
    case 2:
      return allSameRank(sorted) ? { kind: 'pair', size: 2, power: cardPower(highest) } : null;
    case 3:
      return allSameRank(sorted) ? { kind: 'triple', size: 3, power: rankValue(highest.rank) } : null;
    case 5:
      return classifyFive(sorted);
    default:
      return null;
  }
}

/** True when `next` may be played on top of `current`. */
export function beats(next: Combination, current: Combination): boolean {
  if (next.size !== current.size) return false;
  if (next.size === 5 && next.kind !== current.kind) {
    return FIVE_CARD_KINDS.indexOf(next.kind as never) > FIVE_CARD_KINDS.indexOf(current.kind as never);
  }
  return next.kind === current.kind && next.power > current.power;
}

function classifyFive(sorted: PlayingCard[]): Combination | null {
  const flush = sorted.every((card) => card.suit === sorted[0]?.suit);
  const straight = isStraight(sorted);
  const highestPower = cardPower(sorted[4] as PlayingCard);
  if (straight && flush) return five('straightFlush', highestPower);
  const groups = rankGroups(sorted);
  if (groups[0]?.count === 4) return five('fourOfAKind', groups[0].rankValue);
  if (groups[0]?.count === 3 && groups[1]?.count === 2) return five('fullHouse', groups[0].rankValue);
  if (flush) return five('flush', highestPower);
  if (straight) return five('straight', highestPower);
  return null;
}

const five = (kind: CombinationKind, power: number): Combination => ({ kind, size: 5, power });

/** Natural runs only (A can be low or high); runs cannot wrap past K-A-2. */
function isStraight(cards: PlayingCard[]): boolean {
  const ranks = cards.map((card) => card.rank as number).sort((a, b) => a - b);
  if (new Set(ranks).size !== 5) return false;
  const consecutive = ranks.every((rank, i) => i === 0 || rank === (ranks[i - 1] as number) + 1);
  const tenToAce = ranks.join() === '1,10,11,12,13';
  return consecutive || tenToAce;
}

function allSameRank(cards: PlayingCard[]): boolean {
  return cards.every((card) => card.rank === cards[0]?.rank);
}

function rankGroups(cards: PlayingCard[]): { rankValue: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const card of cards) counts.set(rankValue(card.rank), (counts.get(rankValue(card.rank)) ?? 0) + 1);
  return [...counts.entries()].map(([value, count]) => ({ rankValue: value, count })).sort((a, b) => b.count - a.count);
}
