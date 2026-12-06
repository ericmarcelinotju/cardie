/** Card pictures sent by the server once per table; card sides refer to them by id. */
export class CardImages {
  private readonly sources = new Map<string, string>();
  private readonly loaded = new Map<string, HTMLImageElement>();
  private readonly listeners = new Set<() => void>();

  add(assets: Record<string, string>): void {
    for (const [id, source] of Object.entries(assets)) {
      if (this.sources.get(id) === source) continue;
      this.sources.set(id, source);
      this.loaded.delete(id);
      const image = new Image();
      image.onload = () => {
        this.loaded.set(id, image);
        this.listeners.forEach((listener) => listener());
      };
      image.src = source;
    }
  }

  /** The address to show in an <img>, available before the picture finishes loading. */
  source(id: string | undefined): string | null {
    return id === undefined ? null : (this.sources.get(id) ?? null);
  }

  /** The decoded picture, for drawing on a canvas; null until it has loaded. */
  image(id: string | undefined): HTMLImageElement | null {
    return id === undefined ? null : (this.loaded.get(id) ?? null);
  }

  /** Calls back whenever a picture finishes loading; returns the unsubscribe function. */
  onLoad(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
