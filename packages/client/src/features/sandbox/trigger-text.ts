import type { Combination, Condition, Effect, Trigger, TurnConfig } from '@tabletop/engine';
import { t } from '../../shared/i18n';

const runOf = (step: -1 | 1, attribute: string, sameAttribute?: string) =>
  `${t.triggers.steps[step]} ${attribute}${sameAttribute ? `, same ${sameAttribute}` : ''}`;

export const formatAttributes = (attributes: Record<string, string | number>) =>
  Object.entries(attributes)
    .map(([name, value]) => `${name}=${value}`)
    .join(', ');

export function describeCondition(condition: Condition): string {
  switch (condition.check) {
    case 'compareWithCovered':
      return `its ${condition.attribute} is ${t.triggers.relations[condition.relation]} the covered card's`;
    case 'attributeIs':
      return `its ${condition.attribute} is ${condition.value}`;
    case 'movedAsRun':
      return `cards moved together run ${runOf(condition.step, condition.attribute, condition.sameAttribute)}`;
    case 'combination':
      return `the cards form ${condition.names.length ? condition.names.join(' / ') : t.triggers.anyCombination}`;
    case 'beatsCoveredGroup':
      return 'they beat the last play (same number of cards)';
    case 'firstInZoneIncludes':
      return `the first play here includes ${formatAttributes(condition.attributes)}`;
    case 'firstInZoneIncludesLowest':
      return `the first play here includes your lowest card by ${condition.attribute}`;
  }
}

export function describeEffect(effect: Effect): string {
  switch (effect.effect) {
    case 'revealSourceTop':
      return 'turn up the card left behind';
    case 'moveCoveredTo':
      return `move the previous cards to ${effect.toZone}`;
    case 'collectRun':
      return `move a run of ${effect.length} (${runOf(effect.step, effect.attribute, effect.sameAttribute)}) to ${effect.toZone}`;
  }
}

/** Plain-language lines: the event first, then each requirement and effect. */
export function describeTrigger(trigger: Trigger): string[] {
  const zones = trigger.zones.length ? trigger.zones.join(', ') : t.triggers.anyZone;
  return [
    [t.triggers.eventShort[trigger.on], zones, trigger.side === 'shown' ? null : t.triggers.readsSide(trigger.side)]
      .filter(Boolean)
      .join(' · '),
    ...trigger.require.map((condition) => `${t.triggers.onlyIf} ${describeCondition(condition)}`),
    ...trigger.then.map((effect) => `${t.triggers.then} ${describeEffect(effect)}`),
  ];
}

/** e.g. "full house (5): 3 + 2 of the same order · tier 3" */
export function describeCombination(combination: Combination): string {
  const parts = [`${combination.size} card${combination.size === 1 ? '' : 's'}`];
  if (combination.groups)
    parts.push(`${combination.groups.counts.join(' + ')} of the same ${combination.groups.attribute}`);
  if (combination.run) parts.push(`consecutive ${combination.run}`);
  if (combination.sameAttribute) parts.push(`same ${combination.sameAttribute}`);
  if (combination.tier) parts.push(`tier ${combination.tier}`);
  return `${combination.name}: ${parts.join(', ')}`;
}

export function describeTurns(turns: TurnConfig): string[] {
  const first = turns.firstPlayer;
  return [
    first.rule === 'host'
      ? t.turns.firstPlayerHost
      : first.rule === 'holding'
        ? t.turns.firstPlayerHolding(formatAttributes(first.attributes))
        : t.turns.firstPlayerLowest(first.attribute),
    turns.allowPass ? t.turns.allowPass : null,
    turns.whenAllPass ? t.turns.whenAllPass(turns.whenAllPass.clearZones.join(', '), turns.whenAllPass.toZone) : null,
    turns.winWhenHandEmpty ? t.turns.winWhenHandEmpty : null,
  ].filter((line): line is string => line !== null);
}
