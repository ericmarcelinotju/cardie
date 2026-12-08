import type { PlacementError } from '../board/board';

export type TableError =
  | PlacementError
  | 'NOT_HOST'
  | 'WRONG_PHASE'
  | 'TABLE_FULL'
  | 'PLAYER_EXISTS'
  | 'UNKNOWN_PLAYER'
  | 'TOO_MANY_DECKS'
  | 'DECK_EXISTS'
  | 'UNKNOWN_DECK'
  | 'DECK_EMPTY'
  | 'BOARD_NOT_CONFIGURED'
  | 'CARD_NOT_IN_HAND'
  | 'CARD_NOT_ON_BOARD'
  | 'NOT_ALLOWED_TO_HANDLE'
  | 'NOT_ALLOWED_TO_MOVE'
  | 'SAME_ZONE'
  | 'NOT_YOUR_TURN'
  | 'TURNS_NOT_CONFIGURED'
  | 'TURNS_NOT_STARTED'
  | 'PASS_NOT_ALLOWED'
  | 'LEADER_MUST_PLAY'
  | 'GAME_OVER'
  | 'TOO_MANY_IMAGES';
