import { sideOf, type Card, type CardId } from '../card/card';
import { fail, ok, type Result } from '../shared/result';
import { isTableEffect, type Effect, type TableEffect, type Trigger } from '../trigger/trigger';
import { brokenTrigger, isRun, isSatisfied, triggersFor, type Landing, type ShownCard } from '../trigger/trigger-rules';
import type { BoardLayout, Zone, ZoneId } from './board-layout';

export type PlayerId = string;

/** Clockwise quarter turns, as seen from above the table. */
export type Rotation = 0 | 90 | 180 | 270;

export interface PlacedCard {
  card: Card;
  faceUp: boolean;
  placedBy: PlayerId;
  rotation: Rotation;
  /** Tokens on the card, e.g. { damage: 2 }; kept when it moves between zones. */
  counters: Record<string, number>;
}

/** Turns a rotation by a quarter turn clockwise (1) or anticlockwise (-1). */
export const turn = (rotation: Rotation, direction: 1 | -1): Rotation =>
  ((rotation + 90 * direction + 360) % 360) as Rotation;

export type PlacementError = 'UNKNOWN_ZONE' | 'ZONE_HOST_ONLY' | 'ZONE_FULL' | 'ZONE_REJECTS_CARD' | 'RULE_BROKEN';

export interface Placement {
  /** Bottom card first, each with the side it will lie on. */
  cards: ShownCard[];
  zoneId: ZoneId;
  byHost: boolean;
  /** The player's hand, for checks about it; omitted for moves on the board. */
  hand?: Card[];
  resources?: Record<string, number>;
}

interface EffectContext {
  zoneId: ZoneId;
  sourceZoneId: ZoneId | null;
  /** Cards that were in the zone before this landing. */
  previousCount: number;
  side: Trigger['side'];
  landedIds: CardId[];
}

export interface CardLocation {
  zoneId: ZoneId;
  index: number;
  placed: PlacedCard;
}

/** The board's zones and triggers are fixed at setup; afterwards only cards move. */
export class Board {
  private readonly cardsByZone = new Map<ZoneId, PlacedCard[]>();
  /** The cards of each zone's latest landing, to compare plays such as "beats the last pair". */
  private readonly lastGroup = new Map<ZoneId, CardId[]>();
  private readonly landedZones = new Set<ZoneId>();

  constructor(readonly layout: BoardLayout) {
    for (const zone of layout.zones) this.cardsByZone.set(zone.id, []);
  }

  cardsIn(zoneId: ZoneId): readonly PlacedCard[] {
    return this.cardsByZone.get(zoneId) ?? [];
  }

  /** A player's placement: zone permissions, capacity, tags, then every watching trigger's requirements. */
  checkPlacement({ cards, zoneId, byHost, hand = [], resources = {} }: Placement): Result<PlacementError> {
    const zone = this.findZone(zoneId);
    if (!zone) return fail('UNKNOWN_ZONE');
    if (zone.placeableBy === 'host' && !byHost) return fail('ZONE_HOST_ONLY');
    if (!this.hasRoom(zone, cards.length)) return fail('ZONE_FULL');
    if (!cards.every((shown) => acceptsCard(zone, shown))) return fail('ZONE_REJECTS_CARD');
    const broken = brokenTrigger(this.layout, this.landing(zoneId, cards, hand, resources));
    return broken ? fail('RULE_BROKEN', broken.name) : ok();
  }

  hasRoom(zone: Zone, count: number): boolean {
    return zone.capacity === null || this.cardsIn(zone.id).length + count <= zone.capacity;
  }

  /**
   * Puts cards on top of a zone and fires the triggers whose requirements hold.
   * Call checkPlacement first for player moves; deals skip it so a failed requirement only skips effects.
   * Returns the effects on players and turns that fired, for the table to apply.
   */
  land(
    zoneId: ZoneId,
    cards: PlacedCard[],
    sourceZoneId: ZoneId | null,
    resources: Record<string, number> = {},
  ): TableEffect[] {
    const landing = this.landing(zoneId, cards, [], resources);
    const previousCount = this.cardsIn(zoneId).length;
    this.cardsByZone.get(zoneId)?.push(...cards);
    this.lastGroup.set(
      zoneId,
      cards.map((placed) => placed.card.id),
    );
    this.landedZones.add(zoneId);
    const tableEffects: TableEffect[] = [];
    const landedIds = cards.map((placed) => placed.card.id);
    for (const trigger of triggersFor(this.layout, landing)) {
      if (!isSatisfied(this.layout, trigger, landing)) continue;
      for (const effect of trigger.then) {
        if (isTableEffect(effect)) tableEffects.push(effect);
        else this.apply(effect, { zoneId, sourceZoneId, previousCount, side: trigger.side, landedIds });
      }
    }
    return tableEffects;
  }

