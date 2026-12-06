import type { Trigger } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';
import { describeTrigger } from './trigger-text';

/** Shows every player the triggers that decide which moves are allowed. */
export function rulesPanel(triggers: Trigger[]): HTMLElement {
  return el(
    'section',
    { class: 'panel rules-panel', 'aria-labelledby': 'rules-title' },
    el('h2', { id: 'rules-title' }, t.triggers.title),
    triggers.length === 0
      ? el('p', { class: 'muted' }, t.setup.noTriggers)
      : el(
          'ul',
          {},
          ...triggers.map((trigger) => {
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
