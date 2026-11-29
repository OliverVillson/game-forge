/**
 * Pixel-style UI widgets. All sizes are in internal pixels (480x270 screen).
 * Colours come from the theme; call setTheme() once with the game's palette.
 */
import Phaser from 'phaser';
import { PixelText } from './font';

export interface UiTheme {
  panel: number;
  panelLight: number;
  border: number;
  shadow: number;
  text: string;
  textDim: string;
  accent: number;
  good: string;
  bad: string;
  font: string;
}

export const theme: UiTheme = {
  panel: 0x2b2238,
  panelLight: 0x3d3150,
  border: 0xe8d9b0,
  shadow: 0x120e19,
  text: '#f4ecd6',
  textDim: '#a99fb5',
  accent: 0xe0a040,
  good: '#8fd16a',
  bad: '#e8665a',
  font: '"Courier New", Courier, monospace',
};

export function setTheme(t: Partial<UiTheme>) {
  Object.assign(theme, t);
}

/**
 * Crisp pixel text using the kit's built-in 5x7 font. size is a rough pixel
 * height: up to 12 draws at 1x (7px capitals), 14+ at 2x, 24+ at 3x.
 * wrap = max line width in pixels. Returns a PixelText (a BitmapText with setColor).
 */
export function text(scene: Phaser.Scene, x: number, y: number, str: string, opts: { size?: number; color?: string; wrap?: number; align?: 'left' | 'center' | 'right'; bold?: boolean } = {}) {
  const scale = Math.max(1, Math.round((opts.size ?? 8) / 10));
  const t = new PixelText(scene, Math.round(x), Math.round(y), str, scale);
  t.setColor(opts.color ?? theme.text);
  if (opts.wrap) t.setMaxWidth(opts.wrap);
  if (opts.align === 'center') t.setCenterAlign();
  if (opts.align === 'right') t.setRightAlign();
  if (opts.bold) t.setDropShadow(1, 1, theme.shadow, 1);
  scene.add.existing(t);
  return t;
}

/** A framed rectangle: dark fill, light 1px border, drop shadow. */
export class Panel extends Phaser.GameObjects.Container {
  bg: Phaser.GameObjects.Graphics;
  w: number;
  h: number;
  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, fill = theme.panel) {
    super(scene, Math.round(x), Math.round(y));
    this.w = w;
    this.h = h;
    this.bg = scene.add.graphics();
    this.draw(fill);
    this.add(this.bg);
    // If the game has drawn a 'ui_panel' sprite (e.g. 24x24 with 8px corners), use it as a nine-slice frame.
    if (scene.textures.exists('ui_panel')) {
      const src = scene.textures.get('ui_panel').getSourceImage();
      const c = Math.floor(Math.min(src.width, src.height) / 3);
      this.bg.clear();
      this.add(scene.add.nineslice(0, 0, 'ui_panel', undefined, w, h, c, c, c, c).setOrigin(0));
    }
    scene.add.existing(this);
  }
  draw(fill: number) {
    const g = this.bg;
    g.clear();
    g.fillStyle(theme.shadow, 1).fillRect(1, 1, this.w, this.h);
    g.fillStyle(fill, 1).fillRect(0, 0, this.w, this.h);
    g.lineStyle(1, theme.border, 1).strokeRect(0.5, 0.5, this.w - 1, this.h - 1);
  }
}

