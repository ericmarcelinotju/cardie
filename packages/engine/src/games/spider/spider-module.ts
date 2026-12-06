import { z } from 'zod';
import type { CardView } from '../../card/card';
import type { GameModule } from '../../session/game-module';
import { hidePlayingCard, showPlayingCard } from '../playing-cards/playing-card';
import { dealRow, isWon, moveRun, PILE_COUNT, RUNS_TO_WIN, setupSpider, type SpiderState } from './spider-game';

export const SpiderActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('move'),
    cardId: z.string().max(10),
    toPile: z
      .int()
      .min(0)
      .max(PILE_COUNT - 1),
  }),
  z.object({ type: z.literal('deal') }),
]);
export type SpiderAction = z.infer<typeof SpiderActionSchema>;

export interface SpiderView {
  tableau: { cards: (CardView & { faceUp: boolean })[] }[];
  dealsLeft: number;
  completedRuns: number;
  runsToWin: number;
  moves: number;
}

export const spider: GameModule<SpiderState, SpiderAction, SpiderView> = {
  id: 'spider',
  name: 'Spider Solitaire',
  players: { min: 1, max: 1 },
  actionSchema: SpiderActionSchema,
  setup: (seats, random) => setupSpider(seats[0]?.id ?? '', random),
  act: (state, actor, action) =>
    action.type === 'deal' ? dealRow(state, actor) : moveRun(state, actor, action.cardId, action.toPile),
  viewFor: (state) => ({
    tableau: state.tableau.map((pile) => ({
      cards: pile.cards.map((card, index) => {
        const faceUp = index >= pile.faceUpFrom;
        return { ...(faceUp ? showPlayingCard(card) : hidePlayingCard(card)), faceUp };
      }),
    })),
    dealsLeft: state.stock.length / PILE_COUNT,
    completedRuns: state.completedRuns,
    runsToWin: RUNS_TO_WIN,
    moves: state.moves,
  }),
  outcome: (state) => (isWon(state) ? { winners: [state.player] } : null),
};
