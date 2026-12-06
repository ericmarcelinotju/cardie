import type { ConditionInput, EffectInput, Relation, TriggerEvent, TriggerInput } from '@tabletop/engine';
import { el } from '../../../shared/dom';
import { t } from '../../../shared/i18n';
import { formatAttributes } from '../trigger-text';
import { numberField, selectField, splitList, textField } from './form-fields';

type Step = -1 | 1;

type Check = ConditionInput['check'];
type EffectKind = EffectInput['effect'];

const DEFAULT_CONDITIONS: Record<Check, ConditionInput> = {
  compareWithCovered: { check: 'compareWithCovered', attribute: 'rank', relation: 'oneLower' },
  attributeIs: { check: 'attributeIs', attribute: 'rank', value: 13 },
  movedAsRun: { check: 'movedAsRun', attribute: 'rank', step: -1 },
  combination: { check: 'combination', names: [] },
  beatsCoveredGroup: { check: 'beatsCoveredGroup' },
  firstInZoneIncludes: { check: 'firstInZoneIncludes', attributes: { rank: 1 } },
  firstInZoneIncludesLowest: { check: 'firstInZoneIncludesLowest', attribute: 'rank' },
};

function defaultEffect(kind: EffectKind, zoneIds: string[]): EffectInput {
  const toZone = zoneIds[0] ?? '';
  switch (kind) {
    case 'revealSourceTop':
      return { effect: 'revealSourceTop' };
    case 'moveCoveredTo':
      return { effect: 'moveCoveredTo', toZone };
    case 'collectRun':
      return { effect: 'collectRun', attribute: 'rank', step: -1, length: 13, toZone };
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
  const conditions = trigger.require ?? [];
  const effects = trigger.then ?? [];
  const setOn = (on: TriggerEvent) =>
    update({ on, require: on === 'onTable' ? conditions.filter((c) => c.check !== 'compareWithCovered') : conditions });
  const checkKinds = Object.fromEntries(
    Object.entries(t.triggers.checks).filter(([kind]) => trigger.on === 'onCard' || kind !== 'compareWithCovered'),
  ) as Record<Check, string>;

  return el(
    'fieldset',
    { class: 'trigger' },
    el(
      'div',
      { class: 'row wrap' },
      textField(trigger.name, s.triggerName, (name) => update({ name })),
      el('label', {}, s.triggerOn),
      selectField<TriggerEvent>(trigger.on, s.triggerOn, t.triggers.events, setOn),
      el('button', { type: 'button', class: 'link', onClick: remove }, s.remove),
    ),
    el(
      'div',
      { class: 'row wrap' },
      el('label', {}, s.triggerZones),
      textField((trigger.zones ?? []).join(', '), s.triggerZones, (raw) => update({ zones: splitList(raw) })),
    ),
    el('h4', {}, s.require),
    ...conditions.map((condition, i) =>
      ruleRow(
        conditionFields(condition, (next) => update({ require: conditions.map((c, j) => (j === i ? next : c)) })),
        () => update({ require: conditions.filter((_, j) => j !== i) }),
      ),
    ),
    adder(s.addCondition, checkKinds, (kind) => update({ require: [...conditions, DEFAULT_CONDITIONS[kind]] })),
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

function conditionFields(condition: ConditionInput, set: (next: ConditionInput) => void): HTMLElement[] {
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
      ];
    case 'attributeIs':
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
  }
}

/** Reads "rank=3, suit=diamonds" back into { rank: 3, suit: 'diamonds' }. */
const parseAttributes = (raw: string): Record<string, string | number> =>
  Object.fromEntries(
    splitList(raw)
      .map((pair) => pair.split('=').map((part) => part.trim()))
      .filter(([name, value]) => name && value)
      .map(([name, value]) => [name, parseValue(value ?? '')]),
  );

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

/** Numbers stay numbers so they can be compared with "one lower" and friends. */
const parseValue = (raw: string): string | number =>
  raw.trim() !== '' && !Number.isNaN(Number(raw)) ? Number(raw) : raw.trim();