/** Clickable button with hover and press states. */
export class Button extends Phaser.GameObjects.Container {
  label: PixelText;
  bg: Phaser.GameObjects.Graphics;
  w: number;
  h: number;
  enabled = true;
  constructor(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, opts: { w?: number; h?: number; size?: number } = {}) {
    super(scene, Math.round(x), Math.round(y));
    this.label = text(scene, 0, 0, label, { size: opts.size ?? 8 });
    this.w = opts.w ?? Math.ceil(this.label.width) + 10;
    this.h = opts.h ?? 14;
    this.label.setPosition(Math.round((this.w - this.label.width) / 2), Math.round((this.h - this.label.height) / 2));
    this.bg = scene.add.graphics();
    this.add([this.bg, this.label]);
    this.setSize(this.w, this.h);
    this.setInteractive(new Phaser.Geom.Rectangle(this.w / 2, this.h / 2, this.w, this.h), Phaser.Geom.Rectangle.Contains);
    this.input!.cursor = 'pointer';
    let hover = false;
    let down = false;
    const redraw = () => this.draw(hover, down);
    this.on('pointerover', () => { hover = true; redraw(); });
    this.on('pointerout', () => { hover = false; down = false; redraw(); });
    this.on('pointerdown', () => { down = true; redraw(); });
    this.on('pointerup', () => {
      if (down && this.enabled) onClick();
      down = false;
      redraw();
    });
    redraw();
    scene.add.existing(this);
  }
  setEnabled(on: boolean) {
    this.enabled = on;
    this.label.setColor(on ? theme.text : theme.textDim);
    this.draw(false, false);
    return this;
  }
  setLabel(s: string) {
    this.label.setText(s);
    this.label.setX(Math.round((this.w - this.label.width) / 2));
    this.draw(false, false);
    return this;
  }
  private draw(hover: boolean, down: boolean) {
    const g = this.bg;
    const off = down ? 1 : 0;
    g.clear();
    g.fillStyle(theme.shadow, 1).fillRect(1, 1, this.w, this.h);
    g.fillStyle(this.enabled && hover ? theme.panelLight : theme.panel, 1).fillRect(off, off, this.w, this.h);
    g.lineStyle(1, this.enabled ? theme.border : 0x6b6175, 1).strokeRect(off + 0.5, off + 0.5, this.w - 1, this.h - 1);
    this.label.setY(Math.round((this.h - this.label.height) / 2) + off);
  }
}

/** Short message that slides in at the top and fades out. Use toast(scene, msg). */
export function toast(scene: Phaser.Scene, msg: string, color = theme.text) {
  const key = '__toasts';
  const live: Phaser.GameObjects.Container[] = scene.data.get(key) ?? [];
  const t = text(scene, 0, 0, msg, { size: 8, color });
  const w = Math.ceil(t.width) + 10;
  const p = new Panel(scene, Math.round((scene.scale.width - w) / 2), 4 + live.length * 16, w, 14);
  t.setPosition(5, 2);
  p.add(t);
  p.setDepth(10_000).setScrollFactor(0).setAlpha(0);
  live.push(p);
  scene.data.set(key, live);
  scene.tweens.add({ targets: p, alpha: 1, duration: 120 });
  scene.time.delayedCall(1800, () => {
    scene.tweens.add({
      targets: p, alpha: 0, duration: 300,
      onComplete: () => {
        const l: Phaser.GameObjects.Container[] = scene.data.get(key) ?? [];
        scene.data.set(key, l.filter((x) => x !== p));
        p.destroy();
      },
    });
  });
}

