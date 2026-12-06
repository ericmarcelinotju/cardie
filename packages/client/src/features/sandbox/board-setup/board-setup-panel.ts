import {
  BoardLayoutSchema,
  DeckDefinitionSchema,
  GameDefinitionSchema,
  type GameDefinitionInput,
  type TableCommandInput,
  type TableView,
  type TriggerInput,
  type ZoneInput,
} from '@tabletop/engine';
import { el, replaceChildren } from '../../../shared/dom';
import { t } from '../../../shared/i18n';
import { showToast } from '../../../shared/toast';
import { CardEditor } from './card-editor';
import { PRESETS } from './presets';
import { triggerEditor } from './trigger-editor';
import { zoneEditor } from './zone-editor';

type Send = (command: TableCommandInput) => void;

/** Host-only panel: define the board's zones and register decks, then start the game. */
export class BoardSetupPanel {
  readonly element = el('section', { class: 'panel setup-panel', 'aria-labelledby': 'setup-title' });
  private definition: GameDefinitionInput = PRESETS[0]?.load() ?? { name: '', board: { zones: [] }, decks: [] };
  private view: TableView | null = null;
  private readonly deckListSlot = el('div');
  private readonly cardEditor = new CardEditor((decks) => this.setDecks(decks));

  constructor(private readonly send: Send) {
    this.render();
  }

  /** Only the deck list depends on the server view, so edits in progress are never wiped. */
  update(view: TableView): void {
    this.view = view;
    replaceChildren(this.deckListSlot, this.deckList());
  }

  private render(): void {
    replaceChildren(this.deckListSlot, this.deckList());
    this.cardEditor.edit(this.definition.decks);
    replaceChildren(
      this.element,
      el('h2', { id: 'setup-title' }, t.setup.title),
      this.presetPicker(),
      this.definition.description ? el('p', { class: 'notice' }, this.definition.description) : null,
      el('h3', {}, t.setup.zones),
      zoneEditor(this.definition.board.zones, (zones) => this.setBoard({ zones })),
      el('h3', {}, t.setup.triggers),
      triggerEditor(
        this.definition.board.triggers ?? [],
        this.definition.board.zones.map((zone) => zone.id),
        (triggers) => this.setBoard({ triggers }),
      ),
      el('button', { type: 'button', class: 'primary', onClick: () => this.applyBoard() }, t.setup.applyBoard),
      el('h3', {}, t.setup.decks),
      this.deckListSlot,
      el('h4', {}, t.setup.editCards),
      this.cardEditor.element,
      el('button', { type: 'button', onClick: () => this.registerDecks() }, t.setup.registerDecks),
      this.jsonLoader(),
      el('hr'),
      el(
        'button',
        { type: 'button', class: 'primary', onClick: () => this.send({ type: 'startGame' }) },
        t.setup.startPlay,
      ),
    );
  }

  private presetPicker(): HTMLElement {
    const select = el(
      'select',
      { id: 'preset', 'aria-label': t.setup.preset },
      ...PRESETS.map((p) => el('option', { value: p.id }, p.load().name)),
    );
    const load = () => {
      const preset = PRESETS.find((p) => p.id === select.value);
      if (preset) this.loadDefinition(preset.load());
    };
    return el(
      'div',
      { class: 'row' },
      el('label', { for: 'preset' }, t.setup.preset),
      select,
      el('button', { type: 'button', onClick: load }, t.setup.load),
    );
  }

  private deckList(): HTMLElement {
    const registered = new Set(this.view?.decks.map((deck) => deck.id));
    return el(
      'ul',
      { class: 'deck-list' },
      ...this.definition.decks.map((deck) =>
        el(
          'li',
          {},
          `${deck.name} (${deck.cards.reduce((sum, c) => sum + (c.copies ?? 1), 0)})`,
          registered.has(deck.id) && el('em', {}, ` · ${t.setup.registered}`),
        ),
      ),
    );
  }

  private jsonLoader(): HTMLElement {
    const textarea = el('textarea', { id: 'game-json', rows: 12, 'aria-label': t.setup.customJson });
    const details = el('details', {});
    // Filled when opened, so it shows card edits made since the panel was drawn.
    details.addEventListener('toggle', () => {
      if (details.open) textarea.value = JSON.stringify(this.definition, null, 2);
    });
    const load = () => {
      const parsed = GameDefinitionSchema.safeParse(safeJson(textarea.value));
      if (!parsed.success) return showToast(firstIssue(parsed.error), 'error');
      this.loadDefinition(parsed.data);
    };
    details.append(
      el('summary', {}, t.setup.customJson),
      textarea,
      el('button', { type: 'button', onClick: load }, t.setup.loadJson),
    );
    return details;
  }

  private loadDefinition(definition: GameDefinitionInput): void {
    this.definition = definition;
    this.render();
  }

  private setBoard(patch: { zones?: ZoneInput[]; triggers?: TriggerInput[] }): void {
    this.definition = { ...this.definition, board: { ...this.definition.board, ...patch } };
    this.render();
  }

  /** Card edits redraw only the deck list, keeping the editor's open decks and scroll position. */
  private setDecks(decks: GameDefinitionInput['decks']): void {
    this.definition = { ...this.definition, decks };
    replaceChildren(this.deckListSlot, this.deckList());
  }

  private applyBoard(): void {
    const layout = BoardLayoutSchema.safeParse(this.definition.board);
    if (!layout.success) return showToast(firstIssue(layout.error), 'error');
    this.send({ type: 'configureBoard', layout: layout.data });
    showToast(t.setup.boardApplied);
  }

  private registerDecks(): void {
    const registered = new Set(this.view?.decks.map((deck) => deck.id));
    for (const deck of this.definition.decks) {
      if (registered.has(deck.id)) continue;
      const parsed = DeckDefinitionSchema.safeParse(deck);
      if (!parsed.success) return showToast(`${deck.name}: ${firstIssue(parsed.error)}`, 'error');
      this.send({ type: 'registerDeck', deck: parsed.data });
    }
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function firstIssue(error: { issues: { path: PropertyKey[]; message: string }[] }): string {
  const issue = error.issues[0];
  return issue ? `${issue.path.join('.')}: ${issue.message}` : 'Invalid input';
}
