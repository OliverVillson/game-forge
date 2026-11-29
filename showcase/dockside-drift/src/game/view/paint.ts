/**
 * Palette and a tiny pixel painter used to draw every sprite in code at boot.
 * Nothing is loaded from files: all art is generated here into canvas textures.
 */
import Phaser from 'phaser';

/** The game palette (about two dozen colours, from the brief plus a few ramp steps). */
export const C = {
  ink: '#14121c', // outline / deepest shadow
  g0: '#2B2F36', g1: '#3C424B', g2: '#59616C', g3: '#8A939E', g4: '#C4CAD0',
  nav0: '#0E1224', nav1: '#1B2140', nav2: '#2a3260',
  hazard: '#F2C14E', hazardD: '#a8822e',
  rust: '#C8553D', rustD: '#8a3a2c',
  teal: '#2A9D8F', tealD: '#1d6b63',
  red: '#9B2D30', redD: '#5e1a1e',
  blue: '#3A6EA5', blueD: '#26486e',
  amber: '#FFB347', amberD: '#b86e2a',
  magenta: '#FF4FA3', cyan: '#4FF0FF',
  cream: '#F4E4C1', glint: '#FFF6E0',
  moss: '#6E8B3D', mossD: '#44562A',
  purple: '#5B3F7A', lav: '#9C7BC4',
  skin: '#e0a080', skinD: '#b06e58',
  brown: '#7a4a2a',
};

export const hex = (c: string) => parseInt(c.slice(1), 16);