/** Number or word that floats up from a point and fades ("+12g"). */
export function popup(scene: Phaser.Scene, x: number, y: number, msg: string, color = theme.good) {
  const t = text(scene, x, y, msg, { size: 8, color, bold: true }).setOrigin(0.5, 1).setDepth(9000);
  scene.tweens.add({ targets: t, y: y - 14, alpha: 0, duration: 800, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
}

/** Hover tooltip attached to any interactive game object. */
export function tooltip(scene: Phaser.Scene, target: Phaser.GameObjects.GameObject, getText: () => string) {
  let tip: Panel | null = null;
  target.on('pointerover', (p: Phaser.Input.Pointer) => {
    const t = text(scene, 4, 2, getText(), { size: 8, wrap: 160 });
    const w = Math.ceil(t.width) + 8;
    const h = Math.ceil(t.height) + 4;
    const x = Math.min(scene.scale.width - w - 2, p.x + 8);
    const y = Math.min(scene.scale.height - h - 2, p.y + 8);
    tip = new Panel(scene, x, y, w, h);
    tip.add(t);
    tip.setDepth(11_000).setScrollFactor(0);
  });
  target.on('pointerout', () => { tip?.destroy(); tip = null; });
  target.on('destroy', () => { tip?.destroy(); tip = null; });
}

/** Dialogue box at the bottom of the screen with a speaker name; click or press Space to advance. */
export class DialogueBox extends Panel {
  private lines: string[] = [];
  private bodyText: PixelText;
  private nameText: PixelText;
  private onDone?: () => void;
  constructor(scene: Phaser.Scene) {
    super(scene, 8, scene.scale.height - 64, scene.scale.width - 16, 56);
    this.nameText = text(scene, 6, 4, '', { size: 8, color: '#e0a040', bold: true });
    this.bodyText = text(scene, 6, 16, '', { size: 8, wrap: this.w - 12 });
    this.add([this.nameText, this.bodyText]);
    this.setDepth(9500).setScrollFactor(0).setVisible(false);
    this.setSize(this.w, this.h).setInteractive(new Phaser.Geom.Rectangle(this.w / 2, this.h / 2, this.w, this.h), Phaser.Geom.Rectangle.Contains);
    this.on('pointerup', () => this.advance());
    scene.input.keyboard?.on('keydown-SPACE', () => { if (this.visible) this.advance(); });
  }
  show(speaker: string, lines: string[], onDone?: () => void) {
    this.lines = lines.slice();
    this.onDone = onDone;
    this.nameText.setText(speaker);
    this.setVisible(true);
    this.advance();
  }
  get open() { return this.visible; }
  advance() {
    const next = this.lines.shift();
    if (next === undefined) {
      this.setVisible(false);
      const d = this.onDone;
      this.onDone = undefined;
      d?.();
      return;
    }
    this.bodyText.setText(next);
  }
}

export interface InventorySlot { key: string; count: number; label?: string }

/** Grid of item slots. Call setItems() to refresh; onSelect fires with the slot index. */
export class InventoryGrid extends Phaser.GameObjects.Container {
  cols: number;
  rows: number;
  slot: number;
  selected = -1;
  private cells: Phaser.GameObjects.Container[] = [];
  private items: (InventorySlot | null)[] = [];
  private onSelect?: (index: number, item: InventorySlot | null) => void;
  constructor(scene: Phaser.Scene, x: number, y: number, cols: number, rows: number, opts: { slot?: number; onSelect?: (i: number, item: InventorySlot | null) => void } = {}) {
    super(scene, x, y);
    this.cols = cols;
    this.rows = rows;
    this.slot = opts.slot ?? 20;
    this.onSelect = opts.onSelect;
    scene.add.existing(this);
  }
  setItems(items: (InventorySlot | null)[], texFor: (key: string) => string) {
    for (const c of this.cells) c.destroy();
    this.cells = [];
    this.items = items;
    for (let i = 0; i < this.cols * this.rows; i++) {
      const cx = (i % this.cols) * (this.slot + 2);
      const cy = Math.floor(i / this.cols) * (this.slot + 2);
      const cell = this.scene.add.container(cx, cy);
      const g = this.scene.add.graphics();
      g.fillStyle(theme.shadow, 1).fillRect(0, 0, this.slot, this.slot);
      g.lineStyle(1, i === this.selected ? theme.accent : theme.panelLight, 1).strokeRect(0.5, 0.5, this.slot - 1, this.slot - 1);
      cell.add(g);
      const it = items[i];
      if (it) {
        const img = this.scene.add.image(this.slot / 2, this.slot / 2, texFor(it.key));
        cell.add(img);
        if (it.count > 1) cell.add(text(this.scene, this.slot - 2, this.slot - 1, String(it.count), { size: 6 }).setOrigin(1, 1));
      }
      cell.setSize(this.slot, this.slot).setInteractive(new Phaser.Geom.Rectangle(this.slot / 2, this.slot / 2, this.slot, this.slot), Phaser.Geom.Rectangle.Contains);
      cell.on('pointerup', () => this.select(i));
      if (it) tooltip(this.scene, cell, () => `${it.label ?? it.key}${it.count > 1 ? ` x${it.count}` : ''}`);
      this.add(cell);
      this.cells.push(cell);
    }
  }
  select(i: number) {
    this.selected = i;
    this.onSelect?.(i, this.items[i] ?? null);
  }
}

/** Horizontal bar (energy, patience, progress). value is 0..1. */
export class Bar extends Phaser.GameObjects.Graphics {
  w: number;
  h: number;
  color: number;
  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color = theme.accent) {
    super(scene, { x, y });
    this.w = w;
    this.h = h;
    this.color = color;
    scene.add.existing(this);
    this.setValue(1);
  }
  setValue(v: number) {
    const f = Math.max(0, Math.min(1, v));
    this.clear();
    this.fillStyle(theme.shadow, 1).fillRect(0, 0, this.w, this.h);
    this.fillStyle(this.color, 1).fillRect(1, 1, Math.round((this.w - 2) * f), this.h - 2);
    return this;
  }
}

/**
 * Small square button showing an icon texture (with a 1-letter fallback), for
 * the minimal HUD. Shows a tooltip and an optional key hint.
 */
export class IconButton extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x: number, y: number, iconKey: string, tip: string, onClick: () => void, opts: { size?: number; hotkey?: string } = {}) {
    super(scene, Math.round(x), Math.round(y));
    const size = opts.size ?? 16;
    const g = scene.add.graphics();
    const draw = (hover: boolean) => {
      g.clear();
      g.fillStyle(theme.shadow, 0.85).fillRect(0, 0, size, size);
      g.lineStyle(1, hover ? theme.accent : theme.panelLight, 1).strokeRect(0.5, 0.5, size - 1, size - 1);
    };
    draw(false);
    this.add(g);
    if (scene.textures.exists(iconKey)) this.add(scene.add.image(size / 2, size / 2, iconKey));
    else this.add(text(scene, size / 2, size / 2 - 3, (opts.hotkey ?? tip)[0].toUpperCase(), { size: 8 }).setOrigin(0.5, 0));
    this.setSize(size, size).setInteractive(new Phaser.Geom.Rectangle(size / 2, size / 2, size, size), Phaser.Geom.Rectangle.Contains);
    this.input!.cursor = 'pointer';
    this.on('pointerover', () => draw(true));
    this.on('pointerout', () => draw(false));
    this.on('pointerup', onClick);
    tooltip(scene, this, () => (opts.hotkey ? `${tip} [${opts.hotkey}]` : tip));
    if (opts.hotkey) scene.input.keyboard?.on(`keydown-${opts.hotkey.toUpperCase()}`, onClick);
    this.setScrollFactor(0).setDepth(6000);
    scene.add.existing(this);
  }
}

