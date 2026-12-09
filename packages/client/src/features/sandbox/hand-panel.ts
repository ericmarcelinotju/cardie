import type { CardView, TableView } from '@tabletop/engine';
import type { CardImages } from '../../shared/card-images';
import { el } from '../../shared/dom';
import { t } from '../../shared/i18n';
import { zoneAccepts } from './zone-hints';

export interface HandPanelProps {
  view: TableView;
  images: CardImages;
  selectedCardIds: string[];
  /** Attribute to sort the hand by, or null for dealt order. */
  sortBy: string | null;
  onToggle(cardId: string): void;
  onSortBy(attribute: string | null): void;
  onPlace(zoneId: string): void;
  onGive(playerId: string): void;
}

/** Your hand: select one or more cards, then put them down together. */
export function handPanel({
  view,
  images,
  selectedCardIds,
  sortBy,
  onToggle,
  onSortBy,
  onPlace,
  onGive,
}: HandPanelProps): HTMLElement {
  const selected = new Set(selectedCardIds);
  const cards = sorted(view.hand, sortBy).map((card) =>
    el(
      'button',
      {
        type: 'button',
        class: `hand-card${isRed(card) ? ' red' : ''}`,
        style: `flex-basis: ${handCardWidth(card)}rem`,
        'aria-pressed': selected.has(card.id) ? 'true' : 'false',
        onClick: () => onToggle(card.id),
      },
      ...handCardContent(card, images),
    ),
  );
  const first = view.hand.find((card) => selected.has(card.id)) ?? null;
  return el(
    'section',
    { class: 'panel hand-panel', 'aria-labelledby': 'hand-title' },
    el(
      'div',
      { class: 'row' },
      el('h2', { id: 'hand-title' }, `${t.hand.title} (${view.hand.length})`),
      sortPicker(view.hand, sortBy, onSortBy),
    ),
    view.hand.length === 0 ? el('p', { class: 'muted' }, t.hand.empty) : el('div', { class: 'hand-cards' }, ...cards),
    first ? placeControls(view, first, selected.size, onPlace) : null,
    first ? giveControls(view, selected.size, onGive) : null,
    first ? null : view.hand.length > 0 ? el('p', { class: 'muted' }, t.hand.hint) : null,
  );
}

/** Hand cards share one height; the width keeps each card's real proportions. */
const HAND_CARD_HEIGHT_REM = 8.5;
const handCardWidth = ({ size }: CardView) => ((HAND_CARD_HEIGHT_REM * size.width) / size.height).toFixed(2);

function handCardContent(card: CardView, images: CardImages): HTMLElement[] {
  const side = card.face ?? card.back;
  const picture = images.source(side.image);
  return [
    el('strong', {}, side.title),
    picture ? el('img', { src: picture, alt: '' }) : null,
    side.text ? el('span', {}, side.text) : null,
  ].filter((part): part is HTMLElement => part !== null);
}

function placeControls(view: TableView, card: CardView, count: number, onPlace: (zoneId: string) => void): HTMLElement {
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
      t.hand.place(count),
    ),
  );
}

/** Pass the selected cards to another player (e.g. three cards in Hearts, or a Go Fish answer). */
function giveControls(view: TableView, count: number, onGive: (playerId: string) => void): HTMLElement | null {
  const others = view.players.filter((p) => p.id !== view.you);
  if (others.length === 0) return null;
  const select = el(
    'select',
    { id: 'give-player', 'aria-label': t.hand.giveTo },
    ...others.map((p) => el('option', { value: p.id }, p.nickname)),
  );
  return el(
    'div',
    { class: 'row' },
    el('label', { for: 'give-player' }, t.hand.giveTo),
    select,
    el('button', { type: 'button', onClick: () => onGive(select.value) }, t.hand.give(count)),
  );
}

function sortPicker(hand: CardView[], sortBy: string | null, onSortBy: (attribute: string | null) => void) {
  const attributes = [...new Set(hand.flatMap((card) => Object.keys(card.face?.attributes ?? {})))];
  if (attributes.length === 0) return null;
  return el(
    'select',
    {
      'aria-label': t.hand.sortBy,
      class: 'sort-picker',
      onChange: (e: Event) => onSortBy((e.target as HTMLSelectElement).value || null),
    },
    el('option', { value: '', selected: sortBy === null }, t.hand.dealtOrder),
    ...attributes.map((name) => el('option', { value: name, selected: name === sortBy }, `${t.hand.sortBy}: ${name}`)),
  );
}

function sorted(hand: CardView[], attribute: string | null): CardView[] {
  if (!attribute) return hand;
  const valueOf = (card: CardView) => card.face?.attributes[attribute];
  return [...hand].sort((a, b) => {
    const [x, y] = [valueOf(a), valueOf(b)];
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    return String(x ?? '').localeCompare(String(y ?? ''));
  });
}

const isRed = (card: CardView) => /[♥♦]/.test(card.face?.title ?? '');
