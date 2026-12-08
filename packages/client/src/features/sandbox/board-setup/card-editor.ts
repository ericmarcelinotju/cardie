import { DEFAULT_CARD_SIZE, LIMITS, type DeckDefinitionInput } from '@tabletop/engine';
import { el, replaceChildren } from '../../../shared/dom';
import { t } from '../../../shared/i18n';
import { pictureFromFile } from '../../../shared/picture-file';
import { showToast } from '../../../shared/toast';
import { formatAttributes } from '../trigger-text';
import { cardSizeField } from './card-size-field';
import { numberField, parseAttributes, splitList, textField } from './form-fields';

type CardEntry = DeckDefinitionInput['cards'][number];
type SideInput = Exclude<CardEntry['back'], string>;
type SideName = 'face' | 'back';

const blankSide = (title: string): SideInput => ({ title });
const blankCard = (): CardEntry => ({ face: blankSide('New card'), back: blankSide('Back') });

/** A back written as plain text is the shorthand for a back with only a title. */
const sideOf = (entry: CardEntry, name: SideName): SideInput => {
  const side = entry[name];
  return typeof side === 'string' ? blankSide(side) : side;
};

/** Edits every card of every deck: both sides' title, text, tags, attributes and picture. */
export class CardEditor {
  readonly element = el('div', { class: 'card-editor' });
  private decks: DeckDefinitionInput[] = [];
  /** Which decks are expanded, kept across re-renders so an edit does not fold the list away. */
  private readonly openDecks = new Set<number>();

  constructor(private readonly onChange: (decks: DeckDefinitionInput[]) => void) {}

  edit(decks: DeckDefinitionInput[]): void {
    this.decks = decks;
    this.render();
  }

  private render(): void {
    replaceChildren(
      this.element,
      el('p', { class: 'muted' }, t.setup.editAfterRegister),
      ...this.decks.map((deck, index) => this.deckForm(deck, index)),
      el('button', { type: 'button', onClick: () => this.addDeck() }, t.setup.addDeck),
    );
  }

  private change(decks: DeckDefinitionInput[]): void {
    this.decks = decks;
    this.render();
    this.onChange(decks);
  }

  private updateDeck(index: number, patch: Partial<DeckDefinitionInput>): void {
    this.change(this.decks.map((deck, i) => (i === index ? { ...deck, ...patch } : deck)));
  }

  private updateCard(deckIndex: number, cardIndex: number, entry: CardEntry | null): void {
    const cards = this.decks[deckIndex]?.cards ?? [];
    const next =
      entry === null ? cards.filter((_, i) => i !== cardIndex) : cards.map((c, i) => (i === cardIndex ? entry : c));
    this.updateDeck(deckIndex, { cards: next });
  }

  private addDeck(): void {
    const id = `deck-${this.decks.length + 1}`;
    this.openDecks.add(this.decks.length);
    this.change([...this.decks, { id, name: `Deck ${this.decks.length + 1}`, cards: [blankCard()] }]);
  }

  private deckForm(deck: DeckDefinitionInput, index: number): HTMLElement {
    const s = t.setup;
    const count = deck.cards.reduce((sum, card) => sum + (card.copies ?? 1), 0);
    const details = el(
      'details',
      { class: 'deck-cards', open: this.openDecks.has(index) },
      el('summary', {}, `${deck.name} (${count})`),
      el(
        'div',
        { class: 'row wrap' },
        textField(deck.id, s.deckId, (id) => this.updateDeck(index, { id })),
        textField(deck.name, s.deckName, (name) => this.updateDeck(index, { name })),
        el(
          'button',
          { type: 'button', class: 'link', onClick: () => this.change(this.decks.filter((_, i) => i !== index)) },
          s.remove,
        ),
      ),
      cardSizeField(deck.size ?? DEFAULT_CARD_SIZE, (size) => this.updateDeck(index, { size })),
      ...deck.cards.map((entry, cardIndex) => this.cardForm(entry, (next) => this.updateCard(index, cardIndex, next))),
      el(
        'button',
        { type: 'button', onClick: () => this.updateDeck(index, { cards: [...deck.cards, blankCard()] }) },
        s.addCard,
      ),
    );
    details.addEventListener('toggle', () => (details.open ? this.openDecks.add(index) : this.openDecks.delete(index)));
    return details;
  }

  private cardForm(entry: CardEntry, set: (next: CardEntry | null) => void): HTMLElement {
    const s = t.setup;
    const setSide = (name: SideName, side: SideInput) => set({ ...entry, [name]: side });
    return el(
      'fieldset',
      { class: 'card-entry' },
      el(
        'div',
        { class: 'row' },
        el('label', {}, s.copies),
        numberField(entry.copies ?? 1, s.copies, (copies) =>
          set({ ...entry, copies: Math.min(LIMITS.copiesPerCard, Math.max(1, copies ?? 1)) }),
        ),
        el('button', { type: 'button', class: 'link', onClick: () => set(null) }, s.remove),
      ),
      el(
        'div',
        { class: 'card-sides' },
        sideForm(s.front, sideOf(entry, 'face'), (side) => setSide('face', side)),
        sideForm(s.back, sideOf(entry, 'back'), (side) => setSide('back', side)),
      ),
    );
  }
}

function sideForm(legend: string, side: SideInput, set: (next: SideInput) => void): HTMLElement {
  const s = t.setup;
  return el(
    'div',
    { class: 'card-side' },
    el('strong', {}, legend),
    textField(side.title, s.cardTitle, (title) => set({ ...side, title })),
    textField(side.text ?? '', s.cardText, (text) => set({ ...side, text })),
    textField((side.tags ?? []).join(', '), s.cardTags, (raw) => set({ ...side, tags: splitList(raw) })),
    textField(formatAttributes(side.attributes ?? {}), s.attributes, (raw) =>
      set({ ...side, attributes: parseAttributes(raw) }),
    ),
    pictureField(side, set),
  );
}

function pictureField(side: SideInput, set: (next: SideInput) => void): HTMLElement {
  const s = t.setup;
  const upload = el('input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp',
    'aria-label': s.uploadPicture,
    onChange: () => void readPicture(),
  });
  const readPicture = async () => {
    const file = upload.files?.[0];
    if (!file) return;
    const image = await pictureFromFile(file);
    if (image) set({ ...side, image });
    else showToast(s.pictureFailed, 'error');
  };
  const clear = () => {
    const next = { ...side };
    delete next.image;
    set(next);
  };
  return el(
    'div',
    { class: 'picture-field' },
    side.image ? el('img', { src: side.image, alt: s.picture }) : null,
    upload,
    side.image ? el('button', { type: 'button', class: 'link', onClick: clear }, s.clearPicture) : null,
  );
}
