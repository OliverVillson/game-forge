/** Sprite operations: frame derivation, recolour, compose, autotile, lint, contact sheet. */
import { existsSync } from 'node:fs';
import { blank, blit, checker, drawText, fillRect, fitInside, get, hexToRgba, readImage, scaleNearest, textWidth, type Img } from './image';
import type { Anim, Palette, Sprite, Store } from './store';

const T = '.';

export function shiftFrame(rows: string[], dx: number, dy: number, fromRow = 0, toRow = rows.length, fromCol = 0, toCol = rows[0]?.length ?? 0): string[] {
  const h = rows.length, w = rows[0]?.length ?? 0;
  const out = rows.map((r) => [...r]);
  for (let y = fromRow; y < toRow; y++) for (let x = fromCol; x < toCol; x++) out[y][x] = T;
  for (let y = fromRow; y < toRow; y++) for (let x = fromCol; x < toCol; x++) {
    const ny = y + dy, nx = x + dx;
    if (ny < 0 || nx < 0 || ny >= h || nx >= w) continue;
    const ch = rows[y][x];
    if (ch !== T) out[ny][nx] = ch;
  }
  return out.map((r) => r.join(''));
}

export function mirrorFrame(rows: string[]): string[] {
  return rows.map((r) => [...r].reverse().join(''));
}

/**
 * Make starting animation frames from a base frame. The agent should then
 * touch them up with edit_sprite.
 *   bob:  2 frames, whole sprite moves down 1px on frame 2 (idle breathing)
 *   walk: 4 frames: base, left leg forward, base, right leg forward (legs = bottom 30%)
 *   blink: 2 frames: base, then a copy (edit the eyes yourself)
 *   mirror: 1 extra frame, flipped horizontally (face the other way)
 */
export function deriveFrames(s: Sprite, kind: 'bob' | 'walk' | 'blink' | 'mirror', baseFrame = 0, animName?: string, fps?: number): Sprite {
  const base = s.frames[baseFrame];
  if (!base) throw new Error(`sprite "${s.name}" has no frame ${baseFrame}`);
  const legTop = Math.floor(s.h * 0.7);
  const mid = Math.floor(s.w / 2);
  let add: string[][] = [];
  let anim: Anim;
  if (kind === 'bob') {
    add = [shiftFrame(base, 0, 1, 0, legTop)];
    anim = { frames: [], fps: fps ?? 3, loop: true };
  } else if (kind === 'walk') {
    const body = (rows: string[]) => shiftFrame(rows, 0, -1, 0, legTop); // body lifts 1px mid-stride
    const leftFwd = shiftFrame(shiftFrame(body(base), -1, 0, legTop, s.h, 0, mid), 1, 0, legTop, s.h, mid, s.w);
    const rightFwd = shiftFrame(shiftFrame(body(base), 1, 0, legTop, s.h, 0, mid), -1, 0, legTop, s.h, mid, s.w);
    add = [leftFwd, base.slice(), rightFwd];
    anim = { frames: [], fps: fps ?? 8, loop: true };
  } else if (kind === 'blink') {
    add = [base.slice()];
    anim = { frames: [], fps: fps ?? 4, loop: true };
  } else {
    add = [mirrorFrame(base)];
    anim = { frames: [], fps: fps ?? 1, loop: false };
  }
  const start = s.frames.length;
  const frames = [...s.frames, ...add];
  anim.frames = kind === 'mirror' ? [start] : [baseFrame, ...add.map((_, i) => start + i)];
  if (kind === 'walk') anim.frames = [baseFrame, start, start + 1, start + 2];
  const name = animName ?? ({ bob: 'idle', walk: 'walk', blink: 'blink', mirror: 'mirrored' } as const)[kind];
  return { ...s, frames, anims: { ...(s.anims ?? {}), [name]: anim } };
}

export function recolor(s: Sprite, pal: Palette, map: Record<string, string>, newName: string): Sprite {
  const byName = new Map(pal.colors.map((c) => [c.name, c.char]));
  const cmap = new Map<string, string>();
  for (const [from, to] of Object.entries(map)) {
    const f = byName.get(from), t = byName.get(to);
    if (!f) throw new Error(`palette has no colour "${from}"`);
    if (!t) throw new Error(`palette has no colour "${to}"`);
    cmap.set(f, t);
  }
  return { ...s, name: newName, frames: s.frames.map((f) => f.map((r) => [...r].map((ch) => cmap.get(ch) ?? ch).join(''))) };
}

export interface Layer { sprite: Sprite; frame?: number; dx?: number; dy?: number }

