/** Travel event cards: vignette art, story text, choices with odds, then the outcome. */
import Phaser from 'phaser';
import { EVENT_BY_ID, eventText, evCtx } from '../../sim/events';
import { choiceOdds } from '../../sim/travel';
import { bribeCost, inspectionChance, hasMgr } from '../../sim/rules';
import type { PendingEvent } from '../../sim/state';
import { LOCS } from '../../sim/data';
import { audio } from '../audio';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { Btn, COL, T, fmt, panel, pct, pinUi } from '../ui';

export class EventCard {
  scene: PortScene;
  root: Phaser.GameObjects.Container;
  dim: Phaser.GameObjects.Rectangle;
  isOpen = false;
  current: PendingEvent | null = null;
  constructor(scene: PortScene) {
    this.scene = scene;
    this.dim = scene.add.rectangle(0, 0, 480, 270, 0x07060c, 0.6).setOrigin(0).setScrollFactor(0).setDepth(7999).setInteractive().setVisible(false);
    this.root = scene.add.container(0, 0).setScrollFactor(0).setDepth(8000).setVisible(false);
  }

  show(p: PendingEvent) {
    const s = this.scene.s;
    const ship = s.ships.find((x) => x.id === p.shipId);
    const e = EVENT_BY_ID[p.eventId];
    if (!ship || !ship.trip || !e) return;
    this.current = p;
    this.outcome = false;
    this.isOpen = true;
    this.scene.updateModal();
    audio.play('event');
    const c = evCtx(s, ship);
    const sc = this.scene;
    this.root.removeAll(true);
    const W = 300, X = 90, Y = 10;
    const g = sc.add.graphics();
    panel(g, 0, 0, W, 250, { fill: hex(C.g1), hazard: !!e.tense });
    g.fillStyle(hex(C.g0), 1).fillRect(1, 2, W - 2, 13);
    this.root.add(g);
    this.root.add(T(sc, 8, 5, e.title.toUpperCase(), e.tense ? COL.bad : COL.amber));
    this.root.add(T(sc, 8, 17, `${ship.name} → ${LOCS[ship.trip.dest].name}`, COL.dim));
    const v = sc.add.image(W / 2, 28, `v_${e.art}`).setOrigin(0.5, 0).setScale(2);
    this.root.add(v);
    sc.tweens.add({ targets: v, y: 30, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    const body = T(sc, 10, 146, eventText(e, c), COL.cream, { wrap: W - 20 });
    this.root.add(body);
    let y = 148 + Math.ceil(body.height) + 6;
    if (p.eventId === 'inspection') {
      const chance = inspectionChance(s, ship, ship.trip.dest, ship.trip.route);
      const info = T(sc, 10, y, `Bribe: ${fmt(bribeCost(s))}${s.buildings.bribedesk ? '' : ' (needs Bribe Desk)'}   Heat: ${Math.round(s.heat)}${hasMgr(s, 'pib') ? `   Route scan odds: ${pct(chance)}` : ''}`, COL.dim, { wrap: W - 20 });
      this.root.add(info);
      y += Math.ceil(info.height) + 4;
    }
    e.choices.forEach((ch, i) => {
      const odds = choiceOdds(c, p.eventId, i);
      const req = ch.req?.(c) ?? null;
      const label = `${ch.label}${odds != null ? `  (${pct(odds)})` : ''}${req ? `  [${req}]` : ''}`;
      const b = new Btn(sc, 10, y, label, () => this.choose(i), { w: W - 20, h: 14, disabled: !!req, hazard: i === 0 && !req && !e.tense });
      this.root.add(b);
      y += 16;
    });
    this.resize(y + 4);
    pinUi(this.root);
    this.root.setPosition(X, Math.max(2, Y + (250 - (y + 4)) / 2));
    this.root.setVisible(true).setAlpha(0);
    this.dim.setVisible(true);
    sc.tweens.add({ targets: this.root, alpha: 1, duration: 160 });
  }

  outcome = false;

  resize(h: number) {
    const g = this.root.list[0] as Phaser.GameObjects.Graphics;
    g.clear();
    const e = this.current ? EVENT_BY_ID[this.current.eventId] : null;
    panel(g, 0, 0, 300, h, { fill: hex(C.g1), hazard: !!e?.tense });
    g.fillStyle(hex(C.g0), 1).fillRect(1, 2, 298, 13);
  }

  choose(i: number) {
    const p = this.current;
    if (!p) return;
    const sc = this.scene;
    const before = sc.s.log.length;
    const r = sc.sim.send({ type: 'resolveEvent', uid: p.uid, choice: i });
    if (!r.ok) { sc.feed.push(r.error, 'bad'); audio.play('error'); return; }
    void before;
    // find the outcome text from the resolved event
    const ev = sc.sim.drainEvents();
    let text = '';
    let success = true;
    for (const e of ev) {
      if (e.type === 'eventResolved') { text = e.text as string; success = e.success as boolean; }
      sc.onSimEvent(e);
    }
    this.showOutcome(text, success);
  }

  showOutcome(text: string, success: boolean) {
    this.outcome = true;
    const sc = this.scene;
    // keep the header and art, replace text and buttons
    for (const o of this.root.list.slice(4)) this.root.remove(o, true);
    audio.play(success ? 'coin' : 'error');
    const t = T(sc, 10, 146, text, success ? COL.good : COL.bad, { wrap: 280 });
    this.root.add(t);
    const y = 152 + Math.ceil(t.height) + 4;
    this.root.add(new Btn(sc, 10, y, 'Continue', () => this.close(), { w: 280, h: 14, hazard: true }));
    this.resize(y + 20);
    pinUi(this.root);
    sc.refreshUi();
  }

  /** Close the card if its event was resolved some other way (for example by Krrsh or a test). */
  sync() {
    if (this.isOpen && this.current && !this.outcome && !this.scene.s.pending.some((x) => x.uid === this.current!.uid)) this.close();
  }

  close() {
    this.isOpen = false;
    this.current = null;
    this.root.setVisible(false);
    this.dim.setVisible(false);
    this.scene.updateModal();
  }
}
