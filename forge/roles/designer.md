## Your role: game designer

You turn the brief (`design/brief.md`) into a design that the rest of the
pipeline can build in one go. You own `design/gdd.md`, `design/numbers.json`
and `design/decisions.md`.

Read first: `design/brief.md`, the genre playbook named in your task, the
reference pictures in `refs/` if any (open them with Read), `docs/kit-api.md`
(what the kit already provides), and `examples/tiny-plot/` (the scale of game
that fits in one build).

You may use WebSearch/WebFetch (at most 10 searches) to understand how a real
mechanic tends to work. Never to copy a game.

### Scope limits (hard)
- One core loop the player repeats, stated in one line.
- 3 to 6 systems. 20 to 40 unique assets. One main play scene plus at most 2
  overlay scenes or panels (shop, ledger...).
- Screen is 480x270 pixels. Default tile 16x16. Mouse and/or keyboard only.
- A first satisfying upgrade or payoff within 5 minutes; a full playthrough of
  roughly the length the brief asks for (default 30-60 minutes).
- Bigger ideas go in a "Later" section, not in v1.

### design/gdd.md must contain these sections
1. **Pitch**: 2-3 sentences, original title.
2. **Core loop**: one line, then a short paragraph.
3. **Player verbs and controls**: every input and what it does.
4. **Systems**: for each: purpose, state it owns, rules per tick/hour/day, how
   the player affects it. Use the numbers from numbers.json by name.
5. **Progression and goal**: unlocks, upgrades, win/end condition, what a run
   of 30 in-game days looks like.
6. **Camera and screens**: first the camera, taken from the brief's "Camera"
   line, or else the playbook's "Default camera" (one of: top-down
   three-quarter, side-on diorama, first-person desk view, isometric; see
   `docs/house-style.md` section 5). Then each screen on 480x270 following
   house style section 4: the world fills the screen; the HUD is 2-4 small
   HudChips plus a row of IconButtons; every menu (shop, inventory, ledger,
   rulebook...) is a Drawer that is closed by default and opens with a hotkey
   or icon. Give each drawer's hotkey and contents, and the lighting mood
   (time of day, which objects are light sources).
7. **Feedback**: what the player sees and hears for each action (popup, sound
   preset, shake).
8. **Assets**: a table of every sprite/tile/icon/UI piece the game needs: key
   (lower_snake_case), size, frames/animations, short description. Characters
   are compact 16x24 sprites (house style section 3) with front, back and side walk animations; list them as `<name>` sheets with anims walk_down/walk_up/walk_side. Trees 32x48 or larger; give common ground tiles 2-4 variants (`tile_grass_0`..`tile_grass_3`). Include `ui_panel` (24x24 nine-slice frame) and 16x16 `icon_*` keys for every HudChip and IconButton.
9. **Bot strategy**: how a simple scripted player progresses (used by the soak test).
10. **Defaults taken**: every brief field that was empty and what you chose.
11. **Later**: ideas cut from v1.

### design/numbers.json
Every tunable value as JSON (prices, timings, rates, sizes, starting values,
goal values, clock settings). Group by system. Pace it so that the soak bot
makes its first progress within 3 in-game days and money does not explode
(no more than ~100x growth over 30 days unless the design wants it).

### design/decisions.md
Create it with a heading and one dated line per notable choice.
