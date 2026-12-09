import type { PlayerView, Resource, TableView } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';

export interface HandCountsProps {
  view: TableView;
  onAdjustScore(playerId: string, delta: number): void;
  onAdjustResource(playerId: string, resourceId: string, delta: number): void;
}

/** Hand sizes, scores, tricks and resources are public; the host can change any, a player their own resources. */
export function handCounts({ view, onAdjustScore, onAdjustResource }: HandCountsProps): HTMLElement {
  const isHost = view.players.some((p) => p.id === view.you && p.isHost);
  const showTricks = !!view.board?.layout.turns?.tricks;
  const resources = view.board?.layout.resources ?? [];
  return el(
    'section',
    { class: 'panel' },
    el('h2', {}, t.scores.title),
    el(
      'ul',
      { class: 'players' },
      ...view.players.map((player) =>
        el(
          'li',
          {},
          playerRow(player, isHost, showTricks, onAdjustScore),
          ...resources.map((resource) =>
            resourceRow(player, resource, isHost || player.id === view.you, onAdjustResource),
          ),
        ),
      ),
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
    'div',
    {},
    `${player.nickname} · ${details.filter(Boolean).join(' · ')}`,
    isHost ? adjust(1, t.scores.add(player.nickname), '+1') : null,
    isHost ? adjust(-1, t.scores.subtract(player.nickname), '−1') : null,
  );
}

function resourceRow(
  player: PlayerView,
  resource: Resource,
  canAdjust: boolean,
  onAdjust: (playerId: string, resourceId: string, delta: number) => void,
): HTMLElement {
  const button = (delta: number, label: string, text: string) =>
    el(
      'button',
      { type: 'button', class: 'link', 'aria-label': label, onClick: () => onAdjust(player.id, resource.id, delta) },
      text,
    );
  return el(
    'div',
    { class: 'muted' },
    `${resource.name} ${player.resources[resource.id] ?? 0}`,
    canAdjust ? button(1, t.scores.resourceUp(resource.name, player.nickname), '+1') : null,
    canAdjust ? button(-1, t.scores.resourceDown(resource.name, player.nickname), '−1') : null,
  );
}