/** Darken / lighten a hex colour, hue-shifting shadows toward blue and lights toward warm. */
export function shade(c: string, k: number): string {
  const n = parseInt(c.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (k < 0) {
    const t = -k;
    r = r * (1 - t) + 20 * t; g = g * (1 - t) + 18 * t; b = b * (1 - t) + 40 * t;
  } else {
    r = r + (255 - r) * k; g = g + (246 - g) * k; b = b + (224 - b) * k;
  }
  const h = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export class Painter {
  ctx: CanvasRenderingContext2D;
  ox = 0;
  oy = 0;
  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
    ctx.imageSmoothingEnabled = false;
  }
  at(ox: number, oy: number) {
    this.ox = ox;
    this.oy = oy;
    return this;
  }
  px(x: number, y: number, c: string) {
    this.ctx.fillStyle = c;
    this.ctx.fillRect(Math.round(this.ox + x), Math.round(this.oy + y), 1, 1);
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    if (w <= 0 || h <= 0) return;
    this.ctx.fillStyle = c;
    this.ctx.fillRect(Math.round(this.ox + x), Math.round(this.oy + y), Math.round(w), Math.round(h));
  }
  clear(x: number, y: number, w: number, h: number) {
    this.ctx.clearRect(this.ox + x, this.oy + y, w, h);
  }
  /** Checkerboard dither between two colours. */
  dither(x: number, y: number, w: number, h: number, a: string, b: string, phase = 0) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, (i + j + phase) % 2 ? a : b);
  }
  /** Sparse dither: only every other pixel of a checkerboard gets colour b. */
  speckle(x: number, y: number, w: number, h: number, c: string, density = 0.5, seed = 1) {
    let s = seed * 9301 + 49297;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      s = (s * 9301 + 49297) % 233280;
      if (s / 233280 < density) this.px(x + i, y + j, c);
    }
  }
  /** Vertical gradient with dithered band edges. */
  vgrad(x: number, y: number, w: number, h: number, cols: string[]) {
    const n = cols.length;
    for (let j = 0; j < h; j++) {
      const t = (j / h) * (n - 1);
      const i0 = Math.floor(t);
      const f = t - i0;
      for (let i = 0; i < w; i++) {
        const useNext = f > 0.5 ? ((i + j) % 2 === 0 || f > 0.75) : f > 0.25 && (i + j) % 2 === 0;
        this.px(x + i, y + j, cols[Math.min(n - 1, i0 + (useNext ? 1 : 0))]);
      }
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx + 0.3) + (y * y) / (ry * ry + 0.3) <= 1) this.px(cx + x, cy + y, c);
    }
  }
  /** Shaded sphere / blob: light from top-left. cols = [dark, mid, light]. */
  ball(cx: number, cy: number, rx: number, ry: number, cols: string[]) {
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const d = (x * x) / (rx * rx + 0.3) + (y * y) / (ry * ry + 0.3);
      if (d > 1) continue;
      const l = (-x / rx - y / ry) * 0.6 + (1 - d) * 0.5;
      const idx = l > 0.55 ? 2 : l > -0.05 ? 1 : 0;
      this.px(cx + x, cy + y, cols[Math.min(cols.length - 1, idx)]);
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string) {
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let x = x0, y = y0;
    for (let i = 0; i < 400; i++) {
      this.px(x, y, c);
      if (x === x1 && y === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
  }
  /** Shaded box seen from the top-down three-quarter view: top face + front face. */
  box(x: number, y: number, w: number, h: number, front: number, col: string, opts: { rivets?: boolean; outline?: boolean } = {}) {
    const top = h - front;
    this.rect(x, y, w, top, col);
    this.rect(x, y, w, 1, shade(col, 0.25));
    this.rect(x, y, 1, top, shade(col, 0.12));
    this.rect(x + w - 1, y, 1, top, shade(col, -0.2));
    this.rect(x, y + top, w, front, shade(col, -0.32));
    this.rect(x, y + top, w, 1, shade(col, -0.15));
    this.rect(x, y + h - 1, w, 1, shade(col, -0.5));
    if (opts.rivets) {
      for (let i = 2; i < w - 2; i += 4) this.px(x + i, y + top + Math.floor(front / 2), shade(col, -0.05));
    }
    if (opts.outline !== false) this.frame(x - 1, y - 1, w + 2, h + 2, C.ink);
  }
  frame(x: number, y: number, w: number, h: number, c: string) {
    this.rect(x, y, w, 1, c);
    this.rect(x, y + h - 1, w, 1, c);
    this.rect(x, y, 1, h, c);
    this.rect(x + w - 1, y, 1, h, c);
  }
  /** Shipping container (top-down 3/4). */
  container(x: number, y: number, w: number, h: number, col: string) {
    const front = Math.max(4, Math.floor(h * 0.45));
    this.box(x, y, w, h, front, col);
    // corrugation on the front face
    for (let i = 1; i < w - 1; i += 2) this.rect(x + i, y + h - front + 1, 1, front - 2, shade(col, -0.45));
    // top roof ribs
    for (let i = 2; i < w - 2; i += 3) this.rect(x + i, y + 1, 1, h - front - 2, shade(col, -0.08));
    // corner castings
    this.px(x, y + h - front, C.g3);
    this.px(x + w - 1, y + h - front, C.g3);
  }
  /** Add a 1px outline around all opaque pixels inside the given region. */
  outline(x: number, y: number, w: number, h: number, c = C.ink) {
    const X = Math.round(this.ox + x), Y = Math.round(this.oy + y);
    const img = this.ctx.getImageData(X, Y, w, h);
    const d = img.data;
    const solid = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && d[(j * w + i) * 4 + 3] > 0;
    const add: number[] = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (solid(i, j)) continue;
      if (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1)) add.push(i, j);
    }
    const n = parseInt(c.slice(1), 16);
    for (let k = 0; k < add.length; k += 2) {
      const o = (add[k + 1] * w + add[k]) * 4;
      d[o] = (n >> 16) & 255; d[o + 1] = (n >> 8) & 255; d[o + 2] = n & 255; d[o + 3] = 255;
    }
    this.ctx.putImageData(img, X, Y);
  }
}

/** Create (or replace) a canvas texture and draw into it. */
export function makeTex(scene: Phaser.Scene, key: string, w: number, h: number, draw: (p: Painter) => void): Phaser.Textures.CanvasTexture {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const t = scene.textures.createCanvas(key, w, h)!;
  const p = new Painter(t.getContext());
  draw(p);
  t.refresh();
  return t;
}

/** Texture with N frames laid out horizontally; draw(p, frameIndex) with p offset to the frame. */
export function makeSheet(scene: Phaser.Scene, key: string, fw: number, fh: number, frames: number, draw: (p: Painter, f: number) => void) {
  const t = makeTex(scene, key, fw * frames, fh, (p) => {
    for (let f = 0; f < frames; f++) {
      p.at(f * fw, 0);
      draw(p, f);
    }
    p.at(0, 0);
  });
  for (let f = 0; f < frames; f++) t.add(String(f), 0, f * fw, 0, fw, fh);
  t.refresh();
  return t;
}

export function anim(scene: Phaser.Scene, key: string, tex: string, frames: number[], fps: number, repeat = -1) {
  if (scene.anims.exists(key)) scene.anims.remove(key);
  scene.anims.create({ key, frames: frames.map((f) => ({ key: tex, frame: String(f) })), frameRate: fps, repeat });
}
