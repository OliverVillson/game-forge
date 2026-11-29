/**
 * Compact character base: a well-proportioned 16x24 body (big head, short
 * limbs, cozy farming-sim proportions) in front, back and side views with
 * 4-frame walk cycles, coloured from the game's palette ramps. Sprite artists
 * start every character from this and then customise hair, clothes, face and
 * accessories by hand, so all characters share one consistent, polished body.
 *
 * Template letters: o outline, H/h/j hair mid/dark/light, S/s/L skin
 * mid/dark/light, E eye, M mouth, R blush, C/c/k top mid/dark/light,
 * P/p bottom mid/dark, B/b shoes mid/dark, . transparent.
 */
import { luminance, hexToRgba } from './image';
import type { Palette, Sprite, StyleRules } from './store';

export const CHAR_W = 16;
export const CHAR_H = 24;

const FRONT = [
  '................',
  '.....oooooo.....',
  '...ooHHjHHHoo...',
  '..oHHjjHHHHHho..',
  '.oHHHHHHHHHHhho.',
  '.oHHHHHHHHHhhho.',
  '.oHHSHHHHSHhhho.',
  '.ohSLSSSSSSShho.',
  '.ohSSSSSSSSSsho.',
  '.ohSSESSSSESsho.',
  '.ohSSESSSSEssho.',
  '..oSRSSMMSSRso..',
  '...ooSSSSssoo...',
  '..occCkCCCCcco..',
  '.oCCcCkCCCCcCco.',
  '.oCCcCCCCCCcCco.',
  '.oSSoCCCCCCcoso.',
  '..ooPPPPPPPpoo..',
  '...oPPPPPPPpo...',
  '...oPPPPoPPpo...',
  '...oPPPo.oPpo...',
  '...oBBBo.oBbo...',
  '..oBBBBo.oBbbo..',
  '...oooo...ooo...',
];

const BACK = [
  ...FRONT.slice(0, 6),
  '.oHHHHHHHHHhhho.',
  '.ohHjHHHHHHhhho.',
  '.ohHHHHHHHHhhho.',
  '.ohHHHHHHHHhhho.',
  '.ohhHHHHHHhhhho.',
  '..ohhHHHHhhhho..',
  '...ooSSSSssoo...',
  ...FRONT.slice(13),
];

/** Facing right; flip the sprite in code for left. */
const SIDE = [
  '................',
  '.....oooooo.....',
  '...ooHHjHHHo....',
  '..oHHjjHHHHHo...',
  '..oHHHHHHHHHHo..',
  '.ohHHHHHHHHHHo..',
  '.ohhHHHHHSSHHo..',
  '.ohhHHHSSLSSSo..',
  '.ohhhHSSSSSSSo..',
  '.ohhhHSSSSSESo..',
  '..ohhHSSSSSESo..',
  '..ohhSSSSSRSSo..',
  '...ooosSSSSoo...',
  '....ocCCkCCo....',
  '....ocCCkCCo....',
  '....ocCCkCCo....',
  '....ocSSSCCo....',
  '....oPPPPPpo....',
  '....oPPPPppo....',
  '....oPPPPppo....',
  '....oPPPppo.....',
  '....oBBBbbo.....',
  '....oBBBBbbo....',
  '.....ooooooo....',
];
const SIDE_STRIDE = [
  ...SIDE.slice(0, 20),
  '...oPPooPPpo....',
  '..oBBo..oBbo....',
  '.oBBBo..oBbbo...',
  '..ooo....ooo....',
];

/** Body down 1px with one leg lifted (screen-left or screen-right half). */
function bob(f: string[], lift: 'L' | 'R'): string[] {
  const out = ['.'.repeat(CHAR_W), ...f.slice(0, 17)];
  for (let y = 18; y < CHAR_H; y++) {
    const row = [...f[y]];
    const src = y + 1 < CHAR_H ? f[y + 1] : '.'.repeat(CHAR_W);
    if (lift === 'L') for (let x = 0; x < 8; x++) row[x] = src[x];
    else for (let x = 8; x < CHAR_W; x++) row[x] = src[x];
    out.push(row.join(''));
  }
  return out;
}
function strideBob(f: string[]): string[] {
  return ['.'.repeat(CHAR_W), ...f.slice(0, 17), ...f.slice(18)];
}

function setAt(rows: string[], y: number, x: number, ch: string) {
  const r = [...rows[y]];
  r[x] = ch;
  rows[y] = r.join('');
}

/** Hair style overlays on a view (mutates a copy). */
function applyHair(rows: string[], style: string, view: 'front' | 'back' | 'side'): string[] {
  const f = [...rows];
  if (style === 'bun') {
    // A bun on top of the head.
    f[0] = view === 'side' ? '....oooo........' : '......oooo......';
    const r1 = [...f[1]];
    const xs = view === 'side' ? [4, 5, 6, 7] : [6, 7, 8, 9];
    r1[xs[0]] = 'o'; r1[xs[1]] = 'j'; r1[xs[2]] = 'H'; r1[xs[3]] = 'o';
    f[1] = r1.join('');
  }
  if (style === 'long') {
    if (view === 'side') {
      for (let y = 11; y <= 14; y++) { setAt(f, y, 1, 'o'); setAt(f, y, 2, 'h'); setAt(f, y, 3, y === 14 ? 'o' : 'H'); }
      setAt(f, 15, 2, 'o'); setAt(f, 15, 3, 'o');
    } else {
      for (let y = 11; y <= 13; y++) {
        setAt(f, y, 1, 'o'); setAt(f, y, 2, view === 'back' ? 'H' : 'h');
        setAt(f, y, 13, view === 'back' ? 'h' : 'h'); setAt(f, y, 14, 'o');
      }
      if (view === 'back') for (let y = 11; y <= 13; y++) for (let x = 3; x <= 12; x++) setAt(f, y, x, x > 9 ? 'h' : 'H');
      setAt(f, 14, 1, 'o'); setAt(f, 14, 14, 'o');
    }
  }
  if (style === 'cap') {
    // A cap in the top colour: brim over the eyes.
    const cap = view === 'side'
      ? ['.....oooooo.....', '...ookkCCCCo....', '..oCkkCCCCCCo...', '..oCCCCCCCCCooo.', '.ocCCCCCCCCCCcco']
      : ['.....oooooo.....', '...ookkCCCCoo...', '..oCkkCCCCCCco..', '.oCCCCCCCCCCcco.', '.occcccccccccco.'];
    for (let i = 0; i < 5; i++) f[1 + i] = cap[i];
  }
  return f;
}

