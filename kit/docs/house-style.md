# Game Forge house style

This is the default look and feel for every game. The brief can override any
of it ("bright and cheerful", "flat pastel"), but without such words, follow it
exactly. The goal is pixel art with **depth, mood and character**: scenes that
sit mostly in shadow, with light falling on the things that matter, and sprites
that feel like solid objects in a lit space, not flat stickers.

## 1. Value and light (most important)

- **Dark world, lit focal points.** About 60-70% of the screen is in mid-to-deep
  shadow. Light sources (lamps, windows, fire, screens, moon) create pools of
  light; interactive things sit in or near those pools.
- **Wide value range.** Every palette spans from near-black (a dark, saturated,
  cool colour such as deep indigo or plum, never pure #000000) to near-white.
  Most of the palette lives in the darker half.
- **One clear light direction per scene** (default: top-left key light) plus
  warm local lights. Every sprite is shaded for it: lit side, core shadow,
  reflected light on the shadow edge, and a cast shadow on the ground.
- **Cast and contact shadows everywhere.** Every character and object has a
  shadow under or behind it (kit: `addShadow()`, pixel tools: `drop_shadow`).
  Where things touch the ground or a wall, a 1px darker contact line
  (ambient occlusion).
- **Use the kit's lighting**: a dark ambient (`nightAmbient`/`dayAmbient`)
  and coloured lights with `this.lighting.addLight()`. Even daytime scenes are
  slightly dim (default `dayAmbient` 0xd6cfe0) so lights still read.

## 2. Colour

- **Hue-shifted ramps**: each material is a ramp of 4-5 tones. Shadows shift
  toward cool (blue/purple) and lose a little saturation; highlights shift
  toward warm (yellow/orange). Build ramps with the pixel tools (`set_palette`
  with `ramps`), never by just darkening one hue.
- **Palette 24-40 colours.** A shared deep shadow colour and a shared outline
  colour tie everything together.
- **Warm vs cool**: things the player can use are warm or saturated; the
  backdrop is cool and desaturated. One or two accent colours, used sparingly.

## 3. Sprites

- **Bigger, more readable characters**: 24x32 or 32x40 at the default 480x270
  screen (not 16x16 chibis), with real proportions (head about 1/3 to 1/4 of
  height), a clear silhouette and a pose with attitude.
- **Selective outline ("sel-out")**: the outline is the darkest tone of the
  touching material, and only the shadow side and the ground edge use the full
  dark outline colour. The lit side may drop the outline. No uniform black
  outlines around everything.
- **At least 4 tones per material**, plus 1-2 highlight pixels on shiny things.
  Use dithering (checker patterns) sparingly for soft transitions on large
  surfaces (walls, sky, ground), never on small sprites.
- **Texture with intent**: wood grain, cloth folds, brick courses, scattered
  pebbles and grass tufts, rain streaks. Big flat areas of one colour are the
  main thing that makes art look cheap.
- **Animation**: idle breathing on every character, walk cycles of 4-6
  frames, and small ambient motion in the world (flicker, steam, sway, drips).

## 4. Screen and UI: the world fills the screen

- The game world uses the **whole 480x270 screen**. No permanent side panels,
  no permanent bottom bars, no always-visible menus.
- **Minimal HUD**: at most 2-4 small `HudChip`s in one corner (money, time/day,
  one key meter) and a short row of `IconButton`s that open things.
- **Everything else is closed by default** and opens on demand as a `Drawer`
  (slide-in panel) or a centred modal: shop, inventory, journal, recipes,
  rulebook, upgrades, ledger. Each has a hotkey and closes with Esc.
- **Context actions in the world**: hover highlights, tooltips, and small
  pop-up choices next to the thing you clicked, instead of global buttons.
- UI frames are drawn as art (`ui_panel` 24x24 nine-slice sprite with 8px
  corners, icons 12x12 or 16x16) in the game's palette, so UI matches the world.
  Panels are dark and slightly translucent so the world shows through.

## 5. Camera and perspective

The brief's **Camera** line decides it. Each option means:

- **top-down three-quarter**: you see the tops and the fronts of things
  (objects are drawn taller than their footprint; walls show their front face).
  Characters face 4 directions. Sort depth by y (`setDepth(sprite.y)`); tall
  objects occlude what is behind them. Light from top-left; shadows fall
  down-right. Ground tiles 16x16, characters 24x32.
- **side-on diorama**: a cutaway side view like a stage set, with 3-4 depth
  layers: dark foreground silhouettes (slightly blurred by dithering), the
  play layer, a mid background and a far background, each layer cooler and
  lighter with distance (atmospheric perspective). Use `ParallaxLayers` for a
  little camera drift. Characters 24x40 or 32x48.
- **first-person desk view**: you look down at a desk in the lower half and
  out through a window or counter in the upper half. Strong pool of lamp light
  on the desk, darkness at the edges. Documents and objects are big and
  tactile (`DeskDocument`), with shadows that lift when dragged.
- **isometric**: 2:1 diamond grid (tiles 32x16 top face), objects drawn on the
  diamond with left and right faces in different tones (light from the
  top-left: left face mid, right face dark). Use `IsoLayer`. Most code and
  art effort; keep the map small.

## 6. Feel

- Every action has feedback: sound, a small motion, a popup.
- The world is alive while idle: particles, flicker, ambient NPC motion.
- Text is short and in character. No placeholder copy.
