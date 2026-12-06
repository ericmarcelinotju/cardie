import type { TableView } from '@tabletop/engine';
import { el, replaceChildren } from '../../shared/dom';
import { t } from '../../shared/i18n';
import type { TableConnection } from '../../shared/network';
import { showToast } from '../../shared/toast';
import { BoardSetupPanel } from '../board-setup/board-setup-panel';
import { DeckPanel } from './deck-panel';
import { handPanel } from './hand-panel';
import { playersBar } from './players-bar';
import { TableScene } from './scene/table-scene';

/** The in-game screen: header, 3D table, side panels and the player's hand. */
export class TableScreen {
  readonly element: HTMLElement;
  private readonly header = el('header', { class: 'table-header' });
  private readonly side = el('aside', { class: 'side' });
  private readonly handSlot = el('div', { class: 'hand-slot' });
  private readonly scene: TableScene;
  private readonly setupPanel: BoardSetupPanel;
  private readonly deckPanel: DeckPanel;
  private view: TableView | null = null;
  private selectedCardId: string | null = null;

  constructor(
    private readonly connection: TableConnection,
    private readonly onLeave: () => void,
  ) {
    const send = connection.send.bind(connection);
    this.setupPanel = new BoardSetupPanel(send);
    this.deckPanel = new DeckPanel(send);
    const viewport = el('div', { class: 'viewport', 'aria-label': 'Table' });
    this.element = el('div', { class: 'table-screen' }, this.header, viewport, this.side, this.handSlot);
    this.scene = new TableScene(viewport, {
      onZoneClick: (zoneId) => this.placeSelectedCard(zoneId),
      onCardClick: (cardId) => connection.send({ type: 'flipCard', cardId }),
    });

    connection.onView((view) => this.render(view));
    connection.onError((code) => showToast(t.errors[code] ?? code, 'error'));
    connection.onClosed(() => {
      showToast(t.errors.DISCONNECTED, 'error');
      this.close();
    });
  }

  private render(view: TableView): void {
    this.view = view;
    if (!view.hand.some((card) => card.id === this.selectedCardId)) this.selectedCardId = null;
    const isHost = view.players.some((p) => p.id === view.you && p.isHost);

    replaceChildren(
      this.header,
      this.roomCode(),
      playersBar(view),
      el('button', { type: 'button', onClick: () => void this.leave() }, t.table.leave),
    );
    this.setupPanel.update(view);
    this.deckPanel.update(view);
    replaceChildren(this.side, ...this.sidePanels(view, isHost));
    replaceChildren(this.handSlot, view.phase === 'playing' ? this.hand(view) : null);
    this.scene.update(view, view.hand.find((card) => card.id === this.selectedCardId) ?? null);
  }

  private sidePanels(view: TableView, isHost: boolean): (HTMLElement | null)[] {
    if (view.phase === 'playing') return [this.deckPanel.element];
    if (isHost) return [this.setupPanel.element];
    return [el('section', { class: 'panel' }, el('p', {}, t.table.waitingForHost)), this.deckPanel.element];
  }

  private hand(view: TableView): HTMLElement {
    return handPanel({
      view,
      selectedCardId: this.selectedCardId,
      onSelect: (cardId) => this.select(cardId),
      onPlace: (zoneId) => this.placeSelectedCard(zoneId),
    });
  }

  private roomCode(): HTMLElement {
    const copy = () => void navigator.clipboard?.writeText(this.connection.code).then(() => showToast(t.table.copied));
    return el(
      'div',
      { class: 'room-code' },
      `${t.table.room} `,
      el('strong', {}, this.connection.code),
      el('button', { type: 'button', class: 'link', onClick: copy }, t.table.copyCode),
    );
  }

  private select(cardId: string | null): void {
    this.selectedCardId = cardId;
    if (this.view) this.render(this.view);
  }

  private placeSelectedCard(zoneId: string): void {
    if (!this.selectedCardId) return;
    this.connection.send({ type: 'playCard', cardId: this.selectedCardId, zoneId });
    this.selectedCardId = null;
  }

  private async leave(): Promise<void> {
    await this.connection.leave();
    this.close();
  }

  private close(): void {
    this.scene.dispose();
    this.onLeave();
  }
}