/** Stack layers (first = bottom). If any layer has several frames, the result gets that many frames. */
export function compose(name: string, layers: Layer[], w?: number, h?: number): Sprite {
  if (!layers.length) throw new Error('compose needs at least one layer');
  const W = w ?? Math.max(...layers.map((l) => l.sprite.w + (l.dx ?? 0)));
  const H = h ?? Math.max(...layers.map((l) => l.sprite.h + (l.dy ?? 0)));
  const nFrames = Math.max(...layers.map((l) => (l.frame === undefined ? l.sprite.frames.length : 1)));
  const frames: string[][] = [];
  for (let f = 0; f < nFrames; f++) {
    const grid = Array.from({ length: H }, () => Array(W).fill(T));
    for (const l of layers) {
      const src = l.sprite.frames[l.frame ?? Math.min(f, l.sprite.frames.length - 1)];
      for (let y = 0; y < l.sprite.h; y++) for (let x = 0; x < l.sprite.w; x++) {
        const ch = src[y][x];
        const tx = x + (l.dx ?? 0), ty = y + (l.dy ?? 0);
        if (ch !== T && tx >= 0 && ty >= 0 && tx < W && ty < H) grid[ty][tx] = ch;
      }
    }
    frames.push(grid.map((r) => r.join('')));
  }
  const anims = layers.find((l) => l.frame === undefined && l.sprite.frames.length === nFrames)?.sprite.anims;
  return { name, w: W, h: H, frames, anims: nFrames > 1 ? anims : undefined };
}

/**
 * 16-frame autotile set from a fill tile. Frame index = bitmask of which
 * neighbours are the SAME terrain: up=1, right=2, down=4, left=8.
 * Sides without a same-terrain neighbour get an edge line (edge colour),
 * plus an optional highlight on the top edge.
 */
export function autotile(name: string, fill: Sprite, pal: Palette, edgeColor: string, opts: { width?: number; highlight?: string; frame?: number } = {}): Sprite {
  const ch = (n: string) => {
    const c = pal.colors.find((x) => x.name === n);
    if (!c) throw new Error(`palette has no colour "${n}"`);
    return c.char;
  };
  const e = ch(edgeColor);
  const hl = opts.highlight ? ch(opts.highlight) : null;
  const wdt = opts.width ?? 1;
  const base = fill.frames[opts.frame ?? 0];
  const frames: string[][] = [];
  for (let mask = 0; mask < 16; mask++) {
    const g = base.map((r) => [...r]);
    const up = mask & 1, right = mask & 2, down = mask & 4, left = mask & 8;
    for (let y = 0; y < fill.h; y++) for (let x = 0; x < fill.w; x++) {
      const edge = (!up && y < wdt) || (!down && y >= fill.h - wdt) || (!left && x < wdt) || (!right && x >= fill.w - wdt);
      if (edge && g[y][x] !== T) g[y][x] = e;
      else if (hl && !up && y === wdt && g[y][x] !== T) g[y][x] = hl;
    }
    frames.push(g.map((r) => r.join('')));
  }
  return { name, w: fill.w, h: fill.h, frames, tags: ['autotile'] };
}

export interface LintIssue { sprite: string; level: 'error' | 'warning'; message: string }

export function lint(store: Store, names: string[]): LintIssue[] {
  const pal = store.palette();
  const rules = store.rules();
  const list = new Map(store.assetList().map((a) => [a.key, a]));
  const charToName = new Map(pal.colors.map((c) => [c.char, c.name]));
  const outlineChars = new Set((rules.outlineColors ?? []).map((n) => pal.colors.find((c) => c.name === n)?.char).filter(Boolean) as string[]);
  const issues: LintIssue[] = [];
  for (const n of names) {
    const s = store.getSprite(n);
    const a = list.get(n);
    if (a && (a.w !== s.w || a.h !== s.h)) issues.push({ sprite: n, level: 'error', message: `size ${s.w}x${s.h} but asset-list says ${a.w}x${a.h}` });
    if (a?.frames && s.frames.length < a.frames) issues.push({ sprite: n, level: 'warning', message: `${s.frames.length} frames but asset-list wants ${a.frames}` });
    s.frames.forEach((f, fi) => {
      const probs = store.validateFrame(f, s.w, s.h, pal);
      for (const p of probs) issues.push({ sprite: n, level: 'error', message: `frame ${fi}: ${p}` });
      const used = new Set([...f.join('')].filter((c) => c !== T));
      if (rules.maxColorsPerSprite && used.size > rules.maxColorsPerSprite) {
        issues.push({ sprite: n, level: 'warning', message: `frame ${fi} uses ${used.size} colours (max ${rules.maxColorsPerSprite}): ${[...used].map((c) => charToName.get(c)).join(', ')}` });
      }
      if (rules.forbidPureBlack) {
        const black = pal.colors.find((c) => c.hex === '#000000');
        if (black && used.has(black.char)) issues.push({ sprite: n, level: 'warning', message: `frame ${fi} uses pure black` });
      }
      if (outlineChars.size && !s.tags?.includes('autotile') && !n.startsWith('tile')) {
        let border = 0, outlined = 0;
        for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
          const ch = f[y][x];
          if (ch === T) continue;
          const nb = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
          if (nb.some(([nx, ny]) => nx < 0 || ny < 0 || nx >= s.w || ny >= s.h || f[ny][nx] === T)) {
            border++;
            if (outlineChars.has(ch)) outlined++;
          }
        }
        if (border > 0 && outlined / border < 0.6) {
          issues.push({ sprite: n, level: 'warning', message: `frame ${fi}: only ${Math.round((outlined / border) * 100)}% of the silhouette edge uses outline colours (${rules.outlineColors!.join(', ')})` });
        }
      }
      const opaque = [...f.join('')].filter((c) => c !== T).length;
      if (opaque === 0) issues.push({ sprite: n, level: 'error', message: `frame ${fi} is empty` });
    });
  }
  return issues;
}

