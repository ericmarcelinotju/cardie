import type { Card, CardId } from '../card/card';
import { fail, ok, type Result } from '../shared/result';
import type { BoardLayout, Zone, ZoneId } from './board-layout';

export type PlayerId = string;

export interface PlacedCard {
  card: Card;
  faceUp: boolean;
  placedBy: PlayerId;
}

export type PlacementError = 'UNKNOWN_ZONE' | 'ZONE_HOST_ONLY' | 'ZONE_FULL' | 'ZONE_REJECTS_CARD';

export interface Placement {
  card: Card;
  zoneId: ZoneId;
  by: PlayerId;
  byHost: boolean;
}

/** The board's zones are fixed at setup; afterwards only cards move. */
export class Board {
  private readonly cardsByZone = new Map<ZoneId, PlacedCard[]>();

  constructor(readonly layout: BoardLayout) {
    for (const zone of layout.zones) this.cardsByZone.set(zone.id, []);
  }

  cardsIn(zoneId: ZoneId): readonly PlacedCard[] {
    return this.cardsByZone.get(zoneId) ?? [];
  }

  checkPlacement({ card, zoneId, byHost }: Placement): Result<PlacementError> {
    const zone = this.findZone(zoneId);
    if (!zone) return fail('UNKNOWN_ZONE');
    if (zone.placeableBy === 'host' && !byHost) return fail('ZONE_HOST_ONLY');
    if (zone.capacity !== null && this.cardsIn(zoneId).length >= zone.capacity) return fail('ZONE_FULL');
    if (!acceptsCard(zone, card)) return fail('ZONE_REJECTS_CARD');
    return ok();
  }

  /** Call checkPlacement first; this assumes the placement is valid. */
  place({ card, zoneId, by }: Placement): void {
    const zone = this.findZone(zoneId);
    this.cardsByZone.get(zoneId)?.push({ card, faceUp: zone?.faceUp ?? true, placedBy: by });
  }

  findCard(cardId: CardId): PlacedCard | undefined {
    for (const cards of this.cardsByZone.values()) {
      const found = cards.find((placed) => placed.card.id === cardId);
      if (found) return found;
    }
    return undefined;
  }

  private findZone(zoneId: ZoneId): Zone | undefined {
    return this.layout.zones.find((zone) => zone.id === zoneId);
  }
}

function acceptsCard(zone: Zone, card: Card): boolean {
  if (zone.acceptsTags.length === 0) return true;
  return card.face.tags.some((tag) => zone.acceptsTags.includes(tag));
}