/**
 * Tiny HUD readout: an icon and a value on a translucent dark backing.
 * Put a few of these in a screen corner; keep the rest of the screen for the world.
 */
export class HudChip extends Phaser.GameObjects.Container {
  label: PixelText;
  private bg: Phaser.GameObjects.Graphics;
  private hasIcon: boolean;
  constructor(scene: Phaser.Scene, x: number, y: number, iconKey: string | null, value = '') {
    super(scene, Math.round(x), Math.round(y));
    this.bg = scene.add.graphics();
    this.add(this.bg);
    this.hasIcon = !!(iconKey && scene.textures.exists(iconKey));
    if (this.hasIcon) this.add(scene.add.image(2, 2, iconKey!).setOrigin(0));
    this.label = text(scene, this.hasIcon ? 14 : 3, 3, value, { size: 8 });
    this.add(this.label);
    this.setScrollFactor(0).setDepth(6000);
    this.setValue(value);
    scene.add.existing(this);
  }
  setValue(v: string) {
    if (this.label.text !== v) this.label.setText(v);
    const w = Math.ceil(this.label.width) + (this.hasIcon ? 17 : 6);
    this.bg.clear().fillStyle(theme.shadow, 0.7).fillRect(0, 0, w, 13);
    return this;
  }
}

/**
 * A panel that is CLOSED by default and slides in from an edge when opened
 * (shop, inventory, journal, rulebook...). While open it can pause the sim.
 * Esc or the close button closes it. Put content in `drawer.content`.
 *
 *   const shop = new Drawer(this, { title: 'Shop', side: 'right', w: 180, hotkey: 'S', pause: true });
 *   shop.content.add(new Button(this, 8, 8, 'Buy seeds', () => ...));
 *   new IconButton(this, 452, 4, 'icon_shop', 'Shop', () => shop.toggle(), { hotkey: 'S' });
 */
