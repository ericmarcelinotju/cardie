import type { TableView } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';

/** Hand sizes are public; the session header already shows who is here. */
export function handCounts(view: TableView): HTMLElement {
  return el(
    'section',
    { class: 'panel' },
    el('h2', {}, t.hand.counts),
    el(
      'ul',
      { class: 'players' },
      ...view.players.map((player) => el('li', {}, `${player.nickname} 🂠 ${player.handCount}`)),
    ),
  );
}
