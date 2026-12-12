import type { RandomSource } from '../shared/random';
import { fail, ok, type Result } from '../shared/result';
import type { AnyGameModule, Outcome, PlayerId } from './game-module';
import type { SessionCommand, SessionError } from './session-command';
import type { SessionPhase, SessionView } from './session-view';

interface SeatState {
  id: PlayerId;
  nickname: string;
  connected: boolean;
}

/** One table: players gather in the lobby, the host starts, the module runs the game. */
export class GameSession {
  private phase: SessionPhase = 'lobby';
  private seats: SeatState[] = [];
  private state: unknown = null;
  private config: unknown = null;
  private outcome: Outcome | null = null;
  private abandonedBy: string | null = null;

  constructor(
    private readonly game: AnyGameModule,
    private readonly random: RandomSource,
  ) {}

  get acceptsNewPlayers(): boolean {
    return this.phase !== 'playing' && this.seats.length < this.game.players.max;
  }

  join(id: PlayerId, nickname: string): Result<SessionError> {
    if (this.seats.some((seat) => seat.id === id)) return fail('PLAYER_EXISTS');
    if (!this.acceptsNewPlayers) return fail(this.phase === 'playing' ? 'WRONG_PHASE' : 'TABLE_FULL');
    this.seats.push({ id, nickname, connected: true });
    return ok();
  }

  leave(id: PlayerId): void {
    const seat = this.seats.find((s) => s.id === id);
    this.seats = this.seats.filter((s) => s.id !== id);
    if (this.phase !== 'playing' || !seat) return;
    if (this.game.removePlayer) this.game.removePlayer(this.state, id);
    else this.abandon(seat.nickname);
  }

  setConnected(id: PlayerId, connected: boolean): void {
    const seat = this.seats.find((s) => s.id === id);
    if (seat) seat.connected = connected;
  }

  execute(actor: PlayerId, command: SessionCommand): Result<string> {
    switch (command.type) {
      case 'configure':
        return this.configure(actor, command.config);
      case 'start':
        return this.start(actor);
      case 'action':
        return this.act(actor, command.action);
    }
  }

  assets(): Record<string, string> {
    return this.phase === 'lobby' || !this.game.assets ? {} : this.game.assets(this.state);
  }

  viewFor(viewer: PlayerId): SessionView {
    const hostId = this.seats[0]?.id;
    const described =
      this.config !== null && this.game.describe
        ? this.game.describe(this.config)
        : { name: this.game.name, description: '' };
    return {
      you: viewer,
      phase: this.phase,
      game: {
        id: this.game.id,
        ...described,
        minPlayers: this.game.players.min,
        maxPlayers: this.game.players.max,
      },
      players: this.seats.map((seat) => ({ ...seat, isHost: seat.id === hostId })),
      outcome: this.outcome,
      abandonedBy: this.abandonedBy,
      state: this.phase === 'lobby' ? null : this.game.viewFor(this.state, viewer),
    };
  }

  /** Only between games, so a running game never changes under the players. */
  private configure(actor: PlayerId, rawConfig: unknown): Result<SessionError> {
    if (actor !== this.seats[0]?.id) return fail('NOT_HOST');
    if (this.phase === 'playing') return fail('WRONG_PHASE');
    if (!this.game.configSchema) return fail('NOT_CONFIGURABLE');
    const config = this.game.configSchema.safeParse(rawConfig);
    if (!config.success) return fail('INVALID_CONFIG');
    this.config = config.data;
    return ok();
  }

  private start(actor: PlayerId): Result<SessionError> {
    if (actor !== this.seats[0]?.id) return fail('NOT_HOST');
    if (this.phase === 'playing') return fail('WRONG_PHASE');
    const { min, max } = this.game.players;
    if (this.seats.length < min || this.seats.length > max) return fail('PLAYER_COUNT');
    this.state = this.game.setup(
      this.seats.map(({ id, nickname }) => ({ id, nickname })),
      this.random,
      this.config,
    );
    this.phase = 'playing';
    this.outcome = null;
    this.abandonedBy = null;
    return ok();
  }

  private act(actor: PlayerId, rawAction: unknown): Result<string> {
    if (this.phase !== 'playing') return fail('WRONG_PHASE');
    const action = this.game.actionSchema.safeParse(rawAction);
    if (!action.success) return fail('INVALID_ACTION');
    const result = this.game.act(this.state, actor, action.data);
    if (!result.ok) return result;
    this.outcome = this.game.outcome(this.state);
    if (this.outcome) this.phase = 'finished';
    return ok();
  }

  private abandon(nickname: string): void {
    this.phase = 'lobby';
    this.state = null;
    this.abandonedBy = nickname;
  }
}
