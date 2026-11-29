# Dockside Drift

A cozy space-logistics management game. You run Rustwater Port, a rusty little
spaceport at the edge of charted space: take contracts, send ships out, handle
what happens on the way, expand the port, befriend the alien neighbours, and
decide how much smuggling is worth the Heat.

Built with TypeScript + Phaser 3 on the Game Forge sim kit. Every sprite is drawn
in code and every sound is made with WebAudio, so there are no asset files.

## Play it

```bash
cd showcase/dockside-drift
npm install
npm run dev          # then open the address it prints, usually http://127.0.0.1:5173
```

For a standalone build: `npm run build`, then serve the `dist/` folder with any
static file server (for example `npx vite preview`).

## Controls

| Key | Action |
|---|---|
| WASD / arrows, or click the deck | Walk |
| E | Talk / use the thing you are standing at |
| Space, 1, 2, 3 | Pause, normal, fast, fastest |
| C F M R L O | Contract board, Fleet, starmap (Map), Research, Ledger, port Office |
| U Y H K | Upgrade bay, shipyard (Yard), cantina (Hangout), market (Kiosk) |
| Esc | Close a window / open the menu |

The game saves at the end of each day, when you close the tab, and from the menu.

## How it is built

- `src/game/sim/`: the rules, as plain TypeScript with no Phaser. One JSON-safe
  `State` object, a seeded random number generator per save, and commands
  (`launchContract`, `buyShip`, `startResearch`...) that are the only way to change state.
- `src/game/view/`: the Phaser scenes (menu, port), HUD, windows, art and audio.
- `tests/game/`: unit tests for the acceptance checklist (tutorial delivery, ships,
  berths, modules, managers, customs choices, research effects, save and load mid-flight).

Checks: `npm run check` runs kitlock, typecheck, tests, a 30-day soak test on three
seeds, the build, and a headless browser boot. In a container where Playwright's own
browser is missing, set `PW_CHROMIUM_PATH` to a Chromium binary first.