  /** Moves the card to its defeat zone, without its counters, once a counter reaches the card's attribute. */
  applyDefeat(cardId: CardId): void {
    const found = this.locate(cardId);
    if (!found) return;
    const rule = this.layout.defeat.find((candidate) => {
      const limit = found.placed.card.face.attributes[candidate.attribute];
      const count = found.placed.counters[candidate.counter] ?? 0;
      return typeof limit === 'number' && count >= limit;
    });
    if (!rule || !this.findZone(rule.toZone)) return;
    const [card] = this.cardsByZone.get(found.zoneId)?.splice(found.index, 1) ?? [];
    if (card) this.cardsByZone.get(rule.toZone)?.push({ ...card, counters: {} });
  }

  /** Removes and returns the bottom cards of a zone, leaving its top `keep` cards. */
  takeAllBut(zoneId: ZoneId, keep: number): PlacedCard[] {
    const cards = this.cardsByZone.get(zoneId) ?? [];
    return cards.splice(0, Math.max(0, cards.length - keep));
  }

  /** Moves every card in the zone to another zone. */
  clear(zoneId: ZoneId, toZoneId: ZoneId): void {
    const cards = this.cardsByZone.get(zoneId)?.splice(0) ?? [];
    this.cardsByZone.get(toZoneId)?.push(...cards);
  }

  /** Removes the card at `index` and everything on top of it. */
  takeFrom(zoneId: ZoneId, index: number): PlacedCard[] {
    return this.cardsByZone.get(zoneId)?.splice(index) ?? [];
  }

  /** Moves one table card to another zone on its own, face up, upright and without counters (e.g. destroyed). */
  sendTo(cardId: CardId, toZoneId: ZoneId): void {
    const found = this.locate(cardId);
    if (!found || !this.findZone(toZoneId)) return;
    const [card] = this.cardsByZone.get(found.zoneId)?.splice(found.index, 1) ?? [];
    if (card) this.cardsByZone.get(toZoneId)?.push({ ...card, counters: {}, rotation: 0, faceUp: true });
  }

  /** Removes just the card at `index`, leaving the cards on top of it in place. */
  removeAt(zoneId: ZoneId, index: number): PlacedCard | undefined {
    return this.cardsByZone.get(zoneId)?.splice(index, 1)[0];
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

  private landing(zoneId: ZoneId, cards: ShownCard[], hand: Card[], resources: Record<string, number>): Landing {
    const inZone = this.cardsIn(zoneId);
    const groupIds = this.lastGroup.get(zoneId) ?? [];
    const coveredGroup = groupIds.map((id) => inZone.find((placed) => placed.card.id === id));
    const played = new Set(cards.map((shown) => shown.card));
    return {
      zoneId,
      cards,
      covered: inZone.at(-1) ?? null,
      coveredGroup: coveredGroup.every((placed) => placed !== undefined) ? (coveredGroup as ShownCard[]) : [],
      firstInZone: !this.landedZones.has(zoneId),
      hand: hand.filter((card) => !played.has(card)),
      resources,
    };
  }

  private apply(
    effect: Exclude<Effect, TableEffect>,
    { zoneId, sourceZoneId, previousCount, side, landedIds }: EffectContext,
  ): void {
    switch (effect.effect) {
      case 'moveLandedTo': {
        const cards = this.cardsByZone.get(zoneId) ?? [];
        const isLanded = (placed: PlacedCard) => landedIds.includes(placed.card.id);
        this.cardsByZone.set(
          zoneId,
          cards.filter((placed) => !isLanded(placed)),
        );
        this.cardsByZone.get(effect.toZone)?.push(...cards.filter(isLanded));
        return;
      }
      case 'moveCoveredTo': {
        const covered = this.cardsByZone.get(zoneId)?.splice(0, previousCount) ?? [];
        this.cardsByZone.get(effect.toZone)?.push(...covered);
        return;
      }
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
            run.map((placed) => sideOf(placed.card, placed.faceUp, side).attributes),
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

/** Either side's tags count, so a face-down zone can still accept e.g. only traps (the tag is on the front). */
function acceptsCard(zone: Zone, { card }: ShownCard): boolean {
  if (zone.acceptsTags.length === 0) return true;
  return [...card.face.tags, ...card.back.tags].some((tag) => zone.acceptsTags.includes(tag));
}
