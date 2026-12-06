import { LIMITS } from '../shared/limits';

/**
 * Pictures registered at a table, stored once and referred to by id, so views stay small:
 * clients receive each picture once instead of with every update.
 */
export class AssetStore {
  private readonly idBySource = new Map<string, string>();
  private readonly sourceById = new Map<string, string>();

  /** Returns the id for this picture, or null when the table already holds the maximum. */
  add(source: string): string | null {
    const existing = this.idBySource.get(source);
    if (existing) return existing;
    if (this.sourceById.size >= LIMITS.imagesPerTable) return null;
    const id = `asset-${this.sourceById.size + 1}`;
    this.idBySource.set(source, id);
    this.sourceById.set(id, source);
    return id;
  }

  all(): Record<string, string> {
    return Object.fromEntries(this.sourceById);
  }
}
