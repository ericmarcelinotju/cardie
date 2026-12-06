import type { Condition, Effect, Trigger } from '@tabletop/engine';
import { t } from '../../shared/i18n';

const runOf = (step: -1 | 1, attribute: string, sameAttribute?: string) =>
  `${t.triggers.steps[step]} ${attribute}${sameAttribute ? `, same ${sameAttribute}` : ''}`;

export function describeCondition(condition: Condition): string {
  switch (condition.check) {
    case 'compareWithCovered':
      return `its ${condition.attribute} is ${t.triggers.relations[condition.relation]} the covered card's`;
    case 'attributeIs':
      return `its ${condition.attribute} is ${condition.value}`;
    case 'movedAsRun':
      return `cards moved together run ${runOf(condition.step, condition.attribute, condition.sameAttribute)}`;
  }
}

export function describeEffect(effect: Effect): string {
  switch (effect.effect) {
    case 'revealSourceTop':
      return 'turn up the card left behind';
    case 'collectRun':
      return `move a run of ${effect.length} (${runOf(effect.step, effect.attribute, effect.sameAttribute)}) to ${effect.toZone}`;
  }
}

/** Plain-language lines: the event first, then each requirement and effect. */
export function describeTrigger(trigger: Trigger): string[] {
  const zones = trigger.zones.length ? trigger.zones.join(', ') : t.triggers.anyZone;
  return [
    `${t.triggers.eventShort[trigger.on]} · ${zones}`,
    ...trigger.require.map((condition) => `${t.triggers.onlyIf} ${describeCondition(condition)}`),
    ...trigger.then.map((effect) => `${t.triggers.then} ${describeEffect(effect)}`),
  ];
}