export class Drawer extends Phaser.GameObjects.Container {
  content: Phaser.GameObjects.Container;
  isOpen = false;
  side: 'left' | 'right' | 'bottom' | 'center';
  w: number;
  h: number;
  private pause: boolean;
  private onToggle?: (open: boolean) => void;
  constructor(scene: Phaser.Scene, opts: { title: string; side?: 'left' | 'right' | 'bottom' | 'center'; w?: number; h?: number; pause?: boolean; onToggle?: (open: boolean) => void }) {
    super(scene, 0, 0);
    const { width, height } = scene.scale;
    this.side = opts.side ?? 'right';
    this.w = opts.w ?? (this.side === 'bottom' ? width - 16 : this.side === 'center' ? 260 : 170);
    this.h = opts.h ?? (this.side === 'bottom' ? 90 : this.side === 'center' ? 170 : height - 16);
    this.pause = opts.pause ?? true;
    this.onToggle = opts.onToggle;
    const panel = new Panel(scene, 0, 0, this.w, this.h);
    this.add(panel);
    this.add(text(scene, 6, 4, opts.title.toUpperCase(), { size: 8, bold: true, color: Phaser.Display.Color.IntegerToColor(theme.accent).rgba }));
    const close = new Button(scene, this.w - 14, 2, 'x', () => this.close(), { w: 12, h: 11 });
    this.add(close);
    this.content = scene.add.container(0, 16);
    this.add(this.content);
    this.setScrollFactor(0).setDepth(7000).setVisible(false);
    this.setPosition(...this.closedPos());
    scene.input.keyboard?.on('keydown-ESC', () => { if (this.isOpen) this.close(); });
    scene.add.existing(this);
  }
  private openPos(): [number, number] {
    const { width, height } = this.scene.scale;
    if (this.side === 'left') return [8, 8];
    if (this.side === 'right') return [width - this.w - 8, 8];
    if (this.side === 'bottom') return [8, height - this.h - 8];
    return [Math.round((width - this.w) / 2), Math.round((height - this.h) / 2)];
  }
  private closedPos(): [number, number] {
    const { width, height } = this.scene.scale;
    const [ox, oy] = this.openPos();
    if (this.side === 'left') return [-this.w - 4, oy];
    if (this.side === 'right') return [width + 4, oy];
    if (this.side === 'bottom') return [ox, height + 4];
    return [ox, oy];
  }
  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this.setVisible(true);
    const [x, y] = this.openPos();
    if (this.side === 'center') { this.setPosition(x, y).setAlpha(0); this.scene.tweens.add({ targets: this, alpha: 1, duration: 120 }); }
    else this.scene.tweens.add({ targets: this, x, y, duration: 160, ease: 'Cubic.easeOut' });
    if (this.pause && 'modalPause' in this.scene) (this.scene as any).modalPause = true;
    this.onToggle?.(true);
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    const [x, y] = this.closedPos();
    if (this.side === 'center') this.scene.tweens.add({ targets: this, alpha: 0, duration: 100, onComplete: () => this.setVisible(false) });
    else this.scene.tweens.add({ targets: this, x, y, duration: 140, ease: 'Cubic.easeIn', onComplete: () => this.setVisible(false) });
    if (this.pause && 'modalPause' in this.scene) (this.scene as any).modalPause = false;
    this.onToggle?.(false);
  }
  toggle() {
    if (this.isOpen) this.close(); else this.open();
  }
}
