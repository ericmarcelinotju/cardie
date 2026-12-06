import { z } from 'zod';
import { BoardLayoutSchema } from '../board/board-layout';
import { DeckDefinitionSchema } from '../deck/deck-definition';
import { LIMITS } from '../shared/limits';

/** A ready-made game setup (board + decks) that a host can load instead of building one by hand. */
export const GameDefinitionSchema = z.object({
  name: z.string().trim().min(1).max(LIMITS.nameLength),
  board: BoardLayoutSchema,
  decks: z.array(DeckDefinitionSchema).max(LIMITS.decksPerTable),
});
export type GameDefinition = z.infer<typeof GameDefinitionSchema>;
export type GameDefinitionInput = z.input<typeof GameDefinitionSchema>;
