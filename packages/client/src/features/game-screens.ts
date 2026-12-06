import type { GameId } from '@tabletop/engine';
import type { TableConnection } from '../shared/network';
import type { GameScreen } from './session/game-screen';
import { SandboxScreen } from './sandbox/sandbox-screen';

export type GameScreenFactory = (connection: TableConnection) => GameScreen;

/** Games the client can draw. A game missing here cannot be picked in the lobby yet. */
export const GAME_SCREENS: Partial<Record<GameId, GameScreenFactory>> = {
  sandbox: (connection) => new SandboxScreen(connection),
};

export const playableGames = (): GameId[] => Object.keys(GAME_SCREENS) as GameId[];
