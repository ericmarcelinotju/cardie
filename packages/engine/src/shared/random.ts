/** Source of randomness, injected so servers can use a secure source and tests a predictable one. */
export interface RandomSource {
  /** Integer in [0, maxExclusive). */
  int(maxExclusive: number): number;
}

/** Fisher–Yates shuffle. */
export function shuffleInPlace<T>(items: T[], random: RandomSource): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = random.int(i + 1);
    [items[i], items[j]] = [items[j] as T, items[i] as T];
  }
}
