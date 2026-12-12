# Tabletop — online card & board game simulator

A small, generic web tabletop for playtesting card and board games online with friends.
Every game is **data**, not code: a board of zones, decks, **triggers**, **combinations** and an optional **turn setup**.
Cards are not tied to suits and ranks: every card carries whatever **attributes** its game needs (`cost`, `attack`,
`defense`, `tier`, `suit`…), and every rule names the attributes it reads.
Presets: **Big Two** (2–4 players), **Crazy Eights** (2–5), **Hearts** (4), **Arcane Clash** (2, an original monster
battle with attack/defense positions, spells and traps), **Creature Duel** (2, an original
cost/attack/defense game), **Spider Solitaire** (one suit), a standard
52-card table and a blank table. Which kinds of card games it can run: [docs/game-coverage.md](docs/game-coverage.md).
[Demon King's Journey](https://github.com/ericmarcelinotju/demon-king-journey) comes next, as a preset built from that game's data.
Stack decision: [ADR 0001](docs/adr/0001-tech-stack.md).

## What it does

1. **Decks** — register decks (from a preset or your own JSON) and shuffle them (secure random on the server).
2. **Deal** — deal a number of cards to chosen players' hands or onto chosen zones (face up or down), or until
   the deck is empty (round-robin).
3. **Hands** — every player sees their own hand; others see only how many cards you hold.
4. **Board** — before the table is made, the host picks the game and can change the board's zones (position, capacity, face up/down,
   host-only, accepted card tags). After **Start game** the layout is locked and cards can only go into those zones.
   Face-down cards are visible only to the player who placed them; the host or that player can flip them, and
   **rotate** them a quarter turn either way (e.g. to turn a card sideways or mark it used). Moved cards keep their rotation.
   Cards already on the board can be moved to another zone; in a `cascade` zone (solitaire) the cards on top of
   them move with them, elsewhere a card moves on its own. A zone's accepted tags may be on either side of the card.
5. **Triggers (rules as data)** — the host adds triggers when making the table. Each fires when a card is put
   **on the table** (into an empty zone) or **on another card**, in chosen zones:
   - _Only if_ checks (all must hold or the move is refused, naming the trigger): compare an attribute with the
     covered card's same or another attribute (one lower/higher, lower/higher, at most/at least, same, different —
     e.g. attack at least defense), an attribute equals a value, the moved cards form a run, the player can pay the
     cards' `cost` from a resource.
   - _Any one of_: a check made of options where one must hold, e.g. same suit, or same rank, or an 8.
   - _Effects only if_ checks gate the effects without ever refusing the move (e.g. "if it is a Queen").
   - _Then_ effects: reveal the card left behind, collect a completed run into another zone, skip the next player,
     reverse the turn order, make the next player draw (and optionally miss their turn), the player pays the cost,
     the player draws, a resource changes for the player or everyone else, the played cards move away (a spent spell).
     Checks read card **attributes** (e.g. `rank`, `suit`, `color`), of the placed card or the covered one.
     Dealing fires effects but never refuses.
     More checks: the cards form a **combination**, they **beat the last play**, the first play in a zone includes a
     given card or the player's lowest card. More effects: move the previous cards away.
6. **Combinations** — named groups played together, e.g. pair, straight, full house: size, same attribute, value
   counts (`[3, 2]`), consecutive values, a tier (higher beats lower) and a key to break ties.
7. **Turns** — seat order once the host clicks _Start turns_; the first player is the host, the holder of a given
   card, or the holder of the lowest card. Pass (the leader must play); when everyone else passes, chosen zones are
   cleared and the last player leads; optionally the first to empty their hand wins. A turn ends after a play, or
   (`endTurn: "manual"`) when the player presses **End turn**, so they can draw and play several times (rummy).
   Optionally limit how many cards a player draws or takes per turn (`drawsPerTurn`).
   **Tricks** (`turns.tricks`): everyone plays one card to the trick zone, must follow the lead suit if they can;
   the highest trump, or else the highest card of the led suit, wins; the winner scores the trick (plus the sum of a
   `points` attribute) and leads next.
8. **Two-sided cards** — every card has a **front** and a **back**, each with a title, text, tags, attributes and an
   optional picture. Each trigger chooses which side its checks read: the side **shown** (default), the **front**
   or the **back** (e.g. a tier printed on the back, even while the card lies face up). When making the table the host edits
   every card under _Edit cards_ and can upload a picture for either side (resized in the browser to a small JPEG).
   Pictures are sent to each player once, not with every update.
   **Card size** is set per deck in centimetres: pick a common size (poker, bridge, standard American/Euro, mini
   American/Euro, tarot, jumbo, square) or type any width × height (2–30 cm). The table and the hand show every card
   in its real proportions, side by side with other decks.
9. **Drawing, taking and giving** — a deck with `drawableBy: "anyone"` gets a _Draw_ button for every player (on
   their turn, once turns start); with `refillFrom` the discard zone is shuffled back in when it runs out, leaving its
   top card. A zone with `takeable: "top"` (or `"any"`) lets players take its top card (or any card) into their hand.
   Players can **give** selected hand cards to another player (passing in Hearts, Go Fish answers).
