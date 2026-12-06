import type { CardView, TableView } from '@tabletop/engine';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';
import { zoneAccepts } from './zone-hints';

export interface HandPanelProps {
  view: TableView;
  selectedCardId: string | null;
  onSelect(cardId: string | null): void;
  onPlace(zoneId: string): void;
}

export function handPanel({ view, selectedCardId, onSelect, onPlace }: HandPanelProps): HTMLElement {
  const cards = view.hand.map((card) =>
    el(
      'button',
      {
        type: 'button',
        class: 'hand-card',
        'aria-pressed': card.id === selectedCardId ? 'true' : 'false',
        onClick: () => onSelect(card.id === selectedCardId ? null : card.id),
      },
      el('strong', {}, card.face?.title ?? card.back),
      card.face?.text ? el('span', {}, card.face.text) : null,
    ),
  );
  const selected = view.hand.find((card) => card.id === selectedCardId) ?? null;
  return el(
    'section',
    { class: 'panel hand-panel', 'aria-labelledby': 'hand-title' },
    el('h2', { id: 'hand-title' }, `${t.hand.title} (${view.hand.length})`),
    view.hand.length === 0 ? el('p', { class: 'muted' }, t.hand.empty) : el('div', { class: 'hand-cards' }, ...cards),
    selected
      ? placeControls(view, selected, onPlace)
      : view.hand.length > 0
        ? el('p', { class: 'muted' }, t.hand.hint)
        : null,
  );
}

function placeControls(view: TableView, card: CardView, onPlace: (zoneId: string) => void): HTMLElement {
  const board = view.board;
  const isHost = view.players.some((p) => p.id === view.you && p.isHost);
  const zones = board?.layout.zones.filter((zone) => zoneAccepts(zone, board, card, isHost)) ?? [];
  const select = el(
    'select',
    { id: 'place-zone', 'aria-label': t.hand.zone },
    ...zones.map((zone) => el('option', { value: zone.id }, zone.name)),
  );
  return el(
    'div',
    { class: 'row' },
    el('label', { for: 'place-zone' }, t.hand.zone),
    select,
    el(
      'button',
      { type: 'button', class: 'primary', disabled: zones.length === 0, onClick: () => onPlace(select.value) },
      t.hand.place,
    ),
  );
}
