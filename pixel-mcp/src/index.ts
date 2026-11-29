#!/usr/bin/env node
/**
 * pixel-mcp: Game Forge's own pixel art toolbox, as an MCP (Model Context Protocol)
 * server over stdio. Agents draw sprites as text grids of palette characters;
 * every tool enforces the palette and returns a preview image so the agent
 * sees its own work.
 *
 * Game folder: env GAME_DIR, else the current working directory.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { z } from 'zod';
import { analyze } from './analyze';
import { encodePng, readImage, scaleNearest, writeImage, type Img } from './image';
import { autotile, compose, contactSheet, deriveFrames, lint, paletteSwatch, preview, recolor } from './ops';
import { Store, type Sprite } from './store';
import { characterBase } from './character';
import { applyToFrames, dropShadowFrame, makeRamp, seloutFrame, shadeFrame, type LightDir } from './shading';

const dir = resolve(process.env.GAME_DIR ?? process.cwd());
const store = new Store(dir);

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };
const img = (i: Img): Content => ({ type: 'image', data: encodePng(i).toString('base64'), mimeType: 'image/png' });
const txt = (t: string): Content => ({ type: 'text', text: t });
const ok = (...content: Content[]) => ({ content });
const fail = (e: unknown) => ({ isError: true, content: [txt(`Error: ${(e as Error).message ?? e}`)] });
const wrap = <A>(fn: (a: A) => Promise<{ content: Content[] }> | { content: Content[] }) => async (a: A) => {
  try { return await fn(a); } catch (e) { return fail(e); }
};
const abs = (p: string) => (isAbsolute(p) ? p : join(dir, p));

const describeSprite = (s: Sprite) =>
  `${s.name}: ${s.w}x${s.h}, ${s.frames.length} frame(s)` + (s.anims ? `, anims: ${Object.entries(s.anims).map(([k, v]) => `${k}[${v.frames.join(',')}]@${v.fps}fps`).join(' ')}` : '') +
  `. Saved art/sprites/${s.name}.json and public/assets/sprites/${s.name}.png; manifest updated.`;

const server = new McpServer({ name: 'pixel-mcp', version: '0.1.0' });

const rowsSchema = z.array(z.string()).describe('One string per pixel row, top to bottom. Each character is a palette char; "." is transparent.');

server.registerTool('analyze_reference', {
  description: 'Analyse a reference picture (PNG or JPEG): true pixel scale (screen pixels per art pixel), palette (most important colours with share and luminance), tile size guess, outline and contrast hints. Returns JSON plus a palette swatch image. Also writes art/ref-analysis/<file>.json.',
  inputSchema: { path: z.string().describe('Image path, relative to the game folder or absolute'), max_colors: z.number().int().min(4).max(48).optional().describe('Palette size cap, default 24') },
}, wrap(async ({ path, max_colors }: { path: string; max_colors?: number }) => {
  const p = abs(path);
  if (!existsSync(p)) throw new Error(`no file at ${p}`);
  const { art, ...rest } = analyze(readImage(p), max_colors ?? 24);
  const base = p.split('/').pop()!.replace(/\.[^.]+$/, '');
  store.writeJson(`art/ref-analysis/${base}.json`, rest);
  writeImage(store.p('art/ref-analysis', `${base}.native.png`), art);
  return ok(txt(JSON.stringify(rest, null, 1)), img(paletteSwatch(rest.palette)));
}));

server.registerTool('set_palette', {
  description: 'Save the game\'s palette (art/palette.json). Give single colours in `colors` and/or material `ramps`: each ramp turns one base colour into 4-5 hue-shifted tones named <name>_0 (darkest) .. <name>_4 (lightest), with shadows shifted cool and highlights warm. shade/selout use ramps, so every material should be a ramp. Every colour gets a single character for sprite grids (auto-assigned; "." is transparent). Optional style rules are enforced by lint_style. Returns the char legend and a swatch.',
  inputSchema: {
    colors: z.array(z.object({ name: z.string(), hex: z.string(), char: z.string().optional() })).max(64).optional(),
    ramps: z.array(z.object({ name: z.string(), base: z.string().describe('the mid tone, e.g. #8a5a3a'), steps: z.number().int().min(3).max(6).optional(), shift: z.number().min(0).max(0.5).optional().describe('hue shift strength, default 0.22') })).optional(),
    rules: z.object({
      outlineColors: z.array(z.string()).optional().describe('Palette names allowed on sprite silhouettes'),
      maxColorsPerSprite: z.number().int().optional(),
      forbidPureBlack: z.boolean().optional(),
    }).optional(),
  },
}, wrap(({ colors, ramps, rules }: { colors?: { name: string; hex: string; char?: string }[]; ramps?: { name: string; base: string; steps?: number; shift?: number }[]; rules?: Record<string, unknown> }) => {
  const all = [...(colors ?? [])];
  for (const r of ramps ?? []) makeRamp(r.base, r.steps ?? 5, { shift: r.shift }).forEach((hex, i) => all.push({ name: `${r.name}_${i}`, hex }));
  if (all.length < 2) throw new Error('give at least two colours (colors and/or ramps)');
  const pal = store.setPalette(all, rules as never);
  return ok(txt(`Palette saved (${pal.colors.length} colours). Legend: ${pal.colors.map((c) => `${c.char}=${c.name}`).join('  ')}  .=transparent`), img(paletteSwatch(pal.colors)));
}));

server.registerTool('get_palette', {
  description: 'Show the current palette legend (char = name = hex) and style rules.',
  inputSchema: {},
}, wrap(() => {
  const pal = store.palette();
  return ok(txt(JSON.stringify({ legend: pal.colors.map((c) => `${c.char} = ${c.name} ${c.hex}`), rules: store.rules() }, null, 1)), img(paletteSwatch(pal.colors)));
}));

server.registerTool('draw_sprite', {
  description: 'Create or replace a sprite from text grids. name is the texture key the game uses (lower_snake_case, match art/asset-list.json). Give one grid in `rows`, or several animation frames in `frames`. Rejects wrong sizes or off-palette characters with exact positions. Writes the PNG, updates public/assets/manifest.json and returns an enlarged preview.',
  inputSchema: {
    name: z.string(),
    width: z.number().int().min(1).max(256),
    height: z.number().int().min(1).max(256),
    rows: rowsSchema.optional(),
    frames: z.array(rowsSchema).optional(),
    anims: z.record(z.string(), z.object({ frames: z.array(z.number().int()), fps: z.number(), loop: z.boolean().optional() })).optional().describe('e.g. {"walk": {"frames":[0,1,2,3], "fps": 8}} played in game as "<name>:walk"'),
  },
}, wrap(({ name, width, height, rows, frames, anims }: { name: string; width: number; height: number; rows?: string[]; frames?: string[][]; anims?: Sprite['anims'] }) => {
  const fr = frames ?? (rows ? [rows] : null);
  if (!fr?.length) throw new Error('give `rows` (one frame) or `frames` (several)');
  const s: Sprite = { name, w: width, h: height, frames: fr, anims };
  store.saveSprite(s);
  return ok(txt(describeSprite(s)), img(preview(store, s)));
}));

server.registerTool('view_sprite', {
  description: 'Show a sprite enlarged (all frames) with its grid source, so you can check or edit it.',
  inputSchema: { name: z.string() },
}, wrap(({ name }: { name: string }) => {
  const s = store.getSprite(name);
  return ok(txt(`${describeSprite(s)}\n` + s.frames.map((f, i) => `frame ${i}:\n${f.join('\n')}`).join('\n\n')), img(preview(store, s)));
}));

server.registerTool('edit_sprite', {
  description: 'Change part of a sprite without redrawing it: replace whole rows and/or set single pixels in one frame, or add a frame copied from another. Use for animation frames and fixes.',
  inputSchema: {
    name: z.string(),
    frame: z.number().int().min(0).optional().describe('Frame to edit, default 0'),
    copy_from: z.number().int().min(0).optional().describe('If set, first append a new frame copied from this frame, and edit that new frame'),
    set_rows: z.record(z.string(), z.string()).optional().describe('{"5": "..aab..."} row index -> full new row'),
    pixels: z.array(z.object({ x: z.number().int(), y: z.number().int(), c: z.string().length(1) })).optional().describe('single pixels; c is a palette char or "."'),
    anims: z.record(z.string(), z.object({ frames: z.array(z.number().int()), fps: z.number(), loop: z.boolean().optional() })).optional().describe('animations to add or replace'),
  },
}, wrap(({ name, frame, copy_from, set_rows, pixels, anims }: { name: string; frame?: number; copy_from?: number; set_rows?: Record<string, string>; pixels?: { x: number; y: number; c: string }[]; anims?: Sprite['anims'] }) => {
  const s = store.getSprite(name);
  let fi = frame ?? 0;
  if (copy_from !== undefined) {
    if (!s.frames[copy_from]) throw new Error(`no frame ${copy_from}`);
    s.frames.push(s.frames[copy_from].slice());
    fi = s.frames.length - 1;
  }
  const f = s.frames[fi];
  if (!f) throw new Error(`no frame ${fi} (sprite has ${s.frames.length})`);
  for (const [k, row] of Object.entries(set_rows ?? {})) {
    const y = Number(k);
    if (!(y >= 0 && y < s.h)) throw new Error(`row ${k} is outside 0..${s.h - 1}`);
    f[y] = row;
  }
  for (const p of pixels ?? []) {
    if (p.x < 0 || p.y < 0 || p.x >= s.w || p.y >= s.h) throw new Error(`pixel (${p.x},${p.y}) outside ${s.w}x${s.h}`);
    const r = [...f[p.y]];
    r[p.x] = p.c;
    f[p.y] = r.join('');
  }
  if (anims) s.anims = { ...(s.anims ?? {}), ...anims };
  store.saveSprite(s);
  return ok(txt(`Edited frame ${fi}. ${describeSprite(s)}`), img(preview(store, s)));
}));

server.registerTool('paint', {
  description: 'Paint shapes onto a sprite frame instead of typing every row: good for big backgrounds, skies, walls, gradients and dithering. Creates the sprite (filled with `background`, default transparent) if it does not exist. Ops run in order; colours are palette chars. Then refine details with edit_sprite.',
  inputSchema: {
    name: z.string(),
    width: z.number().int().min(1).max(512).optional().describe('needed when creating'),
    height: z.number().int().min(1).max(512).optional(),
    frame: z.number().int().min(0).optional().describe('Frame to paint (default 0). Use the current frame count to add a new frame, copied from the last.'),
    background: z.string().length(1).optional(),
    ops: z.array(z.object({
      op: z.enum(['rect', 'outline', 'line', 'dither', 'ellipse', 'speckle', 'hband']).describe('rect: filled box; outline: box border; line: x,y to x2,y2; dither: checker of c and c2 in a box; ellipse: filled ellipse in a box; speckle: random single pixels of c at density 0..1 in a box (seeded); hband: rows y..y+h of c (gradient bands)'),
      x: z.number().int().optional(), y: z.number().int().optional(), w: z.number().int().optional(), h: z.number().int().optional(),
      x2: z.number().int().optional(), y2: z.number().int().optional(),
      c: z.string().length(1), c2: z.string().length(1).optional(),
      density: z.number().min(0).max(1).optional(), seed: z.number().int().optional(),
    })).min(1),
  },
}, wrap(({ name, width, height, frame, background, ops }: { name: string; width?: number; height?: number; frame?: number; background?: string; ops: { op: string; x?: number; y?: number; w?: number; h?: number; x2?: number; y2?: number; c: string; c2?: string; density?: number; seed?: number }[] }) => {
  let s: Sprite;
  if (store.hasSprite(name)) s = store.getSprite(name);
  else {
    if (!width || !height) throw new Error('give width and height to create a new sprite');
    s = { name, w: width, h: height, frames: [Array(height).fill((background ?? '.').repeat(width))] };
  }
  const fi = frame ?? 0;
  // Painting frame N where N == frame count adds a new frame (a copy of the last one).
  if (fi === s.frames.length) s.frames.push([...s.frames[fi - 1]]);
  if (!s.frames[fi]) throw new Error(`no frame ${fi} (sprite has ${s.frames.length}; paint frame ${s.frames.length} to add one)`);
  const g = s.frames[fi].map((r) => [...r]);
  const put = (x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < s.w && y < s.h) g[y][x] = c; };
  for (const o of ops) {
    const x = o.x ?? 0, y = o.y ?? 0, w = o.w ?? s.w - x, h = o.h ?? s.h - y;
    if (o.op === 'rect' || o.op === 'hband') for (let yy = y; yy < y + h; yy++) for (let xx = (o.op === 'hband' ? 0 : x); xx < (o.op === 'hband' ? s.w : x + w); xx++) put(xx, yy, o.c);
    else if (o.op === 'outline') for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { if (yy === y || yy === y + h - 1 || xx === x || xx === x + w - 1) put(xx, yy, o.c); }
    else if (o.op === 'dither') for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) put(xx, yy, (xx + yy) % 2 ? (o.c2 ?? '.') : o.c);
    else if (o.op === 'ellipse') { const cx = x + (w - 1) / 2, cy = y + (h - 1) / 2; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (((xx - cx) / (w / 2)) ** 2 + ((yy - cy) / (h / 2)) ** 2 <= 1) put(xx, yy, o.c); }
    else if (o.op === 'line') { const x2 = o.x2 ?? x, y2 = o.y2 ?? y; const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1); for (let i = 0; i <= n; i++) put(Math.round(x + ((x2 - x) * i) / n), Math.round(y + ((y2 - y) * i) / n), o.c); }
    else if (o.op === 'speckle') { let r = (o.seed ?? 7) >>> 0; const rnd = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; }; for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (rnd() < (o.density ?? 0.05)) put(xx, yy, o.c); }
  }
  s.frames[fi] = g.map((r) => r.join(''));
  store.saveSprite(s);
  return ok(txt(describeSprite(s)), img(preview(store, s)));
}));

server.registerTool('make_ramp', {
  description: 'Preview a hue-shifted colour ramp from a base colour (darkest first) without saving it. Use it to try bases before set_palette.',
  inputSchema: { base: z.string(), steps: z.number().int().min(3).max(6).optional(), shift: z.number().min(0).max(0.5).optional() },
}, wrap(({ base, steps, shift }: { base: string; steps?: number; shift?: number }) => {
  const r = makeRamp(base, steps ?? 5, { shift });
  return ok(txt(r.join(' ')), img(paletteSwatch(r.map((hex, i) => ({ hex, name: String(i) })))));
}));

const lightEnum = z.enum(['top-left', 'top', 'top-right', 'left', 'right']);

server.registerTool('shade', {
  description: 'Automatically light and shade a sprite drawn in flat ramp colours: pixels on the edge facing the light go one tone lighter, pixels on the far side 1-2 tones darker, bottom rows get ambient occlusion. Only colours that belong to a ramp change (names like wood_0..wood_4 or wood_dark/wood_mid/wood_light). Draw flat mid tones first, then shade, then hand-fix with edit_sprite. All frames unless `frame` is given.',
  inputSchema: { name: z.string(), frame: z.number().int().min(0).optional(), light: lightEnum.optional(), depth: z.number().int().min(1).max(4).optional().describe('how far the core shadow reaches, default 2'), highlight: z.boolean().optional().describe('default false: matte finish; true adds the lightest tone on lit edges (only for shiny things like glass, metal, water)'), ao: z.boolean().optional() },
}, wrap(({ name, frame, light, depth, highlight, ao }: { name: string; frame?: number; light?: LightDir; depth?: number; highlight?: boolean; ao?: boolean }) => {
  const s = store.getSprite(name);
  const pal = store.palette(), rules = store.rules();
  const changed = applyToFrames(s, frame, (rows) => shadeFrame(rows, pal, rules, { light, depth, highlight, ao }));
  store.saveSprite(s);
  return ok(txt(`Shaded ${changed} pixels. ${changed === 0 ? 'Nothing changed: are the colours ramps (name_0..name_4)? ' : ''}${describeSprite(s)}`), img(preview(store, s)));
}));

server.registerTool('selout', {
  description: 'Selective outline: on the lit side, replace the dark outline with the darkest tone of the material it touches, keeping the hard outline only on the shadow side and the ground edge. Makes sprites look lit instead of stickered. Needs style rules outlineColors.',
  inputSchema: { name: z.string(), frame: z.number().int().min(0).optional(), light: lightEnum.optional(), soften: z.boolean().optional().describe('use the second-darkest tone instead (softer)') },
}, wrap(({ name, frame, light, soften }: { name: string; frame?: number; light?: LightDir; soften?: boolean }) => {
  const s = store.getSprite(name);
  const pal = store.palette(), rules = store.rules();
  const changed = applyToFrames(s, frame, (rows) => seloutFrame(rows, pal, rules, { light, soften }));
  store.saveSprite(s);
  return ok(txt(`Recoloured ${changed} outline pixels. ${describeSprite(s)}`), img(preview(store, s)));
}));

server.registerTool('drop_shadow', {
  description: 'Add a shadow inside the sprite canvas on transparent pixels: "ground" = flat oval under the lowest row (leave 2-3 empty rows at the bottom when drawing), "cast" = silhouette offset away from the light (dx, dy, default 2,1). Use a dark translucent-looking palette colour (e.g. shadow_0). For moving characters prefer the kit\'s addShadow() in code.',
  inputSchema: { name: z.string(), color: z.string().describe('palette colour name'), style: z.enum(['ground', 'cast']).optional(), dx: z.number().int().optional(), dy: z.number().int().optional(), frame: z.number().int().min(0).optional() },
}, wrap(({ name, color, style, dx, dy, frame }: { name: string; color: string; style?: 'ground' | 'cast'; dx?: number; dy?: number; frame?: number }) => {
  const pal = store.palette();
  const c = pal.colors.find((x) => x.name === color);
  if (!c) throw new Error(`palette has no colour "${color}"`);
  const s = store.getSprite(name);
  const changed = applyToFrames(s, frame, (rows) => dropShadowFrame(rows, c.char, { style, dx, dy }));
  store.saveSprite(s);
  return ok(txt(`Added ${changed} shadow pixels${changed === 0 ? ' (no free space: leave empty rows below the object)' : ''}. ${describeSprite(s)}`), img(preview(store, s)));
}));

server.registerTool('derive_frames', {
  description: 'Generate starting animation frames from a base frame, appended to the sprite with an animation entry: bob (idle, 2 frames), walk (4 frames, legs = bottom 30%), blink (2 frames, edit the eyes after), mirror (flipped copy). Always inspect and touch up the result with edit_sprite.',
  inputSchema: {
    name: z.string(),
    kind: z.enum(['bob', 'walk', 'blink', 'mirror']),
    base_frame: z.number().int().min(0).optional(),
    anim_name: z.string().optional().describe('default: idle / walk / blink / mirrored'),
    fps: z.number().optional(),
  },
}, wrap(({ name, kind, base_frame, anim_name, fps }: { name: string; kind: 'bob' | 'walk' | 'blink' | 'mirror'; base_frame?: number; anim_name?: string; fps?: number }) => {
  const s = deriveFrames(store.getSprite(name), kind, base_frame ?? 0, anim_name, fps);
  store.saveSprite(s);
  return ok(txt(describeSprite(s)), img(preview(store, s)));
}));

const material = z.union([z.string(), z.array(z.string()).min(1).max(3)]);
server.registerTool('character_base', {
  description: 'START EVERY CHARACTER HERE. Generates a polished compact 16x24 character (big head, short limbs, cozy farming-sim proportions) with front ("down"), back ("up") and side (facing right) views and 4-frame walk cycles, coloured from palette ramps. Anims: walk_down, walk_up, walk_side, idle_down, idle_up, idle_side. Then make it unique by hand with edit_sprite (hair shape, face, clothes details, apron, accessories) on every frame, keeping the proportions. Each material is a ramp prefix ("skin" = skin_0..skin_n) or [dark, mid, light] palette names.',
  inputSchema: {
    name: z.string(),
    skin: material, hair: material, top: material, bottom: material,
    shoes: material.optional().describe('default: darkest bottom tone'),
    eyes: z.string().optional().describe('palette name; default outline colour'),
    blush: z.string().optional().describe('palette name for the cheek pixels (a soft pink/red); default skin shadow'),
    outline: z.string().optional().describe('palette name; default the first outline colour from the style rules'),
    hair_style: z.enum(['short', 'long', 'bun', 'cap']).optional().describe('cap uses the top colours'),
    views: z.array(z.enum(['down', 'up', 'side'])).optional().describe('default all three; a side-on game may need only side'),
    fps: z.number().optional(),
  },
}, wrap((spec: Parameters<typeof characterBase>[2]) => {
  const s = characterBase(store.palette(), store.rules(), spec);
  store.saveSprite(s);
  return ok(txt(describeSprite(s) + '\nNow customise it with edit_sprite so this character is recognisable (hair shape, outfit details, accessories), keeping the body proportions.'), img(preview(store, s)));
}));

server.registerTool('recolor', {
  description: 'Palette swap: copy a sprite to a new name, replacing colours by palette name (crop variants, NPC outfits, seasonal tiles).',
  inputSchema: { source: z.string(), name: z.string(), map: z.record(z.string(), z.string()).describe('{"shirt_blue": "shirt_red"} palette names') },
}, wrap(({ source, name, map }: { source: string; name: string; map: Record<string, string> }) => {
  const s = recolor(store.getSprite(source), store.palette(), map, name);
  store.saveSprite(s);
  return ok(txt(describeSprite(s)), img(preview(store, s)));
}));

server.registerTool('compose', {
  description: 'Stack sprite layers (first = bottom) into a new sprite, e.g. body + hair + clothes + held item, so characters share one body template. A layer with several frames (and no fixed frame) makes the result animated with that layer\'s animations.',
  inputSchema: {
    name: z.string(),
    layers: z.array(z.object({ sprite: z.string(), frame: z.number().int().optional(), dx: z.number().int().optional(), dy: z.number().int().optional() })).min(1),
    width: z.number().int().optional(),
    height: z.number().int().optional(),
  },
}, wrap(({ name, layers, width, height }: { name: string; layers: { sprite: string; frame?: number; dx?: number; dy?: number }[]; width?: number; height?: number }) => {
  const s = compose(name, layers.map((l) => ({ ...l, sprite: store.getSprite(l.sprite) })), width, height);
  store.saveSprite(s);
  return ok(txt(describeSprite(s)), img(preview(store, s)));
}));

server.registerTool('autotile', {
  description: 'Build a 16-frame autotile sheet from a fill tile so ground joins neighbours cleanly. Frame index = bitmask of SAME-terrain neighbours: up=1, right=2, down=4, left=8 (15 = surrounded, 0 = isolated). Open sides get an edge line in edge_color, optional highlight below a top edge.',
  inputSchema: { name: z.string(), fill: z.string().describe('existing tile sprite'), edge_color: z.string(), highlight: z.string().optional(), width: z.number().int().min(1).max(4).optional() },
}, wrap(({ name, fill, edge_color, highlight, width }: { name: string; fill: string; edge_color: string; highlight?: string; width?: number }) => {
  const s = autotile(name, store.getSprite(fill), store.palette(), edge_color, { highlight, width });
  store.saveSprite(s);
  return ok(txt(describeSprite(s) + ' In game: frame = (up?1:0)|(right?2:0)|(down?4:0)|(left?8:0).'), img(preview(store, s)));
}));

server.registerTool('pack_sheet', {
  description: 'Set or replace animations on a sprite sheet and refresh its manifest entry. With no name, rebuilds every PNG and the whole manifest from art/sprites/*.json.',
  inputSchema: {
    name: z.string().optional(),
    anims: z.record(z.string(), z.object({ frames: z.array(z.number().int()), fps: z.number(), loop: z.boolean().optional() })).optional(),
  },
}, wrap(({ name, anims }: { name?: string; anims?: Sprite['anims'] }) => {
  if (!name) {
    store.rebuildManifest();
    const m = store.manifest();
    return ok(txt(`Rebuilt manifest: ${Object.keys(m.images).length} images, ${Object.keys(m.sheets).length} sheets.`));
  }
  const s = store.getSprite(name);
  s.anims = { ...(s.anims ?? {}), ...(anims ?? {}) };
  store.saveSprite(s);
  return ok(txt(describeSprite(s)));
}));

server.registerTool('asset_status', {
  description: 'Compare art/asset-list.json with drawn sprites: which assets are done, missing, or the wrong size.',
  inputSchema: {},
}, wrap(() => {
  const list = store.assetList();
  const drawn = new Set(store.listSprites());
  const missing = list.filter((a) => !drawn.has(a.key)).map((a) => `${a.key} (${a.w}x${a.h}${a.frames ? `, ${a.frames} frames` : ''})`);
  const wrong: string[] = [];
  for (const a of list) if (drawn.has(a.key)) { const s = store.getSprite(a.key); if (s.w !== a.w || s.h !== a.h) wrong.push(`${a.key}: ${s.w}x${s.h}, wanted ${a.w}x${a.h}`); }
  const extra = [...drawn].filter((d) => !list.some((a) => a.key === d));
  return ok(txt(JSON.stringify({ listed: list.length, drawn: drawn.size, missing, wrongSize: wrong, notInList: extra }, null, 1)));
}));

server.registerTool('contact_sheet', {
  description: 'Render chosen sprites (default: all) at 3x with labels beside the reference pictures, save art/contact-sheet.png and return it for visual review against the style guide.',
  inputSchema: { names: z.array(z.string()).optional(), references: z.array(z.string()).optional().describe('image paths; default: every image in refs/'), scale: z.number().int().min(1).max(8).optional() },
}, wrap(async ({ names, references, scale }: { names?: string[]; references?: string[]; scale?: number }) => {
  const { readdirSync } = await import('node:fs');
  const refs = (references ?? (existsSync(store.p('refs')) ? readdirSync(store.p('refs')).filter((f) => /\.(png|jpe?g)$/i.test(f)).map((f) => `refs/${f}`) : [])).map(abs);
  const sheet = contactSheet(store, names ?? store.listSprites(), refs, scale ?? 3);
  writeImage(store.p('art', 'contact-sheet.png'), sheet);
  // Keep the returned image a reasonable size.
  const out = sheet.w > 1600 ? sheet : sheet.w < 500 ? scaleNearest(sheet, 2) : sheet;
  return ok(txt(`Contact sheet: ${(names ?? store.listSprites()).length} sprites, ${refs.length} references. Saved art/contact-sheet.png`), img(out));
}));

server.registerTool('lint_style', {
  description: 'Check sprites against the style rules by code: size vs asset list, palette, colours per sprite, pure black, outline colours on the silhouette, empty frames. Default: all sprites.',
  inputSchema: { names: z.array(z.string()).optional() },
}, wrap(({ names }: { names?: string[] }) => {
  const issues = lint(store, names ?? store.listSprites());
  return ok(txt(issues.length ? `${issues.length} issue(s):\n` + issues.map((i) => `[${i.level}] ${i.sprite}: ${i.message}`).join('\n') : 'No style issues found.'));
}));

await server.connect(new StdioServerTransport());
console.error(`pixel-mcp ready (game folder: ${dir})`);
