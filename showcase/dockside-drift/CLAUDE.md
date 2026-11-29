# Game project (built on the Game Forge sim kit)

This folder is one game. It is a Phaser 3 + TypeScript + Vite project, generated
by Game Forge agents. Read this whole file before changing anything.

## Folder layout

| Path | What | Who edits |
|---|---|---|
| `src/kit/` | The sim kit: engine, clock, RNG, UI widgets, scenes, save, sound, test hook | **Nobody. Read-only.** |
| `src/main.ts`, `scripts/`, `index.html`, `vite.config.ts`, `tsconfig.json` | Kit wiring and the check scripts | **Nobody. Read-only.** |
| `src/game/` | The game: `sim/` (rules) and `view/` (Phaser scenes) | Engineer, fixer |
| `src/game/index.ts` | Must export `game`, `scenes`, `title`, `uiTheme` (see `src/kit/module.ts`) | Engineer |
| `src/game/sim-entry.ts` | Must export `game` without importing Phaser (used by soak/tests) | Engineer |
| `tests/game/` | Vitest unit tests for the game's sim | Engineer, fixer |
| `design/` | `gdd.md` (design doc), `numbers.json` (all tunable values), `decisions.md` | Designer (later: anyone, append-only for decisions) |
| `art/` | `style-guide.md`, `palette.json`, `asset-list.json`, sprite grid sources | Art director, sprite artist |
| `public/assets/` | PNGs and `manifest.json` written by the pixel-mcp tools | Sprite artist (via tools only) |
| `plan/milestones.json` | Build plan | Planner |
| `qa/` | Check output, soak report, screenshots, playtest report | Harness, playtester |
| `examples/tiny-plot/` | A complete small sample game. Read it to see the patterns. | Nobody |

`kit.lock.json` records hashes of the read-only files; `npm run kitlock` fails if they change.

## The one big rule: sim and view are separate

- `src/game/sim/**` is plain TypeScript. It **never imports Phaser**, `src/kit/view`,
  `window`, `document`, `localStorage` or `Math.random`. It imports only from `src/kit/sim`
  and `design/numbers.json`.
- All game state lives in one plain JSON-safe object (no classes, Maps, Sets, functions)
  so it can be saved and compared in tests. Use arrays and records.
- The view reads `this.sim.state` and draws it. The view changes state **only** by
  `this.sim.send({ type: '...', ... })`. Never mutate state from the view.
- Randomness: only `ctx.rng` (seeded). Time: only the sim clock (`ctx.clock`).
- Every tunable number (prices, durations, rates, sizes) goes in `design/numbers.json`
  and is imported, never hardcoded.

## How a game is defined

See `docs/kit-api.md` for every helper. In short, `src/game/sim/index.ts` exports
`game = defineGame<State>({ name, clock, createState, systems, commands, invariants, metrics, progress, bot })`:

- **systems**: small objects with `onTick`, `onHour`, `onDayStart`, `onDayEnd` hooks,
  each updating one part of the state (growth, economy, customers...).
- **commands**: handlers for player actions. Return a string to refuse
  (`return 'not enough money'`), return nothing to accept. Use `ctx.emit('sold', {...})`
  to tell the view something happened (sounds, popups).
- **invariants**: rules that must always hold. The soak test checks them every tick.
- **progress**: one number that rises as the player advances.
- **bot**: a simple scripted player called once per game hour. It must be able to
  make progress, because the soak test fails if `progress` never rises.

The play scene extends `SimScene<State>` from `src/kit/view` and implements
`makeSim()`, `build()`, `draw()`, `onSimEvent()`. Title screen, pause (Space),
speed (1/2/3), day/night tint, autosave, and the test hook come for free.

## Art

- Never draw art with Phaser graphics calls as a substitute for sprites. Use
  `tex(scene, key, w, h)`: it returns the real texture if `public/assets/manifest.json`
  has it, or a labelled placeholder box of the right size. Art arrives later from the
  sprite artist without code changes.
- Use texture keys exactly as listed in `art/asset-list.json`.
- Text: use `text()` from the kit (crisp built-in pixel font). Capital letters are 7px
  tall at size 8; one line is 10px. Plan layouts on a 480x270 screen.

## Look and screen (house style)

`docs/house-style.md` is the default look for every game. In short:
- Cozy, richly shaded pixel art with depth: SimScene's lighting runs warm day,
  golden dusk and deep night (`dayAmbient`, `duskAmbient`, `nightAmbient`,
  vignette); add light sources with `this.lighting.addLight` and ground
  characters and objects with `addShadow`.
- Characters are compact 16x24 sprites made with `character_base` (anims
  `walk_down`, `walk_up`, `walk_side`, `idle_*`; flip `walk_side` for left).
- The world fills the screen. No permanent panels. HUD = `HudChip`s and
  `IconButton`s; menus are `Drawer`s, closed by default (hotkey + Esc).
- The camera comes from the style guide (top-down three-quarter, side-on
  diorama, first-person desk view, isometric); helpers in `perspective.ts`.
- Depths: world below 4000, lighting 4000-4001, UI 5000+, HUD 6000, drawers 7000, toasts 10000.

## Checks (must all pass before a milestone is done)

```
npm run check     # kitlock + typecheck + test + soak + build + boot, in that order
```
or one at a time: `npm run typecheck`, `npm run test`, `npm run soak`, `npm run build`, `npm run boot`.
`boot` opens the built game in headless Chromium, fails on any console error, and
saves screenshots to `qa/screens/`. Look at them.

## Style

- Small files, one system per file under `src/game/sim/systems/`.
- No new npm dependencies.
- Keep the game's scope to what `design/gdd.md` says. Record any design change you had
  to make in `design/decisions.md` (one dated line each).
