import type { PlayerId } from '../board/board';

export interface TurnView {
  order: PlayerId[];
  current: PlayerId | null;
  /** Who played last this round; null at the start of a round. */
  lastPlayer: PlayerId | null;
}

/** Seat-order turns with rounds: a round ends when everyone but the last player has passed in a row. */
export class TurnOrder {
  private index: number;
  private lastPlayer: PlayerId | null = null;
  private passesInRow = 0;

  constructor(
    private readonly order: PlayerId[],
    first: PlayerId,
  ) {
    this.index = Math.max(0, order.indexOf(first));
  }

  get current(): PlayerId | null {
    return this.order[this.index] ?? null;
  }

  isLeading(player: PlayerId): boolean {
    return this.lastPlayer === null || this.lastPlayer === player;
  }

  played(player: PlayerId): void {
    this.lastPlayer = player;
    this.passesInRow = 0;
    this.advance();
  }

  /** Returns true when this pass ends the round; the last player then leads a fresh round. */
  passed(): boolean {
    this.passesInRow++;
    const leader = this.lastPlayer;
    if (leader === null || this.passesInRow < this.order.length - 1) {
      this.advance();
      return false;
    }
    this.index = this.order.indexOf(leader);
    this.lastPlayer = null;
    this.passesInRow = 0;
    return true;
  }

  remove(player: PlayerId): void {
    const removed = this.order.indexOf(player);
    if (removed === -1) return;
    this.order.splice(removed, 1);
    if (removed < this.index) this.index--;
    if (this.index >= this.order.length) this.index = 0;
    if (this.lastPlayer === player) {
      this.lastPlayer = null;
      this.passesInRow = 0;
    }
  }

  view(): TurnView {
    return { order: [...this.order], current: this.current, lastPlayer: this.lastPlayer };
  }

  private advance(): void {
    this.index = (this.index + 1) % Math.max(1, this.order.length);
  }
}
