import type { AttributeValue, Card } from '../card/card';
import type { ZoneId } from '../board/board-layout';
import type { Condition, Relation, Trigger, TriggerEvent } from './trigger';

/** Cards landing in a zone: `cards` bottom first, `covered` is the card they land on, if any. */
export interface Landing {
  zoneId: ZoneId;
  cards: Card[];
  covered: Card | null;
}

export const eventOf = (landing: Landing): TriggerEvent => (landing.covered ? 'onCard' : 'onTable');

export function triggersFor(triggers: Trigger[], landing: Landing): Trigger[] {
  const event = eventOf(landing);
  return triggers.filter(
    (trigger) => trigger.on === event && (trigger.zones.length === 0 || trigger.zones.includes(landing.zoneId)),
  );
}

export function isSatisfied(trigger: Trigger, landing: Landing): boolean {
  return trigger.require.every((condition) => holds(condition, landing));
}

/** The first trigger whose requirements this landing breaks. */
export function brokenTrigger(triggers: Trigger[], landing: Landing): Trigger | undefined {
  return triggersFor(triggers, landing).find((trigger) => !isSatisfied(trigger, landing));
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

function holds(condition: Condition, { cards, covered }: Landing): boolean {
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
  }
}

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
