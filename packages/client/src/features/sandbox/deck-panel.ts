import type { DealTarget, DeckView, TableCommandInput, TableView } from '@tabletop/engine';
import { el, replaceChildren } from '../../shared/dom';
import { t } from '../../shared/i18n';
import { showToast } from '../../shared/toast';

const DEFAULT_DEAL_COUNT = 5;

const checkbox = (label: string, checked: boolean, onValue: (checked: boolean) => void) =>
  el(
    'label',
    { class: 'check' },
    el('input', {
      type: 'checkbox',
      checked,
      onChange: (e: Event) => onValue((e.target as HTMLInputElement).checked),
    }),
    label,
  );

/** Deck list for everyone; shuffle and deal controls for the host. Keeps its own form state. */
export class DeckPanel {
  readonly element = el('section', { class: 'panel deck-panel', 'aria-labelledby': 'decks-title' });
  private dealCount = DEFAULT_DEAL_COUNT;
  private untilEmpty = false;
  private readonly excludedPlayers = new Set<string>();
  private target: 'players' | 'zones' = 'players';
  private readonly chosenZones = new Set<string>();
  private dealFaceUp = true;

  constructor(private readonly send: (command: TableCommandInput) => void) {}

  update(view: TableView): void {
    const isHost = view.players.some((p) => p.id === view.you && p.isHost);
    replaceChildren(
      this.element,
      el('h2', { id: 'decks-title' }, t.decks.title),
      view.decks.length === 0 ? el('p', { class: 'muted' }, t.decks.empty) : null,
      ...view.decks.map((deck) => this.deckRow(deck, view, isHost)),
    );
  }

  private deckRow(deck: DeckView, view: TableView, isHost: boolean): HTMLElement {
    const summary = el('p', {}, el('strong', {}, deck.name), ` — ${t.table.cards(deck.count)}`);
    if (view.phase !== 'playing') return el('div', { class: 'deck' }, summary);
    const draw =
      isHost || deck.drawableBy === 'anyone'
        ? el(
            'button',
            { type: 'button', onClick: () => this.send({ type: 'drawCards', deckId: deck.id, count: 1 }) },
            t.decks.draw,
          )
        : null;
    if (!isHost) return el('div', { class: 'deck' }, summary, draw);
    return el('div', { class: 'deck' }, summary, draw, this.shuffleButton(deck), this.dealForm(deck, view));
  }

  private shuffleButton(deck: DeckView): HTMLElement {
    const shuffle = () => {
      this.send({ type: 'shuffleDeck', deckId: deck.id });
      showToast(t.decks.shuffled(deck.name));
    };
    return el('button', { type: 'button', onClick: shuffle }, t.decks.shuffle);
  }

  private dealForm(deck: DeckView, view: TableView): HTMLElement {
    const countId = `deal-count-${deck.id}`;
    const count = el('input', {
      id: countId,
      type: 'number',
      min: 1,
      value: this.dealCount,
      class: 'narrow',
      disabled: this.untilEmpty,
      onChange: (e: Event) => (this.dealCount = Math.max(1, Number((e.target as HTMLInputElement).value) || 1)),
    });
    const untilEmpty = el('input', {
      type: 'checkbox',
      checked: this.untilEmpty,
      onChange: (e: Event) => {
        this.untilEmpty = (e.target as HTMLInputElement).checked;
        count.disabled = this.untilEmpty;
      },
    });
    const deal = () => {
      const mode = this.untilEmpty
        ? ({ kind: 'untilEmpty' } as const)
        : ({ kind: 'count', count: this.dealCount } as const);
      this.send({ type: 'deal', request: { deckId: deck.id, to: this.dealTarget(view), mode } });
    };
    return el(
      'fieldset',
      { class: 'deal-form' },
      el('legend', {}, t.decks.deal),
      el(
        'div',
        { class: 'row' },
        el('label', { for: countId }, t.decks.count),
        count,
        el('label', { class: 'check' }, untilEmpty, t.decks.untilEmpty),
      ),
      this.targetPicker(view),
      el('button', { type: 'button', class: 'primary', onClick: deal }, t.decks.deal),
    );
  }

  /** Deal into hands, or onto zones (e.g. a solitaire tableau) face up or down. */
  private targetPicker(view: TableView): HTMLElement {
    const zones = view.board?.layout.zones ?? [];
    const options =
      this.target === 'players'
        ? view.players.map((player) =>
            checkbox(player.nickname, !this.excludedPlayers.has(player.id), (on) =>
              on ? this.excludedPlayers.delete(player.id) : this.excludedPlayers.add(player.id),
            ),
          )
        : [
            ...zones.map((zone) =>
              checkbox(zone.name, this.chosenZones.has(zone.id), (on) =>
                on ? this.chosenZones.add(zone.id) : this.chosenZones.delete(zone.id),
              ),
            ),
            checkbox(t.decks.faceUp, this.dealFaceUp, (on) => (this.dealFaceUp = on)),
          ];
    const select = el(
      'select',
      {
        'aria-label': t.decks.to,
        onChange: (e: Event) => {
          this.target = (e.target as HTMLSelectElement).value as 'players' | 'zones';
          this.update(view);
        },
      },
      el('option', { value: 'players', selected: this.target === 'players' }, t.decks.toPlayers),
      el('option', { value: 'zones', selected: this.target === 'zones' }, t.decks.toZones),
    );
    return el('div', { class: 'row wrap' }, el('span', {}, t.decks.to), select, ...options);
  }

  private dealTarget(view: TableView): DealTarget {
    if (this.target === 'players') {
      return {
        kind: 'players',
        playerIds: view.players.map((p) => p.id).filter((id) => !this.excludedPlayers.has(id)),
      };
    }
    const zoneIds = (view.board?.layout.zones ?? []).map((z) => z.id).filter((id) => this.chosenZones.has(id));
    return { kind: 'zones', zoneIds, faceUp: this.dealFaceUp };
  }
}
