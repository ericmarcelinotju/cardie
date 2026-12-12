import type { z } from 'zod';
import type { PlayerId } from '../board/board';
import type { RandomSource } from '../shared/random';
import type { Result } from '../shared/result';

export type { PlayerId };

export interface Seat {
  id: PlayerId;
  nickname: string;
}

export interface Outcome {
  winners: PlayerId[];
}

/**
 * The rules of one game. The session handles lobby, players and turns of the network;
 * a module only knows its own state. Methods mutate `state` in place.
 */
export interface GameModule<State, Action, View, Config = never> {
  readonly id: string;
  readonly name: string;
  readonly players: { min: number; max: number };
  readonly actionSchema: z.ZodType<Action>;
  /** Games chosen and tuned before the room exists (e.g. a sandbox preset) accept this before they start. */
  readonly configSchema?: z.ZodType<Config>;
  /** The name and setup notes players see for a configured game, in place of the module's own name. */
  describe?(config: Config): { name: string; description: string };
  setup(seats: Seat[], random: RandomSource, config: Config | null): State;
  act(state: State, actor: PlayerId, action: Action): Result<string>;
  viewFor(state: State, viewer: PlayerId): View;
  outcome(state: State): Outcome | null;
  /** Public pictures by id, sent to each player once; views refer to them by id. */
  assets?(state: State): Record<string, string>;
  /** Games without this end when a player leaves mid-game. */
  removePlayer?(state: State, player: PlayerId): void;
}

export type AnyGameModule = GameModule<unknown, unknown, unknown, unknown>;
