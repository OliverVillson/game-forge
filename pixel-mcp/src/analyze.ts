/**
 * Reference picture analysis (no AI): true pixel scale, palette, tile size and
 * outline/contrast hints. Works on pixel art screenshots and on JPEGs (with tolerance).
 */
import { get, luminance, rgbaToHex, type Img, blank, set } from './image';

const dist2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Detect how many screen pixels make one art pixel (1..12). */
export function detectPixelScale(img: Img): { scale: number; offsetX: number; offsetY: number; scores: Record<number, number> } {
  const scores: Record<number, number> = {};
  let best = { scale: 1, offsetX: 0, offsetY: 0 };
  const tol = 18 * 18 * 3;
  for (let k = 2; k <= 12; k++) {
    let bestK = 0, bestOff = [0, 0];
    for (const off of [[0, 0], [Math.floor(k / 2), Math.floor(k / 2)], [1, 1], [k - 1, k - 1]]) {
      let uniform = 0, total = 0;
      const stepX = Math.max(1, Math.floor((img.w / k) / 120));
      const stepY = Math.max(1, Math.floor((img.h / k) / 120));
      for (let by = off[1]; by + k <= img.h; by += k * stepY) {
        for (let bx = off[0]; bx + k <= img.w; bx += k * stepX) {
          const c0 = get(img, bx, by);
          let ok = true;
          for (let y = 0; y < k && ok; y++) for (let x = 0; x < k; x++) {
            if (dist2(get(img, bx + x, by + y), c0) > tol) { ok = false; break; }
          }
          // Only count blocks that differ from their right neighbour block, else flat areas inflate the score.
          if (bx + 2 * k <= img.w && dist2(get(img, bx + k, by), c0) <= tol && ok) continue;
          total++;
          if (ok) uniform++;
        }
      }
      const s = total ? uniform / total : 0;
      if (s > bestK) { bestK = s; bestOff = off; }
    }
    scores[k] = Math.round(bestK * 100) / 100;
    if (bestK >= 0.85) best = { scale: k, offsetX: bestOff[0], offsetY: bestOff[1] };
  }
  return { ...best, scores };
}

/** Sample the centre of each art pixel to get the native-resolution image. */
export function downscale(img: Img, k: number, ox = 0, oy = 0): Img {
  if (k <= 1) return img;
  const w = Math.floor((img.w - ox) / k), h = Math.floor((img.h - oy) / k);
  const out = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(out, x, y, get(img, ox + x * k + Math.floor(k / 2), oy + y * k + Math.floor(k / 2)));
  return out;
}

export interface PaletteEntry { hex: string; count: number; share: number; lum: number }

