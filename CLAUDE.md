# Project memory — cardie

cardie is a generic online tabletop for playtesting card and board games with friends (see `README.md`).
It started inside the Demon King's Journey design repo (github.com/ericmarcelinotju/demon-king-journey) and moved
here on 2026-12-09 with its history.

## Layout

- `packages/engine` (rules, no I/O), `packages/server` (Colyseus), `packages/client` (Vite + Three.js).
- Stack decision: `docs/adr/0001-tech-stack.md`. Design decisions: `docs/decision-log.md`.

## Conventions

- Built with the **clean-code** skill: vertical feature folders, DI via constructors/factories, zod at the boundary,
  strings in `packages/client/src/shared/i18n.ts`, comments only for _why_.
- Games are **data, not code**: the sandbox table runs any game definition (zones, decks, triggers on "card put on
  table" / "card put on another card", combinations, turns, two-sided cards with pictures, card size per deck in cm,
  rotating cards on the table; triggers read the shown side, front or back — see `README.md`). Presets: Big Two, Crazy Eights, Hearts, Creature Duel, Arcane Clash, Spider (coverage: `docs/game-coverage.md`).
  New games should be presets; add a new engine check/effect only when data can't express a rule.
- Every design change gets a line in `docs/decision-log.md` (date, decision, reason).
- Before pushing: `npm run lint && npm run typecheck && npm test`.

## Next

- Demon King's Journey becomes a preset here, built from that game's `data/*.yaml` (enemy cards, modifiers,
  tiers on card backs). The game's rules and numbers stay in its own repo; this repo only simulates them.
