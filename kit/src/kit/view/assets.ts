/**
 * Asset loading from public/assets/manifest.json, written by pixel-mcp's
 * pack_sheet tool. Game code never hardcodes file paths: it asks for a key,
 * and if the art doesn't exist yet it gets a labelled placeholder box, so the
 * game always runs while sprites are still being drawn.
 *
 * Manifest shape:
 * {
 *   "images": { "crop_wheat": { "file": "sprites/crop_wheat.png", "w": 16, "h": 16 } },
 *   "sheets": { "farmer": { "file": "sprites/farmer.png", "frameWidth": 16, "frameHeight": 24,
 *               "frames": 8, "anims": { "walk_down": { "frames": [0,1,2,3], "fps": 8, "loop": true } } } }
 * }
 */
import Phaser from 'phaser';

export interface ManifestImage { file: string; w: number; h: number }
export interface ManifestAnim { frames: number[]; fps: number; loop?: boolean }
export interface ManifestSheet { file: string; frameWidth: number; frameHeight: number; frames: number; anims?: Record<string, ManifestAnim> }
export interface Manifest { images: Record<string, ManifestImage>; sheets: Record<string, ManifestSheet> }

const MANIFEST_KEY = '__forge_manifest';

/** Call from a scene's preload(): queues the manifest and every asset in it. */
export function preloadManifest(scene: Phaser.Scene) {
  scene.load.setPath('assets/');
  scene.load.json(MANIFEST_KEY, 'manifest.json');
  scene.load.once(`filecomplete-json-${MANIFEST_KEY}`, (_k: string, _t: string, data: Manifest) => {
    for (const [key, img] of Object.entries(data?.images ?? {})) scene.load.image(key, img.file);
    for (const [key, sh] of Object.entries(data?.sheets ?? {})) {
      scene.load.spritesheet(key, sh.file, { frameWidth: sh.frameWidth, frameHeight: sh.frameHeight });
    }
  });
  scene.load.on('loaderror', (file: Phaser.Loader.File) => {
    console.warn(`[assets] missing file for "${file.key}" (${file.src}), a placeholder will be used`);
  });
}

export function getManifest(scene: Phaser.Scene): Manifest {
  return (scene.cache.json.get(MANIFEST_KEY) as Manifest) ?? { images: {}, sheets: {} };
}

/** Call from create(): registers every animation listed in the manifest as "<sheet>:<anim>". */
export function createManifestAnims(scene: Phaser.Scene) {
  const m = getManifest(scene);
  for (const [key, sh] of Object.entries(m.sheets)) {
    if (!scene.textures.exists(key)) continue;
    for (const [name, a] of Object.entries(sh.anims ?? {})) {
      const animKey = `${key}:${name}`;
      if (scene.anims.exists(animKey)) continue;
      scene.anims.create({
        key: animKey,
        frames: scene.anims.generateFrameNumbers(key, { frames: a.frames }),
        frameRate: a.fps,
        repeat: a.loop === false ? 0 : -1,
      });
    }
  }
}

function hashColor(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const hue = (h % 360) / 360;
  return Phaser.Display.Color.HSLToColor(hue, 0.45, 0.5).color;
}

/**
 * Returns `key` if that texture is loaded. Otherwise makes a placeholder:
 * a coloured box with a dark outline, the same size the real sprite will have.
 */
export function tex(scene: Phaser.Scene, key: string, w = 16, h = 16, color?: number): string {
  if (scene.textures.exists(key)) return key;
  const ph = `__ph_${key}_${w}x${h}`;
  if (!scene.textures.exists(ph)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(color ?? hashColor(key), 1).fillRect(0, 0, w, h);
    g.lineStyle(1, 0x1a1423, 1).strokeRect(0.5, 0.5, w - 1, h - 1);
    g.fillStyle(0xffffff, 0.35).fillRect(1, 1, w - 2, 1);
    g.generateTexture(ph, w, h);
    g.destroy();
  }
  return ph;
}

/** True when real art exists for this key. */
export function hasArt(scene: Phaser.Scene, key: string) {
  return scene.textures.exists(key);
}

/** Play "<sheet>:<anim>" if it exists; does nothing for placeholders. */
export function playAnim(sprite: Phaser.GameObjects.Sprite, sheet: string, anim: string) {
  const k = `${sheet}:${anim}`;
  if (sprite.scene.anims.exists(k) && sprite.anims.currentAnim?.key !== k) sprite.play(k);
}
