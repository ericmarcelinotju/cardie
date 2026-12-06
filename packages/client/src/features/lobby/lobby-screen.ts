import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';
import type { TableConnection, TableNetwork } from '../../shared/network';
import { showToast } from '../../shared/toast';
import { LIMITS } from '@tabletop/engine';

export function lobbyScreen(network: TableNetwork, onConnected: (connection: TableConnection) => void): HTMLElement {
  const nickname = el('input', {
    id: 'nickname',
    required: true,
    maxlength: LIMITS.nicknameLength,
    autocomplete: 'nickname',
  });
  const code = el('input', { id: 'room-code', maxlength: 5, autocomplete: 'off', class: 'code-input' });
  const buttons = [
    el(
      'button',
      { type: 'button', onClick: () => connect(() => network.createTable(nickname.value.trim())) },
      t.lobby.create,
    ),
    el(
      'button',
      { type: 'button', onClick: () => connect(() => network.joinTable(code.value, nickname.value.trim())) },
      t.lobby.join,
    ),
  ];
  const [createButton, joinButton] = buttons;

  async function connect(open: () => Promise<TableConnection>) {
    if (!nickname.reportValidity()) return;
    buttons.forEach((button) => (button.disabled = true));
    try {
      onConnected(await open());
    } catch (error) {
      showToast(error instanceof Error ? error.message : t.errors.CONNECTION, 'error');
      buttons.forEach((button) => (button.disabled = false));
    }
  }

  return el(
    'section',
    { class: 'lobby' },
    el('h1', {}, t.appTitle),
    el('p', {}, t.lobby.subtitle),
    el('label', { for: 'nickname' }, t.lobby.nickname),
    nickname,
    el('div', { class: 'lobby-actions' }, createButton),
    el('label', { for: 'room-code' }, t.lobby.roomCode),
    el('div', { class: 'lobby-join' }, code, joinButton),
  );
}
