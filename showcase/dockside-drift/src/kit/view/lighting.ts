/**
 * Lighting: a darkness layer over the world with coloured light sources
 * punched into it, plus a vignette (darkened screen edges). This is what
 * gives scenes depth and mood: most of the screen sits in shadow, and the
 * things that matter are lit.
 *
 *   const L = this.lighting;                        // SimScene creates it
 *   L.setAmbient(0x2a2440);                         // colour of the darkness (multiplied)
 *   const lamp = L.addLight({ x: 120, y: 60, radius: 70, color: 0xffb060, intensity: 0.9, flicker: 0.08 });
 *   L.addLight({ follow: playerSprite, radius: 40, color: 0xfff0d0, intensity: 0.5 });
 *   lamp.radius = 90;  L.removeLight(lamp);
 *
 * Lights are drawn in banded steps (not smooth gradients) so they look like pixel art.
 */
import Phaser from 'phaser';

export interface Light {
  x: number;
  y: number;
  radius: number;
  color: number;
  /** 0..1.5 */
  intensity: number;
  /** 0..0.3 random flicker amount (candles, fires, lanterns). */
  flicker?: number;
  /** Follow a game object (uses its x/y, plus offset). */
  follow?: { x: number; y: number; active?: boolean };
  offsetX?: number;
  offsetY?: number;
  /** Set false to hide without removing. */
  on?: boolean;
}

const LIGHT_TEX = '__light_bands';
const VIGNETTE_TEX = '__vignette';
const LIGHT_SIZE = 128;

function makeLightTexture(scene: Phaser.Scene) {
  if (scene.textures.exists(LIGHT_TEX)) return;
  const tex = scene.textures.createCanvas(LIGHT_TEX, LIGHT_SIZE, LIGHT_SIZE)!;
  const ctx = tex.getContext();
  const c = LIGHT_SIZE / 2;
  const bands = 6;
  for (let y = 0; y < LIGHT_SIZE; y++) {
    for (let x = 0; x < LIGHT_SIZE; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / c;
      if (d >= 1) continue;
      // Quantised falloff: bright core, stepped rings.
      const t = Math.ceil((1 - d) * bands) / bands;
      const v = Math.round(255 * Math.pow(t, 1.6));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  tex.refresh();
}

function makeVignette(scene: Phaser.Scene, w: number, h: number, strength: number) {
  const key = `${VIGNETTE_TEX}_${w}x${h}_${strength}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2);
      const d = Math.min(1, Math.sqrt(dx * dx * 0.8 + dy * dy * 1.1));
      // Stepped darkening towards the corners (4 steps), with a 2x2 dither between steps.
      const raw = Math.max(0, (d - 0.55) / 0.45) * 4;
      const step = Math.floor(raw + (((x >> 1) + (y >> 1)) % 2 ? 0.25 : -0.25));
      const v = Math.round(255 * (1 - Math.max(0, Math.min(4, step)) * strength / 4));
      const i = (y * w + x) * 4;
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  return key;
}

export class Lighting {
  scene: Phaser.Scene;
  rt: Phaser.GameObjects.RenderTexture;
  vignette?: Phaser.GameObjects.Image;
  ambient = 0x3a3450;
  lights: Light[] = [];
  enabled = true;
  private t = 0;

  constructor(scene: Phaser.Scene, opts: { depth?: number; vignette?: number } = {}) {
    this.scene = scene;
    makeLightTexture(scene);
    const { width, height } = scene.scale;
    this.rt = scene.add.renderTexture(0, 0, width, height).setOrigin(0).setScrollFactor(0).setDepth(opts.depth ?? 4000);
    this.rt.setBlendMode(Phaser.BlendModes.MULTIPLY);
    const v = opts.vignette ?? 0.55;
    if (v > 0) {
      this.vignette = scene.add.image(0, 0, makeVignette(scene, width, height, v)).setOrigin(0).setScrollFactor(0).setDepth((opts.depth ?? 4000) + 1);
      this.vignette.setBlendMode(Phaser.BlendModes.MULTIPLY);
    }
  }

  /** Colour of unlit areas. Darker = moodier. White = no darkness. */
  setAmbient(color: number) {
    this.ambient = color;
    return this;
  }

  addLight(l: Partial<Light> & { radius: number }): Light {
    const light: Light = { x: 0, y: 0, color: 0xffe0b0, intensity: 1, on: true, ...l };
    this.lights.push(light);
    return light;
  }

  removeLight(l: Light) {
    this.lights = this.lights.filter((x) => x !== l);
  }

  clearLights() {
    this.lights = [];
  }

  setVisible(on: boolean) {
    this.enabled = on;
    this.rt.setVisible(on);
    this.vignette?.setVisible(on);
  }

  /** Called by SimScene every frame. */
  update(dt: number) {
    if (!this.enabled) return;
    this.t += dt;
    const cam = this.scene.cameras.main;
    this.rt.clear();
    this.rt.fill(this.ambient, 1);
    for (const l of this.lights) {
      if (l.on === false) continue;
      if (l.follow && l.follow.active === false) continue;
      const wx = (l.follow ? l.follow.x : l.x) + (l.offsetX ?? 0);
      const wy = (l.follow ? l.follow.y : l.y) + (l.offsetY ?? 0);
      const sx = Math.round(wx - cam.scrollX), sy = Math.round(wy - cam.scrollY);
      let k = l.intensity;
      if (l.flicker) k *= 1 - l.flicker * (0.5 + 0.5 * Math.sin(this.t * 13 + l.radius) * Math.sin(this.t * 7.3 + l.x));
      const scale = (l.radius * 2) / LIGHT_SIZE;
      const c = Phaser.Display.Color.IntegerToColor(l.color);
      const tint = Phaser.Display.Color.GetColor(Math.min(255, c.red * k), Math.min(255, c.green * k), Math.min(255, c.blue * k));
      this.rt.stamp(LIGHT_TEX, undefined, sx, sy, { scale, tint, blendMode: Phaser.BlendModes.ADD, originX: 0.5, originY: 0.5 });
    }
  }
}

/**
 * Soft oval shadow under a sprite that follows it. Grounds characters and
 * objects. Returns the shadow so you can destroy it with the sprite.
 */
export function addShadow(sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, opts: { width?: number; height?: number; alpha?: number; offsetY?: number } = {}) {
  const scene = sprite.scene;
  const w = opts.width ?? Math.max(6, Math.round(sprite.displayWidth * 0.8));
  const h = opts.height ?? Math.max(3, Math.round(w / 3));
  const key = `__shadow_${w}x${h}`;
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({}, false);
    g.fillStyle(0x000000, 0.5).fillEllipse(w / 2, h / 2, w, h);
    g.fillStyle(0x000000, 0.5).fillEllipse(w / 2, h / 2, w * 0.7, h * 0.6);
    g.generateTexture(key, w, h);
    g.destroy();
  }
  const sh = scene.add.image(0, 0, key).setAlpha(opts.alpha ?? 0.6);
  const sync = () => {
    if (!sprite.active) { sh.destroy(); scene.events.off('postupdate', sync); return; }
    const bottom = sprite.y + sprite.displayHeight * (1 - sprite.originY);
    sh.setPosition(Math.round(sprite.x - sprite.displayWidth * (sprite.originX - 0.5)), Math.round(bottom + (opts.offsetY ?? -1)));
    sh.setDepth(sprite.depth - 0.5);
    sh.setVisible(sprite.visible);
  };
  scene.events.on('postupdate', sync);
  sync();
  return sh;
}
