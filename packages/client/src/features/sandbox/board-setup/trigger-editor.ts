import type { ConditionInput, EffectInput, Relation, SideChoice, TriggerEvent, TriggerInput } from '@tabletop/engine';
import { el } from '../../../shared/dom';
import { t } from '../../../shared/i18n';
import { formatAttributes } from '../trigger-text';
import {
  numberField,
  parseAttributes,
  parseValue,
  selectField,
  splitList,
  textField,
  toggleField,
} from './form-fields';

type Step = -1 | 1;

type Check = ConditionInput['check'];
type BasicConditionInput = Exclude<ConditionInput, { check: 'anyOf' }>;
type BasicCheck = BasicConditionInput['check'];
type EffectKind = EffectInput['effect'];

const DEFAULT_BASIC_CONDITIONS: Record<BasicCheck, BasicConditionInput> = {
  compareWithCovered: { check: 'compareWithCovered', attribute: 'rank', relation: 'oneLower' },
  attributeIs: { check: 'attributeIs', attribute: 'rank', value: 13 },
  coveredIs: { check: 'coveredIs', attribute: 'rank', value: 8 },
  canAfford: { check: 'canAfford', attribute: 'cost', resource: 'mana' },
  movedAsRun: { check: 'movedAsRun', attribute: 'rank', step: -1 },
  combination: { check: 'combination', names: [] },
  beatsCoveredGroup: { check: 'beatsCoveredGroup' },
  firstInZoneIncludes: { check: 'firstInZoneIncludes', attributes: { rank: 1 } },
  firstInZoneIncludesLowest: { check: 'firstInZoneIncludesLowest', attribute: 'rank' },
};

const DEFAULT_CONDITIONS: Record<Check, ConditionInput> = {
  ...DEFAULT_BASIC_CONDITIONS,
  anyOf: {
    check: 'anyOf',
    options: [
      { check: 'compareWithCovered', attribute: 'suit', relation: 'same' },
      { check: 'compareWithCovered', attribute: 'rank', relation: 'same' },
    ],
  },
};

const readsCovered = (check: Check) => check === 'compareWithCovered' || check === 'coveredIs';

function defaultEffect(kind: EffectKind, zoneIds: string[]): EffectInput {
  const toZone = zoneIds[0] ?? '';
  switch (kind) {
    case 'revealSourceTop':
      return { effect: 'revealSourceTop' };
    case 'moveCoveredTo':
      return { effect: 'moveCoveredTo', toZone };
    case 'collectRun':
      return { effect: 'collectRun', attribute: 'rank', step: -1, length: 13, toZone };
    case 'pay':
      return { effect: 'pay', attribute: 'cost', resource: 'mana' };
    case 'moveLandedTo':
      return { effect: 'moveLandedTo', toZone };
    case 'draw':
      return { effect: 'draw', deckId: '', count: 1 };
    case 'changeResource':
      return { effect: 'changeResource', resource: 'life', amount: -1, who: 'others' };
    case 'skipNextPlayer':
      return { effect: 'skipNextPlayer' };
    case 'reverseTurnOrder':
      return { effect: 'reverseTurnOrder' };
    case 'nextPlayerDraws':
      return { effect: 'nextPlayerDraws', deckId: '', count: 2, andSkips: true };
  }
}

/** Edits the board's triggers: when a card is put on the table or on another card, what must hold and what happens. */
export function triggerEditor(
  triggers: TriggerInput[],
  zoneIds: string[],
  onChange: (triggers: TriggerInput[]) => void,
): HTMLElement {
  const update = (index: number, patch: Partial<TriggerInput>) =>
    onChange(triggers.map((trigger, i) => (i === index ? { ...trigger, ...patch } : trigger)));
  const add = () => onChange([...triggers, { name: `Trigger ${triggers.length + 1}`, on: 'onCard' }]);
  return el(
    'div',
    { class: 'trigger-editor' },
    triggers.length === 0 ? el('p', { class: 'muted' }, t.setup.noTriggers) : null,
    ...triggers.map((trigger, index) =>
      triggerForm(
        trigger,
        zoneIds,
        (patch) => update(index, patch),
        () => onChange(triggers.filter((_, i) => i !== index)),
      ),
    ),
    el('button', { type: 'button', onClick: add }, t.setup.addTrigger),
  );
}

