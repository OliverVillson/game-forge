/**
 * Dockside UI widgets: riveted gunmetal panels, hazard-stripe buttons, amber
 * pixel text, tooltips and modal windows. Sizes are internal pixels (480x270).
 */
import Phaser from 'phaser';
import { ptext } from './font';
import { audio } from './audio';
import { C, hex, shade } from './paint';

export const COL = {
  amber: C.amber, cream: C.cream, dim: '#8A939E', good: '#8fd16a', bad: '#ff6b5a', cyan: C.cyan, magenta: C.magenta, hazard: C.hazard,
};

export function T(scene: Phaser.Scene, x: number, y: number, str: string, color: string = COL.cream, opts: { wrap?: number; size?: number; align?: 'left' | 'center' | 'right'; shadow?: boolean } = {}) {
  const t = ptext(scene, x, y, str, { color, wrap: opts.wrap, size: opts.size, align: opts.align });
  if (opts.shadow !== false) t.setDropShadow(1, 1, 0x0b0a12, 1);
  return t;
}

/** Riveted gunmetal panel. */
export function panel(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, opts: { fill?: number; rivets?: boolean; inset?: boolean; hazard?: boolean } = {}) {
  const fill = opts.fill ?? hex(C.g1);
  g.fillStyle(0x07060c, 0.6).fillRect(x + 2, y + 2, w, h);
  g.fillStyle(hex(C.ink), 1).fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle(fill, 1).fillRect(x, y, w, h);
  if (!opts.inset) {
    g.fillStyle(hex(C.g2), 1).fillRect(x, y, w, 1).fillRect(x, y, 1, h);
    g.fillStyle(hex(C.g0), 1).fillRect(x, y + h - 1, w, 1).fillRect(x + w - 1, y, 1, h);
  } else {
    g.fillStyle(hex(C.ink), 1).fillRect(x, y, w, 1).fillRect(x, y, 1, h);
    g.fillStyle(hex(C.g2), 0.6).fillRect(x, y + h - 1, w, 1).fillRect(x + w - 1, y, 1, h);
  }
  if (opts.hazard) {
    for (let i = 0; i < w; i += 6) {
      g.fillStyle(hex(C.hazard), 1).fillRect(x + i, y, Math.min(3, w - i), 2);
      g.fillStyle(hex(C.hazard), 1).fillRect(x + i, y + h - 2, Math.min(3, w - i), 2);
    }
  }
  if (opts.rivets !== false && w > 12 && h > 12) {
    for (const [rx, ry] of [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]]) {
      g.fillStyle(hex(C.g3), 1).fillRect(x + rx, y + ry, 1, 1);
      g.fillStyle(hex(C.ink), 1).fillRect(x + rx + 1, y + ry + 1, 1, 1);
    }
  }
}

export function bar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, frac: number, color: number, bg = hex(C.g0)) {
  g.fillStyle(hex(C.ink), 1).fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle(bg, 1).fillRect(x, y, w, h);
  const fw = Math.round(w * Math.max(0, Math.min(1, frac)));
  g.fillStyle(color, 1).fillRect(x, y, fw, h);
  if (h > 2) g.fillStyle(0xffffff, 0.18).fillRect(x, y, fw, 1);
}

// ---------------------------------------------------------------- tooltip
let tipObj: Phaser.GameObjects.Container | null = null;
export function showTip(scene: Phaser.Scene, str: string) {
  hideTip();
  const p = scene.input.activePointer;
  const t = T(scene, 0, 0, str, COL.cream, { wrap: 170 });
  const w = Math.ceil(t.width) + 8, h = Math.ceil(t.height) + 6;
  const g = scene.add.graphics();
  panel(g, 0, 0, w, h, { fill: hex(C.nav0), rivets: false });
  t.setPosition(4, 3);
  let x = p.x + 8, y = p.y + 10;
  if (x + w > 478) x = p.x - w - 4;
  if (y + h > 268) y = p.y - h - 4;
  tipObj = scene.add.container(Math.round(x), Math.round(y), [g, t]).setDepth(20000).setScrollFactor(0);
}
export function hideTip() {
  tipObj?.destroy();
  tipObj = null;
}
export function tip(obj: Phaser.GameObjects.GameObject, get: () => string) {
  obj.on('pointerover', () => { const s = get(); if (s) showTip(obj.scene, s); });
  obj.on('pointerout', hideTip);
  obj.on('destroy', hideTip);
}

