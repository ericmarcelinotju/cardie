/** A game's own form for choosing and tuning it before the table is made. */
export interface GameSetup {
  readonly element: HTMLElement;
  /** The configuration to send with the new table, or why it cannot be used yet. */
  config(): { ok: true; config: unknown } | { ok: false; error: string };
}
