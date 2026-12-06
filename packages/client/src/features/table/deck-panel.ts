import type { DeckView, TableCommandInput, TableView } from '@tabletop/engine';
import { el, replaceChildren } from '../../shared/dom';
import { t } from '../../shared/i18n';
import { showToast } from '../../shared/toast';

const DEFAULT_DEAL_COUNT = 5;

/** Deck list for everyone; shuffle and deal controls for the host. Keeps its own form state. */
export class DeckPanel {
  readonly element = el('section', { class: 'panel deck-panel', 'aria-labelledby': 'decks-title' });
  private dealCount = DEFAULT_DEAL_COUNT;
  private untilEmpty = false;
  private readonly excludedPlayers = new Set<string>();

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
    if (!isHost || view.phase !== 'playing') return el('div', { class: 'deck' }, summary);
    return el('div', { class: 'deck' }, summary, this.shuffleButton(deck), this.dealForm(deck, view));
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
    const players = view.players.map((player) =>
      el(
        'label',
        { class: 'check' },
        el('input', {
          type: 'checkbox',
          checked: !this.excludedPlayers.has(player.id),
          onChange: (e: Event) =>
            (e.target as HTMLInputElement).checked
              ? this.excludedPlayers.delete(player.id)
              : this.excludedPlayers.add(player.id),
        }),
        player.nickname,
      ),
    );
    const deal = () => {
      const playerIds = view.players.map((p) => p.id).filter((id) => !this.excludedPlayers.has(id));
      const mode = this.untilEmpty
        ? ({ kind: 'untilEmpty' } as const)
        : ({ kind: 'count', count: this.dealCount } as const);
      this.send({ type: 'deal', request: { deckId: deck.id, playerIds, mode } });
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
      el('div', { class: 'row' }, el('span', {}, t.decks.to), ...players),
      el('button', { type: 'button', class: 'primary', onClick: deal }, t.decks.deal),
    );
  }
}
