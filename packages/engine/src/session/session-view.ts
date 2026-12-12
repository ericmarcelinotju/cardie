import type { Outcome, PlayerId } from './game-module';

export type SessionPhase = 'lobby' | 'playing' | 'finished';

export interface SeatView {
  id: PlayerId;
  nickname: string;
  connected: boolean;
  isHost: boolean;
}

export interface SessionView<GameView = unknown> {
  you: PlayerId;
  phase: SessionPhase;
  game: { id: string; name: string; description: string; minPlayers: number; maxPlayers: number };
  players: SeatView[];
  outcome: Outcome | null;
  /** Set when the last game ended because a player left. */
  abandonedBy: string | null;
  state: GameView | null;
}
