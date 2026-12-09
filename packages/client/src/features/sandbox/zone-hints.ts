import type { BoardView, CardView, Zone } from '@tabletop/engine';

/** UX hint only; the server decides whether a placement is allowed. */
export function zoneAccepts(zone: Zone, board: BoardView, card: CardView, isHost: boolean): boolean {
  if (zone.placeableBy === 'host' && !isHost) return false;
  if (zone.capacity !== null && (board.cards[zone.id]?.length ?? 0) >= zone.capacity) return false;
  if (zone.acceptsTags.length === 0) return true;
  return [...(card.face?.tags ?? []), ...card.back.tags].some((tag) => zone.acceptsTags.includes(tag));
}
