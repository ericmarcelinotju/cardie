import type { SessionView } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';

/** Shown before a game starts: who is here, and the Start button for the host. */
export function waitingRoom(view: SessionView, onStart: () => void): HTMLElement {
  const isHost = view.players.some((p) => p.id === view.you && p.isHost);
  const { minPlayers, maxPlayers } = view.game;
  const enough = view.players.length >= minPlayers;
  return el(
    'section',
    { class: 'panel waiting-room', 'aria-labelledby': 'waiting-title' },
    el('h2', { id: 'waiting-title' }, view.game.name),
    view.abandonedBy ? el('p', { class: 'notice' }, t.session.abandoned(view.abandonedBy)) : null,
    view.game.description ? el('p', { class: 'notice' }, view.game.description) : null,
    el('p', { class: 'muted' }, t.session.playerRange(minPlayers, maxPlayers, view.players.length)),
    isHost
      ? el('button', { type: 'button', class: 'primary', disabled: !enough, onClick: onStart }, t.session.start)
      : el('p', {}, t.session.waitingForHost),
  );
}
