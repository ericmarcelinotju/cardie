import type { PlayerId, Seat } from '../../session/game-module';
import type { RandomSource } from '../../shared/random';
import { fail, ok, type Result } from '../../shared/result';
import { shuffledDeck, type PlayingCard } from '../playing-cards/playing-card';
import { byPower, lowestCard } from './big-two-ranking';
import { beats, classify, type Combination } from './combination';

export const CARDS_PER_PLAYER = 13;

export type BigTwoError =
  | 'GAME_OVER'
  | 'NOT_YOUR_TURN'
  | 'CARDS_NOT_IN_HAND'
  | 'INVALID_COMBINATION'
  | 'MUST_PLAY_OPENING_CARD'
  | 'DOES_NOT_BEAT'
  | 'CANNOT_PASS_WHEN_LEADING';

export interface Play {
  by: PlayerId;
  cards: PlayingCard[];
  combination: Combination;
}

export interface BigTwoState {
  seats: Seat[];
  hands: Map<PlayerId, PlayingCard[]>;
  turn: number;
  /** The play to beat; null when the current player leads. */
  lastPlay: Play | null;
  /** The lowest dealt card (3♦ in a 4-player game) must be in the first play. */
  openingCardId: string | null;
  winner: PlayerId | null;
}

export function setupBigTwo(seats: Seat[], random: RandomSource): BigTwoState {
  const deck = shuffledDeck(random);
  const hands = new Map(seats.map((seat) => [seat.id, deck.splice(0, CARDS_PER_PLAYER).sort(byPower)]));
  const opening = lowestCard([...hands.values()].flat()) as PlayingCard;
  const firstPlayer = seats.findIndex((seat) => hands.get(seat.id)?.some((card) => card.id === opening.id));
  return { seats, hands, turn: firstPlayer, lastPlay: null, openingCardId: opening.id, winner: null };
}

export const currentPlayer = (state: BigTwoState): PlayerId | undefined => state.seats[state.turn]?.id;

export function playCards(state: BigTwoState, actor: PlayerId, cardIds: string[]): Result<BigTwoError> {
  const denied = checkTurn(state, actor);
  if (denied) return denied;
  const hand = state.hands.get(actor) ?? [];
  const cards = hand.filter((card) => cardIds.includes(card.id));
  if (cards.length !== new Set(cardIds).size || cards.length !== cardIds.length) return fail('CARDS_NOT_IN_HAND');
  const combination = classify(cards);
  if (!combination) return fail('INVALID_COMBINATION');
  if (state.openingCardId && !cardIds.includes(state.openingCardId)) return fail('MUST_PLAY_OPENING_CARD');
  if (state.lastPlay && !beats(combination, state.lastPlay.combination)) return fail('DOES_NOT_BEAT');

  state.hands.set(
    actor,
    hand.filter((card) => !cardIds.includes(card.id)),
  );
  state.lastPlay = { by: actor, cards: cards.sort(byPower), combination };
  state.openingCardId = null;
  if (state.hands.get(actor)?.length === 0) state.winner = actor;
  else advanceTurn(state);
  return ok();
}

export function pass(state: BigTwoState, actor: PlayerId): Result<BigTwoError> {
  const denied = checkTurn(state, actor);
  if (denied) return denied;
  if (!state.lastPlay) return fail('CANNOT_PASS_WHEN_LEADING');
  advanceTurn(state);
  if (currentPlayer(state) === state.lastPlay.by) state.lastPlay = null;
  return ok();
}

/** A player who leaves forfeits their cards; play continues with the rest. */
export function removeSeat(state: BigTwoState, player: PlayerId): void {
  const index = state.seats.findIndex((seat) => seat.id === player);
  if (index === -1) return;
  state.seats.splice(index, 1);
  state.hands.delete(player);
  if (state.seats.length === 0) return;
  if (index < state.turn) state.turn -= 1;
  state.turn %= state.seats.length;
  if (state.lastPlay?.by === player || currentPlayer(state) === state.lastPlay?.by) state.lastPlay = null;
  const openingStillDealt = [...state.hands.values()].flat().some((card) => card.id === state.openingCardId);
  if (!openingStillDealt) state.openingCardId = null;
  if (state.seats.length === 1) state.winner = state.seats[0]?.id ?? null;
}

function checkTurn(state: BigTwoState, actor: PlayerId): Result<BigTwoError> | null {
  if (state.winner) return fail('GAME_OVER');
  return currentPlayer(state) === actor ? null : fail('NOT_YOUR_TURN');
}

function advanceTurn(state: BigTwoState): void {
  state.turn = (state.turn + 1) % state.seats.length;
}