/**
 * Phaser hit-tests each child with its own scroll factor, not its container's. UI lives in
 * scroll-factor-0 containers while the port camera scrolls, so pin every child too.
 */
export function pinUi(o: Phaser.GameObjects.GameObject) {
  const any = o as any;
  if (any.scrollFactorX !== 0 && any.setScrollFactor) any.setScrollFactor(0);
  if (o instanceof Phaser.GameObjects.Container) for (const c of o.list) pinUi(c);
}

// ---------------------------------------------------------------- button
export interface BtnOpts { w?: number; h?: number; hazard?: boolean; icon?: string; disabled?: boolean; tip?: string | (() => string); color?: string; active?: boolean; fill?: number }
export class Btn extends Phaser.GameObjects.Container {
  g: Phaser.GameObjects.Graphics;
  label: ReturnType<typeof T>;
  w: number;
  h: number;
  opts: BtnOpts;
  hover = false;
  down = false;
  onClick: () => void;
  constructor(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, opts: BtnOpts = {}) {
    super(scene, Math.round(x), Math.round(y));
    this.opts = opts;
    this.onClick = onClick;
    this.label = T(scene, 0, 0, label, opts.color ?? (opts.hazard ? C.ink : COL.cream), { shadow: !opts.hazard });
    const iconW = opts.icon ? 12 : 0;
    this.w = opts.w ?? Math.ceil(this.label.width) + 10 + iconW;
    this.h = opts.h ?? 13;
    this.g = scene.add.graphics();
    this.add(this.g);
    if (opts.icon) this.add(scene.add.image(4 + 5, Math.floor(this.h / 2), opts.icon));
    this.label.setPosition(Math.round((this.w - this.label.width + iconW) / 2), Math.round((this.h - 7) / 2));
    this.add(this.label);
    this.setSize(this.w, this.h);
    // Containers hit-test with their display origin (w/2, h/2) added, so the rectangle starts there.
    this.setInteractive(new Phaser.Geom.Rectangle(this.w / 2, this.h / 2, this.w, this.h), Phaser.Geom.Rectangle.Contains);
    this.on('pointerover', () => { this.hover = true; if (!this.opts.disabled) audio.play('hover'); this.redraw(); });
    this.on('pointerout', () => { this.hover = false; this.down = false; this.redraw(); });
    this.on('pointerdown', (_p: unknown, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => { ev?.stopPropagation?.(); this.down = true; this.redraw(); });
    this.on('pointerup', (_p: unknown, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => {
      ev?.stopPropagation?.();
      if (!this.down) return;
      this.down = false;
      this.redraw();
      if (this.opts.disabled) { audio.play('error'); return; }
      audio.play('click');
      this.onClick();
    });
    if (opts.tip) tip(this, () => (typeof opts.tip === 'function' ? opts.tip() : opts.tip ?? ''));
    this.redraw();
    this.setScrollFactor(0);
    scene.add.existing(this);
  }
  setDisabled(d: boolean) { this.opts.disabled = d; this.redraw(); return this; }
  setActive2(a: boolean) { this.opts.active = a; this.redraw(); return this; }
  redraw() {
    const g = this.g;
    const { w, h } = this;
    const o = this.opts;
    g.clear();
    const dy = this.down ? 1 : 0;
    let fill = o.fill ?? (o.hazard ? hex(C.hazard) : hex(C.g2));
    if (o.active) fill = hex(C.teal);
    if (this.hover && !o.disabled) fill = hex(shade('#' + fill.toString(16).padStart(6, '0'), 0.15));
    if (o.disabled) fill = hex(C.g1);
    g.fillStyle(hex(C.ink), 1).fillRect(-1, -1 + dy, w + 2, h + 2);
    if (!this.down) g.fillStyle(0x07060c, 1).fillRect(0, h, w, 1);
    g.fillStyle(fill, 1).fillRect(0, dy, w, h);
    g.fillStyle(0xffffff, o.disabled ? 0.05 : 0.18).fillRect(0, dy, w, 1);
    g.fillStyle(0x000000, 0.25).fillRect(0, h - 1 + dy, w, 1);
    if (o.hazard && !o.disabled) {
      for (let i = 0; i < w; i += 6) g.fillStyle(hex(C.ink), 0.55).fillRect(i, h - 3 + dy, 3, 2);
    }
    this.label.setY(Math.round((h - 7) / 2) + dy);
    this.label.setColor(o.disabled ? '#59616C' : o.color ?? (o.hazard ? C.ink : COL.cream));
    this.list.forEach((c) => { if (c instanceof Phaser.GameObjects.Image) c.setY(Math.floor(h / 2) + dy).setAlpha(o.disabled ? 0.4 : 1); });
  }
}

// ---------------------------------------------------------------- modal window
export abstract class Win extends Phaser.GameObjects.Container {
  content: Phaser.GameObjects.Container;
  w: number;
  h: number;
  dim: Phaser.GameObjects.Rectangle;
  titleText: ReturnType<typeof T>;
  pauses = true;
  isOpen = false;
  hotkey = '';
  constructor(scene: Phaser.Scene, title: string, w: number, h: number) {
    super(scene, Math.round((480 - w) / 2), Math.round((270 - h) / 2) + 6);
    this.w = w;
    this.h = h;
    this.dim = scene.add.rectangle(0, 0, 480, 270, 0x07060c, 0.55).setOrigin(0).setScrollFactor(0).setDepth(6999).setInteractive().setVisible(false);
    this.dim.on('pointerdown', (_p: unknown, _x: number, _y: number, ev: Phaser.Types.Input.EventData) => { ev?.stopPropagation?.(); });
    const g = scene.add.graphics();
    panel(g, 0, 0, w, h, { fill: hex(C.g1) });
    // title strip
    g.fillStyle(hex(C.g0), 1).fillRect(1, 1, w - 2, 13);
    for (let i = 4; i < w - 4; i += 8) g.fillStyle(hex(C.hazard), 1).fillRect(i, 14, 4, 1);
    this.add(g);
    this.titleText = T(scene, 8, 4, title.toUpperCase(), COL.amber);
    this.add(this.titleText);
    const x = new Btn(scene, w - 15, 2, 'x', () => this.close(), { w: 12, h: 10, tip: 'Close (Esc)' });
    this.add(x);
    this.content = scene.add.container(0, 18);
    this.add(this.content);
    this.setScrollFactor(0).setDepth(7000).setVisible(false);
    scene.add.existing(this);
  }
  abstract render(): void;
  setTitle(t: string) { this.titleText.setText(t.toUpperCase()); }
  refresh() {
    hideTip();
    this.content.removeAll(true);
    this.render();
    pinUi(this);
  }
  open() {
    if (this.isOpen) { this.refresh(); return; }
    this.isOpen = true;
    this.setVisible(true);
    this.dim.setVisible(true);
    this.refresh();
    audio.play('open');
    this.y += 8;
    this.alpha = 0;
    this.scene.tweens.add({ targets: this as any, y: this.y - 8, alpha: 1, duration: 140, ease: 'Quad.out' });
    this.scene.events.emit('winchange');
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    hideTip();
    this.setVisible(false);
    this.dim.setVisible(false);
    audio.play('close');
    this.scene.events.emit('winchange');
  }
  // helpers for subclasses (coordinates inside the body)
  t(x: number, y: number, s: string, color: string = COL.cream, opts: { wrap?: number; align?: 'left' | 'center' | 'right' } = {}) {
    const o = T(this.scene, x, y, s, color, opts);
    this.content.add(o);
    return o;
  }
  btn(x: number, y: number, label: string, fn: () => void, opts: BtnOpts = {}) {
    const b = new Btn(this.scene, x, y, label, fn, opts);
    this.content.add(b);
    return b;
  }
  img(x: number, y: number, key: string, frame?: string | number) {
    const i = this.scene.add.image(x, y, key, frame as any);
    this.content.add(i);
    return i;
  }
  gfx() {
    const g = this.scene.add.graphics();
    this.content.add(g);
    return g;
  }
  hit(x: number, y: number, w: number, h: number, onClick: () => void, tipText?: () => string) {
    const z = this.scene.add.zone(x, y, w, h).setOrigin(0).setScrollFactor(0).setInteractive({ useHandCursor: true });
    z.on('pointerup', () => { audio.play('click'); onClick(); });
    if (tipText) tip(z, tipText);
    this.content.add(z);
    return z;
  }
}

export const fmt = (n: number) => `₡${Math.round(n).toLocaleString('en-US')}`;
export const pct = (p: number) => `${Math.round(p * 100)}%`;
export function hoursLabel(min: number) {
  const h = min / 60;
  if (h < 1) return `${Math.round(min)}m`;
  if (h < 24) return `${h.toFixed(h < 10 ? 1 : 0)}h`;
  return `${(h / 24).toFixed(1)}d`;
}
