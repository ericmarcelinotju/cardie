# ADR 0001 — Tech stack for the online tabletop

- **Status:** Accepted (2026-12-06)

## Context

We need a web app to playtest card/board games online, starting with a simple card game and later
Demon King's Journey. Requirements: register and shuffle decks, deal N cards or until empty, private
hands, a board whose zones the host sets up before play, and online multiplayer for a few friends.
Load is tiny (≤ 6 players per table, a handful of tables). Security priority: hidden information
(hands, deck order, face-down cards) must never reach other players.

## Options considered

| Option                             | Verdict                                                                                                                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Own engine + Colyseus**          | Chosen. Colyseus is a mature open-source Node multiplayer server: rooms, joining by id, reconnection, rate limits. Our rules stay in a small framework-free engine that is easy to test. |
| boardgame.io                       | Rejected: forces its own state/move model and has been updated less often.                                                                                                               |
| Hand-rolled WebSocket server       | Rejected: rooms, reconnects and matchmaking are classic problems; don't hand-roll.                                                                                                       |
| Tabletop Simulator / existing VTTs | Rejected: not customizable enough for asymmetric hidden-info rules, not web-native.                                                                                                      |

Also: **Three.js** (de-facto standard 3D library) for the table, **Vite** for the client build,
**zod** for validation at the network boundary, **TypeScript** everywhere, **Vitest** for tests.

## Decision

- `packages/engine` — pure TypeScript rules: decks, hands, board zones, table, commands, per-player views.
- `packages/server` — Colyseus room per table. The server is authoritative; it validates every command
  with zod, runs it on the engine, and sends each player **only their own view** (no shared state sync,
  so hidden information cannot leak through state patches).
- `packages/client` — vanilla TypeScript + Three.js, feature folders (lobby, board-setup, table).
- Players join with a nickname and a 5-character room code; no accounts.
- Runs locally/LAN first; the server also serves the built client.

## Consequences

- Full views are re-sent after each change. Fine at this scale; switch to patches only if profiling shows a need.
- No persistence: a table disappears when everyone leaves. Add storage when campaigns or long games need it.
- Game-specific rules (Demon King) will sit on top of the generic engine, not inside it.
