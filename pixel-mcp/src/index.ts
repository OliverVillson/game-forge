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
  description: 'Save the game\'s palette (art/palette.json). Every colour has a lower_snake_case name, a hex value and a single character used in sprite grids (auto-assigned if omitted; "." is always transparent). Optional style rules are enforced by lint_style. All other tools reject colours outside this palette. Returns the char legend and a swatch.',
  inputSchema: {
    colors: z.array(z.object({ name: z.string(), hex: z.string(), char: z.string().optional() })).min(2).max(64),
    rules: z.object({
      outlineColors: z.array(z.string()).optional().describe('Palette names allowed on sprite silhouettes'),
      maxColorsPerSprite: z.number().int().optional(),
      forbidPureBlack: z.boolean().optional(),
    }).optional(),
  },
}, wrap(({ colors, rules }: { colors: { name: string; hex: string; char?: string }[]; rules?: Record<string, unknown> }) => {
  const pal = store.setPalette(colors, rules as never);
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
