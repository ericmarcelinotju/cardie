import { z } from 'zod';
import type { PlayerId } from '../board/board';
import { BoardLayoutSchema } from '../board/board-layout';
import { DeckDefinitionSchema, IdSchema } from '../deck/deck-definition';
import { AttributeNameSchema } from '../card/card';
import { LIMITS } from '../shared/limits';
import type { Result } from '../shared/result';
import { DealRequestSchema } from './deal-request';
import type { Table } from './table';
import type { TableError } from './table-errors';

const CardIdSchema = z.string().min(1).max(80);

/** Every action a client can ask the table to perform. Validated at the network boundary. */
export const TableCommandSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('configureBoard'), layout: BoardLayoutSchema }),
  z.object({ type: z.literal('registerDeck'), deck: DeckDefinitionSchema }),
  z.object({ type: z.literal('shuffleDeck'), deckId: IdSchema }),
  z.object({ type: z.literal('startGame') }),
  z.object({ type: z.literal('deal'), request: DealRequestSchema }),
  z.object({
    type: z.literal('playCards'),
    cardIds: z.array(CardIdSchema).min(1).max(LIMITS.cardsPerPlay),
    zoneId: IdSchema,
  }),
  z.object({ type: z.literal('startTurns') }),
  z.object({
    type: z.literal('drawCards'),
    deckId: IdSchema,
    count: z.int().min(1).max(LIMITS.cardsPerPlay).default(1),
  }),
  z.object({ type: z.literal('takeCard'), cardId: CardIdSchema }),
  z.object({
    type: z.literal('giveCards'),
    cardIds: z.array(CardIdSchema).min(1).max(LIMITS.cardsPerPlay),
    toPlayer: z.string().min(1).max(80),
  }),
  z.object({ type: z.literal('endTurn') }),
  z.object({
    type: z.literal('attack'),
    attackerId: CardIdSchema,
    target: z.union([z.object({ cardId: CardIdSchema }), z.object({ playerId: z.string().min(1).max(80) })]),
  }),
  z.object({ type: z.literal('resolveAttack') }),
  z.object({ type: z.literal('cancelAttack') }),
  z.object({
    type: z.literal('adjustResource'),
    playerId: z.string().min(1).max(80),
    resourceId: IdSchema,
    delta: z.int().min(-LIMITS.scoreStep).max(LIMITS.scoreStep),
  }),
  z.object({
    type: z.literal('adjustCounter'),
    cardId: CardIdSchema,
    counter: AttributeNameSchema,
    delta: z.int().min(-LIMITS.scoreStep).max(LIMITS.scoreStep),
  }),
  z.object({
    type: z.literal('adjustScore'),
    playerId: z.string().min(1).max(80),
    delta: z.int().min(-LIMITS.scoreStep).max(LIMITS.scoreStep),
  }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('moveCard'), cardId: CardIdSchema, zoneId: IdSchema }),
  z.object({ type: z.literal('flipCard'), cardId: CardIdSchema }),
  z.object({
    type: z.literal('rotateCard'),
    cardId: CardIdSchema,
    /** 1 = clockwise, -1 = anticlockwise. */
    direction: z.union([z.literal(1), z.literal(-1)]).default(1),
  }),
]);
export type TableCommand = z.infer<typeof TableCommandSchema>;
export type TableCommandInput = z.input<typeof TableCommandSchema>;

export function executeCommand(table: Table, actor: PlayerId, command: TableCommand): Result<TableError> {
  switch (command.type) {
    case 'configureBoard':
      return table.configureBoard(actor, command.layout);
    case 'registerDeck':
      return table.registerDeck(actor, command.deck);
    case 'shuffleDeck':
      return table.shuffleDeck(actor, command.deckId);
    case 'startGame':
      return table.startGame(actor);
    case 'deal':
      return table.deal(actor, command.request);
    case 'playCards':
      return table.playCards(actor, command.cardIds, command.zoneId);
    case 'startTurns':
      return table.startTurns(actor);
    case 'pass':
      return table.pass(actor);
    case 'drawCards':
      return table.drawCards(actor, command.deckId, command.count);
    case 'takeCard':
      return table.takeCard(actor, command.cardId);
    case 'giveCards':
      return table.giveCards(actor, command.cardIds, command.toPlayer);
    case 'endTurn':
      return table.endTurn(actor);
    case 'attack':
      return table.declareAttack(actor, command.attackerId, command.target);
    case 'resolveAttack':
      return table.resolveAttack(actor);
    case 'cancelAttack':
      return table.cancelAttack(actor);
    case 'adjustResource':
      return table.adjustResource(actor, command.playerId, command.resourceId, command.delta);
    case 'adjustCounter':
      return table.adjustCounter(actor, command.cardId, command.counter, command.delta);
    case 'adjustScore':
      return table.adjustScore(actor, command.playerId, command.delta);
    case 'moveCard':
      return table.moveCard(actor, command.cardId, command.zoneId);
    case 'flipCard':
      return table.flipCard(actor, command.cardId);
    case 'rotateCard':
      return table.rotateCard(actor, command.cardId, command.direction);
  }
}
