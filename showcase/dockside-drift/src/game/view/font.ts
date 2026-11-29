/** The kit pixel font plus a few extra glyphs (₡ credits sign, heart, arrows). */
import Phaser from 'phaser';
import { FONT_CHARS, FONT_GLYPHS, FONT_H, FONT_W } from '../../kit/view/fontdata';

const EXTRA: Record<string, string[]> = {
  '₡': ['.###.', '#.#.#', '#.#..', '#.#..', '#.#..', '#.#.#', '.###.', '.....', '.....'],
  '♥': ['.....', '.#.#.', '#####', '#####', '.###.', '..#..', '.....', '.....', '.....'],
  '→': ['.....', '..#..', '...#.', '#####', '...#.', '..#..', '.....', '.....', '.....'],
  '←': ['.....', '..#..', '.#...', '#####', '.#...', '..#..', '.....', '.....', '.....'],
  '↑': ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '.....', '.....', '.....'],
  '↓': ['..#..', '..#..', '..#..', '#.#.#', '.###.', '..#..', '.....', '.....', '.....'],
  '×': ['.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '.....', '.....', '.....'],
  '·': ['.....', '.....', '.....', '..#..', '.....', '.....', '.....', '.....', '.....'],
  '‖': ['.#.#.', '.#.#.', '.#.#.', '.#.#.', '.#.#.', '.#.#.', '.#.#.', '.....', '.....'],
  '•': ['.....', '.....', '.###.', '.###.', '.###.', '.....', '.....', '.....', '.....'],
};
export const CHARS = FONT_CHARS + Object.keys(EXTRA).join('');
const GLYPHS = [...FONT_GLYPHS, ...Object.values(EXTRA).map((r) => r.join(''))];
export const FONT_KEY = '__dockfont';
const CW = FONT_W + 1, CH = FONT_H + 1;

export function ensureFont(scene: Phaser.Scene) {
  if (scene.cache.bitmapFont.exists(FONT_KEY)) return;
  const perRow = 32;
  const rows = Math.ceil(CHARS.length / perRow);
  if (!scene.textures.exists(FONT_KEY)) {
    const tex = scene.textures.createCanvas(FONT_KEY, perRow * CW, rows * CH)!;
    const ctx = tex.getContext();
    ctx.fillStyle = '#ffffff';
    GLYPHS.forEach((g, i) => {
      const ox = (i % perRow) * CW, oy = Math.floor(i / perRow) * CH;
      for (let y = 0; y < FONT_H; y++) for (let x = 0; x < FONT_W; x++) if (g[y * FONT_W + x] === '#') ctx.fillRect(ox + x, oy + y, 1, 1);
    });
    tex.refresh();
  }
  const data = Phaser.GameObjects.RetroFont.Parse(scene, {
    image: FONT_KEY, width: CW, height: CH, chars: CHARS, charsPerRow: perRow,
    'spacing.x': 0, 'spacing.y': 0, 'offset.x': 0, 'offset.y': 0, lineSpacing: 0,
  });
  scene.cache.bitmapFont.add(FONT_KEY, data);
}

export class PText extends Phaser.GameObjects.BitmapText {
  constructor(scene: Phaser.Scene, x: number, y: number, str: string, scale = 1) {
    ensureFont(scene);
    super(scene, x, y, FONT_KEY, str, CW * scale);
  }
  setColor(css: string) {
    this.setTint(Phaser.Display.Color.ValueToColor(css).color);
    return this;
  }
}

export function ptext(scene: Phaser.Scene, x: number, y: number, str: string, opts: { color?: string; wrap?: number; size?: number; align?: 'left' | 'center' | 'right' } = {}) {
  const scale = Math.max(1, Math.round((opts.size ?? 8) / 10));
  const t = new PText(scene, Math.round(x), Math.round(y), str, scale);
  t.setColor(opts.color ?? '#F4E4C1');
  if (opts.wrap) t.setMaxWidth(opts.wrap);
  if (opts.align === 'center') t.setCenterAlign();
  if (opts.align === 'right') t.setRightAlign();
  scene.add.existing(t);
  return t;
}
