import type { BoardLayout } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';
import { describeCombination, describeResources, describeTrigger, describeTurns } from './trigger-text';

/** Shows every player the turns, combinations and triggers that decide which moves are allowed. */
export function rulesPanel(layout: BoardLayout): HTMLElement {
  const list = (lines: string[]) => el('ul', {}, ...lines.map((line) => el('li', {}, line)));
  const resources = describeResources(layout);
  return el(
    'section',
    { class: 'panel rules-panel', 'aria-labelledby': 'rules-title' },
    el('h2', { id: 'rules-title' }, t.triggers.title),
    layout.turns ? el('h3', {}, t.triggers.turns) : null,
    layout.turns ? list(describeTurns(layout.turns)) : null,
    resources.length ? el('h3', {}, t.triggers.resources) : null,
    resources.length ? list(resources) : null,
    layout.combinations.length ? el('h3', {}, t.triggers.combinations) : null,
    layout.combinations.length ? list(layout.combinations.map(describeCombination)) : null,
    el('h3', {}, t.setup.triggers),
    layout.triggers.length === 0
      ? el('p', { class: 'muted' }, t.setup.noTriggers)
      : el(
          'ul',
          {},
          ...layout.triggers.map((trigger) => {
            const [event, ...rules] = describeTrigger(trigger);
            return el(
              'li',
              {},
              el('strong', {}, trigger.name),
              el('div', { class: 'muted' }, event),
              ...rules.map((rule) => el('div', {}, rule)),
            );
          }),
        ),
  );
}
