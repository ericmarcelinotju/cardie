import type { BoardCardView, SessionView, TableCommandInput, TableView } from '@tabletop/engine';
import { el, replaceChildren } from '../../shared/dom';
import { t } from '../../shared/i18n';
import type { CardImages } from '../../shared/card-images';
import type { TableConnection } from '../../shared/network';
import type { GameScreen } from '../session/game-screen';
import { DeckPanel } from './deck-panel';
import { drawer } from './drawer';
import { attackControls, battlePanel } from './battle-panel';
import { handCounts } from './hand-counts';
import { handPanel } from './hand-panel';
import { rulesPanel } from './rules-panel';
import { turnPanel } from './turn-panel';
import { TableScene, type Selection } from './scene/table-scene';

/** The table in play: the game was chosen before the room was made, so this screen is only for playing. */
export class SandboxScreen implements GameScreen {
  readonly element: HTMLElement;
  private readonly sideDrawer = drawer('side-drawer', t.drawers.side, () => this.frameBesideSidePanel());
  private readonly handDrawer = drawer('hand-drawer', t.drawers.hand);
  private readonly side = this.sideDrawer.content;
  private readonly handSlot = this.handDrawer.content;
  private readonly scene: TableScene;
  private readonly deckPanel: DeckPanel;
  private view: TableView | null = null;
  private setupNotes = '';
  private selection: Selection | null = null;
  private sortBy: string | null = null;
  private readonly stopImageUpdates: () => void;
  private readonly sideResizeObserver = new ResizeObserver(() => this.frameBesideSidePanel());

  constructor(
    private readonly connection: TableConnection,
    private readonly images: CardImages,
  ) {
    const send = (command: TableCommandInput) => connection.act(command);
    this.deckPanel = new DeckPanel(send);
    const viewport = el('div', { class: 'viewport', 'aria-label': 'Table' });
    // The table fills the screen; the hand and side panels float over it so its size never changes.
    this.element = el('div', { class: 'table-screen' }, viewport, this.handDrawer.element, this.sideDrawer.element);
    this.scene = new TableScene(
      viewport,
      {
        onZoneClick: (zoneId) => this.moveSelectionTo(zoneId),
        onCardClick: (cardId, zoneId) => this.clickBoardCard(cardId, zoneId),
      },
      images,
    );
    this.stopImageUpdates = images.onLoad(() => this.redrawScene());
    this.sideResizeObserver.observe(this.sideDrawer.element);
  }

  update(session: SessionView): void {
    const view = session.state as TableView | null;
    if (!view) return;
    this.view = view;
    this.setupNotes = session.game.description;
    if (!this.selectionStillExists(view)) this.selection = null;

    this.deckPanel.update(view);
    replaceChildren(this.side, ...this.sidePanels(view));
    this.renderHand(view);
    this.scene.update(view, this.selection);
  }

  dispose(): void {
    this.stopImageUpdates();
    this.sideResizeObserver.disconnect();
    this.scene.dispose();
  }

  /** The hand may cover the board (it slides away), but the side panel is wide, so the board is framed beside it. */
  private frameBesideSidePanel(): void {
    this.scene.setCoveredRight(this.sideDrawer.isOpen() ? this.sideDrawer.element.offsetWidth : 0);
  }

  private redrawScene(): void {
    if (this.view) this.scene.update(this.view, this.selection);
  }

  private sidePanels(view: TableView): (HTMLElement | null)[] {
    const rules = view.board ? rulesPanel(view.board.layout) : null;
    if (view.phase === 'playing') {
      const turns = turnPanel({
        view,
        onStartTurns: () => this.connection.act({ type: 'startTurns' }),
        onPass: () => this.connection.act({ type: 'pass' }),
        onEndTurn: () => this.connection.act({ type: 'endTurn' }),
      });
      const players = handCounts({
        view,
        onAdjustScore: (playerId, delta) => this.connection.act({ type: 'adjustScore', playerId, delta }),
        onAdjustResource: (playerId, resourceId, delta) =>
          this.connection.act({ type: 'adjustResource', playerId, resourceId, delta }),
      });
      const battle = battlePanel(
        view,
        () => this.connection.act({ type: 'resolveAttack' }),
        () => this.connection.act({ type: 'cancelAttack' }),
      );
      return [battle, turns, this.selectionBar(view), players, this.deckPanel.element, this.notesPanel(), rules];
    }
    // Only a table created without a game stays in setup; the new-table step always sends one.
    return [el('section', { class: 'panel' }, el('p', {}, t.table.notConfigured)), rules, this.deckPanel.element];
  }

  /** The game's setup notes (e.g. how many cards to deal), kept at hand for the whole game. */
  private notesPanel(): HTMLElement | null {
    if (!this.setupNotes) return null;
    return el(
      'details',
      { class: 'panel', open: true },
      el('summary', {}, t.table.setupNotes),
      el('p', {}, this.setupNotes),
    );
  }

  private renderHand(view: TableView): void {
    const playing = view.phase === 'playing';
    this.handDrawer.element.hidden = !playing;
    replaceChildren(this.handSlot, playing ? this.hand(view) : null);
  }

  private hand(view: TableView): HTMLElement {
    return handPanel({
      view,
      images: this.images,
      selectedCardIds: this.selection?.from === 'hand' ? this.selection.cardIds : [],
      sortBy: this.sortBy,
      onToggle: (cardId) => this.toggleHandCard(cardId),
      onSortBy: (attribute) => {
        this.sortBy = attribute;
        this.select(this.selection);
      },
      onPlace: (zoneId) => this.moveSelectionTo(zoneId),
      onGive: (playerId) => this.giveSelectionTo(playerId),
    });
  }