function triggerForm(
  trigger: TriggerInput,
  zoneIds: string[],
  update: (patch: Partial<TriggerInput>) => void,
  remove: () => void,
): HTMLElement {
  const s = t.setup;
  const effects = trigger.then ?? [];
  const onCard = trigger.on === 'onCard';
  const forTable = (conditions: ConditionInput[] = []) => conditions.map(withoutCovered).filter(isUsable);
  const setOn = (on: TriggerEvent) =>
    update(on === 'onTable' ? { on, require: forTable(trigger.require), when: forTable(trigger.when) } : { on });

  return el(
    'fieldset',
    { class: 'trigger' },
    el(
      'div',
      { class: 'row wrap' },
      textField(trigger.name, s.triggerName, (name) => update({ name })),
      el('label', {}, s.triggerOn),
      selectField<TriggerEvent>(trigger.on, s.triggerOn, t.triggers.events, setOn),
      el('label', {}, s.readsSide),
      selectField<SideChoice>(trigger.side ?? 'shown', s.readsSide, t.triggers.sides, (side) => update({ side })),
      el('button', { type: 'button', class: 'link', onClick: remove }, s.remove),
    ),
    el(
      'div',
      { class: 'row wrap' },
      el('label', {}, s.triggerZones),
      textField((trigger.zones ?? []).join(', '), s.triggerZones, (raw) => update({ zones: splitList(raw) })),
    ),
    el('h4', {}, s.require),
    ...conditionList(trigger.require ?? [], onCard, (require) => update({ require })),
    el('h4', {}, s.when),
    ...conditionList(trigger.when ?? [], onCard, (when) => update({ when })),
    el('h4', {}, s.then),
    ...effects.map((effect, i) =>
      ruleRow(
        effectFields(effect, zoneIds, (next) => update({ then: effects.map((e, j) => (j === i ? next : e)) })),
        () => update({ then: effects.filter((_, j) => j !== i) }),
      ),
    ),
    adder(s.addEffect, t.triggers.effects, (kind) => update({ then: [...effects, defaultEffect(kind, zoneIds)] })),
  );
}

function conditionList(
  conditions: ConditionInput[],
  onCard: boolean,
  set: (conditions: ConditionInput[]) => void,
): HTMLElement[] {
  const checkKinds = Object.fromEntries(
    Object.entries(t.triggers.checks).filter(([kind]) => onCard || !readsCovered(kind as Check)),
  ) as Record<Check, string>;
  return [
    ...conditions.map((condition, i) =>
      ruleRow(
        conditionFields(condition, onCard, (next) => set(conditions.map((c, j) => (j === i ? next : c)))),
        () => set(conditions.filter((_, j) => j !== i)),
      ),
    ),
    adder(t.setup.addCondition, checkKinds, (kind) => set([...conditions, DEFAULT_CONDITIONS[kind]])),
  ];
}

/** onTable triggers have no covered card, so options reading it are dropped. */
function withoutCovered(condition: ConditionInput): ConditionInput {
  if (condition.check !== 'anyOf') return condition;
  return { ...condition, options: condition.options.filter((option) => !readsCovered(option.check)) };
}

const isUsable = (condition: ConditionInput) =>
  condition.check === 'anyOf' ? condition.options.length >= 2 : !readsCovered(condition.check);

function conditionFields(
  condition: ConditionInput,
  onCard: boolean,
  set: (next: ConditionInput) => void,
): HTMLElement[] {
  if (condition.check !== 'anyOf') return basicConditionFields(condition, set);
  const options = condition.options;
  const kinds = Object.fromEntries(
    Object.entries(t.triggers.checks).filter(([kind]) => kind !== 'anyOf' && (onCard || !readsCovered(kind as Check))),
  ) as Record<BasicCheck, string>;
  return [
    el('strong', {}, t.triggers.checks.anyOf),
    el(
      'div',
      { class: 'any-of' },
      ...options.map((option, i) =>
        ruleRow(
          basicConditionFields(option, (next) =>
            set({ ...condition, options: options.map((o, j) => (j === i ? next : o)) }),
          ),
          () => set({ ...condition, options: options.filter((_, j) => j !== i) }),
        ),
      ),
      adder(t.setup.addOption, kinds, (kind) =>
        set({ ...condition, options: [...options, DEFAULT_BASIC_CONDITIONS[kind]] }),
      ),
    ),
  ];
}

function basicConditionFields(condition: BasicConditionInput, set: (next: BasicConditionInput) => void): HTMLElement[] {
  const s = t.setup;
  const label = el('strong', {}, t.triggers.checks[condition.check]);
  switch (condition.check) {
    case 'compareWithCovered':
      return [
        label,
        textField(condition.attribute, s.attribute, (attribute) => set({ ...condition, attribute })),
        selectField<Relation>(condition.relation, s.relation, t.triggers.relations, (relation) =>
          set({ ...condition, relation }),
        ),
        textField(condition.coveredAttribute ?? '', s.coveredAttribute, (raw) => {
          const next = { ...condition };
          if (raw.trim()) next.coveredAttribute = raw.trim();
          else delete next.coveredAttribute;
          set(next);
        }),
      ];
    case 'canAfford':
      return [
        label,
        textField(condition.attribute, s.attribute, (attribute) => set({ ...condition, attribute })),
        textField(condition.resource, s.resource, (resource) => set({ ...condition, resource: resource.trim() })),
      ];
    case 'attributeIs':
    case 'coveredIs':
      return [
        label,
        textField(condition.attribute, s.attribute, (attribute) => set({ ...condition, attribute })),
        textField(String(condition.value), s.value, (raw) => set({ ...condition, value: parseValue(raw) })),
      ];
    case 'movedAsRun':
      return [
        label,
        textField(condition.attribute, s.attribute, (attribute) => set({ ...condition, attribute })),
        stepField(condition.step, (step) => set({ ...condition, step })),
        sameAttributeField(condition, set),
      ];
    case 'combination':
      return [
        label,
        textField((condition.names ?? []).join(', '), s.combinationNames, (raw) =>
          set({ ...condition, names: splitList(raw) }),
        ),
      ];
    case 'beatsCoveredGroup':
      return [label];
    case 'firstInZoneIncludesLowest':
      return [label, textField(condition.attribute, s.attribute, (attribute) => set({ ...condition, attribute }))];
    case 'firstInZoneIncludes':
      return [
        label,
        textField(formatAttributes(condition.attributes), s.attributes, (raw) =>
          set({ ...condition, attributes: parseAttributes(raw) }),
        ),
      ];
  }
}

