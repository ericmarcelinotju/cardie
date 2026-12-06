# Tabletop — online card & board game simulator

A small, generic web tabletop for playtesting card and board games online with friends.
It currently runs a **simple card game** (standard 52-card deck); Demon King's Journey comes next.
Stack decision: [ADR 0001](docs/adr/0001-tech-stack.md).

## What it does

1. **Decks** — register decks (from a preset or your own JSON) and shuffle them (secure random on the server).
2. **Deal** — deal a number of cards to each chosen player, or deal until the deck is empty (round-robin).
3. **Hands** — every player sees their own hand; others see only how many cards you hold.
4. **Board** — before the game starts the host sets up the board's zones (position, capacity, face up/down,
   host-only, accepted card tags). After **Start game** the layout is locked and cards can only go into those zones.
   Face-down cards are visible only to the player who placed them; the host or that player can flip them.
5. **Online multiplayer** — create a table, share the 5-letter room code, friends join with a nickname.

## Run it

Requires Node 22+.

```bash
cd app
npm install
npm run build      # build the web client
npm start          # server + client on http://localhost:2567
```

Friends on the same network open `http://<your-computer-ip>:2567`.
For development with hot reload: `npm run dev` (client on http://localhost:5173, server on port 2567).

| Command             | What it does                                      |
| ------------------- | ------------------------------------------------- |
| `npm test`          | Unit tests (engine) + online room tests (server)  |
| `npm run typecheck` | TypeScript checks for all packages                |
| `npm run lint`      | ESLint + Prettier check (`npm run format` to fix) |

Environment variables (server): `PORT` (default 2567), `RECONNECT_SECONDS` (default 60), `CLIENT_DIST`.
Client: `VITE_SERVER_URL` to point at a server on another host.

## How to play the simple card game

1. Host: **Create table**, share the room code.
2. Others: enter the code, **Join table**.
3. Host: keep the _Standard 52 cards_ preset (or edit zones) → **Apply board** → **Register decks** → **Start game**.
4. Host: **Shuffle**, then **Deal** (e.g. 5 each).
5. Everyone: select a card in your hand, then click a zone on the table (or pick it from the list) to play it.
   Click a face-down card to flip it (host or the player who placed it).

The engine enforces _table_ rules (who may deal, zone limits, hidden information); the _game's_ rules
(e.g. "highest card wins") are played socially for now.

## Custom games (JSON)

In board setup, open _Or paste a game definition (JSON)_:

```json
{
  "name": "My game",
  "board": {
    "zones": [
      {
        "id": "play",
        "name": "Play area",
        "col": 0,
        "row": 0,
        "capacity": null,
        "faceUp": true,
        "placeableBy": "anyone"
      },
      {
        "id": "secret",
        "name": "Secret slot",
        "col": 1,
        "row": 0,
        "capacity": 1,
        "faceUp": false,
        "placeableBy": "host",
        "acceptsTags": ["enemy"]
      }
    ]
  },
  "decks": [
    {
      "id": "main",
      "name": "Main deck",
      "cards": [{ "back": "Tier I", "face": { "title": "Imp Gang", "text": "3 Imps", "tags": ["enemy"] }, "copies": 3 }]
    }
  ]
}
```

Zones sit on a grid (`col`, `row`, 0–11). `capacity: null` = unlimited. Limits live in
`packages/engine/src/shared/limits.ts`.

## Code layout

```
packages/
  engine/   rules only, no I/O — card, deck, hand, board, table (commands + per-player views)
  server/   Colyseus room: validates commands, runs the engine, sends each player their view
  client/   Vite + Three.js — features/lobby, features/board-setup, features/table (3D scene, hand, decks)
```
