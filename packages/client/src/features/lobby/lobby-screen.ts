import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';
import type { TableConnection, TableNetwork } from '../../shared/network';
import { showToast } from '../../shared/toast';
import { GAMES, LIMITS, type GameId } from '@tabletop/engine';
import { playableGames } from '../game-screens';

interface LobbyOptions {
  network: TableNetwork;
  /** Kept between visits, so going back from the new-table step does not lose it. */
  nickname: string;
  onNewTable: (nickname: string, game: GameId) => void;
  onConnected: (connection: TableConnection) => void;
}

export function lobbyScreen({ network, nickname: remembered, onNewTable, onConnected }: LobbyOptions): HTMLElement {
  const nickname = el('input', {
    id: 'nickname',
    required: true,
    maxlength: LIMITS.nicknameLength,
    autocomplete: 'nickname',
    value: remembered,
  });
  const games = playableGames();
  // With one game there is nothing to choose; its own setup step picks the preset.
  const game = el(
    'select',
    { id: 'game', hidden: games.length < 2 },
    ...games.map((id) => el('option', { value: id }, GAMES[id].name)),
  );
  const code = el('input', { id: 'room-code', maxlength: 5, autocomplete: 'off', class: 'code-input' });
  const newTable = () => {
    if (nickname.reportValidity()) onNewTable(nickname.value.trim(), game.value as GameId);
  };
  const joinButton = el('button', { type: 'button', onClick: () => void join() }, t.lobby.join);

  async function join() {
    if (!nickname.reportValidity()) return;
    joinButton.disabled = true;
    try {
      onConnected(await network.joinTable(code.value, nickname.value.trim()));
    } catch (error) {
      showToast(error instanceof Error ? error.message : t.errors.CONNECTION, 'error');
      joinButton.disabled = false;
    }
  }

  return el(
    'section',
    { class: 'lobby' },
    el('h1', {}, t.appTitle),
    el('p', {}, t.lobby.subtitle),
    el('label', { for: 'nickname' }, t.lobby.nickname),
    nickname,
    games.length < 2 ? null : el('label', { for: 'game' }, t.lobby.game),
    el(
      'div',
      { class: 'lobby-join' },
      game,
      el('button', { type: 'button', class: 'primary', onClick: newTable }, t.lobby.create),
    ),
    el('label', { for: 'room-code' }, t.lobby.roomCode),
    el('div', { class: 'lobby-join' }, code, joinButton),
  );
}
