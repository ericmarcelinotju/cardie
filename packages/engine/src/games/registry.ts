import type { AnyGameModule } from '../session/game-module';
import { sandbox } from './sandbox/sandbox-module';

/** Every game is a sandbox table set up from data (zones, decks, triggers, turns); new modules plug in here. */
export const GAMES = {
  sandbox: sandbox as AnyGameModule,
} as const;

export type GameId = keyof typeof GAMES;
export const GAME_IDS = Object.keys(GAMES) as [GameId, ...GameId[]];
