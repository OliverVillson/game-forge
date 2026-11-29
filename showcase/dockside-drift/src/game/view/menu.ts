/** Title screen: Continue / New Game / Settings, over a drifting starfield. */
import Phaser from 'phaser';
import { deleteSave, hasSave } from '../../kit/view/save';
import { isTestMode } from '../../kit/view/testhook';
import { makeAllArt } from './art';
import { ensureShipTexture } from './art/ships';
import { audio } from './audio';
import { C, hex } from './paint';
import { Btn, COL, T, panel } from './ui';

export class MenuScene extends Phaser.Scene {
  stars!: Phaser.GameObjects.TileSprite;
  far!: Phaser.GameObjects.TileSprite;
  ships: { img: Phaser.GameObjects.Image; v: number }[] = [];
  settings!: Phaser.GameObjects.Container;
  t = 0;
  constructor() { super('Menu'); }
  create() {
    makeAllArt(this);
    if (isTestMode()) { this.scene.start('Port', { load: new URLSearchParams(location.search).has('load') }); return; }
    this.far = this.add.tileSprite(0, 0, 480, 270, 'stars_far').setOrigin(0).setScale(1);
    this.stars = this.add.tileSprite(0, 0, 480, 270, 'stars').setOrigin(0);
    this.add.image(360, 120, 'giant').setScale(2);
    // port silhouette along the bottom
    const g = this.add.graphics();
    g.fillStyle(hex(C.g0), 1).fillRect(0, 214, 480, 56);
    for (let x = 0; x < 480; x += 40) g.fillStyle(hex(C.g1), 1).fillRect(x + 4, 200 - ((x * 7) % 24), 28, 70);
    for (let x = 10; x < 480; x += 26) g.fillStyle(hex(C.amber), 1).fillRect(x, 220 - ((x * 3) % 18), 3, 2);
    g.fillStyle(hex(C.hazard), 1).fillRect(0, 214, 480, 1);
    this.add.image(64, 214, 'crane').setOrigin(0.5, 1);
    this.add.image(430, 214, 'crane').setOrigin(0.5, 1).setFlipX(true);
    const keys = [ensureShipTexture(this, { cls: 'mule', modules: [], paint: 1 }), ensureShipTexture(this, { cls: 'hauler', modules: [{ type: 'pod', tier: 1 }], paint: 2 }), ensureShipTexture(this, { cls: 'courier', modules: [{ type: 'engine', tier: 2 }], paint: 6 })];
    keys.forEach((k, i) => this.ships.push({ img: this.add.image(80 + i * 150, 300 + i * 60, k, 1).setScale(1), v: 18 + i * 8 }));
    // title
    const shadow = T(this, 240, 46, 'DOCKSIDE DRIFT', '#0b0a12', { size: 30, align: 'center' }).setOrigin(0.5);
    shadow.setPosition(242, 48);
    T(this, 240, 46, 'DOCKSIDE DRIFT', C.amber, { size: 30, align: 'center' }).setOrigin(0.5);
    T(this, 240, 72, 'A cozy space-logistics management game', COL.cream).setOrigin(0.5);
    T(this, 240, 82, 'Rustwater Port, edge of charted space', COL.dim).setOrigin(0.5);
    let y = 104;
    const start = (load: boolean) => {
      audio.unlock();
      audio.play('click');
      this.cameras.main.fadeOut(300, 14, 18, 36);
      this.time.delayedCall(320, () => this.scene.start('Port', { load }));
    };
    if (hasSave('dockside-drift')) {
      new Btn(this, 190, y, 'Continue', () => start(true), { w: 100, h: 16, hazard: true });
      y += 22;
    }
    new Btn(this, 190, y, 'New Game', () => { deleteSave('dockside-drift'); start(false); }, { w: 100, h: 16, hazard: !hasSave('dockside-drift') });
    y += 22;
    new Btn(this, 190, y, 'Settings', () => { audio.unlock(); this.showSettings(true); }, { w: 100, h: 16 });
    T(this, 240, 258, 'WASD/click to walk · E interact · Space pause · Esc menu', COL.dim).setOrigin(0.5);
    this.buildSettings();
    this.input.once('pointerdown', () => { audio.unlock(); audio.setMood('menu'); });
    this.cameras.main.fadeIn(400, 14, 18, 36);
  }

  buildSettings() {
    this.settings = this.add.container(140, 92).setDepth(100).setVisible(false);
    this.renderSettings();
  }
  renderSettings() {
    const c = this.settings;
    c.removeAll(true);
    const g = this.add.graphics();
    panel(g, 0, 0, 200, 112, { fill: hex(C.g1) });
    c.add(g);
    const s = audio.settings;
    c.add(T(this, 8, 6, 'SETTINGS', COL.amber));
    const row = (y: number, label: string, val: number, set: (v: number) => void) => {
      c.add(T(this, 8, y + 3, `${label}: ${Math.round(val * 100)}%`));
      c.add(new Btn(this, 136, y, '-', () => { set(Math.max(0, +(val - 0.1).toFixed(1))); this.renderSettings(); }, { w: 24 }));
      c.add(new Btn(this, 166, y, '+', () => { set(Math.min(1, +(val + 0.1).toFixed(1))); this.renderSettings(); audio.play('coin'); }, { w: 24 }));
    };
    row(20, 'Music', s.music, (v) => audio.setSettings({ music: v }));
    row(38, 'Sound', s.sfx, (v) => audio.setSettings({ sfx: v }));
    c.add(T(this, 8, 60, 'Text speed:'));
    ['Slow', 'Normal', 'Fast', 'Instant'].forEach((n, i) => c.add(new Btn(this, 8 + i * 47, 72, n, () => { audio.setSettings({ textSpeed: i }); this.renderSettings(); }, { w: 44, active: s.textSpeed === i })));
    c.add(new Btn(this, 8, 92, 'Done', () => this.showSettings(false), { w: 184, hazard: true }));
  }
  showSettings(on: boolean) { this.settings.setVisible(on); }

  update(_t: number, dms: number) {
    const dt = dms / 1000;
    this.t += dt;
    this.stars.tilePositionX += dt * 6;
    this.far.tilePositionX += dt * 2;
    for (const s of this.ships) {
      s.img.y -= s.v * dt;
      if (s.img.y < -60) { s.img.y = 320; s.img.x = 40 + Math.random() * 400; }
    }
  }
}
