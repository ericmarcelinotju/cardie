import type { BigTwoView, SessionView, TableView } from '@tabletop/engine';
import { Client as SdkClient, type Room as SdkRoom } from '@colyseus/sdk';
import { Server } from 'colyseus';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MESSAGE, ROOM_NAME, type ErrorMessage } from './messages';
import { createTableRoom } from './table-room';

const PORT = 40_000 + Math.floor(Math.random() * 10_000);
const firstIndexRandom = { int: () => 0 };

let server: Server;

beforeAll(async () => {
  server = new Server({ gracefullyShutdown: false });
  server.define(ROOM_NAME, createTableRoom({ random: firstIndexRandom, reconnectSeconds: 0 }));
  await server.listen(PORT);
});

afterAll(async () => {
  await server.gracefullyShutdown(false);
});

/** Wraps a connected room so tests can await a matching view or the next error. */
function player<GameView>(room: SdkRoom) {
  type View = SessionView<GameView>;
  let viewWaiters: { matches: (view: View) => boolean; resolve: (view: View) => void }[] = [];
  const errorWaiters: ((error: ErrorMessage) => void)[] = [];
  room.onMessage(MESSAGE.view, (view: View) => {
    viewWaiters.filter((waiter) => waiter.matches(view)).forEach((waiter) => waiter.resolve(view));
    viewWaiters = viewWaiters.filter((waiter) => !waiter.matches(view));
  });
  room.onMessage(MESSAGE.error, (error: ErrorMessage) => errorWaiters.splice(0).forEach((resolve) => resolve(error)));
  return {
    room,
    start: () => room.send(MESSAGE.command, { type: 'start' }),
    act: (action: unknown) => room.send(MESSAGE.command, { type: 'action', action }),
    send: (command: unknown) => room.send(MESSAGE.command, command),
    viewWhere: (matches: (view: View) => boolean) =>
      new Promise<View>((resolve) => viewWaiters.push({ matches, resolve })),
    nextError: () => new Promise<ErrorMessage>((resolve) => errorWaiters.push(resolve)),
  };
}

const board = {
  zones: [{ id: 'center', name: 'Center', col: 0, row: 0, capacity: null, faceUp: true, placeableBy: 'anyone' }],
};
const deck = { id: 'main', name: 'Main', cards: [{ back: 'Back', face: { title: 'Secret card' }, copies: 4 }] };

describe('sandbox table room', () => {
  it('lets a guest join by room code and keeps each hand private', async () => {
    const sdk = new SdkClient(`ws://localhost:${PORT}`);
    const host = player<TableView>(await sdk.create(ROOM_NAME, { nickname: 'Host' }));
    expect(host.room.roomId).toMatch(/^[A-Z2-9]{5}$/);

    const guest = player<TableView>(await sdk.joinById(host.room.roomId, { nickname: 'Guest' }));
    const seated = await guest.viewWhere((view) => view.players.length === 2);
    expect(seated.players.map((p) => p.nickname)).toEqual(['Host', 'Guest']);

    host.start();
    host.act({ type: 'configureBoard', layout: board });
    host.act({ type: 'registerDeck', deck });
    host.act({ type: 'startGame' });
    const hostDealt = host.viewWhere((view) => (view.state?.hand.length ?? 0) > 0);
    const guestDealt = guest.viewWhere((view) => view.state?.players.some((p) => p.handCount > 0) ?? false);
    host.act({
      type: 'deal',
      request: {
        deckId: 'main',
        to: { kind: 'players', playerIds: [host.room.sessionId] },
        mode: { kind: 'count', count: 2 },
      },
    });
    const [hostView, guestView] = await Promise.all([hostDealt, guestDealt]);

    expect(hostView.state?.hand.map((card) => card.face?.title)).toEqual(['Secret card', 'Secret card']);
    expect(guestView.state?.players.find((p) => p.isHost)?.handCount).toBe(2);
    expect(JSON.stringify(guestView)).not.toContain('Secret card');

    await guest.room.leave();
    await host.room.leave();
  });

  it('reports rule violations and malformed commands only to the sender', async () => {
    const sdk = new SdkClient(`ws://localhost:${PORT}`);
    const host = player(await sdk.create(ROOM_NAME, { nickname: 'Host' }));
    const guest = player(await sdk.joinById(host.room.roomId, { nickname: 'Guest' }));

    const refused = guest.nextError();
    guest.start();
    expect((await refused).code).toBe('NOT_HOST');

    const malformed = host.nextError();
    host.send({ type: 'launch' });
    expect((await malformed).code).toBe('INVALID_COMMAND');

    await guest.room.leave();
    await host.room.leave();
  });

  it('rejects players without a nickname', async () => {
    const sdk = new SdkClient(`ws://localhost:${PORT}`);
    await expect(sdk.create(ROOM_NAME, { nickname: '' })).rejects.toThrow();
  });
});

describe('Big Two room', () => {
  it('deals 13 private cards each and locks the table once playing', async () => {
    const sdk = new SdkClient(`ws://localhost:${PORT}`);
    const host = player<BigTwoView>(await sdk.create(ROOM_NAME, { nickname: 'Host', game: 'big-two' }));
    const guest = player<BigTwoView>(await sdk.joinById(host.room.roomId, { nickname: 'Guest' }));
    await host.viewWhere((view) => view.players.length === 2);

    const guestDealt = guest.viewWhere((view) => view.phase === 'playing');
    host.start();
    const view = await guestDealt;
    expect(view.game.id).toBe('big-two');
    expect(view.state?.hand).toHaveLength(13);
    expect(view.state?.handCounts[host.room.sessionId]).toBe(13);

    await expect(sdk.joinById(host.room.roomId, { nickname: 'Late' })).rejects.toThrow();

    await guest.room.leave();
    await host.room.leave();
  });
});

describe('Spider room', () => {
  it('is a one-player table', async () => {
    const sdk = new SdkClient(`ws://localhost:${PORT}`);
    const solo = player(await sdk.create(ROOM_NAME, { nickname: 'Solo', game: 'spider' }));
    await expect(sdk.joinById(solo.room.roomId, { nickname: 'Guest' })).rejects.toThrow();
    const started = solo.viewWhere((view) => view.phase === 'playing');
    solo.start();
    expect((await started).game.id).toBe('spider');
    await solo.room.leave();
  });

  it('rejects unknown games', async () => {
    const sdk = new SdkClient(`ws://localhost:${PORT}`);
    await expect(sdk.create(ROOM_NAME, { nickname: 'Solo', game: 'chess' })).rejects.toThrow();
  });
});
