# Sim kit API reference

Import sim code from `src/kit/sim` and view code from `src/kit/view` (or `src/kit` for both, view only).
The complete working example is `examples/tiny-plot/`.

## Sim (`src/kit/sim`) — no Phaser

### defineGame<S>(def)
```ts
import { defineGame, makeGrid, type Ctx } from '../../kit/sim';
import N from '../../../design/numbers.json';

export interface State { money: number; /* plain JSON only */ }

export const game = defineGame<State>({
  name: 'my-game',                 // unique id, used for the save slot
  ticksPerSecond: 10,              // sim ticks per real second at 1x
  clock: { minutesPerTick: 2, startHour: 6, endHour: 24, daysPerSeason: 28, seasons: ['Spring','Summer','Autumn','Winter'] },
  createState: (rng) => ({ money: N.startMoney }),
  systems: [ economySystem, customerSystem ],
  commands: { buy: (ctx, cmd: { type: 'buy'; item: string }) => { if (ctx.state.money < 5) return 'not enough money'; ctx.state.money -= 5; ctx.emit('bought', { item: cmd.item }); } },
  invariants: [{ name: 'money >= 0', check: (s) => s.money >= 0 }],
  metrics: (s) => ({ money: s.money }),
  progress: (s) => s.totalEarned,
  bot: (s, clock, rng) => clock.hour >= 22 ? [{ type: 'sleep' }] : [{ type: 'buy', item: 'x' }],
});
```
Clock: a day runs from `startHour` to `endHour` (may exceed 24: `26` = 2 AM), then the next day starts at `startHour`.
Day length in real seconds at 1x = `(endHour - startHour) * 60 / minutesPerTick / ticksPerSecond`.

### System<S>
```ts
export const growth: System<State> = {
  name: 'growth',
  onTick(ctx) {},       // every tick
  onHour(ctx) {},       // when the hour changes
  onDayEnd(ctx) {},     // before rollover (e.g. pay rent, daily ledger)
  onDayStart(ctx) {},   // after rollover (e.g. grow crops, restock)
};
```

### Ctx<S> (given to systems and commands)
| Field | Meaning |
|---|---|
| `state` | the game state (mutate it here) |
| `rng` | seeded random: `next()`, `int(a,b)`, `range(a,b)`, `chance(p)`, `pick(arr)`, `weighted([{item,weight}])`, `shuffle(arr)` |
| `clock` | `{ day, hour, minute, hour24, season, seasonIndex, dayOfSeason, year, dayProgress (0..1), label ('06:30') }` |
| `tick` | tick counter |
| `emit(type, data?)` | send an event to the view and tests |
| `endDay()` | jump to the next day now (sleeping, end of shift) |

### Simulation<S>
`new Simulation(game, seed)`; `.state`, `.clock`, `.tick`, `.step1()`, `.step(n)`, `.runUntilDay(d)`,
`.send(cmd) -> {ok:true}|{ok:false,error}`, `.drainEvents()`, `.on(fn)`, `.checkInvariants()`,
`.serialize()`, `.load(data)`.

### Grid helpers
`makeGrid(w, h, (x,y) => cell)` -> `T[][]` (rows; index as `grid[y][x]`), `neighbours4(p)`, `manhattan(a,b)`,
`findPath(w, h, start, goal, walkable(x,y)) -> Point[] | null` (breadth-first).

### runSoak(game, { days, seed }) -> SoakReport
Used by `npm run soak`. Fails on: invariant broken, exception, clock stuck, progress never rising,
bot never succeeding, NaN in top-level numbers.

## Writing tests (`tests/game/*.test.ts`, Vitest)
```ts
import { describe, expect, it } from 'vitest';
import { Simulation, runSoak } from '../../src/kit/sim';
import { game } from '../../src/game/sim-entry';

it('selling adds money', () => {
  const sim = new Simulation(game, 1);
  expect(sim.send({ type: 'sell' }).ok).toBe(false);
  sim.runUntilDay(3);
  expect(sim.state.money).toBeGreaterThan(0);
});
```

## View (`src/kit/view`) — Phaser

### SimScene<S>
```ts
export class PlayScene extends SimScene<State> {
  constructor() { super('Play'); }
  makeSim() { return new Simulation(game, Date.now() % 100000); }
  build() { /* create objects once */ }
  draw(dt: number) { /* sync visuals from this.sim.state every frame */ }
  onSimEvent(e: GameEvent) { /* sounds, popups, toasts */ }
}
```
Fields: `sim`, `speed` (0 paused, 1, 2, 4), `modalPause` (true stops time while a menu is open),
`dayNight` (set false in the constructor body to disable tint). Methods: `setSpeed(n)`, `togglePause()`.
Keys: Space pause, 1/2/3 speed. Do not override `create()`/`update()`/`preload()`/`init()`;
if you must, call `super.x()` first.

### Assets
| Function | Use |
|---|---|
| `tex(scene, key, w=16, h=16, color?)` | texture key to use: real art if loaded, else placeholder box |
| `hasArt(scene, key)` | real art exists |
| `playAnim(sprite, sheet, anim)` | plays `"sheet:anim"` from the manifest if it exists |
| `getManifest(scene)` | the loaded manifest |