function effectFields(effect: EffectInput, zoneIds: string[], set: (next: EffectInput) => void): HTMLElement[] {
  const s = t.setup;
  const label = el('strong', {}, t.triggers.effects[effect.effect]);
  const zones = Object.fromEntries(zoneIds.map((id) => [id, id]));
  switch (effect.effect) {
    case 'revealSourceTop':
      return [label];
    case 'moveCoveredTo':
      return [label, selectField(effect.toZone, s.toZone, zones, (toZone) => set({ ...effect, toZone }))];
    case 'collectRun':
      return [
        label,
        textField(effect.attribute, s.attribute, (attribute) => set({ ...effect, attribute })),
        stepField(effect.step, (step) => set({ ...effect, step })),
        sameAttributeField(effect, set),
        numberField(effect.length, s.length, (length) => set({ ...effect, length: length ?? 2 })),
        selectField(effect.toZone, s.toZone, zones, (toZone) => set({ ...effect, toZone })),
      ];
    case 'pay':
      return [
        label,
        textField(effect.attribute, s.attribute, (attribute) => set({ ...effect, attribute })),
        textField(effect.resource, s.resource, (resource) => set({ ...effect, resource: resource.trim() })),
      ];
    case 'moveLandedTo':
      return [label, selectField(effect.toZone, s.toZone, zones, (toZone) => set({ ...effect, toZone }))];
    case 'draw':
      return [
        label,
        textField(effect.deckId, s.deckId, (deckId) => set({ ...effect, deckId: deckId.trim() })),
        numberField(effect.count, s.count, (count) => set({ ...effect, count: count ?? 1 })),
      ];
    case 'changeResource':
      return [
        label,
        selectField(effect.who ?? 'self', s.resource, s.whoChanges, (who) => set({ ...effect, who })),
        textField(effect.resource, s.resource, (resource) => set({ ...effect, resource: resource.trim() })),
        textField(String(effect.amount), s.amount, (raw) => set({ ...effect, amount: Math.trunc(Number(raw)) || 0 })),
      ];
    case 'skipNextPlayer':
    case 'reverseTurnOrder':
      return [label];
    case 'nextPlayerDraws':
      return [
        label,
        textField(effect.deckId, s.deckId, (deckId) => set({ ...effect, deckId: deckId.trim() })),
        numberField(effect.count, s.count, (count) => set({ ...effect, count: count ?? 1 })),
        el(
          'label',
          { class: 'check' },
          toggleField(effect.andSkips ?? false, s.andSkips, (andSkips) => set({ ...effect, andSkips })),
          s.andSkips,
        ),
      ];
  }
}

const stepField = (step: Step, onValue: (step: Step) => void) =>
  selectField(String(step) as '-1' | '1', t.setup.step, t.triggers.steps, (value) => onValue(Number(value) as Step));

function sameAttributeField<T extends { sameAttribute?: string | undefined }>(rule: T, set: (next: T) => void) {
  return textField(rule.sameAttribute ?? '', t.setup.sameAttribute, (raw) => {
    const next = { ...rule };
    if (raw.trim()) next.sameAttribute = raw.trim();
    else delete next.sameAttribute;
    set(next);
  });
}

const ruleRow = (fields: HTMLElement[], remove: () => void) =>
  el(
    'div',
    { class: 'row wrap rule' },
    ...fields,
    el('button', { type: 'button', class: 'link', onClick: remove }, t.setup.remove),
  );

function adder<K extends string>(label: string, options: Record<K, string>, onPick: (kind: K) => void): HTMLElement {
  const select = el(
    'select',
    { 'aria-label': label, onChange: () => select.value && onPick(select.value as K) },
    el('option', { value: '' }, label),
    ...(Object.entries(options) as [K, string][]).map(([kind, text]) => el('option', { value: kind }, text)),
  );
  return select;
}
