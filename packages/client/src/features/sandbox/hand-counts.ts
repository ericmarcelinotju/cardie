import type { PlayerView, TableView } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';

export interface HandCountsProps {
  view: TableView;
  onAdjustScore(playerId: string, delta: number): void;
}

/** Hand sizes, scores and tricks are public; the host can change any score. */
export function handCounts({ view, onAdjustScore }: HandCountsProps): HTMLElement {
  const isHost = view.players.some((p) => p.id === view.you && p.isHost);
  const showTricks = !!view.board?.layout.turns?.tricks;
  return el(
    'section',
    { class: 'panel' },
    el('h2', {}, t.scores.title),
    el(
      'ul',
      { class: 'players' },
      ...view.players.map((player) => playerRow(player, isHost, showTricks, onAdjustScore)),
    ),
  );
}

function playerRow(
  player: PlayerView,
  isHost: boolean,
  showTricks: boolean,
  onAdjustScore: (playerId: string, delta: number) => void,
): HTMLElement {
  const details = [
    `🂠 ${player.handCount}`,
    showTricks ? t.scores.tricks(player.tricks) : null,
    t.scores.score(player.score),
  ];
  const adjust = (delta: number, label: string, text: string) =>
    el(
      'button',
      { type: 'button', class: 'link', 'aria-label': label, onClick: () => onAdjustScore(player.id, delta) },
      text,
    );
  return el(
    'li',
    {},
    `${player.nickname} · ${details.filter(Boolean).join(' · ')}`,
    isHost ? adjust(1, t.scores.add(player.nickname), '+1') : null,
    isHost ? adjust(-1, t.scores.subtract(player.nickname), '−1') : null,
  );
}
