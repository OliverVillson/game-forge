# Game Forge house style

This is the default look and feel for every game. The brief can override any
of it ("flat pastel", "gritty noir"), but without such words, follow it
exactly.

**The look in one line:** cozy, warm, richly shaded pixel art in the
tradition of farming-life sims: compact chunky characters with big heads,
dense hand-made texture, saturated but harmonious colour, and real depth from
shading, shadows and evening light. It must be an original style: take the
genre's qualities, never copy a specific game's characters, tiles or UI.

## 1. Value, light and depth

- **Every sprite is shaded as a solid object**: lit side, mid, core shadow,
  and a cast or contact shadow on the ground.
- **Matte, soft finish, not shiny.** Most surfaces (skin, hair, cloth, wood,
  soil, leaves) use the mid tone, one or two shadow tones and only a small
  soft light area. The lightest ramp tone and single bright highlight pixels
  are only for genuinely shiny things: glass, metal, water, wet or polished
  surfaces. No glossy streaks on hair, no rim light around everything. Flat fills are the main thing
  that makes art look cheap.
- **One light direction** (default top-left key light): highlights on top and
  left edges, shadows on the bottom and right, cast shadows fall down-right.
- **Shadows everywhere**: an oval shadow under every character and standing
  object (kit `addShadow()`, or pixel tool `drop_shadow`), a 1px darker contact
  line where things meet the ground or a wall, and darker grass/floor under
  trees and roofs.
- **Time of day carries mood.** Daytime is warm and clear (kit `dayAmbient`
  defaults to a soft warm white), evening goes golden then deep blue-violet,
  night is dark with pools of warm light from windows, lamps and fires
  (`this.lighting.addLight`). Interiors and night scenes are moody and deep;
  daytime fields are bright but still richly shaded.

## 2. Colour

- **Hue-shifted ramps**: each material is a ramp of 4-5 tones made with the
  pixel tools (`set_palette` with `ramps`). Shadows shift toward cool
  purple/blue, highlights toward warm yellow. Never just darken one hue.
- **Cozy, saturated, harmonious**: warm yellow-leaning greens for plants,
  earthy browns and oranges for wood and soil, soft blue water, rosy skin
  shadows, cream highlights. Saturation is strongest in the mid tones and
  falls off toward the darkest and lightest tones.
- **Outline colour is a dark warm brown or plum**, never pure black. Palette
  of 24-40 colours. One shared deepest shadow colour ties the set together.
- **Name ramps by material** (`skin`, `hair`, `shirt`, `pants`, `boots`,
  `wood`, `leaf`, `grass`, `soil`, `stone`, `water`...) so `character_base`
  and `shade` can find them.

## 3. Sprites

- **Compact characters**: 16x24 with a big head (about 40% of the height),
  short limbs, a chunky silhouette, and expressive 1x2 eyes plus blush pixels.
  **Always start from `mcp__pixel__character_base`** (front, back and side
  views with walk cycles), then make each character recognisable by hand:
  hair shape, outfit details, aprons, hats, held tools, colours. Keep the
  body proportions identical across the cast.
- **Objects and props are chunky and readable** at 1x: full 1px outline in
  the dark outline colour (lighter selective outline inside), at least 3
  tones (mostly mid and shadow), a contact shadow; a highlight pixel only on
  shiny materials. Furniture and buildings
  are drawn taller than their footprint (you see the top and the front).
- **Trees and big plants** (32x48 and up): foliage built from rounded
  clusters, each cluster with its own shadow underside and a highlight
  clump on top-left (a slightly lighter green, not a bright one); a darker canopy shadow on the ground below.
- **Ground tiles (16x16)**: never a flat colour, but never uniform per-pixel
  noise either: texture comes in small clusters (a tuft of 3-5 pixels, a
  pebble, a flower) on a calm base with gentle 2-tone patches, so the ground
  reads as quiet background behind characters and crops. Grass has tufts, small
  flowers and light/dark blades; soil has clods and pebbles; floors have
  boards or stones with grain. Make 2-4 variants of every common ground tile
  and scatter them so repetition does not show; paths and water edges use
  autotiles (`mcp__pixel__autotile`).
- **Crops and items**: each growth stage clearly different in size and
  shape; ripe crops have a bright, saturated colour pop. Item icons 16x16 with
  an outline so they read on any background.
- **Texture with intent**: wood grain, cloth folds, roof shingles, brick
  courses, stone cracks. Dithering only on large surfaces (sky, water,
  shadows on big walls), never inside small sprites.
- **Animation**: walk cycles from `character_base`, idle bob, and small
  ambient motion in the world (swaying crops, flickering fires, water shimmer,
  butterflies, smoke).
- **Polish checklist** (the art review checks every sprite against it): no
  flat area larger than 4x4 pixels of one colour on an object; no noisy
  speckle on ground tiles; outline,
  3+ tones; shadow; not glossy (bright highlights only on shiny materials); reads clearly at 1x; same proportions and
  outline treatment as the rest of the set.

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
  Panels look hand-made in the game's materials (warm wood, parchment,
  cloth) with an outline and an inner highlight, and stay compact.

## 5. Camera and perspective

The brief's **Camera** line decides it. Each option means:

- **top-down three-quarter**: you see the tops and the fronts of things
  (objects are drawn taller than their footprint; walls show their front face).
  Characters face 4 directions (front, back, side flipped for left). Sort
  depth by y (`ySort`); tall objects occlude what is behind them. Light from
  top-left; shadows fall down-right. Ground tiles 16x16, characters 16x24.
  The camera follows the player over a map bigger than the screen.
- **side-on diorama**: a cutaway side view like a stage set, with 3-4 depth
  layers: dark foreground silhouettes (slightly blurred by dithering), the
  play layer, a mid background and a far background, each layer cooler and
  lighter with distance (atmospheric perspective). Use `ParallaxLayers` for a
  little camera drift. Characters 16x24 (side view from `character_base`).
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
