import type { TableView } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';

export interface TurnPanelProps {
  view: TableView;
  onStartTurns(): void;
  onPass(): void;
  onEndTurn(): void;
}

/** Whose turn it is, Pass for the current player, Start turns for the host. Hidden when the board has no turns. */
export function turnPanel({ view, onStartTurns, onPass, onEndTurn }: TurnPanelProps): HTMLElement | null {
  const config = view.board?.layout.turns;
  if (!config) return null;
  const isHost = view.players.some((p) => p.id === view.you && p.isHost);
  const turns = view.turns;
  const current = view.players.find((p) => p.id === turns?.current);
  const yours = turns !== null && turns.current === view.you;
  const leading = yours && (turns.lastPlayer === null || turns.lastPlayer === view.you);
  const manual = config.endTurn === 'manual';
  const status = !turns
    ? t.turns.notStarted
    : yours
      ? leading && config.leaderMustPlay
        ? t.turns.yoursLeading
        : t.turns.yours
      : t.turns.waiting(current?.nickname ?? '?');
  return el(
    'section',
    { class: `panel turn-panel${yours ? ' your-turn' : ''}`, 'aria-live': 'polite' },
    el('h2', {}, t.turns.title),
    el('p', {}, el('strong', {}, status)),
    turns?.direction === -1 ? el('p', { class: 'muted' }, t.turns.reversed) : null,
    el(
      'div',
      { class: 'row' },
      yours && manual ? el('button', { type: 'button', class: 'primary', onClick: onEndTurn }, t.turns.endTurn) : null,
      yours && config.allowPass && !(manual && turns.played)
        ? el('button', { type: 'button', disabled: config.leaderMustPlay && leading, onClick: onPass }, t.turns.pass)
        : null,
      isHost ? el('button', { type: 'button', onClick: onStartTurns }, t.turns.start) : null,
    ),
  );
}
