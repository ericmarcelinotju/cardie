import type { GameId } from '@tabletop/engine';
import type { CardImages } from '../shared/card-images';
import type { TableConnection } from '../shared/network';
import type { GameSetup } from './new-table/game-setup';
import type { GameScreen } from './session/game-screen';
import { GameSetupEditor } from './sandbox/board-setup/game-setup-editor';
import { SandboxScreen } from './sandbox/sandbox-screen';

export type GameScreenFactory = (connection: TableConnection, images: CardImages) => GameScreen;

/** Games the client can draw. A game missing here cannot be picked in the lobby yet. */
export const GAME_SCREENS: Partial<Record<GameId, GameScreenFactory>> = {
  sandbox: (connection, images) => new SandboxScreen(connection, images),
};

/** Games chosen and tuned before their table is made; the rest start as they are. */
export const GAME_SETUPS: Partial<Record<GameId, () => GameSetup>> = {
  sandbox: () => new GameSetupEditor(),
};

export const playableGames = (): GameId[] => Object.keys(GAME_SCREENS) as GameId[];
