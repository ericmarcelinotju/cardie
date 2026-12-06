import type { SessionView } from '@tabletop/engine';
import { el, replaceChildren } from '../../shared/dom';
import { errorText, t } from '../../shared/i18n';
import type { CardImages } from '../../shared/card-images';
import type { TableConnection } from '../../shared/network';
import { showToast } from '../../shared/toast';
import { GAME_SCREENS } from '../game-screens';
import type { GameScreen } from './game-screen';
import { waitingRoom } from './waiting-room';

/** Header, waiting room and outcome around whichever game this table plays. */
export class SessionScreen {
  readonly element: HTMLElement;
  private readonly header = el('header', { class: 'table-header' });
  private readonly body = el('div', { class: 'session-body' });
  private readonly banner = el('div', { class: 'outcome', role: 'status' });
  private game: GameScreen | null = null;

  constructor(
    private readonly connection: TableConnection,
    private readonly images: CardImages,
    private readonly onLeave: () => void,
  ) {
    this.element = el('div', { class: 'session-screen' }, this.header, this.body, this.banner);
    connection.onAssets((assets) => images.add(assets));
    connection.onView((view) => this.render(view));
    connection.onError((error) => showToast(errorText(error), 'error'));
    connection.onClosed(() => {
      showToast(t.errors.DISCONNECTED, 'error');
      this.close();
    });
  }

  private render(view: SessionView): void {
    replaceChildren(this.header, this.roomCode(view), this.players(view), this.leaveButton());
    replaceChildren(this.banner, view.phase === 'finished' ? this.outcome(view) : null);
    if (view.phase === 'lobby') {
      this.disposeGame();
      replaceChildren(
        this.body,
        waitingRoom(view, () => this.connection.start()),
      );
      return;
    }
    if (!this.game) {
      const create = GAME_SCREENS[view.game.id as keyof typeof GAME_SCREENS];
      if (!create) {
        replaceChildren(this.body, el('p', { class: 'panel' }, t.session.unsupported(view.game.name)));
        return;
      }
      this.game = create(this.connection, this.images);
      replaceChildren(this.body, this.game.element);
    }
    this.game.update(view);
  }

  private roomCode(view: SessionView): HTMLElement {
    const copy = () => void navigator.clipboard?.writeText(this.connection.code).then(() => showToast(t.table.copied));
    return el(
      'div',
      { class: 'room-code' },
      el('strong', {}, view.game.name),
      ` · ${t.table.room} `,
      el('strong', {}, this.connection.code),
      el('button', { type: 'button', class: 'link', onClick: copy }, t.table.copyCode),
    );
  }

  private players(view: SessionView): HTMLElement {
    return el(
      'ul',
      { class: 'players', 'aria-label': t.session.players },
      ...view.players.map((player) =>
        el(
          'li',
          { class: player.connected ? '' : 'offline' },
          player.id === view.you ? el('strong', {}, player.nickname) : player.nickname,
          player.isHost ? el('span', { class: 'badge' }, t.table.host) : null,
          player.connected ? null : el('span', { class: 'badge' }, t.table.offline),
        ),
      ),
    );
  }

  private outcome(view: SessionView): HTMLElement {
    const names = view.players.filter((p) => view.outcome?.winners.includes(p.id)).map((p) => p.nickname);
    const isHost = view.players.some((p) => p.id === view.you && p.isHost);
    return el(
      'div',
      { class: 'panel' },
      el('h2', {}, view.outcome?.winners.includes(view.you) ? t.session.youWin : t.session.winners(names)),
      isHost
        ? el('button', { type: 'button', class: 'primary', onClick: () => this.connection.start() }, t.session.again)
        : null,
    );
  }

  private leaveButton(): HTMLElement {
    const leave = async () => {
      await this.connection.leave();
      this.close();
    };
    return el('button', { type: 'button', onClick: () => void leave() }, t.table.leave);
  }

  private disposeGame(): void {
    this.game?.dispose();
    this.game = null;
  }

  private close(): void {
    this.disposeGame();
    this.onLeave();
  }
}
