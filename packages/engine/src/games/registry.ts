import type { AnyGameModule } from '../session/game-module';
import { bigTwo } from './big-two/big-two-module';
import { sandbox } from './sandbox/sandbox-module';
import { spider } from './spider/spider-module';

export const GAMES = {
  sandbox: sandbox as AnyGameModule,
  'big-two': bigTwo as AnyGameModule,
  spider: spider as AnyGameModule,
} as const;

export type GameId = keyof typeof GAMES;
export const GAME_IDS = Object.keys(GAMES) as [GameId, ...GameId[]];
