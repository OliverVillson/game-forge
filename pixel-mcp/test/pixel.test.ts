import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyze } from '../src/analyze';
import { blank, fillRect, hexToRgba, scaleNearest, writeImage, readImage } from '../src/image';
import { autotile, compose, deriveFrames, lint, recolor, contactSheet } from '../src/ops';
import { Store } from '../src/store';
import { makeRamp } from '../src/shading';

function fakeRef() {
  // 64x48 art: 16px checker tiles of two greens with a dark-outlined brown box, upscaled 4x.
  const art = blank(64, 48);
  for (let ty = 0; ty < 3; ty++) for (let tx = 0; tx < 4; tx++) {
    fillRect(art, tx * 16, ty * 16, 16, 16, hexToRgba('#4a8a3a'));
    fillRect(art, tx * 16 + 2, ty * 16 + 3, 3, 2, hexToRgba('#6aaa4a'));
    fillRect(art, tx * 16 + 9, ty * 16 + 10, 2, 3, hexToRgba('#2f5a2a'));
  }
  fillRect(art, 20, 14, 12, 12, hexToRgba('#2a1e24'));
  fillRect(art, 21, 15, 10, 10, hexToRgba('#9a6a3a'));
  return scaleNearest(art, 4);
}

describe('analyze_reference', () => {
  it('finds pixel scale, palette and tile size', () => {
    const r = analyze(fakeRef());
    expect(r.pixelScale).toBe(4);
    expect(r.nativeSize).toEqual({ w: 64, h: 48 });
    expect(r.palette.map((p) => p.hex)).toContain('#4a8a3a');
    expect(r.paletteSize).toBeLessThanOrEqual(6);
    expect(r.tileSize).toBe(16);
  });
});

describe('store and ops', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pix-'));
  const s = new Store(dir);
  s.setPalette([
    { name: 'outline', hex: '#2a1e24', char: 'o' },
    { name: 'skin', hex: '#e8b090', char: 's' },
    { name: 'shirt_blue', hex: '#3a5a9a', char: 'b' },
    { name: 'shirt_red', hex: '#9a3a3a', char: 'r' },
    { name: 'grass', hex: '#4a8a3a', char: 'g' },
    { name: 'grass_dark', hex: '#2f5a2a', char: 'G' },
  ], { outlineColors: ['outline'], maxColorsPerSprite: 4 });
  const body = ['.oooo.', 'ossssо'.replace('о', 'o'), 'osssso', '.oooo.', 'obbbbo', 'obbbbo', 'o.oo.o', 'o.oo.o'];

  it('rejects bad grids with positions', () => {
    expect(() => s.saveSprite({ name: 'bad', w: 6, h: 8, frames: [body.map((r, i) => (i === 2 ? 'osXsso' : r))] })).toThrow(/"X" at \(2,2\)/);
    expect(() => s.saveSprite({ name: 'bad', w: 6, h: 8, frames: [body.slice(0, 7)] })).toThrow(/expected 8 rows/);
  });

  it('draws, derives, recolors, composes and writes manifest', () => {
    s.saveSprite({ name: 'villager', w: 6, h: 8, frames: [body] });
    expect(existsSync(join(dir, 'public/assets/sprites/villager.png'))).toBe(true);
    const walk = deriveFrames(s.getSprite('villager'), 'walk');
    s.saveSprite(walk);
    expect(walk.frames.length).toBe(4);
    expect(walk.anims?.walk.frames).toEqual([0, 1, 2, 3]);
    s.saveSprite(recolor(walk, s.palette(), { shirt_blue: 'shirt_red' }, 'villager_red'));
    expect(s.getSprite('villager_red').frames[0][4]).toBe('orrrro');
    s.saveSprite({ name: 'hat', w: 6, h: 8, frames: [['.rrrr.', ...Array(7).fill('......')]] });
    const c = compose('villager_hat', [{ sprite: s.getSprite('villager') }, { sprite: s.getSprite('hat'), frame: 0 }]);
    s.saveSprite(c);
    expect(c.frames.length).toBe(4);
    expect(c.frames[0][0]).toBe('.rrrr.');
    const m = JSON.parse(readFileSync(join(dir, 'public/assets/manifest.json'), 'utf8'));
    expect(m.sheets.villager.frames).toBe(4);
    expect(m.sheets.villager.anims.walk.fps).toBe(8);
    const png = readImage(join(dir, 'public/assets/sprites/villager.png'));
    expect(png.w).toBe(24);
  });

  it('autotiles and lints', () => {
    s.saveSprite({ name: 'tile_grass', w: 4, h: 4, frames: [['gggg', 'gGgg', 'gggg', 'ggGg']] });
    const t = autotile('tile_grass_auto', s.getSprite('tile_grass'), s.palette(), 'grass_dark');
    s.saveSprite(t);
    expect(t.frames.length).toBe(16);
    expect(t.frames[15]).toEqual(['gggg', 'gGgg', 'gggg', 'ggGg']);
    expect(t.frames[0][0]).toBe('GGGG');
    s.saveSprite({ name: 'blob', w: 3, h: 3, frames: [['sss', 'sss', 'sss']] });
    const issues = lint(s, ['villager', 'blob']);
    expect(issues.some((i) => i.sprite === 'blob' && /outline/.test(i.message))).toBe(true);
    expect(issues.some((i) => i.sprite === 'villager' && i.level === 'error')).toBe(false);
    const ref = join(dir, 'ref.png');
    writeImage(ref, fakeRef());
    const sheet = contactSheet(s, s.listSprites(), [ref]);
    expect(sheet.w).toBeGreaterThan(256);
  });
});

import { characterBase, CHAR_W, CHAR_H } from '../src/character';
describe('character_base', () => {
  it('builds a 12-frame 16x24 sheet from palette ramps', () => {
    const colors = ['skin', 'hair', 'shirt', 'pants'].flatMap((n, k) => makeRamp(['#e8a27c', '#a0562e', '#4a86b8', '#6a5a48'][k], 5).map((hex, i) => ({ name: `${n}_${i}`, hex, char: String.fromCharCode(65 + k * 5 + i) })));
    colors.push({ name: 'outline', hex: '#2e1e2e', char: 'z' });
    const pal = { transparent: '.', colors };
    for (const hair_style of ['short', 'long', 'bun', 'cap'] as const) {
      const s = characterBase(pal, { outlineColors: ['outline'] }, { name: 'npc', skin: 'skin', hair: 'hair', top: 'shirt', bottom: 'pants', hair_style });
      expect(s.frames).toHaveLength(12);
      const valid = new Set([...colors.map((c) => c.char), '.']);
      for (const f of s.frames) {
        expect(f).toHaveLength(CHAR_H);
        for (const r of f) { expect(r).toHaveLength(CHAR_W); for (const ch of r) expect(valid.has(ch)).toBe(true); }
      }
      expect(Object.keys(s.anims!)).toContain('walk_side');
    }
  });
});
