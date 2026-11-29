/**
 * Shading helpers: hue-shifted colour ramps, automatic light/shadow shading,
 * selective outlines and drop shadows. These turn flat fills into solid,
 * lit-looking pixel art; the agent then touches up details by hand.
 */
import { hexToRgba, luminance, rgbaToHex } from './image';
import type { Palette, Sprite, StyleRules } from './store';

const T = '.';

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}
function hslToHex(h: number, s: number, l: number) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return rgbaToHex([Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]);
}
/** Move hue a toward hue b by t (shortest way round). */
function hueToward(a: number, b: number, t: number) {
  let d = ((b - a + 540) % 360) - 180;
  return a + d * t;
}

/**
 * Hue-shifted ramp from one base colour. Index 0 = darkest. Shadows shift
 * toward blue-violet (250deg), highlights toward warm yellow (55deg).
 */
export function makeRamp(base: string, steps = 5, opts: { shift?: number; darkest?: number; lightest?: number } = {}): string[] {
  const [r, g, b] = hexToRgba(base);
  const { h, s, l } = rgbToHsl(r, g, b);
  const shift = opts.shift ?? 0.22;
  const lo = opts.darkest ?? Math.max(0.08, l * 0.34);
  const hi = opts.lightest ?? Math.min(0.88, l + (1 - l) * 0.42);
  const mid = Math.floor((steps - 1) / 2);
  const out: string[] = [];
  for (let i = 0; i < steps; i++) {
    let L: number, H = h, S = s;
    // Keep chroma (colour intensity) steady rather than HSL saturation:
    // the same S at a lower L would turn skin shadows into vivid red.
    const C = (1 - Math.abs(2 * l - 1)) * s;
    const avail = (x: number) => Math.max(0.02, 1 - Math.abs(2 * x - 1));
    // Near black or white there is less room for colour: shrink chroma too.
    const satFor = (L: number, c: number) => Math.min(1, (c * Math.pow(Math.min(1, avail(L) / avail(l)), 0.6)) / avail(L));
    if (i < mid) {
      const t = (mid - i) / mid;
      // Gentle first shadow step, deep last one.
      L = l - (l - lo) * Math.pow(t, 1.4);
      H = hueToward(h, 250, shift * t * 1.2);
      S = satFor(L, C * (1 - 0.1 * t));
    } else if (i > mid) {
      const t = (i - mid) / (steps - 1 - mid);
      L = l + (hi - l) * t;
      H = hueToward(h, 55, shift * t);
      S = satFor(L, C * (1 - 0.15 * t));
    } else L = l;
    out.push(hslToHex(H, S, L));
  }
  return out;
}

export interface RampInfo { group: string; index: number; size: number; chars: string[] }

const TONE_WORDS = ['deep', 'darkest', 'shadow', 'dark', 'mid', 'base', 'light', 'bright', 'highlight', 'lightest'];

/** Group palette colours into material ramps by name: wood_0..wood_4, or wood_dark/wood_mid/wood_light. */
export function rampMap(pal: Palette, rules: StyleRules = {}): Map<string, RampInfo> {
  const outline = new Set(rules.outlineColors ?? []);
  const groups = new Map<string, { char: string; lum: number }[]>();
  for (const c of pal.colors) {
    if (outline.has(c.name)) continue;
    const m = c.name.match(/^(.*)_(\d+|deep|darkest|shadow|dark|mid|base|light|bright|highlight|lightest)$/);
    if (!m) continue;
    const g = groups.get(m[1]) ?? [];
    g.push({ char: c.char, lum: luminance(hexToRgba(c.hex)) });
    groups.set(m[1], g);
  }
  const out = new Map<string, RampInfo>();
  for (const [group, cols] of groups) {
    if (cols.length < 2) continue;
    cols.sort((a, b) => a.lum - b.lum);
    const chars = cols.map((c) => c.char);
    chars.forEach((ch, index) => out.set(ch, { group, index, size: chars.length, chars }));
  }
  return out;
}
void TONE_WORDS;

export type LightDir = 'top-left' | 'top' | 'top-right' | 'left' | 'right';
const DIRS: Record<LightDir, [number, number]> = { 'top-left': [-1, -1], top: [0, -1], 'top-right': [1, -1], left: [-1, 0], right: [1, 0] };

function outlineChars(pal: Palette, rules: StyleRules) {
  return new Set((rules.outlineColors ?? []).map((n) => pal.colors.find((c) => c.name === n)?.char).filter(Boolean) as string[]);
}

/**
 * Shade a frame: pixels near the edge facing the light go one tone lighter,
 * pixels near the edge facing away go 1-2 tones darker, and the lowest rows
 * of each shape get ambient occlusion. Only pixels whose colour belongs to a
 * ramp change, and they stay within their own material's ramp.
 */
