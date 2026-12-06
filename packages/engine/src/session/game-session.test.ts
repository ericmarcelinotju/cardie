import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { ok, fail } from '../shared/result';
import type { AnyGameModule, GameModule } from './game-module';
import { GameSession } from './game-session';

interface CounterState {
  count: number;
}

/** A tiny game: anyone may add 1; reaching 3 makes the adder the winner. */
function counterGame(options: { removable: boolean }): AnyGameModule {
  let lastActor = '';
  const game: GameModule<CounterState, { type: 'add' }, number> = {
    id: 'counter',
    name: 'Counter',
    players: { min: 2, max: 3 },
    actionSchema: z.object({ type: z.literal('add') }),
    setup: () => ({ count: 0 }),
    act: (state, actor) => {
      if (actor === 'cheater') return fail('NOPE');
      lastActor = actor;
      state.count++;
      return ok();
    },
    viewFor: (state) => state.count,
    outcome: (state) => (state.count >= 3 ? { winners: [lastActor] } : null),
    ...(options.removable ? { removePlayer: () => undefined } : {}),
  };
  return game as AnyGameModule;
}

const random = { int: () => 0 };
const add = { type: 'action', action: { type: 'add' } } as const;

function sessionWith(players: string[], removable = false): GameSession {
  const session = new GameSession(counterGame({ removable }), random);
  players.forEach((id) => session.join(id, id.toUpperCase()));
  return session;
}

describe('GameSession', () => {
  it('only lets the host start, and only with enough players', () => {
    const session = sessionWith(['host']);
    expect(session.execute('host', { type: 'start' })).toEqual({ ok: false, error: 'PLAYER_COUNT' });
    session.join('guest', 'Guest');
    expect(session.execute('guest', { type: 'start' })).toEqual({ ok: false, error: 'NOT_HOST' });
    expect(session.execute('host', { type: 'start' })).toEqual({ ok: true });
    expect(session.viewFor('guest').phase).toBe('playing');
  });

  it('refuses new players once playing and when full', () => {
    const session = sessionWith(['a', 'b', 'c']);
    expect(session.join('d', 'D')).toEqual({ ok: false, error: 'TABLE_FULL' });
    session.leave('c');
    session.execute('a', { type: 'start' });
    expect(session.join('d', 'D')).toEqual({ ok: false, error: 'WRONG_PHASE' });
  });

  it('validates actions with the game schema', () => {
    const session = sessionWith(['a', 'b']);
    session.execute('a', { type: 'start' });
    expect(session.execute('a', { type: 'action', action: { type: 'hack' } })).toEqual({
      ok: false,
      error: 'INVALID_ACTION',
    });
  });

  it('finishes with an outcome and can be restarted', () => {
    const session = sessionWith(['a', 'b']);
    session.execute('a', { type: 'start' });
    session.execute('a', add);
    session.execute('b', add);
    session.execute('b', add);
    expect(session.viewFor('a')).toMatchObject({ phase: 'finished', outcome: { winners: ['b'] }, state: 3 });
    expect(session.execute('a', add)).toEqual({ ok: false, error: 'WRONG_PHASE' });
    expect(session.execute('a', { type: 'start' })).toEqual({ ok: true });
    expect(session.viewFor('a')).toMatchObject({ phase: 'playing', outcome: null, state: 0 });
  });

  it('returns to the lobby when a player leaves a game that cannot continue without them', () => {
    const session = sessionWith(['a', 'b']);
    session.execute('a', { type: 'start' });
    session.leave('b');
    expect(session.viewFor('a')).toMatchObject({ phase: 'lobby', abandonedBy: 'B', state: null });
  });

  it('keeps playing when the game can drop a player', () => {
    const session = sessionWith(['a', 'b', 'c'], true);
    session.execute('a', { type: 'start' });
    session.leave('c');
    expect(session.viewFor('a').phase).toBe('playing');
  });

  it('hands the host role to the next player', () => {
    const session = sessionWith(['a', 'b']);
    session.leave('a');
    expect(session.viewFor('b').players).toEqual([{ id: 'b', nickname: 'B', connected: true, isHost: true }]);
  });
});
