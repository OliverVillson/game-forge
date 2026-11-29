/** Notification feed: stacked toasts in the bottom-left corner. */
import Phaser from 'phaser';
import { C, hex } from './paint';
import type { PortScene } from './port';
import { COL, T, panel } from './ui';

interface Toast { c: Phaser.GameObjects.Container; life: number; h: number }

export class Feed {
  scene: PortScene;
  items: Toast[] = [];
  constructor(scene: PortScene) { this.scene = scene; }
  push(msg: string, tone: 'good' | 'bad' | 'info' = 'info') {
    const s = this.scene;
    const color = tone === 'good' ? COL.good : tone === 'bad' ? COL.bad : COL.cream;
    const t = T(s, 8, 3, msg, color, { wrap: 196 });
    const h = Math.ceil(t.height) + 6;
    const g = s.add.graphics();
    panel(g, 0, 0, 206, h, { fill: hex(C.nav0), rivets: false });
    g.fillStyle(hex(tone === 'good' ? C.teal : tone === 'bad' ? C.rust : C.amber), 1).fillRect(1, 1, 3, h - 2);
    const c = s.add.container(4, 270, [g, t]).setScrollFactor(0).setDepth(10000).setAlpha(0);
    this.items.push({ c, life: 7, h });
    if (this.items.length > 5) { this.items[0].c.destroy(); this.items.shift(); }
    this.layout();
  }
  layout() {
    let y = 252;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      y -= it.h + 3;
      this.scene.tweens.add({ targets: it.c, y, alpha: 1, duration: 180 });
    }
  }
  update(dt: number) {
    let changed = false;
    for (const it of this.items) {
      it.life -= dt;
      if (it.life < 1) it.c.setAlpha(Math.max(0, it.life));
      if (it.life <= 0) { it.c.destroy(); changed = true; }
    }
    if (changed) { this.items = this.items.filter((i) => i.life > 0); this.layout(); }
  }
}
