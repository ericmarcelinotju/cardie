import type { SessionView } from '@tabletop/engine';

/** The in-game area for one game; the session screen owns the header and lobby around it. */
export interface GameScreen {
  readonly element: HTMLElement;
  update(view: SessionView): void;
  dispose(): void;
}
