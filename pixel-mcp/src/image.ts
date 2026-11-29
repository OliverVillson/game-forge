/** Minimal RGBA image helpers on top of pngjs (and jpeg-js for reading JPEGs). */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, extname } from 'node:path';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import { FONT_CHARS, FONT_GLYPHS, FONT_H, FONT_W } from './fontdata';

export interface Img { w: number; h: number; data: Uint8Array }
export type RGBA = [number, number, number, number];

export function blank(w: number, h: number, fill: RGBA = [0, 0, 0, 0]): Img {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(fill, i * 4);
  return { w, h, data };
}

export function readImage(path: string): Img {
  const buf = readFileSync(path);
  const ext = extname(path).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg' || (buf[0] === 0xff && buf[1] === 0xd8)) {
    const j = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 1024 });
    return { w: j.width, h: j.height, data: new Uint8Array(j.data) };
  }
  if (buf[0] !== 0x89 || buf[1] !== 0x50) throw new Error(`${path}: only PNG and JPEG images are supported (convert WebP/GIF first)`);
  const p = PNG.sync.read(buf);
  return { w: p.width, h: p.height, data: new Uint8Array(p.data) };
}

export function encodePng(img: Img): Buffer {
  const p = new PNG({ width: img.w, height: img.h });
  p.data = Buffer.from(img.data);
  return PNG.sync.write(p);
}

export function writeImage(path: string, img: Img) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePng(img));
}

export function get(img: Img, x: number, y: number): RGBA {
  const i = (y * img.w + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
}

export function set(img: Img, x: number, y: number, c: RGBA) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  img.data.set(c, (y * img.w + x) * 4);
}

/** Alpha-composite src onto dst at (dx, dy). */
export function blit(dst: Img, src: Img, dx: number, dy: number, scale = 1) {
  for (let y = 0; y < src.h * scale; y++) {
    for (let x = 0; x < src.w * scale; x++) {
      const c = get(src, Math.floor(x / scale), Math.floor(y / scale));
      if (c[3] === 0) continue;
      const tx = dx + x, ty = dy + y;
      if (tx < 0 || ty < 0 || tx >= dst.w || ty >= dst.h) continue;
      if (c[3] === 255) { set(dst, tx, ty, c); continue; }
      const d = get(dst, tx, ty);
      const a = c[3] / 255;
      set(dst, tx, ty, [Math.round(c[0] * a + d[0] * (1 - a)), Math.round(c[1] * a + d[1] * (1 - a)), Math.round(c[2] * a + d[2] * (1 - a)), Math.max(d[3], c[3])]);
    }
  }
}

export function scaleNearest(src: Img, k: number): Img {
  const out = blank(src.w * k, src.h * k);
  blit(out, src, 0, 0, k);
  return out;
}

/** Downscale by sampling (for big reference pictures in contact sheets). */
export function fitInside(src: Img, maxW: number, maxH: number): Img {
  const k = Math.min(1, maxW / src.w, maxH / src.h);
  if (k >= 1) return src;
  const w = Math.max(1, Math.floor(src.w * k)), h = Math.max(1, Math.floor(src.h * k));
  const out = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(out, x, y, get(src, Math.floor(x / k), Math.floor(y / k)));
  return out;
}

export function fillRect(img: Img, x0: number, y0: number, w: number, h: number, c: RGBA) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) set(img, x, y, c);
}

/** Grey checkerboard so transparency is visible in previews. */
export function checker(w: number, h: number, cell = 4): Img {
  const img = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const on = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0;
    set(img, x, y, on ? [72, 72, 80, 255] : [96, 96, 106, 255]);
  }
  return img;
}

/** Draw text with the built-in 5x7 pixel font. */
export function drawText(img: Img, x: number, y: number, str: string, c: RGBA = [240, 240, 240, 255], scale = 1) {
  let cx = x;
  for (const ch of str) {
    const gi = FONT_CHARS.indexOf(ch);
    const g = FONT_GLYPHS[gi >= 0 ? gi : FONT_CHARS.indexOf('?')];
    for (let gy = 0; gy < FONT_H; gy++) for (let gx = 0; gx < FONT_W; gx++) {
      if (g[gy * FONT_W + gx] === '#') fillRect(img, cx + gx * scale, y + gy * scale, scale, scale, c);
    }
    cx += (FONT_W + 1) * scale;
  }
}

export function textWidth(str: string, scale = 1) {
  return str.length * (FONT_W + 1) * scale;
}

export function hexToRgba(hex: string): RGBA {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

export function rgbaToHex(c: RGBA | number[]): string {
  return '#' + [c[0], c[1], c[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** Relative luminance 0..1. */
export function luminance(c: RGBA | number[]) {
  const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
