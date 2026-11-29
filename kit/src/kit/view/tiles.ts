/**
 * Tile and camera helpers for grid-based views.
 */
import Phaser from 'phaser';
import { tex } from './assets';
import { TILE } from './config';

/**
 * Draws a 2D array of tile keys as images, and redraws only changed cells.
 * keyAt(x, y) returns the texture key for that cell (or null for empty).
 */
export class TileLayer {
  scene: Phaser.Scene;
  w: number;
  h: number;
  tile: number;
  originX: number;
  originY: number;
  private imgs: (Phaser.GameObjects.Image | null)[] = [];
  private keys: (string | null)[] = [];
  depth: number;
  constructor(scene: Phaser.Scene, w: number, h: number, opts: { tile?: number; x?: number; y?: number; depth?: number } = {}) {
    this.scene = scene;
    this.w = w;
    this.h = h;
    this.tile = opts.tile ?? TILE;
    this.originX = opts.x ?? 0;
    this.originY = opts.y ?? 0;
    this.depth = opts.depth ?? 0;
    this.imgs = new Array(w * h).fill(null);
    this.keys = new Array(w * h).fill(null);
  }
  /** Update every cell whose key changed. Cheap enough to call every frame. */
  sync(keyAt: (x: number, y: number) => string | null) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        const k = keyAt(x, y);
        if (k === this.keys[i]) continue;
        this.keys[i] = k;
        this.imgs[i]?.destroy();
        this.imgs[i] = k
          ? this.scene.add.image(this.originX + x * this.tile, this.originY + y * this.tile, tex(this.scene, k, this.tile, this.tile)).setOrigin(0).setDepth(this.depth)
          : null;
      }
    }
  }
  /** World pixel position of a cell's top-left corner. */
  toWorld(x: number, y: number) {
    return { x: this.originX + x * this.tile, y: this.originY + y * this.tile };
  }
  /** Cell under a world position, or null when outside. */
  pick(wx: number, wy: number): { x: number; y: number } | null {
    const x = Math.floor((wx - this.originX) / this.tile);
    const y = Math.floor((wy - this.originY) / this.tile);
    return x >= 0 && y >= 0 && x < this.w && y < this.h ? { x, y } : null;
  }
  destroy() {
    for (const i of this.imgs) i?.destroy();
  }
}

/** Outline square that follows the hovered tile. Returns an updater to call each frame. */
export function tileCursor(scene: Phaser.Scene, layer: TileLayer, color = 0xffffff) {
  const g = scene.add.graphics().setDepth(7000);
  return () => {
    const p = scene.input.activePointer;
    const wp = scene.cameras.main.getWorldPoint(p.x, p.y);
    const c = layer.pick(wp.x, wp.y);
    g.clear();
    if (!c) return null;
    const w = layer.toWorld(c.x, c.y);
    g.lineStyle(1, color, 0.9).strokeRect(w.x + 0.5, w.y + 0.5, layer.tile - 1, layer.tile - 1);
    return c;
  };
}

/** Camera that follows a target with whole-pixel scrolling inside bounds. */
export function followCamera(scene: Phaser.Scene, target: Phaser.GameObjects.GameObject, worldW: number, worldH: number) {
  const cam = scene.cameras.main;
  cam.setBounds(0, 0, worldW, worldH);
  cam.startFollow(target, true, 0.15, 0.15);
  cam.setRoundPixels(true);
  return cam;
}

/** Drag with right or middle mouse to pan; wheel does nothing (zoom stays whole-number). */
export function dragPan(scene: Phaser.Scene) {
  const cam = scene.cameras.main;
  scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (!p.rightButtonDown() && !p.middleButtonDown()) return;
    cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
    cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
  });
}

/** Read arrow keys / WASD as a direction {x,y} each frame. */
export function moveKeys(scene: Phaser.Scene) {
  const kb = scene.input.keyboard!;
  const k = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
  return () => ({
    x: (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0),
    y: (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0),
  });
}
