import { sideOf, type AttributeValue, type Attributes, type Card } from '../card/card';
import { beats, classify, type Combination } from './combination';
import type { BasicCondition, Condition, Relation, Trigger, TriggerEvent } from './trigger';

/** A card with the side it lands or lies on; rules read the side their trigger chooses. */
export interface ShownCard {
  card: Card;
  faceUp: boolean;
}

/**
 * Cards landing in a zone: `cards` bottom first; `covered` is the card they land on, `coveredGroup`
 * the group that card was played in (if still whole); `firstInZone` when nothing has landed here before.
 */
export interface Landing {
  zoneId: string;
  cards: ShownCard[];
  covered: ShownCard | null;
  coveredGroup: ShownCard[];
  firstInZone: boolean;
  /** The player's hand before this play (empty for moves on the board); hands always show the front. */
  hand: Card[];
  /** The acting player's resources, e.g. { mana: 3 }; empty for deals. */
  resources: Record<string, number>;
}

export interface RuleBook {
  triggers: Trigger[];
  combinations: Combination[];
}

export const eventOf = (landing: Landing): TriggerEvent => (landing.covered ? 'onCard' : 'onTable');

export function triggersFor({ triggers }: RuleBook, landing: Landing): Trigger[] {
  const event = eventOf(landing);
  return triggers.filter(
    (trigger) => trigger.on === event && (trigger.zones.length === 0 || trigger.zones.includes(landing.zoneId)),
  );
}

function allHold(rules: RuleBook, trigger: Trigger, conditions: Condition[], landing: Landing): boolean {
  const read = (shown: ShownCard) => sideOf(shown.card, shown.faceUp, trigger.side).attributes;
  return conditions.every((condition) => holds(rules, condition, landing, read));
}

/** The trigger's effects should fire: its requirements and its `when` conditions hold. */
export function isSatisfied(rules: RuleBook, trigger: Trigger, landing: Landing): boolean {
  return allHold(rules, trigger, [...trigger.require, ...trigger.when], landing);
}

/** The first trigger whose requirements this landing breaks. */
export function brokenTrigger(rules: RuleBook, landing: Landing): Trigger | undefined {
  return triggersFor(rules, landing).find((trigger) => !allHold(rules, trigger, trigger.require, landing));
}

export function isRun(cards: Attributes[], attribute: string, step: 1 | -1, sameAttribute?: string): boolean {
  return cards.every((card, i) => {
    const previous = cards[i - 1];
    if (!previous) return true;
    const sameGroup = !sameAttribute || card[sameAttribute] === previous[sameAttribute];
    return sameGroup && relates(card[attribute], previous[attribute], step === -1 ? 'oneLower' : 'oneHigher');
  });
}

function holds(
  rules: RuleBook,
  condition: Condition,
  landing: Landing,
  read: (shown: ShownCard) => Attributes,
): boolean {
  if (condition.check === 'anyOf') return condition.options.some((option) => holdsBasic(rules, option, landing, read));
  return holdsBasic(rules, condition, landing, read);
}

function holdsBasic(
  rules: RuleBook,
  condition: BasicCondition,
  landing: Landing,
  read: (shown: ShownCard) => Attributes,
): boolean {
  const cards = landing.cards.map(read);
  const placed = cards[0];
  if (!placed) return false;
  switch (condition.check) {
    case 'compareWithCovered': {
      const covered = landing.covered && read(landing.covered);
      const other = covered?.[condition.coveredAttribute ?? condition.attribute];
      return !!covered && relates(placed[condition.attribute], other, condition.relation);
    }
    case 'attributeIs':
      return placed[condition.attribute] === condition.value;
    case 'canAfford':
      return sumOf(cards, condition.attribute) <= (landing.resources[condition.resource] ?? 0);
    case 'coveredIs':
      return !!landing.covered && read(landing.covered)[condition.attribute] === condition.value;
    case 'movedAsRun':
      return isRun(cards, condition.attribute, condition.step, condition.sameAttribute);
    case 'combination': {
      const played = classify(rules.combinations, cards);
      return played !== null && (condition.names.length === 0 || condition.names.includes(played.combination.name));
    }
    case 'beatsCoveredGroup': {
      if (landing.coveredGroup.length === 0) return true;
      const played = classify(rules.combinations, cards);
      const current = classify(rules.combinations, landing.coveredGroup.map(read));
      return played !== null && current !== null && beats(played, current);
    }
    case 'firstInZoneIncludes':
      return !landing.firstInZone || cards.some((card) => hasAttributes(card, condition.attributes));
    case 'firstInZoneIncludesLowest': {
      const placedCards = landing.cards.map((shown) => shown.card);
      const lowest = lowestBy([...landing.hand, ...placedCards], condition.attribute);
      return !landing.firstInZone || !lowest || placedCards.includes(lowest);
    }
  }
}

/** Adds up a numeric attribute; cards without it count as 0. */
export function sumOf(cards: Attributes[], attribute: string): number {
  return cards.reduce((sum, card) => {
    const value = card[attribute];
    return sum + (typeof value === 'number' ? value : 0);
  }, 0);
}

/** Lowest by the card's front, as seen in hands. */
export function lowestBy(cards: Card[], attribute: string): Card | undefined {
  const numberOf = (card: Card) => card.face.attributes[attribute];
  const numbered = cards.filter((card) => typeof numberOf(card) === 'number');
  return numbered.sort((a, b) => (numberOf(a) as number) - (numberOf(b) as number))[0];
}

export const hasAttributes = (values: Attributes, wanted: Attributes): boolean =>
  Object.entries(wanted).every(([name, value]) => values[name] === value);

/** Is `value` in `relation` to `other`? Missing values never match. */
function relates(value: AttributeValue | undefined, other: AttributeValue | undefined, relation: Relation): boolean {
  if (value === undefined || other === undefined) return false;
  if (relation === 'same') return value === other;
  if (relation === 'different') return value !== other;
  if (typeof value !== 'number' || typeof other !== 'number') return false;
  switch (relation) {
    case 'oneLower':
      return value === other - 1;
    case 'oneHigher':
      return value === other + 1;
    case 'lower':
      return value < other;
    case 'higher':
      return value > other;
    case 'atMost':
      return value <= other;
    case 'atLeast':
      return value >= other;
  }
}
