# Tabletop — online card & board game simulator

A small, generic web tabletop for playtesting card and board games online with friends.
It runs a free-form **sandbox table** whose rules are written as **triggers** (e.g. one-suit Spider Solitaire as a preset).
Big Two and Spider also exist as coded rule modules in the engine; their screens come next, then Demon King's Journey.
Stack decision: [ADR 0001](docs/adr/0001-tech-stack.md).

## What it does

1. **Decks** — register decks (from a preset or your own JSON) and shuffle them (secure random on the server).
2. **Deal** — deal a number of cards to chosen players' hands or onto chosen zones (face up or down), or until
   the deck is empty (round-robin).
3. **Hands** — every player sees their own hand; others see only how many cards you hold.
4. **Board** — before the game starts the host sets up the board's zones (position, capacity, face up/down,
   host-only, accepted card tags). After **Start game** the layout is locked and cards can only go into those zones.
   Face-down cards are visible only to the player who placed them; the host or that player can flip them.
   Cards already on the board can be moved to another zone; the cards on top of them move with them.
5. **Triggers (rules as data)** — the host adds triggers in board setup. Each fires when a card is put
   **on the table** (into an empty zone) or **on another card**, in chosen zones:
   - _Only if_ checks (all must hold or the move is refused, naming the trigger): compare an attribute with the
     covered card (one lower/higher, lower/higher, same, different), an attribute equals a value, the moved
     cards form a run.
   - _Then_ effects: reveal the card left behind, collect a completed run into another zone.
     Checks read card **attributes** (e.g. `rank`, `suit`, `color`). Dealing fires effects but never refuses.
6. **Online multiplayer** — create a table, share the 5-letter room code, friends join with a nickname.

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

## How to play

1. Host: pick a game, **Create table**, share the room code. Others: enter the code, **Join table**.
2. Host: **Start game** in the waiting room.
3. Host: pick a preset (or edit zones and triggers) → **Apply board** → **Register decks** → **Start playing**.
4. Host: **Shuffle**, then **Deal** to players or zones.
5. Everyone: select a card in your hand (or click a card on the table), then click a zone or a card in another
   zone to put it there. A selected table card can also be flipped (host or the player who placed it).

**Spider Solitaire preset:** follow the deal steps shown in setup. Its two triggers enforce "build down by one
in suit", "only ordered runs move", turn up exposed cards and clear finished King→Ace runs.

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
        "acceptsTags": ["enemy"],
        "display": "stack"
      }
    ],
    "triggers": [
      {
        "name": "Bigger enemies on top",
        "on": "onCard",
        "zones": ["play"],
        "require": [{ "check": "compareWithCovered", "attribute": "tier", "relation": "higher" }],
        "then": []
      }
    ]
  },
  "decks": [
    {
      "id": "main",
      "name": "Main deck",
      "cards": [
        {
          "back": "Tier I",
          "face": { "title": "Imp Gang", "text": "3 Imps", "tags": ["enemy"], "attributes": { "tier": 1 } },
          "copies": 3
        }
      ]
    }
  ]
}
```

Zones sit on a grid (`col`, `row`, 0–11). `capacity: null` = unlimited. `display` is `stack`, `fan` (default)
or `cascade` (solitaire columns). Trigger `on` is `onTable` or `onCard`; `zones: []` watches every zone. Limits live in
`packages/engine/src/shared/limits.ts`.

## Code layout

```
packages/
  engine/   rules only, no I/O — card, deck, hand, board, trigger, table; session (lobby/start/outcome) runs any
            GameModule; games/ = sandbox (the table), big-two, spider
  server/   Colyseus room: validates commands, runs a GameSession, sends each player their view
  client/   Vite + Three.js — features/lobby, features/session (header, waiting room),
            features/sandbox (3D scene, hand, decks, board setup with zone + trigger editors, presets)
```
