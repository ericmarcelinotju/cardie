import type { GameId } from '@tabletop/engine';
import type { CardImages } from '../shared/card-images';
import type { TableConnection } from '../shared/network';
import type { GameScreen } from './session/game-screen';
import { SandboxScreen } from './sandbox/sandbox-screen';

export type GameScreenFactory = (connection: TableConnection, images: CardImages) => GameScreen;

/** Games the client can draw. A game missing here cannot be picked in the lobby yet. */
export const GAME_SCREENS: Partial<Record<GameId, GameScreenFactory>> = {
  sandbox: (connection, images) => new SandboxScreen(connection, images),
};

export const playableGames = (): GameId[] => Object.keys(GAME_SCREENS) as GameId[];