/** All chosen sprites at scale with labels, beside the reference pictures. */
export function contactSheet(store: Store, names: string[], refs: string[], scale = 3, maxWidth = 1400): Img {
  const pad = 8;
  const items = names.map((n) => {
    const s = store.getSprite(n);
    const img = scaleNearest(store.render(s), scale);
    return { n, img };
  });
  const refImgs = refs.filter((r) => existsSync(r)).map((r) => fitInside(readImage(r), 420, 300));
  const refW = refImgs.length ? Math.max(...refImgs.map((r) => r.w)) + pad * 2 : 0;
  // Flow layout for sprites.
  const areaW = Math.max(300, maxWidth - refW);
  let x = pad, y = pad, rowH = 0;
  const placed: { n: string; img: Img; x: number; y: number }[] = [];
  for (const it of items) {
    const cellW = Math.max(it.img.w, textWidth(it.n)) + pad;
    const cellH = it.img.h + 14;
    if (x + cellW > areaW && x > pad) { x = pad; y += rowH + pad; rowH = 0; }
    placed.push({ ...it, x, y });
    x += cellW;
    rowH = Math.max(rowH, cellH);
  }
  const spritesH = y + rowH + pad;
  const refsH = refImgs.reduce((a, r) => a + r.h + pad, pad);
  const out = blank(refW + areaW, Math.max(spritesH, refsH, 40), [40, 38, 48, 255]);
  let ry = pad;
  for (const r of refImgs) { blit(out, r, pad, ry); ry += r.h + pad; }
  if (refW) fillRect(out, refW - 2, 0, 1, out.h, [90, 90, 100, 255]);
  for (const p of placed) {
    const bg = checker(p.img.w, p.img.h, scale * 2);
    blit(out, bg, refW + p.x, p.y);
    blit(out, p.img, refW + p.x, p.y);
    drawText(out, refW + p.x, p.y + p.img.h + 3, p.n, [220, 220, 220, 255]);
  }
  return out;
}

/** Preview: sprite frames scaled up on a checkerboard, frame numbers under each. */
export function preview(store: Store, s: Sprite): Img {
  const strip = store.render(s);
  const k = Math.max(2, Math.min(16, Math.floor(320 / Math.max(s.w, s.h))));
  const big = scaleNearest(strip, k);
  const out = blank(big.w + (s.frames.length - 1) * 4, big.h + 14, [40, 38, 48, 255]);
  s.frames.forEach((_, i) => {
    const fx = i * (s.w * k + 4);
    blit(out, checker(s.w * k, s.h * k, k), fx, 0);
    const frame = blank(s.w, s.h);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const c = get(strip, i * s.w + x, y);
      if (c[3]) frame.data.set(c, (y * s.w + x) * 4);
    }
    blit(out, frame, fx, 0, k);
    drawText(out, fx + 2, big.h + 3, String(i), [200, 200, 200, 255]);
  });
  return out;
}

export function paletteSwatch(colors: { hex: string; name?: string }[]): Img {
  const cell = 24;
  const cols = Math.min(8, colors.length || 1);
  const rows = Math.ceil(colors.length / cols);
  const out = blank(cols * (cell + 70), rows * (cell + 4) + 4, [40, 38, 48, 255]);
  colors.forEach((c, i) => {
    const x = (i % cols) * (cell + 70) + 4, y = Math.floor(i / cols) * (cell + 4) + 4;
    fillRect(out, x, y, cell, cell, hexToRgba(c.hex));
    drawText(out, x + cell + 3, y + 2, c.hex, [220, 220, 220, 255]);
    if (c.name) drawText(out, x + cell + 3, y + 13, c.name.slice(0, 10), [160, 160, 170, 255]);
  });
  return out;
}
