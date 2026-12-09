import type { BoardLayout, ZoneId } from '../board/board-layout';
import type { PlayerId, Rotation } from '../board/board';
import type { CardId, CardSide, CardView } from '../card/card';
import type { PendingBattle } from './table';
import type { CardSize } from '../card/card-size';
import type { DeckId } from '../deck/deck';
import type { TurnView } from './turn-order';

export type TablePhase = 'setup' | 'playing';

export interface PlayerView {
  id: PlayerId;
  nickname: string;
  handCount: number;
  connected: boolean;
  isHost: boolean;
  /** Kept by the host or by won tricks; public. */
  score: number;
  /** Tricks won since turns last started. */
  tricks: number;
  /** Each board resource by id, e.g. { mana: 3, life: 20 }. */
  resources: Record<string, number>;
}

export interface DeckView {
  id: DeckId;
  name: string;
  count: number;
  topBack: CardSide | null;
  cardSize: CardSize;
  drawableBy: 'host' | 'anyone';
}

export interface BoardCardView extends CardView {
  faceUp: boolean;
  placedBy: PlayerId;
  rotation: Rotation;
  counters: Record<string, number>;
}

export interface BoardView {
  layout: BoardLayout;
  cards: Record<ZoneId, BoardCardView[]>;
}

/** Everything one player is allowed to know about the table. */
export interface TableView {
  you: PlayerId;
  phase: TablePhase;
  players: PlayerView[];
  hand: CardView[];
  decks: DeckView[];
  board: BoardView | null;
  /** null until the host starts turns (only boards with a turn setup have them). */
  turns: (TurnView & { draws: number; played: boolean }) | null;
  winner: PlayerId | null;
  /** An attack waiting for an answer, if any. */
  battle: PendingBattle | null;
  /** Cards that have attacked this turn. */
  attacked: CardId[];
}
