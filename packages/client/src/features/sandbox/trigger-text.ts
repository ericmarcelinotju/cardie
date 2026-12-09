import type {
  BasicCondition,
  BoardLayout,
  Combination,
  Condition,
  Effect,
  Trigger,
  TurnConfig,
} from '@tabletop/engine';
import { t } from '../../shared/i18n';

const runOf = (step: -1 | 1, attribute: string, sameAttribute?: string) =>
  `${t.triggers.steps[step]} ${attribute}${sameAttribute ? `, same ${sameAttribute}` : ''}`;

export const formatAttributes = (attributes: Record<string, string | number>) =>
  Object.entries(attributes)
    .map(([name, value]) => `${name}=${value}`)
    .join(', ');

export function describeCondition(condition: Condition): string {
  if (condition.check === 'anyOf') return `${condition.options.map(describeBasicCondition).join(', or ')}`;
  return describeBasicCondition(condition);
}

function describeBasicCondition(condition: BasicCondition): string {
  switch (condition.check) {
    case 'compareWithCovered': {
      const other = condition.coveredAttribute ?? condition.attribute;
      return `its ${condition.attribute} is ${t.triggers.relations[condition.relation]} the covered card's${other === condition.attribute ? '' : ` ${other}`}`;
    }
    case 'canAfford':
      return `the player has enough ${condition.resource} to pay its ${condition.attribute}`;
    case 'attributeIs':
      return `its ${condition.attribute} is ${condition.value}`;
    case 'coveredIs':
      return `the covered card's ${condition.attribute} is ${condition.value}`;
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
    case 'pay':
      return `the player pays its ${effect.attribute} in ${effect.resource}`;
    case 'moveLandedTo':
      return `move the played cards to ${effect.toZone}`;
    case 'draw':
      return `the player draws ${effect.count} from ${effect.deckId}`;
    case 'changeResource':
      return `${t.setup.whoChanges[effect.who]} ${effect.amount < 0 ? 'loses' : 'gains'} ${Math.abs(effect.amount)} ${effect.resource}`;
    case 'skipNextPlayer':
      return 'the next player is skipped';
    case 'reverseTurnOrder':
      return 'play changes direction';
    case 'nextPlayerDraws':
      return `the next player draws ${effect.count} from ${effect.deckId}${effect.andSkips ? ' and is skipped' : ''}`;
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
    ...(trigger.when ?? []).map((condition) => `${t.triggers.when} ${describeCondition(condition)}`),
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

/** Resource starting values and income, then defeat rules. */
export function describeResources(layout: BoardLayout): string[] {
  return [
    ...layout.resources.map(
      (r) =>
        t.turns.resource(r.name, r.start) +
        (r.eachTurn ? t.turns.resourceEachTurn(r.eachTurn.mode, r.eachTurn.amount) : ''),
    ),
    ...layout.resources.flatMap((r) => (r.loseAt === undefined ? [] : [t.turns.loseAt(r.name, r.loseAt)])),
    ...layout.defeat.map((rule) => t.turns.defeat(rule.counter, rule.attribute, rule.toZone)),
    ...(layout.combat
      ? [
          t.turns.combat(
            layout.combat.attack,
            layout.combat.defense.upright,
            layout.combat.defense.turned,
            layout.combat.zones.join(', '),
          ),
          t.turns.combatOutcome(layout.combat.destroyTo, layout.combat.damage),
        ]
      : []),
  ];
}

export function describeTurns(turns: TurnConfig): string[] {
  const first = turns.firstPlayer;
  return [
    first.rule === 'host'
      ? t.turns.firstPlayerHost
      : first.rule === 'holding'
        ? t.turns.firstPlayerHolding(formatAttributes(first.attributes))
        : t.turns.firstPlayerLowest(first.attribute),
    turns.allowPass ? (turns.leaderMustPlay ? t.turns.allowPass : t.turns.allowPassAnyone) : null,
    turns.whenAllPass ? t.turns.whenAllPass(turns.whenAllPass.clearZones.join(', '), turns.whenAllPass.toZone) : null,
    turns.winWhenHandEmpty ? t.turns.winWhenHandEmpty : null,
    turns.endTurn === 'manual' ? t.turns.manualEnd : null,
    turns.drawsPerTurn ? t.turns.drawsPerTurn(turns.drawsPerTurn) : null,
    turns.tricks ? t.turns.tricks(turns.tricks.zone, turns.tricks.follow, turns.tricks.rank) : null,
    turns.tricks?.trump
      ? t.turns.trump(formatAttributes({ [turns.tricks.trump.attribute]: turns.tricks.trump.value }))
      : null,
    turns.tricks?.points ? t.turns.trickPoints(turns.tricks.points) : null,
  ].filter((line): line is string => line !== null);
}
