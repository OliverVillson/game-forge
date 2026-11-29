/**
 * Built-in crisp pixel font (5x7 glyphs with descenders), drawn from data at
 * startup so no font files are needed. Use text() from ui.ts rather than this directly.
 */
import Phaser from 'phaser';
import { FONT_CHARS, FONT_GLYPHS, FONT_H, FONT_W } from './fontdata';

export const PIXEL_FONT = '__pixelfont';
/** Cell size including 1px letter spacing and 1px line spacing. */
export const CELL_W = FONT_W + 1;
export const CELL_H = FONT_H + 1;

export function ensurePixelFont(scene: Phaser.Scene) {
  if (scene.cache.bitmapFont.exists(PIXEL_FONT)) return;
  const perRow = 32;
  const rows = Math.ceil(FONT_CHARS.length / perRow);
  const canvasTex = scene.textures.createCanvas(PIXEL_FONT, perRow * CELL_W, rows * CELL_H)!;
  const ctx = canvasTex.getContext();
  ctx.fillStyle = '#ffffff';
  FONT_GLYPHS.forEach((g, i) => {
    const ox = (i % perRow) * CELL_W;
    const oy = Math.floor(i / perRow) * CELL_H;
    for (let y = 0; y < FONT_H; y++) for (let x = 0; x < FONT_W; x++) {
      if (g[y * FONT_W + x] === '#') ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  });
  canvasTex.refresh();
  const data = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: PIXEL_FONT,
    width: CELL_W,
    height: CELL_H,
    chars: FONT_CHARS,
    charsPerRow: perRow,
    'spacing.x': 0,
    'spacing.y': 0,
    'offset.x': 0,
    'offset.y': 0,
    lineSpacing: 0,
  });
  scene.cache.bitmapFont.add(PIXEL_FONT, data);
}

/** BitmapText with a Text-like setColor(css) so game code can treat it like text. */
export class PixelText extends Phaser.GameObjects.BitmapText {
  constructor(scene: Phaser.Scene, x: number, y: number, str: string, scale: number) {
    ensurePixelFont(scene);
    super(scene, x, y, PIXEL_FONT, str, CELL_W * scale); // Phaser scales by size / cell width
  }
  setColor(css: string) {
    this.setTint(Phaser.Display.Color.ValueToColor(css).color);
    return this;
  }
  /** No-op kept for compatibility with Phaser.Text. */
  setResolution(_r: number) {
    return this;
  }
}