### UI (`ui.ts`) — sizes in internal pixels on a 480x270 screen
| Widget | Signature |
|---|---|
| `text(scene, x, y, str, { size?, color?, wrap?, align?, bold? })` | pixel font text. size 8 = 1x (7px caps, 10px lines), 14+ = 2x, 24+ = 3x. Returns `PixelText` (`setText`, `setColor(css)`, `setOrigin`, `width`, `height`) |
| `new HudChip(scene, x, y, iconKey, value?)` | small icon + value chip for the HUD; `.setValue(str)` |
| `new IconButton(scene, x, y, iconKey, tip, onClick, { size?, hotkey? })` | 16px icon button with tooltip and optional hotkey (e.g. `'S'`) |
| `new Drawer(scene, { title, side: 'left'\|'right'\|'bottom'\|'center', w?, h?, pause?, onToggle? })` | menu that slides in on demand, closed by default; `.content` (Container to add children to, coordinates inside the drawer), `.open()`, `.close()`, `.toggle()`, `.isOpen`; Esc closes; pauses time while open |
| `new Panel(scene, x, y, w, h, fill?)` | framed box (a Container: `.add(child)`); uses the `ui_panel` nine-slice if it exists. Use inside Drawers, not as a permanent screen panel |
| `new Button(scene, x, y, label, onClick, { w?, h?, size? })` | `.setEnabled(bool)`, `.setLabel(str)` |
| `toast(scene, msg, color?)` | message at the top that fades |
| `popup(scene, x, y, msg, color?)` | floating "+12g" |
| `tooltip(scene, gameObject, () => string)` | hover tip on an interactive object |
| `new DialogueBox(scene)` | `.show(speaker, lines[], onDone?)`, `.open` |
| `new InventoryGrid(scene, x, y, cols, rows, { slot?, onSelect? })` | `.setItems([{key,count,label}], key => tex(...))` |
| `new Bar(scene, x, y, w, h, color?)` | `.setValue(0..1)` |
| `setTheme({...})` | colours for all widgets; export `uiTheme` from `src/game/index.ts` instead |
| `theme` | current colours (`theme.good`, `theme.bad`, `theme.text`...) |

### Lighting (`lighting.ts`) — SimScene creates `this.lighting` before `build()`
Fields on SimScene: `dayAmbient` (default warm white `0xf6eee2`), `duskAmbient` (golden `0xe8a878`), `nightAmbient` (`0x2c2548`), `vignette` (0.55),
`useLighting` (set false in the constructor to turn it off). Ambient fades from day to night automatically.
`this.lighting.addLight({ x, y, radius, color, intensity?, flicker?, follow?, offsetX?, offsetY?, on? })` returns a
light you can change (`light.radius = 80; light.on = false`) or `removeLight(light)`. `setAmbient(color)`, `clearLights()`.
`addShadow(sprite, { width?, height?, alpha?, offsetY? })`: oval shadow that follows a sprite.

### Perspective (`perspective.ts`)
`ySort(objects, base = 100)`: set depth by foot y each frame (top-down three-quarter).
`new ParallaxLayers(scene)` with `.add(key, factor, depth, { y?, height?, width? })` (side-on diorama backgrounds).
`isoToScreen(x, y, tw = 32, th = 16)`, `screenToIso(sx, sy, ...)`, `new IsoLayer(scene, w, h, opts)` with
`.sync((x,y) => key | null)`, `.toScreen(x, y)`, `.pick(worldX, worldY)` (isometric).

### Tiles and camera (`tiles.ts`)
`new TileLayer(scene, w, h, { tile?, x?, y?, depth? })` with `.sync((x,y) => key | null)` each frame
(redraws only changed cells), `.pick(worldX, worldY)`, `.toWorld(x, y)`.
`tileCursor(scene, layer)` returns an updater giving the hovered cell. `followCamera(scene, target, worldW, worldH)`,
`dragPan(scene)`, `moveKeys(scene)` -> `() => {x, y}` from WASD/arrows.

### Desk sims (`desk.ts`)
`new DeskDocument(scene, x, y, { id, title, fields: [{label,value}], w?, h?, paper?, imageKey? })` draggable paper,
`.stamp('APPROVED', 0x4a8a3a)`, `.overlaps(rect)`.
`new Rulebook(scene, x, y, pages[], { w?, h?, title? })` with `.setPages()`.
`new Ledger(scene, title, [{label, amount}], onContinue)` end-of-day summary.
`StampTool` button.

### Sound (`sfx.ts`)
`sfx.play(name)` with presets `click coin plant water harvest error stamp paper levelup day hurt`;
`sfx.define(name, [{ wave, from, to?, dur, vol?, delay? }])` for new ones.

### Save (`save.ts`)
Autosave happens at each new day. `saveGame(sim)`, `loadGame(sim)`, `hasSave(name)`, `deleteSave(name)`.
The title screen offers Continue when a save exists.

### Test hook
With `?test` in the URL: `window.__game.getState()`, `.clock()`, `.send(cmd)`, `.step(n)`,
`.setManual(true)` (stop real-time ticks), `.ready`, `.events`.