export function shadeFrame(rows: string[], pal: Palette, rules: StyleRules, opts: { light?: LightDir; depth?: number; highlight?: boolean; ao?: boolean } = {}): { rows: string[]; changed: number } {
  const ramps = rampMap(pal, rules);
  const ol = outlineChars(pal, rules);
  const [lx, ly] = DIRS[opts.light ?? 'top-left'];
  const depth = opts.depth ?? 2;
  const h = rows.length, w = rows[0]?.length ?? 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? T : rows[y][x]);
  const isEdge = (ch: string) => ch === T || ol.has(ch);
  const distTo = (x: number, y: number, dx: number, dy: number, max: number) => {
    for (let k = 1; k <= max; k++) if (isEdge(at(x + dx * k, y + dy * k))) return k;
    return max + 1;
  };
  const out = rows.map((r) => [...r]);
  let changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x];
    const r = ramps.get(ch);
    if (!r) continue;
    let delta = 0;
    const toLight = distTo(x, y, lx, ly, 2);
    const away = distTo(x, y, -lx, -ly, depth);
    if (opts.highlight === true && toLight === 1) delta += 1;
    if (away <= depth) delta -= away === 1 && depth >= 2 ? 2 : 1;
    if (opts.ao !== false && isEdge(at(x, y + 1)) && y > h * 0.5) delta -= 1;
    if (delta === 0) continue;
    const ni = Math.max(0, Math.min(r.size - 1, r.index + delta));
    if (ni !== r.index) { out[y][x] = r.chars[ni]; changed++; }
  }
  return { rows: out.map((r) => r.join('')), changed };
}

/**
 * Selective outline: outline pixels on the lit side are replaced by the
 * darkest tone of the material they touch (or the second darkest with
 * soften), so only the shadow side keeps the hard dark outline.
 */
export function seloutFrame(rows: string[], pal: Palette, rules: StyleRules, opts: { light?: LightDir; soften?: boolean } = {}): { rows: string[]; changed: number } {
  const ramps = rampMap(pal, rules);
  const ol = outlineChars(pal, rules);
  if (!ol.size) throw new Error('style rules have no outlineColors; set them with set_palette rules');
  const [lx, ly] = DIRS[opts.light ?? 'top-left'];
  const h = rows.length, w = rows[0]?.length ?? 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? T : rows[y][x]);
  const out = rows.map((r) => [...r]);
  let changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!ol.has(rows[y][x])) continue;
    // Lit side: the outside (transparent) is toward the light, the inside away from it.
    const outsideTowardLight = at(x + lx, y + ly) === T || (lx !== 0 && at(x + lx, y) === T) || (ly !== 0 && at(x, y + ly) === T);
    const bottomEdge = at(x, y + 1) === T;
    if (!outsideTowardLight || bottomEdge) continue;
    const inside = [at(x - lx, y - ly), at(x - lx, y), at(x, y - ly), at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].find((c) => ramps.has(c));
    if (!inside) continue;
    const r = ramps.get(inside)!;
    out[y][x] = r.chars[Math.min(r.size - 1, opts.soften ? 1 : 0)];
    changed++;
  }
  return { rows: out.map((r) => r.join('')), changed };
}

/**
 * Drop shadow inside the sprite's own canvas, on transparent pixels only:
 *   cast:    the silhouette offset away from the light (default 2,1)
 *   ground:  a flat oval under the lowest opaque row
 */
export function dropShadowFrame(rows: string[], shadowChar: string, opts: { style?: 'cast' | 'ground'; dx?: number; dy?: number } = {}): { rows: string[]; changed: number } {
  const h = rows.length, w = rows[0]?.length ?? 0;
  const out = rows.map((r) => [...r]);
  let changed = 0;
  const put = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < w && y < h && out[y][x] === T) { out[y][x] = shadowChar; changed++; } };
  if ((opts.style ?? 'ground') === 'cast') {
    const dx = opts.dx ?? 2, dy = opts.dy ?? 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rows[y][x] !== T) put(x + dx, y + dy);
  } else {
    let bottom = -1, minX = w, maxX = -1;
    for (let y = h - 1; y >= 0 && bottom < 0; y--) for (let x = 0; x < w; x++) if (rows[y][x] !== T) bottom = y;
    if (bottom < 0) return { rows, changed: 0 };
    for (let y = Math.max(0, bottom - 2); y <= bottom; y++) for (let x = 0; x < w; x++) if (rows[y][x] !== T) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    const cx = (minX + maxX) / 2, rx = (maxX - minX) / 2 + 2, ry = 1.6;
    for (let y = bottom - 1; y <= bottom + 2; y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (((x - cx) / rx) ** 2 + ((y - (bottom + 0.5)) / ry) ** 2 <= 1) put(x, y);
    }
  }
  return { rows: out.map((r) => r.join('')), changed };
}

export function applyToFrames(s: Sprite, frame: number | undefined, fn: (rows: string[]) => { rows: string[]; changed: number }) {
  let changed = 0;
  const idx = frame === undefined ? s.frames.map((_, i) => i) : [frame];
  for (const i of idx) {
    if (!s.frames[i]) throw new Error(`no frame ${i}`);
    const r = fn(s.frames[i]);
    s.frames[i] = r.rows;
    changed += r.changed;
  }
  return changed;
}