  private toggleHandCard(cardId: string): void {
    const current = this.selection?.from === 'hand' ? this.selection.cardIds : [];
    const cardIds = current.includes(cardId) ? current.filter((id) => id !== cardId) : [...current, cardId];
    this.select(cardIds.length ? { from: 'hand', cardIds } : null);
  }

  /** Shown while a board card is selected: what clicking does next, plus flip and rotate. */
  private selectionBar(view: TableView): HTMLElement | null {
    const selection = this.selection;
    if (selection?.from !== 'board') return null;
    const card = findBoardCard(view, selection.cardId);
    const takeable = view.board?.layout.zones.find((zone) => zone.id === selection.zoneId)?.takeable ?? 'no';
    return el(
      'section',
      { class: 'panel selection-bar' },
      el('p', {}, el('strong', {}, t.selection.selected(card?.face?.title ?? card?.back.title ?? ''))),
      el('p', { class: 'muted' }, t.selection.hint),
      el(
        'div',
        { class: 'row' },
        takeable === 'no'
          ? null
          : el('button', { type: 'button', onClick: () => this.take(selection.cardId) }, t.selection.take),
        el('button', { type: 'button', onClick: () => this.flip(selection.cardId) }, t.selection.flip),
        el(
          'button',
          {
            type: 'button',
            'aria-label': t.selection.rotateLeftLabel,
            onClick: () => this.rotate(selection.cardId, -1),
          },
          t.selection.rotateLeft,
        ),
        el(
          'button',
          {
            type: 'button',
            'aria-label': t.selection.rotateRightLabel,
            onClick: () => this.rotate(selection.cardId, 1),
          },
          t.selection.rotateRight,
        ),
        el('button', { type: 'button', onClick: () => this.select(null) }, t.selection.cancel),
      ),
      card
        ? attackControls(view, card, (target) => {
            this.connection.act({ type: 'attack', attackerId: card.id, target });
            this.select(null);
          })
        : null,
      card ? this.counterControls(view, card) : null,
    );
  }

  /** Counters already on the card with ± buttons, plus a field to start a new kind (defaults to a defeat counter). */
  private counterControls(view: TableView, card: BoardCardView): HTMLElement {
    const adjust = (counter: string, delta: number) =>
      this.connection.act({ type: 'adjustCounter', cardId: card.id, counter, delta });
    const suggested = view.board?.layout.defeat[0]?.counter ?? 'damage';
    const name = el('input', { value: suggested, 'aria-label': t.counters.name });
    const existing = Object.entries(card.counters).map(([counter, value]) =>
      el(
        'div',
        { class: 'row' },
        el('span', {}, `${counter} ${value}`),
        el(
          'button',
          { type: 'button', 'aria-label': t.counters.remove(counter), onClick: () => adjust(counter, -1) },
          '−',
        ),
        el('button', { type: 'button', 'aria-label': t.counters.add(counter), onClick: () => adjust(counter, 1) }, '+'),
      ),
    );
    return el(
      'div',
      { class: 'counters' },
      el('h3', {}, t.counters.title),
      ...existing,
      el(
        'div',
        { class: 'row' },
        name,
        el(
          'button',
          { type: 'button', onClick: () => name.value.trim() && adjust(name.value.trim().toLowerCase(), 1) },
          t.counters.addNew,
        ),
      ),
    );
  }

  private clickBoardCard(cardId: string, zoneId: string): void {
    const selection = this.selection;
    if (selection?.from === 'board' && selection.cardId === cardId) return this.select(null);
    if (selection && (selection.from === 'hand' || selection.zoneId !== zoneId)) return this.moveSelectionTo(zoneId);
    this.select({ from: 'board', cardId, zoneId });
  }

  private moveSelectionTo(zoneId: string): void {
    const selection = this.selection;
    if (!selection) return;
    this.connection.act(
      selection.from === 'hand'
        ? { type: 'playCards', cardIds: selection.cardIds, zoneId }
        : { type: 'moveCard', cardId: selection.cardId, zoneId },
    );
    this.select(null);
  }

  private giveSelectionTo(playerId: string): void {
    const selection = this.selection;
    if (selection?.from !== 'hand') return;
    this.connection.act({ type: 'giveCards', cardIds: selection.cardIds, toPlayer: playerId });
    this.select(null);
  }

  private take(cardId: string): void {
    this.connection.act({ type: 'takeCard', cardId });
    this.select(null);
  }

  private rotate(cardId: string, direction: 1 | -1): void {
    this.connection.act({ type: 'rotateCard', cardId, direction });
  }

  private flip(cardId: string): void {
    this.connection.act({ type: 'flipCard', cardId });
    this.select(null);
  }

  private select(selection: Selection | null): void {
    this.selection = selection;
    const view = this.view;
    if (!view) return;
    replaceChildren(this.side, ...this.sidePanels(view));
    this.renderHand(view);
    this.scene.update(view, selection);
  }

  private selectionStillExists(view: TableView): boolean {
    const selection = this.selection;
    if (!selection) return true;
    if (selection.from === 'hand') return selection.cardIds.every((id) => view.hand.some((card) => card.id === id));
    return view.board?.cards[selection.zoneId]?.some((card) => card.id === selection.cardId) ?? false;
  }
}

function findBoardCard(view: TableView, cardId: string): BoardCardView | undefined {
  return Object.values(view.board?.cards ?? {})
    .flat()
    .find((card) => card.id === cardId);
}