10. **Scores, resources and counters** — every player has a public score and trick count; won tricks score
    automatically and the host can add or take points. A board may define **resources** every player has (energy,
    mana, life, gold), with a starting value and an optional top-up each turn; players change their own, the host
    anyone's. Anyone can put **counters** on a table card (damage, +1/+1…), drawn on the card; a **defeat** rule moves
    a card away once a counter reaches one of its attributes (damage reaches defense → graveyard).
11. **Online multiplayer** — create a table, share the 5-letter room code, friends join with a nickname.

12. **Battles** (`combat`) — in the battle zones, a player selects one of their upright, face-up cards and attacks
    another player's card (or the player, once they have no cards there). Upright cards fight with one attribute
    (e.g. attack), sideways cards defend with another (e.g. defense); a face-down defender is turned up. The loser
    goes to `destroyTo` and the difference comes off the `damage` resource (not when a defender is attacked). Each
    card attacks once a turn. An attack waits for **Resolve battle** or **Cancel attack**, so the defender can flip
    a trap first. A resource with `loseAt` knocks a player out; the last player left wins.

## Run it

Requires Node 22+.

```bash
cd cardie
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

Environment variables (server): `PORT` (default 2567), `RECONNECT_SECONDS` (default 60), `CLIENT_DIST`,
`MAX_MESSAGE_BYTES` (largest message a client may send, default 8 MB; decks with pictures need room).
Client: `VITE_SERVER_URL` to point at a server on another host.

## How to play

1. Host: **New table…**, pick the game (a preset), optionally open _Customize zones, triggers and cards_, then
   **Create table** and share the room code. Others: enter the code, **Join table**. Everyone sees which game it is.
2. Host: **Start game** in the waiting room. The board and decks are ready; the game's setup notes stay on the side.
3. Host: **Shuffle**, then **Deal** to players or zones.
4. Everyone: select a card in your hand (or click a card on the table), then click a zone or a card in another
   zone to put it there. A selected table card can also be flipped or rotated (host or the player who placed it).

**Big Two preset:** deal 13 each, then _Start turns_. Select several hand cards (sort them by `power`) and play them
to the Table, or Pass. Straights follow the Big Two order (3 low … 2 high).

**Crazy Eights preset:** deal 5 each and 1 face up to Discard, Start turns. Match the suit or rank, or play an 8;
otherwise Draw and Pass. Q skips, A reverses, 2 makes the next player draw 2.

**Hearts preset (4 players):** deal 13 each, pass three with _Give_, Start turns. The 2♣ leads; follow suit; tricks
and penalty points are counted for you.

**Arcane Clash preset (2 players):** deal 5 each, Start turns. Draw, summon one monster a turn (rotate it for
defense, flip it to set it hidden), cast spells on Cast, set traps face down, attack with upright monsters.

**Spider Solitaire preset:** follow the deal steps in the setup notes. Its two triggers enforce "build down by one
in suit", "only ordered runs move", turn up exposed cards and clear finished King→Ace runs.

## Custom games (JSON)

When making a new table, open _Customize zones, triggers and cards_, then _Edit everything as JSON_:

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
        "side": "back",
        "require": [{ "check": "compareWithCovered", "attribute": "tier", "relation": "higher" }],
        "then": []
      }
    ]
  },
  "decks": [
    {
      "id": "main",
      "name": "Main deck",
      "size": { "width": 6.3, "height": 8.8 },
      "cards": [
        {
          "back": { "title": "Tier I", "attributes": { "tier": 1 } },
          "face": { "title": "Imp Gang", "text": "3 Imps", "tags": ["enemy"], "image": "https://example.com/imp.png" },
          "copies": 3
        }
      ]
    }
  ]
}
```

The setup panel's JSON box always shows the current definition, so combinations and turns can be edited there.
See `features/sandbox/board-setup/presets/big-two.ts` for a full example. Zones sit on a grid (`col`, `row`, 0–11). `capacity: null` = unlimited. `display` is `stack`, `fan` (default)
or `cascade` (solitaire columns). Trigger `on` is `onTable` or `onCard`; `zones: []` watches every zone;
`side` is `shown` (default), `front` or `back`. Zones may set `takeable` (`no`, `top`, `any`); decks may set
`drawableBy` (`host`, `anyone`) and `refillFrom` (`{ "zone": "discard", "keepTop": 1 }`). A board may set
`resources` (`[{ "id": "energy", "name": "Energy", "start": 0, "eachTurn": { "mode": "add", "amount": 2 } }]`) and
`defeat` (`[{ "counter": "damage", "attribute": "defense", "toZone": "graveyard" }]`); see
`presets/creature-duel.ts`. A deck's `size` is in centimetres (default poker, 6.3 × 8.8). A `back` may be just a title string. A picture (`image`) is a PNG/JPEG/WebP
data URL or an `https` address. Limits live in
`packages/engine/src/shared/limits.ts`.

## Code layout

```
packages/
  engine/   rules only, no I/O — card, deck, hand, board, trigger, table; session (lobby/start/outcome) runs any
            GameModule; games/sandbox is the data-driven table every preset runs on
  server/   Colyseus room: validates commands, runs a GameSession, sends each player their view
  client/   Vite + Three.js — features/lobby, features/session (header, waiting room),
            features/new-table (choose and tune the game before the room exists), features/sandbox (3D scene, hand, decks, game setup editor with zone + trigger editors, presets)
```
