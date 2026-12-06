import type { TableView } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';

export function playersBar(view: TableView): HTMLElement {
  return el(
    'ul',
    { class: 'players', 'aria-label': 'Players' },
    ...view.players.map((player) =>
      el(
        'li',
        { class: player.connected ? '' : 'offline' },
        player.id === view.you ? el('strong', {}, player.nickname) : player.nickname,
        player.isHost ? el('span', { class: 'badge' }, t.table.host) : null,
        ` 🂠 ${player.handCount}`,
        player.connected ? null : el('span', { class: 'badge' }, t.table.offline),
      ),
    ),
  );
}
