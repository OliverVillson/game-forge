/** Dialogue box with portrait, hearts, typewriter text and gifting. */
import Phaser from 'phaser';
import type { GameEvent } from '../../../kit/sim';
import { giftName, TREATS, CARGO } from '../../sim/data';
import { NPCS, hearts, type NpcId } from '../../sim/npcs';
import { has } from '../../sim/rules';
import { audio } from '../audio';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { Btn, COL, T, panel } from '../ui';

const REACT = {
  love: ['Oh! I LOVE this. You remembered?!', 'This is perfect. Truly perfect.'],
  like: ['That is lovely, thank you.', 'Oh, nice! Thank you, friend.'],
  neutral: ['Oh. Thanks!', 'Hm, a gift. That is kind.'],
  dislike: ['...I will pretend I like this.', 'Ah. Hm. Well. It is the thought that counts?'],
};

export class DialogBox {
  scene: PortScene;
  root: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  portrait: Phaser.GameObjects.Sprite;
  name: ReturnType<typeof T>;
  body: ReturnType<typeof T>;
  hearts: Phaser.GameObjects.Image[] = [];
  buttons: Phaser.GameObjects.Container;
  isOpen = false;
  npc: NpcId | null = null;
  lines: string[] = [];
  full = '';
  shown = 0;
  onDone: (() => void) | null = null;
  tutorial = false;
  giftMode = false;

  constructor(scene: PortScene) {
    this.scene = scene;
    this.root = scene.add.container(10, 186).setScrollFactor(0).setDepth(7500).setVisible(false);
    this.g = scene.add.graphics();
    panel(this.g, 0, 0, 460, 78, { fill: hex(C.g1) });
    this.g.fillStyle(hex(C.nav0), 1).fillRect(6, 6, 56, 66);
    this.g.fillStyle(hex(C.amber), 0.18).fillRect(6, 40, 56, 32);
    this.root.add(this.g);
    this.portrait = scene.add.sprite(34, 70, 'npc_krrsh', 0).setOrigin(0.5, 1).setScale(2);
    this.root.add(this.portrait);
    this.name = T(scene, 70, 6, '', COL.amber);
    this.root.add(this.name);
    for (let i = 0; i < 5; i++) { const h = scene.add.image(400 + i * 11, 10, 'i_heart_e'); this.hearts.push(h); this.root.add(h); }
    this.body = T(scene, 70, 20, '', COL.cream, { wrap: 382 });
    this.root.add(this.body);
    this.buttons = scene.add.container(0, 0);
    this.root.add(this.buttons);
    const z = scene.add.zone(0, 0, 460, 78).setOrigin(0).setInteractive();
    z.on('pointerup', () => this.advance());
    this.root.addAt(z, 1);
  }

  talk(id: NpcId) {
    this.npc = id;
    this.scene.send({ type: 'talk', npc: id });
  }

  onSimEvent(e: GameEvent) {
    if (e.type === 'talk') {
      const id = e.npc as NpcId;
      const lines = [`${NPCS[id].name}: ${e.line}`];
      if (e.scene) lines.push(...(e.scene as string[]));
      if (e.perk) lines.push(`(${NPCS[id].name} is now a close friend. Perk: ${NPCS[id].perk})`);
      if ((e.gained as number) > 0) audio.play('heart');
      this.show(id, lines, null);
    }
    if (e.type === 'gift') {
      const id = e.npc as NpcId;
      const r = e.reaction as keyof typeof REACT;
      audio.play(r === 'dislike' ? 'error' : 'heart');
      this.show(id, [`${NPCS[id].name}: ${REACT[r][Math.floor(Math.random() * 2)]}  (${giftName(e.item as string)}, ${(e.pts as number) > 0 ? '+' : ''}${e.pts} friendship)`], null);
    }
  }

  show(id: NpcId, lines: string[], onDone: (() => void) | null, tutorial = false) {
    this.npc = id;
    this.lines = [...lines];
    this.onDone = onDone;
    this.tutorial = tutorial;
    this.giftMode = false;
    this.isOpen = true;
    this.root.setVisible(true);
    this.portrait.setTexture(`npc_${id}`, 0).play(`npc_${id}_idle`);
    const d = NPCS[id];
    this.name.setText(`${d.name.toUpperCase()}  ·  ${d.title}, ${d.species}`);
    this.updateHearts();
    this.nextLine();
    this.scene.updateModal();
  }

