/**
 * Desk-sim pieces for inspection games: draggable documents, stamps,
 * a rulebook panel and an end-of-day ledger screen. They are view widgets;
 * decisions (approve/deny) should still be sent to the sim as commands.
 */
import Phaser from 'phaser';
import { Button, Panel, text, theme } from './ui';
import { sfx } from './sfx';
import type { PixelText } from './font';

export interface DocField { label: string; value: string }

/** A paper document that can be dragged around the desk and brought to front on click. */
export class DeskDocument extends Phaser.GameObjects.Container {
  w: number;
  h: number;
  id: string;
  stampMark?: Phaser.GameObjects.Container;
  private static topDepth = 100;
  constructor(scene: Phaser.Scene, x: number, y: number, opts: { id: string; title: string; fields: DocField[]; w?: number; h?: number; paper?: number; ink?: string; imageKey?: string }) {
    super(scene, x, y);
    this.id = opts.id;
    this.w = opts.w ?? 110;
    this.h = opts.h ?? 80;
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRect(2, 2, this.w, this.h);
    g.fillStyle(opts.paper ?? 0xeee3c4, 1).fillRect(0, 0, this.w, this.h);
    g.lineStyle(1, 0x8a7a5a, 1).strokeRect(0.5, 0.5, this.w - 1, this.h - 1);
    this.add(g);
    const ink = opts.ink ?? '#3a2e24';
    this.add(text(scene, 4, 3, opts.title, { size: 8, color: ink, bold: true }));
    let fy = 15;
    const left = opts.imageKey ? 30 : 4;
    if (opts.imageKey && scene.textures.exists(opts.imageKey)) this.add(scene.add.image(4, 15, opts.imageKey).setOrigin(0));
    for (const f of opts.fields) {
      this.add(text(scene, left, fy, `${f.label}: ${f.value}`, { size: 6, color: ink, wrap: this.w - left - 4 }));
      fy += 9;
    }
    this.setSize(this.w, this.h);
    this.setInteractive(new Phaser.Geom.Rectangle(this.w / 2, this.h / 2, this.w, this.h), Phaser.Geom.Rectangle.Contains);
    scene.input.setDraggable(this);
    this.on('pointerdown', () => { this.setDepth(++DeskDocument.topDepth); sfx.play('paper'); });
    this.on('drag', (_p: Phaser.Input.Pointer, dx: number, dy: number) => this.setPosition(Math.round(dx), Math.round(dy)));
    scene.add.existing(this);
  }
  /** Put a stamp mark on the document (e.g. "APPROVED" in green). */
  stamp(label: string, color: number) {
    this.stampMark?.destroy();
    const c = this.scene.add.container(this.w / 2, this.h / 2 + 10).setAngle(-12);
    const t = text(this.scene, 0, 0, label, { size: 10, bold: true, color: Phaser.Display.Color.IntegerToColor(color).rgba }).setOrigin(0.5);
    const g = this.scene.add.graphics();
    g.lineStyle(2, color, 1).strokeRect(-t.width / 2 - 3, -t.height / 2 - 2, t.width + 6, t.height + 4);
    c.add([g, t]);
    this.add(c);
    this.stampMark = c;
    sfx.play('stamp');
  }
  /** True when this document overlaps a rectangle (e.g. dragged onto the counter). */
  overlaps(r: Phaser.Geom.Rectangle) {
    return Phaser.Geom.Intersects.RectangleToRectangle(new Phaser.Geom.Rectangle(this.x, this.y, this.w, this.h), r);
  }
}

/** A stamp button; calls onStamp with the document under it when pressed over one. */
export class StampTool extends Button {
  constructor(scene: Phaser.Scene, x: number, y: number, label: string, onStamp: () => void) {
    super(scene, x, y, label, onStamp, { w: 56, h: 16 });
  }
}

/** Slide-out rulebook with pages of text. Toggle with open()/close(). */
export class Rulebook extends Panel {
  private pages: string[];
  private page = 0;
  private bodyText: PixelText;
  private pageLabel: PixelText;
  constructor(scene: Phaser.Scene, x: number, y: number, pages: string[], opts: { w?: number; h?: number; title?: string } = {}) {
    super(scene, x, y, opts.w ?? 160, opts.h ?? 150);
    this.pages = pages;
    this.add(text(scene, 6, 4, opts.title ?? 'RULEBOOK', { size: 8, bold: true, color: '#e0a040' }));
    this.bodyText = text(scene, 6, 18, '', { size: 6, wrap: this.w - 12 });
    this.pageLabel = text(scene, this.w / 2, this.h - 14, '', { size: 6, color: theme.textDim }).setOrigin(0.5, 0);
    this.add([this.bodyText, this.pageLabel]);
    const prev = new Button(scene, 4, this.h - 18, '<', () => this.turn(-1), { w: 14 });
    const next = new Button(scene, this.w - 18, this.h - 18, '>', () => this.turn(1), { w: 14 });
    this.add([prev, next]);
    this.setDepth(5000);
    this.turn(0);
  }
  setPages(pages: string[]) { this.pages = pages; this.page = 0; this.turn(0); }
  turn(d: number) {
    this.page = Phaser.Math.Clamp(this.page + d, 0, Math.max(0, this.pages.length - 1));
    this.bodyText.setText(this.pages[this.page] ?? '');
    this.pageLabel.setText(`${this.page + 1}/${Math.max(1, this.pages.length)}`);
    if (d !== 0) sfx.play('paper');
  }
}

export interface LedgerLine { label: string; amount: number }

/** End-of-day summary screen: income and costs, total, and a continue button. */
export class Ledger extends Panel {
  constructor(scene: Phaser.Scene, title: string, lines: LedgerLine[], onContinue: () => void) {
    const w = 220;
    const h = 40 + lines.length * 11 + 30;
    super(scene, (scene.scale.width - w) / 2, (scene.scale.height - h) / 2, w, h);
    this.add(text(scene, w / 2, 6, title, { size: 10, bold: true, color: '#e0a040' }).setOrigin(0.5, 0));
    let y = 24;
    let total = 0;
    for (const l of lines) {
      total += l.amount;
      this.add(text(scene, 10, y, l.label, { size: 8 }));
      this.add(text(scene, w - 10, y, `${l.amount >= 0 ? '+' : ''}${l.amount}`, { size: 8, color: l.amount >= 0 ? theme.good : theme.bad }).setOrigin(1, 0));
      y += 11;
    }
    const g = scene.add.graphics();
    g.lineStyle(1, theme.border, 1).lineBetween(10, y + 2, w - 10, y + 2);
    this.add(g);
    this.add(text(scene, 10, y + 5, 'TOTAL', { size: 8, bold: true }));
    this.add(text(scene, w - 10, y + 5, `${total >= 0 ? '+' : ''}${total}`, { size: 8, bold: true, color: total >= 0 ? theme.good : theme.bad }).setOrigin(1, 0));
    this.add(new Button(scene, w / 2 - 30, h - 20, 'Continue', () => { this.destroy(); onContinue(); }, { w: 60 }));
    this.setDepth(9800).setScrollFactor(0);
  }
}
