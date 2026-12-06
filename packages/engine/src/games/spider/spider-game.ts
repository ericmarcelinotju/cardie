import type { PlayerId } from '../../session/game-module';
import type { RandomSource } from '../../shared/random';
import { fail, ok, type Result } from '../../shared/result';
import { shuffleWithOpaqueIds, suitRuns, type PlayingCard, type Suit } from '../playing-cards/playing-card';

export const PILE_COUNT = 10;
export const RUNS_TO_WIN = 8;
const SUITS_IN_PLAY: Suit[] = Array(RUNS_TO_WIN).fill('spades');
const KING = 13;
const ACE = 1;

export type SpiderError =
  | 'GAME_OVER'
  | 'NOT_YOUR_GAME'
  | 'UNKNOWN_CARD'
  | 'CARD_NOT_MOVABLE'
  | 'ILLEGAL_MOVE'
  | 'STOCK_EMPTY'
  | 'EMPTY_PILE_BLOCKS_DEAL';

export interface Pile {
  cards: PlayingCard[];
  /** Cards from this index up are face up. */
  faceUpFrom: number;
}

export interface SpiderState {
  player: PlayerId;
  tableau: Pile[];
  stock: PlayingCard[];
  completedRuns: number;
  moves: number;
}

export function setupSpider(player: PlayerId, random: RandomSource): SpiderState {
  const deck = shuffleWithOpaqueIds(suitRuns(SUITS_IN_PLAY), random);
  const tableau = Array.from({ length: PILE_COUNT }, (_, index) => {
    const cards = deck.splice(0, index < 4 ? 6 : 5);
    return { cards, faceUpFrom: cards.length - 1 };
  });
  return { player, tableau, stock: deck, completedRuns: 0, moves: 0 };
}

export const isWon = (state: SpiderState): boolean => state.completedRuns === RUNS_TO_WIN;

/** Moves the card and everything on top of it to another pile. */
export function moveRun(state: SpiderState, actor: PlayerId, cardId: string, toPile: number): Result<SpiderError> {
  const denied = checkPlayer(state, actor);
  if (denied) return denied;
  const from = findCard(state, cardId);
  if (!from) return fail('UNKNOWN_CARD');
  const source = state.tableau[from.pile] as Pile;
  const run = source.cards.slice(from.index);
  if (from.index < source.faceUpFrom || !isOrderedRun(run)) return fail('CARD_NOT_MOVABLE');
  const target = state.tableau[toPile];
  if (!target || toPile === from.pile || !canPlaceOn(target, run[0] as PlayingCard)) return fail('ILLEGAL_MOVE');

  source.cards.splice(from.index);
  target.cards.push(...run);
  state.moves++;
  settle(state, source);
  settle(state, target);
  return ok();
}

/** Deals one face-up card onto every pile. */
export function dealRow(state: SpiderState, actor: PlayerId): Result<SpiderError> {
  const denied = checkPlayer(state, actor);
  if (denied) return denied;
  if (state.stock.length === 0) return fail('STOCK_EMPTY');
  if (state.tableau.some((pile) => pile.cards.length === 0)) return fail('EMPTY_PILE_BLOCKS_DEAL');
  for (const pile of state.tableau) pile.cards.push(state.stock.pop() as PlayingCard);
  state.moves++;
  state.tableau.forEach((pile) => settle(state, pile));
  return ok();
}

function checkPlayer(state: SpiderState, actor: PlayerId): Result<SpiderError> | null {
  if (isWon(state)) return fail('GAME_OVER');
  return actor === state.player ? null : fail('NOT_YOUR_GAME');
}

function findCard(state: SpiderState, cardId: string): { pile: number; index: number } | null {
  for (const [pile, { cards }] of state.tableau.entries()) {
    const index = cards.findIndex((card) => card.id === cardId);
    if (index !== -1) return { pile, index };
  }
  return null;
}

/** Same suit, each card one rank below the previous. */
function isOrderedRun(cards: PlayingCard[]): boolean {
  return cards.every(
    (card, i) => i === 0 || (card.suit === cards[i - 1]?.suit && card.rank === (cards[i - 1]?.rank ?? 0) - 1),
  );
}

function canPlaceOn(pile: Pile, card: PlayingCard): boolean {
  const top = pile.cards.at(-1);
  return !top || top.rank === card.rank + 1;
}

/** Clears a completed K→A run, then turns the new top card face up. */
function settle(state: SpiderState, pile: Pile): void {
  const lastThirteen = pile.cards.slice(-KING);
  const completed =
    lastThirteen.length === KING &&
    lastThirteen[0]?.rank === KING &&
    lastThirteen.at(-1)?.rank === ACE &&
    pile.cards.length - KING >= pile.faceUpFrom &&
    isOrderedRun(lastThirteen);
  if (completed) {
    pile.cards.splice(-KING);
    state.completedRuns++;
  }
  if (pile.faceUpFrom >= pile.cards.length) pile.faceUpFrom = Math.max(0, pile.cards.length - 1);
}
