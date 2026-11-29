/**
 * Sprite sources (text grids), palette and manifest, all inside the game folder.
 *   art/palette.json            { transparent: ".", colors: [{ name, hex, char }] }
 *   art/style-rules.json        { outlineColors?: string[], maxColorsPerSprite?: number, forbidPureBlack?: boolean }
 *   art/sprites/<name>.json     { name, w, h, frames: string[][], anims?: { [anim]: { frames, fps, loop } } }
 *   public/assets/sprites/<name>.png   rendered strip (frames side by side)
 *   public/assets/manifest.json        read by the game's asset loader
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { blank, hexToRgba, set, writeImage, type Img, type RGBA } from './image';

export interface PaletteColor { name: string; hex: string; char: string }
export interface Palette { transparent: string; colors: PaletteColor[] }
export interface StyleRules { outlineColors?: string[]; maxColorsPerSprite?: number; forbidPureBlack?: boolean }
export interface Anim { frames: number[]; fps: number; loop?: boolean }
export interface Sprite { name: string; w: number; h: number; frames: string[][]; anims?: Record<string, Anim>; tags?: string[] }
export interface AssetListEntry { key: string; w: number; h: number; frames?: number; anims?: Record<string, unknown>; kind?: string; description?: string }

export const CHAR_POOL = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#@$%&*+=?!~^';
export const NAME_RE = /^[a-z0-9_]+$/;

export class Store {
  constructor(readonly dir: string) {}

  p(...parts: string[]) { return join(this.dir, ...parts); }

  readJson<T>(rel: string, fallback: T): T {
    const f = this.p(rel);
    if (!existsSync(f)) return fallback;
    try { return JSON.parse(readFileSync(f, 'utf8')) as T; } catch { return fallback; }
  }
  writeJson(rel: string, data: unknown) {
    const f = this.p(rel);
    mkdirSync(join(f, '..'), { recursive: true });
    writeFileSync(f, JSON.stringify(data, null, 2) + '\n');
  }

  palette(): Palette {
    const pal = this.readJson<Palette | null>('art/palette.json', null);
    if (!pal || !pal.colors?.length) throw new Error('No palette yet. Call set_palette first.');
    return pal;
  }
  rules(): StyleRules { return this.readJson<StyleRules>('art/style-rules.json', {}); }
  assetList(): AssetListEntry[] {
    const a = this.readJson<{ assets?: AssetListEntry[] } | AssetListEntry[]>('art/asset-list.json', { assets: [] });
    return Array.isArray(a) ? a : a.assets ?? [];
  }

  /** Map char -> RGBA ('.' or the transparent char -> transparent). */
  charMap(pal = this.palette()): Map<string, RGBA> {
    const m = new Map<string, RGBA>();
    for (const c of pal.colors) m.set(c.char, hexToRgba(c.hex));
    return m;
  }

  setPalette(colors: { name: string; hex: string; char?: string }[], rules?: StyleRules): Palette {
    const used = new Set<string>();
    const out: PaletteColor[] = [];
    for (const c of colors) {
      if (!NAME_RE.test(c.name)) throw new Error(`colour name "${c.name}" must be lower_snake_case`);
      if (!/^#?[0-9a-fA-F]{6}$/.test(c.hex)) throw new Error(`colour "${c.name}" hex "${c.hex}" must look like #a1b2c3`);
      if (c.char !== undefined) {
        if (c.char.length !== 1 || c.char === '.' || c.char === ' ') throw new Error(`colour "${c.name}": char must be one character other than "." and space`);
        if (used.has(c.char)) throw new Error(`char "${c.char}" used twice`);
        used.add(c.char);
      }
    }
    for (const c of colors) {
      let ch = c.char;
      if (!ch) {
        ch = [...CHAR_POOL].find((x) => !used.has(x));
        if (!ch) throw new Error('too many colours (max ~70)');
        used.add(ch);
      }
      out.push({ name: c.name, hex: ('#' + c.hex.replace('#', '')).toLowerCase(), char: ch });
    }
    const pal: Palette = { transparent: '.', colors: out };
    this.writeJson('art/palette.json', pal);
    if (rules) this.writeJson('art/style-rules.json', rules);
    return pal;
  }

  spritePath(name: string) { return this.p('art/sprites', `${name}.json`); }
  hasSprite(name: string) { return existsSync(this.spritePath(name)); }
  getSprite(name: string): Sprite {
    if (!this.hasSprite(name)) throw new Error(`no sprite "${name}". Existing: ${this.listSprites().join(', ') || '(none)'}`);
    return JSON.parse(readFileSync(this.spritePath(name), 'utf8')) as Sprite;
  }
  listSprites(): string[] {
    const d = this.p('art/sprites');
    if (!existsSync(d)) return [];
    return readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  }

  /** Validate a frame grid; returns human-readable problems (empty = fine). */
  validateFrame(rows: string[], w: number, h: number, pal = this.palette()): string[] {
    const problems: string[] = [];
    if (rows.length !== h) problems.push(`expected ${h} rows, got ${rows.length}`);
    const chars = new Set(pal.colors.map((c) => c.char));
    const bad: string[] = [];
    rows.forEach((r, y) => {
      if (r.length !== w) problems.push(`row ${y} has ${r.length} characters, expected ${w}`);
      [...r].forEach((ch, x) => {
        if (ch !== '.' && ch !== pal.transparent && !chars.has(ch) && bad.length < 12) bad.push(`"${ch}" at (${x},${y})`);
      });
    });
    if (bad.length) {
      problems.push(`characters not in the palette: ${bad.join(', ')}. Palette chars: ${pal.colors.map((c) => `${c.char}=${c.name}`).join(' ')}; "." is transparent`);
    }
    return problems;
  }

  frameToImg(rows: string[], w: number, h: number, cmap = this.charMap()): Img {
    const img = blank(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = cmap.get(rows[y]?.[x] ?? '.');
      if (c) set(img, x, y, c);
    }
    return img;
  }

  /** Render all frames side by side. */
  render(s: Sprite): Img {
    const cmap = this.charMap();
    const img = blank(s.w * s.frames.length, s.h);
    s.frames.forEach((f, i) => {
      const fi = this.frameToImg(f, s.w, s.h, cmap);
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
        const k = (y * s.w + x) * 4;
        if (fi.data[k + 3]) set(img, i * s.w + x, y, [fi.data[k], fi.data[k + 1], fi.data[k + 2], fi.data[k + 3]]);
      }
    });
    return img;
  }

  /** Save the source, write the PNG and update the manifest entry. */
  saveSprite(s: Sprite) {
    if (!NAME_RE.test(s.name)) throw new Error(`sprite name "${s.name}" must be lower_snake_case (it is the texture key)`);
    for (const [i, f] of s.frames.entries()) {
      const probs = this.validateFrame(f, s.w, s.h);
      if (probs.length) throw new Error(`frame ${i}: ${probs.join('; ')}`);
    }
    for (const [a, def] of Object.entries(s.anims ?? {})) {
      const badF = def.frames.filter((f) => f < 0 || f >= s.frames.length);
      if (badF.length) throw new Error(`animation "${a}" uses frames ${badF.join(',')} but the sprite has ${s.frames.length} frames (0..${s.frames.length - 1})`);
    }
    this.writeJson(`art/sprites/${s.name}.json`, s);
    writeImage(this.p('public/assets/sprites', `${s.name}.png`), this.render(s));
    this.updateManifest(s);
  }

  manifest(): { images: Record<string, unknown>; sheets: Record<string, unknown> } {
    const m = this.readJson<{ images?: Record<string, unknown>; sheets?: Record<string, unknown> }>('public/assets/manifest.json', {});
    return { images: m.images ?? {}, sheets: m.sheets ?? {} };
  }

  updateManifest(s: Sprite) {
    const m = this.manifest();
    delete m.images[s.name];
    delete m.sheets[s.name];
    const file = `sprites/${s.name}.png`;
    if (s.frames.length === 1 && !s.anims) m.images[s.name] = { file, w: s.w, h: s.h };
    else m.sheets[s.name] = { file, frameWidth: s.w, frameHeight: s.h, frames: s.frames.length, anims: s.anims ?? {} };
    this.writeJson('public/assets/manifest.json', m);
  }

  rebuildManifest() {
    this.writeJson('public/assets/manifest.json', { images: {}, sheets: {} });
    for (const n of this.listSprites()) {
      const s = this.getSprite(n);
      writeImage(this.p('public/assets/sprites', `${s.name}.png`), this.render(s));
      this.updateManifest(s);
    }
  }
}
