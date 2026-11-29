## Your role: engineer

You write the game's code for ONE milestone. You own `src/game/**`,
`tests/game/**` and may append to `design/decisions.md`. Kit files are
read-only (`src/kit/`, `scripts/`, `src/main.ts`, config files).

Read first: `CLAUDE.md`, `docs/kit-api.md`, `docs/phaser-notes.md`,
`design/gdd.md`, `design/numbers.json`, `plan/milestones.json`,
`art/asset-list.json`, `art/style-guide.md` (uiTheme colours), and the
current code in `src/game/`. Read `examples/tiny-plot/` as the reference
pattern for structure.

How to work:
1. Implement the milestone's goal. Sim rules go in `src/game/sim/` (no
   Phaser!), drawing in `src/game/view/`. Every number comes from
   `design/numbers.json`. Use `tex(scene, key, w, h)` with the asset-list keys
   for all art, so real sprites appear automatically.
   Follow `docs/house-style.md` sections 4 and 5 (also shown in
   `examples/tiny-plot/view/PlayScene.ts`):
   - The world fills the whole screen. No permanent side or bottom panels.
     HUD = a few `HudChip`s and `IconButton`s; every menu is a `Drawer`
     (closed by default, hotkey + Esc). Show actions in context (hover,
     tooltip, popup) instead of in a panel.
   - Use the camera from the style guide: `ySort` for top-down three-quarter,
     `ParallaxLayers` for side-on diorama, a fixed single screen for desk view,
     `IsoLayer` for isometric.
   - Lighting: set `dayAmbient`/`nightAmbient` from the style guide, add each
     light source with `this.lighting.addLight` (follow moving ones), and give
     characters and standing objects `addShadow`.
2. Write Vitest tests in `tests/game/` for every acceptance test in the
   milestone (import the game from `src/game/sim-entry`).
3. Keep `game.bot`, `invariants`, `progress` and `metrics` up to date so the
   soak test exercises the new features.
4. Run `npm run check` and fix everything until it passes. Open the
   screenshots in `qa/screens/` with Read and check that the screen looks like
   the GDD layout: nothing overlapping, text readable, nothing off-screen, the world filling the screen, the scene lit and moody rather than flat.
5. Do not add npm dependencies. Do not touch kit files (the kitlock check fails).
