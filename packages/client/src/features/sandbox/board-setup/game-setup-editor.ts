import {
  GameDefinitionSchema,
  PlayableDefinitionSchema,
  type GameDefinitionInput,
  type TriggerInput,
  type ZoneInput,
} from '@tabletop/engine';
import { el, replaceChildren } from '../../../shared/dom';
import { t } from '../../../shared/i18n';
import { showToast } from '../../../shared/toast';
import type { GameSetup } from '../../new-table/game-setup';
import { CardEditor } from './card-editor';
import { PRESETS } from './presets';
import { triggerEditor } from './trigger-editor';
import { zoneEditor } from './zone-editor';

/** Picks a preset and lets the host change its zones, triggers and cards before the table exists. */
export class GameSetupEditor implements GameSetup {
  readonly element = el('div', { class: 'game-setup' });
  private definition: GameDefinitionInput = PRESETS[0]?.load() ?? { name: '', board: { zones: [] }, decks: [] };
  private presetId = PRESETS[0]?.id ?? '';
  private customizing = false;
  private readonly deckListSlot = el('div');
  private readonly cardEditor = new CardEditor((decks) => this.setDecks(decks));

  constructor() {
    this.render();
  }

  config(): { ok: true; config: unknown } | { ok: false; error: string } {
    const parsed = PlayableDefinitionSchema.safeParse(this.definition);
    return parsed.success ? { ok: true, config: parsed.data } : { ok: false, error: firstIssue(parsed.error) };
  }

  private render(): void {
    replaceChildren(this.deckListSlot, this.deckList());
    this.cardEditor.edit(this.definition.decks);
    replaceChildren(
      this.element,
      this.presetPicker(),
      this.definition.description ? el('p', { class: 'notice' }, this.definition.description) : null,
      el('h3', {}, t.setup.decks),
      this.deckListSlot,
      this.customizer(),
    );
  }

  private presetPicker(): HTMLElement {
    const select = el(
      'select',
      {
        id: 'preset',
        onChange: (event: Event) => {
          const preset = PRESETS.find((p) => p.id === (event.target as HTMLSelectElement).value);
          if (!preset) return;
          this.presetId = preset.id;
          this.loadDefinition(preset.load());
        },
      },
      ...PRESETS.map((p) => el('option', { value: p.id, selected: p.id === this.presetId }, p.load().name)),
    );
    return el('div', { class: 'row' }, el('label', { for: 'preset' }, t.setup.preset), select);
  }

  /** Collapsed by default: most tables play a preset as it is. */
  private customizer(): HTMLElement {
    const details = el(
      'details',
      { class: 'customize', open: this.customizing },
      el('summary', {}, t.setup.customize),
      el('h3', {}, t.setup.zones),
      zoneEditor(this.definition.board.zones, (zones) => this.setBoard({ zones })),
      el('h3', {}, t.setup.triggers),
      triggerEditor(
        this.definition.board.triggers ?? [],
        this.definition.board.zones.map((zone) => zone.id),
        (triggers) => this.setBoard({ triggers }),
      ),
      el('h3', {}, t.setup.editCards),
      this.cardEditor.element,
      this.jsonLoader(),
    );
    details.addEventListener('toggle', () => (this.customizing = details.open));
    return details;
  }

  private deckList(): HTMLElement {
    return el(
      'ul',
      { class: 'deck-list' },
      ...this.definition.decks.map((deck) =>
        el('li', {}, `${deck.name} (${deck.cards.reduce((sum, c) => sum + (c.copies ?? 1), 0)})`),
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
