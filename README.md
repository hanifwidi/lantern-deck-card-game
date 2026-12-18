# LANTERN DECK — 36 Cards, 8 Stations, Light 5 to Win | Instant Duel, Honest AI Intent, Draft & Daily Puzzle

A 1v1 card battler on a night-market table. No splash screen, no tutorial
wall: you open mid-duel with a hand of big readable cards, one pulsing
"PLAY ME", and eight unlit stations. Light five before the rival does.

Entry for the make.fun competition
[Make the best card game](https://make.fun/c/best-card-game-20261218-0000).

## The game

- **36 unique cards** — 12 Ember 🔥, 12 Gale 🌀, 12 Station 🏮, each with
  one icon, one power number and at most six words of effect. Your duel
  deck is 24 (8 per suit); the other 12 arrive through Draft.
- **8 stations, light 5 to win** — Aurora Rooftops, Lantern Harbor, Tram
  Crossing, Ferris Fair, Tea Garden, Fish Market, Festival Stage,
  Observatory. Each has a guard number and a light rule (element +2,
  cheap-card and big-card bonuses). The win condition is eight lanterns
  in the HUD, not a hidden health bar.
- **Counterplay triangle on every card** — 🔥 burns 🏮 (+3), 🏮 locks
  🌀 (+3), 🌀 douses 🔥 (+3) — a true cycle, no safe suit. Capturing a rival station means beating
  its guard plus its defender, minus your counter bonus. Every station
  shows a live preview tag before you commit: "LIGHT IT! 8 ≥ 6" or
  "CHIP GUARD 4 < 6" — a failed attack still chips the guard and still
  triggers the card's effect, so no play is ever dead.
- **Honest AI, 3 levels** — Spark ✦, Flame 🔥, Aurora 🌌. The rival's
  intent icon names its target station and suit before it acts, and it
  is always true. The AI never sees your hand; both decks come from the
  same 24-card pool.
- **Fairness printed in-game** — seeded shuffle with the seed in the HUD
  (same seed, same deal), pity draw swaps a dead hand for a playable
  card, free undo inside your turn, energy that grows 3→6, draw 2,
  12-turn cap decided by lanterns then defender power.
- **Modes** — Duel (main), Draft 1-of-3 into your saved deck, Daily
  Puzzle (same seed for everyone today: light 3 stations on 7 energy),
  and the 36-Card Ledger collection view.
- **Payoff you can see** — STATION LIT banner with streak counter,
  pentatonic chimes that climb with your streak, drifting lantern sky,
  victory screen with all five lanterns. Keyboard 1–7 / E / U / M,
  synthesized WebAudio, zero assets, fully offline.

## Run it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

Then open the page in a desktop browser — the duel is already on the table.

## Layout

- `game/` — static game: `index.html`, `src/cards.js` (36 cards, 8
  stations), `src/engine.js` (pure seeded rules, AI, draft, puzzle,
  content validation), `src/main.js` (UI + screenshot staging),
  `src/audio.js`, `src/style.css`.
- `screenshots/` — 4 real renders: cover (STATION LIT payoff, 4/5, one light to win,
  PLAY ME card), mid-duel (intent + LIGHT IT preview), 36-card ledger,
  victory (5 lanterns).
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output` and
  writes the dossier with `vendor/makefun-game.ts`.
- `shots.json` — screenshot scenes (`?shot=cover|duel|collection|victory`).

## License

MIT — see [LICENSE](LICENSE).
