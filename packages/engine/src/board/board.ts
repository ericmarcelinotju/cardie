import type { Card, CardId } from '../card/card';
import { fail, ok, type Result } from '../shared/result';
import type { Effect } from '../trigger/trigger';
import { brokenTrigger, isRun, isSatisfied, triggersFor, type Landing } from '../trigger/trigger-rules';
import type { BoardLayout, Zone, ZoneId } from './board-layout';

export type PlayerId = string;

export interface PlacedCard {
  card: Card;
  faceUp: boolean;
  placedBy: PlayerId;
}

export type PlacementError = 'UNKNOWN_ZONE' | 'ZONE_HOST_ONLY' | 'ZONE_FULL' | 'ZONE_REJECTS_CARD' | 'RULE_BROKEN';

export interface Placement {
  /** Bottom card first. */
  cards: Card[];
  zoneId: ZoneId;
  byHost: boolean;
}

export interface CardLocation {
  zoneId: ZoneId;
  index: number;
  placed: PlacedCard;
}

/** The board's zones and triggers are fixed at setup; afterwards only cards move. */
export class Board {
  private readonly cardsByZone = new Map<ZoneId, PlacedCard[]>();

  constructor(readonly layout: BoardLayout) {
    for (const zone of layout.zones) this.cardsByZone.set(zone.id, []);
  }

  cardsIn(zoneId: ZoneId): readonly PlacedCard[] {
    return this.cardsByZone.get(zoneId) ?? [];
  }

  /** A player's placement: zone permissions, capacity, tags, then every watching trigger's requirements. */
  checkPlacement({ cards, zoneId, byHost }: Placement): Result<PlacementError> {
    const zone = this.findZone(zoneId);
    if (!zone) return fail('UNKNOWN_ZONE');
    if (zone.placeableBy === 'host' && !byHost) return fail('ZONE_HOST_ONLY');
    if (!this.hasRoom(zone, cards.length)) return fail('ZONE_FULL');
    if (!cards.every((card) => acceptsCard(zone, card))) return fail('ZONE_REJECTS_CARD');
    const broken = brokenTrigger(this.layout.triggers, this.landing(zoneId, cards));
    return broken ? fail('RULE_BROKEN', broken.name) : ok();
  }

  hasRoom(zone: Zone, count: number): boolean {
    return zone.capacity === null || this.cardsIn(zone.id).length + count <= zone.capacity;
  }

  /**
   * Puts cards on top of a zone and fires the triggers whose requirements hold.
   * Call checkPlacement first for player moves; deals skip it so a failed requirement only skips effects.
   */
  land(zoneId: ZoneId, cards: PlacedCard[], sourceZoneId: ZoneId | null): void {
    const landing = this.landing(
      zoneId,
      cards.map((placed) => placed.card),
    );
    this.cardsByZone.get(zoneId)?.push(...cards);
    for (const trigger of triggersFor(this.layout.triggers, landing)) {
      if (isSatisfied(trigger, landing)) trigger.then.forEach((effect) => this.apply(effect, zoneId, sourceZoneId));
    }
  }

  /** Removes the card at `index` and everything on top of it. */
  takeFrom(zoneId: ZoneId, index: number): PlacedCard[] {
    return this.cardsByZone.get(zoneId)?.splice(index) ?? [];
  }

  locate(cardId: CardId): CardLocation | undefined {
    for (const [zoneId, cards] of this.cardsByZone) {
      const index = cards.findIndex((placed) => placed.card.id === cardId);
      const placed = cards[index];
      if (placed) return { zoneId, index, placed };
    }
    return undefined;
  }

  findZone(zoneId: ZoneId): Zone | undefined {
    return this.layout.zones.find((zone) => zone.id === zoneId);
  }

  private landing(zoneId: ZoneId, cards: Card[]): Landing {
    return { zoneId, cards, covered: this.cardsIn(zoneId).at(-1)?.card ?? null };
  }

  private apply(effect: Effect, zoneId: ZoneId, sourceZoneId: ZoneId | null): void {
    switch (effect.effect) {
      case 'revealSourceTop': {
        const top = sourceZoneId === null ? undefined : this.cardsIn(sourceZoneId).at(-1);
        if (top) top.faceUp = true;
        return;
      }
      case 'collectRun': {
        const cards = this.cardsByZone.get(zoneId) ?? [];
        const run = cards.slice(-effect.length);
        const complete =
          run.length === effect.length &&
          run.every((placed) => placed.faceUp) &&
          isRun(
            run.map((placed) => placed.card),
            effect.attribute,
            effect.step,
            effect.sameAttribute,
          );
        if (complete) this.cardsByZone.get(effect.toZone)?.push(...cards.splice(-effect.length));
        return;
      }
    }
  }
}

function acceptsCard(zone: Zone, card: Card): boolean {
  if (zone.acceptsTags.length === 0) return true;
  return card.face.tags.some((tag) => zone.acceptsTags.includes(tag));
}
