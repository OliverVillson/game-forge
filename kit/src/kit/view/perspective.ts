/**
 * Helpers for the four camera styles (see the house style):
 *   top-down three-quarter: ySort()
 *   side-on diorama:        ParallaxLayers
 *   first-person desk:      see desk.ts
 *   isometric:              IsoLayer, isoToScreen, screenToIso
 */
import Phaser from 'phaser';
import { tex } from './assets';

/** Three-quarter view: things lower on screen are in front. Call each frame for moving objects. */
export function ySort(objs: (Phaser.GameObjects.Components.Depth & { y: number })[], base = 100) {
  for (const o of objs) o.setDepth(base + o.y);
}

/**
 * Side-on diorama: stacked background/foreground layers that drift with the
 * camera at different speeds. factor 0 = fixed (sky), 1 = moves with the world,
 * >1 = foreground (moves faster, drawn in front).
 *   const p = new ParallaxLayers(this);
 *   p.add('bg_far', 0.1, -50); p.add('bg_mid', 0.4, -40); p.add('fg_silhouette', 1.3, 3000);
 */
export class ParallaxLayers {
  scene: Phaser.Scene;
  layers: { img: Phaser.GameObjects.TileSprite; factor: number; y: number }[] = [];
  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    scene.events.on('postupdate', () => this.update());
  }
  add(key: string, factor: number, depth: number, opts: { y?: number; height?: number; width?: number } = {}) {
    const { width } = this.scene.scale;
    const t = this.scene.textures.exists(key) ? this.scene.textures.get(key).getSourceImage() : null;
    const h = opts.height ?? (t ? t.height : 64);
    const img = this.scene.add.tileSprite(0, opts.y ?? this.scene.scale.height - h, opts.width ?? width, h, tex(this.scene, key, t?.width ?? 64, h)).setOrigin(0).setScrollFactor(0).setDepth(depth);
    this.layers.push({ img, factor, y: img.y });
    return img;
  }
  update() {
    const cam = this.scene.cameras.main;
    for (const l of this.layers) {
      l.img.tilePositionX = Math.round(cam.scrollX * l.factor);
      l.img.y = Math.round(l.y - cam.scrollY * l.factor * 0.3);
    }
  }
}

/** Isometric 2:1 projection. Tile top face is tw x th (default 32x16). */
export function isoToScreen(x: number, y: number, tw = 32, th = 16, ox = 0, oy = 0) {
  return { x: ox + (x - y) * (tw / 2), y: oy + (x + y) * (th / 2) };
}
export function screenToIso(sx: number, sy: number, tw = 32, th = 16, ox = 0, oy = 0) {
  const a = (sx - ox) / (tw / 2), b = (sy - oy) / (th / 2);
  return { x: Math.floor((a + b) / 2), y: Math.floor((b - a) / 2) };
}

/**
 * Isometric tile layer: like TileLayer but on a diamond grid. Tile images are
 * anchored at the top corner of the diamond (origin 0.5, 0) and may be taller
 * than th (blocks, walls). Depth sorts back to front automatically.
 */
export class IsoLayer {
  scene: Phaser.Scene;
  w: number; h: number; tw: number; th: number; ox: number; oy: number; depth: number;
  private imgs: (Phaser.GameObjects.Image | null)[];
  private keys: (string | null)[];
  constructor(scene: Phaser.Scene, w: number, h: number, opts: { tw?: number; th?: number; x?: number; y?: number; depth?: number } = {}) {
    this.scene = scene; this.w = w; this.h = h;
    this.tw = opts.tw ?? 32; this.th = opts.th ?? 16;
    this.ox = opts.x ?? scene.scale.width / 2; this.oy = opts.y ?? 40; this.depth = opts.depth ?? 0;
    this.imgs = new Array(w * h).fill(null);
    this.keys = new Array(w * h).fill(null);
  }
  sync(keyAt: (x: number, y: number) => string | null) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const i = y * this.w + x;
      const k = keyAt(x, y);
      if (k === this.keys[i]) continue;
      this.keys[i] = k;
      this.imgs[i]?.destroy();
      if (!k) { this.imgs[i] = null; continue; }
      const p = this.toScreen(x, y);
      this.imgs[i] = this.scene.add.image(p.x, p.y, tex(this.scene, k, this.tw, this.th)).setOrigin(0.5, 0).setDepth(this.depth + x + y);
    }
  }
  toScreen(x: number, y: number) { return isoToScreen(x, y, this.tw, this.th, this.ox, this.oy); }
  pick(sx: number, sy: number) {
    const c = screenToIso(sx, sy, this.tw, this.th, this.ox, this.oy - 0);
    return c.x >= 0 && c.y >= 0 && c.x < this.w && c.y < this.h ? c : null;
  }
}