/** Median-cut quantization to at most maxColors, then merge near duplicates. */
export function extractPalette(img: Img, maxColors = 24): PaletteEntry[] {
  const counts = new Map<number, number>();
  for (let i = 0; i < img.w * img.h; i++) {
    if (img.data[i * 4 + 3] < 128) continue;
    const key = (img.data[i * 4] << 16) | (img.data[i * 4 + 1] << 8) | img.data[i * 4 + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0) || 1;
  let colors: { c: number[]; n: number }[];
  if (counts.size <= maxColors) {
    colors = [...counts].map(([k, n]) => ({ c: [(k >> 16) & 255, (k >> 8) & 255, k & 255], n }));
  } else {
    type Box = { c: number[]; n: number }[];
    let boxes: Box[] = [[...counts].map(([k, n]) => ({ c: [(k >> 16) & 255, (k >> 8) & 255, k & 255], n }))];
    while (boxes.length < maxColors) {
      // Split the box with the largest (range * population).
      let bi = -1, bestScore = -1, bestCh = 0;
      boxes.forEach((b, i) => {
        if (b.length < 2) return;
        const pop = b.reduce((a, x) => a + x.n, 0);
        for (let ch = 0; ch < 3; ch++) {
          let lo = 255, hi = 0;
          for (const x of b) { lo = Math.min(lo, x.c[ch]); hi = Math.max(hi, x.c[ch]); }
          const s = (hi - lo) * Math.sqrt(pop);
          if (s > bestScore) { bestScore = s; bi = i; bestCh = ch; }
        }
      });
      if (bi < 0) break;
      const b = boxes[bi].sort((p, q) => p.c[bestCh] - q.c[bestCh]);
      const half = b.reduce((a, x) => a + x.n, 0) / 2;
      let acc = 0, cut = 1;
      for (let i = 0; i < b.length; i++) { acc += b[i].n; if (acc >= half) { cut = Math.max(1, Math.min(b.length - 1, i + 1)); break; } }
      boxes.splice(bi, 1, b.slice(0, cut), b.slice(cut));
    }
    // Representative = most common real colour in the box (keeps pixel art colours exact).
    colors = boxes.map((b) => {
      const top = b.reduce((m, x) => (x.n > m.n ? x : m), b[0]);
      return { c: top.c, n: b.reduce((a, x) => a + x.n, 0) };
    });
  }
  // Merge near-identical colours (JPEG noise).
  colors.sort((a, b) => b.n - a.n);
  const merged: { c: number[]; n: number }[] = [];
  for (const col of colors) {
    const near = merged.find((m) => dist2(m.c, col.c) < 14 * 14 * 3);
    if (near) near.n += col.n; else merged.push({ ...col });
  }
  return merged
    .filter((m) => m.n / total >= 0.002)
    .map((m) => ({ hex: rgbaToHex(m.c), count: m.n, share: Math.round((m.n / total) * 1000) / 1000, lum: Math.round(luminance(m.c) * 1000) / 1000 }));
}

/** Score candidate tile sizes by how often the image repeats at that offset. */
export function guessTileSize(art: Img): { guess: number | null; scores: Record<number, number> } {
  const scores: Record<number, number> = {};
  const tol = 10 * 10 * 3;
  const same = (dx: number, dy: number) => {
    let s = 0, n = 0;
    for (let y = 0; y + dy < art.h; y += 1) for (let x = 0; x + dx < art.w; x += 1) {
      n++;
      if (dist2(get(art, x, y), get(art, x + dx, y + dy)) <= tol) s++;
    }
    return n ? s / n : 0;
  };
  // Mismatch at "random" offsets vs at the candidate period: a real tile grid removes most mismatch.
  const baseMis = 1 - (same(5, 0) + same(0, 5) + same(7, 0) + same(0, 7) + same(11, 0) + same(0, 11)) / 6;
  let best = 0;
  for (const t of [8, 12, 16, 24, 32, 48]) {
    if (t * 2 > art.w || t * 2 > art.h) continue;
    const mis = 1 - (same(t, 0) + same(0, t)) / 2;
    const s = baseMis > 0 ? (baseMis - mis) / baseMis : 0;
    scores[t] = Math.round(s * 100) / 100;
    best = Math.max(best, s);
  }
  // Smallest period that is nearly as good as the best (32 repeats whenever 16 does).
  let guess: number | null = null;
  for (const [t, s] of Object.entries(scores)) {
    if (s >= best * 0.85 && s >= 0.15) { guess = Number(t); break; }
  }
  return { guess, scores };
}

/** How often edges between areas are drawn with the darkest colours (outline style). */
export function outlineStats(art: Img, palette: PaletteEntry[]) {
  const darkCut = palette.length ? [...palette].sort((a, b) => a.lum - b.lum)[Math.max(0, Math.floor(palette.length * 0.2))].lum : 0.05;
  let edgeDark = 0, edges = 0;
  for (let y = 1; y < art.h - 1; y++) for (let x = 1; x < art.w - 1; x++) {
    const c = get(art, x, y);
    const l = get(art, x - 1, y), r = get(art, x + 1, y);
    if (dist2(l, r) > 60 * 60) {
      edges++;
      if (luminance(c) <= darkCut + 0.01) edgeDark++;
    }
  }
  const darkOutlineRate = edges ? edgeDark / edges : 0;
  return { darkOutlineRate: Math.round(darkOutlineRate * 100) / 100, likelyDarkOutlines: darkOutlineRate > 0.3 };
}

export function analyze(img: Img, maxColors = 24) {
  const ps = detectPixelScale(img);
  const art = downscale(img, ps.scale, ps.offsetX, ps.offsetY);
  const palette = extractPalette(art, maxColors);
  const tile = guessTileSize(art);
  const outline = outlineStats(art, palette);
  const lums = palette.map((p) => p.lum);
  return {
    size: { w: img.w, h: img.h },
    pixelScale: ps.scale,
    pixelScaleScores: ps.scores,
    nativeSize: { w: art.w, h: art.h },
    paletteSize: palette.length,
    palette,
    tileSize: tile.guess,
    tileScores: tile.scores,
    outline,
    contrast: {
      darkest: palette.length ? palette.reduce((a, b) => (b.lum < a.lum ? b : a)).hex : null,
      lightest: palette.length ? palette.reduce((a, b) => (b.lum > a.lum ? b : a)).hex : null,
      range: lums.length ? Math.round((Math.max(...lums) - Math.min(...lums)) * 100) / 100 : 0,
      usesPureBlack: palette.some((p) => p.hex === '#000000'),
    },
    art,
  };
}