export interface CharacterSpec {
  name: string;
  skin: string | string[];
  hair: string | string[];
  top: string | string[];
  bottom: string | string[];
  shoes?: string | string[];
  eyes?: string;
  blush?: string;
  outline?: string;
  hair_style?: 'short' | 'long' | 'bun' | 'cap';
  views?: ('down' | 'up' | 'side')[];
  fps?: number;
}

/** Resolve a material to [dark, mid, light] palette chars. */
function material(pal: Palette, rules: StyleRules, m: string | string[], what: string): [string, string, string] {
  const byName = new Map(pal.colors.map((c) => [c.name, c]));
  if (Array.isArray(m)) {
    const cs = m.map((n) => byName.get(n));
    const missing = m.filter((n, i) => !cs[i]);
    if (missing.length) throw new Error(`${what}: unknown palette colours ${missing.join(', ')}`);
    const chars = cs.map((c) => c!.char);
    if (chars.length === 1) return [chars[0], chars[0], chars[0]];
    if (chars.length === 2) return [chars[0], chars[1], chars[1]];
    return [chars[0], chars[1], chars[2]];
  }
  const outline = new Set(rules.outlineColors ?? []);
  const ramp = pal.colors
    .filter((c) => (c.name === m || c.name.startsWith(m + '_')) && !outline.has(c.name))
    .sort((a, b) => luminance(hexToRgba(a.hex)) - luminance(hexToRgba(b.hex)));
  if (!ramp.length) throw new Error(`${what}: no palette colours named "${m}" or "${m}_*". Give a ramp prefix (e.g. "skin" for skin_0..skin_4) or an array [dark, mid, light] of palette names.`);
  const n = ramp.length;
  const mid = Math.floor(n / 2);
  return [ramp[Math.max(0, mid - 1)].char, ramp[mid].char, ramp[Math.min(n - 1, mid + 1)].char];
}

function nameChar(pal: Palette, name: string | undefined, fallback: string): string {
  if (!name) return fallback;
  const c = pal.colors.find((x) => x.name === name);
  if (!c) throw new Error(`unknown palette colour "${name}"`);
  return c.char;
}

export function characterBase(pal: Palette, rules: StyleRules, spec: CharacterSpec): Sprite {
  const skin = material(pal, rules, spec.skin, 'skin');
  const hair = material(pal, rules, spec.hair, 'hair');
  const top = material(pal, rules, spec.top, 'top');
  const bottom = material(pal, rules, spec.bottom, 'bottom');
  const shoes = spec.shoes ? material(pal, rules, spec.shoes, 'shoes') : [bottom[0], bottom[0], bottom[0]];
  const outlineName = spec.outline ?? rules.outlineColors?.[0];
  const darkest = [...pal.colors].sort((a, b) => luminance(hexToRgba(a.hex)) - luminance(hexToRgba(b.hex)))[0];
  const o = nameChar(pal, outlineName, darkest.char);
  const map: Record<string, string> = {
    o, '.': pal.transparent,
    H: hair[1], h: hair[0], j: hair[2],
    S: skin[1], s: skin[0], L: skin[2],
    E: nameChar(pal, spec.eyes, o), M: skin[0], R: nameChar(pal, spec.blush, skin[0]),
    C: top[1], c: top[0], k: top[2],
    P: bottom[1], p: bottom[0],
    B: shoes[1], b: shoes[0],
  };
  const paint = (rows: string[]) => rows.map((r) => [...r].map((ch) => map[ch] ?? ch).join(''));
  const style = spec.hair_style ?? 'short';
  const views = spec.views ?? ['down', 'up', 'side'];
  const frames: string[][] = [];
  const anims: Sprite['anims'] = {};
  const fps = spec.fps ?? 8;
  for (const v of views) {
    const start = frames.length;
    if (v === 'side') {
      const base = applyHair(SIDE, style, 'side');
      const stride = applyHair(SIDE_STRIDE, style, 'side');
      frames.push(base, strideBob(stride), base, strideBob(stride));
    } else {
      const base = applyHair(v === 'down' ? FRONT : BACK, style, v === 'down' ? 'front' : 'back');
      frames.push(base, bob(base, 'L'), base, bob(base, 'R'));
    }
    anims[`walk_${v}`] = { frames: [start, start + 1, start + 2, start + 3], fps, loop: true };
    anims[`idle_${v}`] = { frames: [start], fps: 1, loop: true };
  }
  return { name: spec.name, w: CHAR_W, h: CHAR_H, frames: frames.map(paint), anims };
}