  updateHearts() {
    if (!this.npc) return;
    const h = hearts(this.scene.s, this.npc);
    this.hearts.forEach((img, i) => img.setTexture(i < h ? 'i_heart' : 'i_heart_e'));
  }

  nextLine() {
    this.full = this.lines.shift() ?? '';
    this.shown = 0;
    this.body.setText('');
    this.drawButtons(false);
  }

  drawButtons(done: boolean) {
    this.buttons.removeAll(true);
    if (!done) return;
    const sc = this.scene;
    if (this.lines.length) {
      this.buttons.add(new Btn(sc, 392, 60, 'Next', () => this.advance(), { w: 60, h: 12, hazard: true }));
      return;
    }
    if (!this.tutorial && this.npc) {
      this.buttons.add(new Btn(sc, 320, 60, 'Give gift', () => this.giftMenu(), { w: 64, h: 12, tip: () => this.giftTip() }));
    }
    this.buttons.add(new Btn(sc, 392, 60, this.tutorial ? 'Got it' : 'Bye', () => this.close(), { w: 60, h: 12, hazard: this.tutorial }));
  }

  giftTip() {
    if (!this.npc) return '';
    const s = this.scene.s;
    const d = NPCS[this.npc];
    const known = has(s, 'xen2') ? [...d.loves, ...d.likes, ...d.dislikes] : s.npcs[this.npc].known;
    const parts: string[] = [];
    const names = (l: string[]) => l.filter((x) => known.includes(x)).map(giftName).join(', ');
    if (names(d.loves)) parts.push(`Loves: ${names(d.loves)}`);
    if (names(d.likes)) parts.push(`Likes: ${names(d.likes)}`);
    if (names(d.dislikes)) parts.push(`Dislikes: ${names(d.dislikes)}`);
    return parts.length ? parts.join('\n') : 'Gift preferences unknown. Try gifts, or research Species Studies.';
  }

  giftMenu() {
    const sc = this.scene;
    const s = sc.s;
    this.giftMode = true;
    this.buttons.removeAll(true);
    const items = Object.entries(s.stock).filter(([, n]) => n > 0);
    if (!items.length) {
      this.body.setText('You have nothing to give. Buy treats at the Market, or keep some cargo in the warehouse.');
      this.buttons.add(new Btn(sc, 392, 60, 'Back', () => this.close(), { w: 60, h: 12 }));
      return;
    }
    this.body.setText(s.npcs[this.npc!].giftedDay === sc.sim.clock.day ? 'You already gave a gift today.' : 'Pick a gift:');
    items.slice(0, 12).forEach(([id, n], i) => {
      const icon = id in TREATS ? `i_t_${id}` : `i_c_${id}`;
      const x = 70 + (i % 6) * 64, y = 34 + Math.floor(i / 6) * 14;
      const b = new Btn(sc, x, y, `${n}`, () => { sc.send({ type: 'gift', npc: this.npc, item: id }); }, { w: 60, h: 12, icon, tip: giftName(id) + (id in CARGO ? ' (cargo)' : '') });
      this.buttons.add(b);
    });
    this.buttons.add(new Btn(sc, 392, 62, 'Back', () => { this.giftMode = false; this.body.setText(''); this.drawButtons(true); }, { w: 60, h: 12 }));
  }

  advance() {
    if (!this.isOpen || this.giftMode) return;
    if (this.shown < this.full.length) { this.shown = this.full.length; this.body.setText(this.full); this.drawButtons(true); return; }
    if (this.lines.length) { this.nextLine(); return; }
  }

  close() {
    this.isOpen = false;
    this.root.setVisible(false);
    const cb = this.onDone;
    this.onDone = null;
    this.npc = null;
    this.scene.updateModal();
    cb?.();
  }

  update(dt: number) {
    if (!this.isOpen || this.giftMode) return;
    if (this.shown < this.full.length) {
      const cps = [25, 50, 100, 400][this.scene.textSpeed] ?? 50;
      const before = Math.floor(this.shown);
      this.shown = Math.min(this.full.length, this.shown + cps * dt);
      if (Math.floor(this.shown) > before && Math.floor(this.shown) % 3 === 0) audio.play('blip');
      this.body.setText(this.full.slice(0, Math.floor(this.shown)));
      if (this.shown >= this.full.length) this.drawButtons(true);
    }
    this.updateHearts();
  }
}
