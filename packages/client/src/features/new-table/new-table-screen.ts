import type { GameId } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';
import type { TableConnection, TableNetwork } from '../../shared/network';
import { showToast } from '../../shared/toast';
import { GAME_SETUPS } from '../game-screens';

interface NewTableOptions {
  network: TableNetwork;
  nickname: string;
  game: GameId;
  onConnected: (connection: TableConnection) => void;
  onBack: () => void;
}

/** The configure step: choose and tune the game first, so the table opens ready to play. */
export function newTableScreen({ network, nickname, game, onConnected, onBack }: NewTableOptions): HTMLElement {
  const setup = GAME_SETUPS[game]?.();
  const create = el('button', { type: 'button', class: 'primary', onClick: () => void open() }, t.newTable.create);

  async function open() {
    const chosen = setup?.config() ?? { ok: true, config: null };
    if (!chosen.ok) return showToast(chosen.error, 'error');
    create.disabled = true;
    try {
      onConnected(await network.createTable(nickname, game, chosen.config));
    } catch (error) {
      showToast(error instanceof Error ? error.message : t.errors.CONNECTION, 'error');
      create.disabled = false;
    }
  }

  return el(
    'section',
    { class: 'panel new-table', 'aria-labelledby': 'new-table-title' },
    el('h1', { id: 'new-table-title' }, t.newTable.title),
    el('p', { class: 'muted' }, t.newTable.subtitle),
    setup?.element,
    el(
      'div',
      { class: 'row new-table-actions' },
      el('button', { type: 'button', onClick: onBack }, t.newTable.back),
      create,
    ),
  );
}
