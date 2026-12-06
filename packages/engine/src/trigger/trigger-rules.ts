import type { AttributeValue, Attributes, Card } from '../card/card';
import { beats, classify, type Combination } from './combination';
import type { Condition, Relation, Trigger, TriggerEvent } from './trigger';

/**
 * Cards landing in a zone: `cards` bottom first; `covered` is the card they land on, `coveredGroup`
 * the group that card was played in (if still whole); `firstInZone` when nothing has landed here before.
 */
export interface Landing {
  zoneId: string;
  cards: Card[];
  covered: Card | null;
  coveredGroup: Card[];
  firstInZone: boolean;
  /** The player's hand before this play (empty for moves on the board). */
  hand: Card[];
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

export function isSatisfied(rules: RuleBook, trigger: Trigger, landing: Landing): boolean {
  return trigger.require.every((condition) => holds(rules, condition, landing));
}

/** The first trigger whose requirements this landing breaks. */
export function brokenTrigger(rules: RuleBook, landing: Landing): Trigger | undefined {
  return triggersFor(rules, landing).find((trigger) => !isSatisfied(rules, trigger, landing));
}

export function isRun(cards: Card[], attribute: string, step: 1 | -1, sameAttribute?: string): boolean {
  return cards.every((card, i) => {
    const previous = cards[i - 1];
    if (!previous) return true;
    const sameGroup = !sameAttribute || valueOf(card, sameAttribute) === valueOf(previous, sameAttribute);
    return (
      sameGroup &&
      relates(valueOf(card, attribute), valueOf(previous, attribute), step === -1 ? 'oneLower' : 'oneHigher')
    );
  });
}

function holds(rules: RuleBook, condition: Condition, landing: Landing): boolean {
  const { cards, covered, coveredGroup, firstInZone } = landing;
  const placed = cards[0];
  if (!placed) return false;
  switch (condition.check) {
    case 'compareWithCovered':
      return (
        covered !== null &&
        relates(valueOf(placed, condition.attribute), valueOf(covered, condition.attribute), condition.relation)
      );
    case 'attributeIs':
      return valueOf(placed, condition.attribute) === condition.value;
    case 'movedAsRun':
      return isRun(cards, condition.attribute, condition.step, condition.sameAttribute);
    case 'combination': {
      const played = classify(rules.combinations, cards);
      return played !== null && (condition.names.length === 0 || condition.names.includes(played.combination.name));
    }
    case 'beatsCoveredGroup': {
      if (coveredGroup.length === 0) return true;
      const played = classify(rules.combinations, cards);
      const current = classify(rules.combinations, coveredGroup);
      return played !== null && current !== null && beats(played, current);
    }
    case 'firstInZoneIncludes':
      return !firstInZone || cards.some((card) => hasAttributes(card, condition.attributes));
    case 'firstInZoneIncludesLowest': {
      const lowest = lowestBy([...landing.hand, ...cards], condition.attribute);
      return !firstInZone || !lowest || cards.includes(lowest);
    }
  }
}

export function lowestBy(cards: Card[], attribute: string): Card | undefined {
  const numbered = cards.filter((card) => typeof valueOf(card, attribute) === 'number');
  return numbered.sort((a, b) => (valueOf(a, attribute) as number) - (valueOf(b, attribute) as number))[0];
}

export const hasAttributes = (card: Card, attributes: Attributes): boolean =>
  Object.entries(attributes).every(([name, value]) => card.face.attributes[name] === value);

const valueOf = (card: Card, attribute: string): AttributeValue | undefined => card.face.attributes[attribute];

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
  }
}
