import { z } from 'zod';
import type { CardView } from '../../card/card';
import type { GameModule, PlayerId } from '../../session/game-module';
import { showPlayingCard } from '../playing-cards/playing-card';
import { currentPlayer, pass, playCards, removeSeat, setupBigTwo, type BigTwoState } from './big-two-game';
import type { CombinationKind } from './combination';

export const BigTwoActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('play'), cardIds: z.array(z.string().max(10)).min(1).max(5) }),
  z.object({ type: z.literal('pass') }),
]);
export type BigTwoAction = z.infer<typeof BigTwoActionSchema>;

export interface BigTwoView {
  hand: CardView[];
  handCounts: Record<PlayerId, number>;
  seatOrder: PlayerId[];
  turn: PlayerId | null;
  lastPlay: { by: PlayerId; cards: CardView[]; kind: CombinationKind } | null;
  /** Card you must include in the opening play, if it is yours. */
  openingCard: CardView | null;
  winner: PlayerId | null;
}

export const bigTwo: GameModule<BigTwoState, BigTwoAction, BigTwoView> = {
  id: 'big-two',
  name: 'Big Two',
  players: { min: 2, max: 4 },
  actionSchema: BigTwoActionSchema,
  setup: setupBigTwo,
  act: (state, actor, action) =>
    action.type === 'play' ? playCards(state, actor, action.cardIds) : pass(state, actor),
  viewFor(state, viewer) {
    const hand = state.hands.get(viewer) ?? [];
    const opening = hand.find((card) => card.id === state.openingCardId);
    return {
      hand: hand.map(showPlayingCard),
      handCounts: Object.fromEntries([...state.hands].map(([id, cards]) => [id, cards.length])),
      seatOrder: state.seats.map((seat) => seat.id),
      turn: state.winner ? null : (currentPlayer(state) ?? null),
      lastPlay: state.lastPlay && {
        by: state.lastPlay.by,
        cards: state.lastPlay.cards.map(showPlayingCard),
        kind: state.lastPlay.combination.kind,
      },
      openingCard: opening ? showPlayingCard(opening) : null,
      winner: state.winner,
    };
  },
  outcome: (state) => (state.winner ? { winners: [state.winner] } : null),
  removePlayer: removeSeat,
};
