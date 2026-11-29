/** Thin HUD: clock + speed, news ticker, credits/Data/Heat/rep/research, and window buttons. */
import Phaser from 'phaser';
import { FACTIONS, FACTION_IDS, RESEARCH_BY_ID, REP_TIER_NAMES, repTier } from '../sim/data';
import { heatFloor, researchMinutes, upkeep } from '../sim/rules';
import { audio } from './audio';
import { C, hex } from './paint';
import type { PortScene } from './port';
import { Btn, COL, T, bar, fmt, panel, tip } from './ui';

const TUT = [
  'Talk with Krrsh',
  'Open the Contract Board (C) and launch the marked job',
  'Watch the Starmap (M). Something is coming up...',
  'Wait for Old Bessie to dock and get paid',
  'Buy a first upgrade at the Upgrade Bay (U)',
  'Build the R&D Lab at the Port Office (O), from day 2',
];

export class Hud {
  scene: PortScene;
  root: Phaser.GameObjects.Container;
  clockText: ReturnType<typeof T>;
  credText: ReturnType<typeof T>;
  dataText: ReturnType<typeof T>;
  relicText: ReturnType<typeof T>;
  relicIcon: Phaser.GameObjects.Image;
  g: Phaser.GameObjects.Graphics;
  speedBtns: Btn[] = [];
  shown = 0;
  tickTimer = 0;
  objective: Phaser.GameObjects.Container;
  objText: ReturnType<typeof T>;
  objG: Phaser.GameObjects.Graphics;
  news: ReturnType<typeof T>;
  newsMask: Phaser.GameObjects.Graphics;
  newsX = 0;
  resText: ReturnType<typeof T>;
  skip: Btn;

  constructor(scene: PortScene) {
    this.scene = scene;
    this.shown = scene.s.credits;
    const add = <T2 extends Phaser.GameObjects.GameObject>(o: T2) => { this.root.add(o); return o; };
    this.root = scene.add.container(0, 0).setScrollFactor(0).setDepth(6000);
    this.g = add(scene.add.graphics());
    // clock
    add(scene.add.image(9, 9, 'i_clock'));
    this.clockText = add(T(scene, 17, 5, ''));
    const sp: [string, number, string][] = [['i_pause', 0, 'Pause (Space)'], ['i_play1', 1, 'Normal speed (1)'], ['i_play2', 2, 'Fast (2)'], ['i_play4', 4, 'Fastest (3)']];
    sp.forEach(([icon, speed, tipText], i) => {
      const b = new Btn(scene, 4 + i * 15, 18, '', () => scene.setSpeed(speed), { w: 13, h: 11, icon, tip: tipText });
      (b.list.find((c) => c instanceof Phaser.GameObjects.Image) as Phaser.GameObjects.Image)?.setX(6);
      this.speedBtns.push(b);
      this.root.add(b);
    });
    const end = new Btn(scene, 66, 18, 'End day', () => this.scene.win.open('endday'), { h: 11, tip: 'Wrap up the shift and sleep (saves the game)' });
    this.root.add(end);
    // money etc (right)
    add(scene.add.image(332, 9, 'i_credits'));
    this.credText = add(T(scene, 340, 5, ''));
    tip(add(scene.add.zone(326, 2, 66, 14).setOrigin(0).setInteractive()), () => { const u = upkeep(scene.s); return `Credits. Daily upkeep forecast: ${fmt(u.total)} (berths ${fmt(u.berths)}, crew ${fmt(u.crew)}, managers ${fmt(u.managers)}, captains ${fmt(u.captains)}${u.discount ? `, Mira-Vel saves ${fmt(u.discount)}` : ''}).`; });
    add(scene.add.image(400, 9, 'i_data'));
    this.dataText = add(T(scene, 408, 5, ''));
    tip(add(scene.add.zone(394, 2, 36, 14).setOrigin(0).setInteractive()), () => 'Data: earned from deliveries, anomaly scans, salvage and Syndicate gossip. Spent on research.');
    this.relicIcon = add(scene.add.image(440, 9, 'i_relic'));
    this.relicText = add(T(scene, 448, 5, ''));
    tip(add(scene.add.zone(434, 2, 40, 14).setOrigin(0).setInteractive()), () => 'Xeno-Relics: rare alien artifacts needed for top research.');
    // heat + rep + research (second row right)
    add(scene.add.image(332, 23, 'i_heat'));
    tip(add(scene.add.zone(326, 17, 64, 12).setOrigin(0).setInteractive()), () => `Heat ${Math.round(scene.s.heat)}/100: customs attention. Rises with contraband and failed inspections, cools ${3}+ a day.${heatFloor(scene.s) ? ` Shadow Ops research keeps it at least ${heatFloor(scene.s)}.` : ''} Above 60: raids.`);
    FACTION_IDS.forEach((f, i) => {
      const z = add(scene.add.zone(394 + i * 21, 17, 20, 12).setOrigin(0).setInteractive());
      tip(z, () => `${FACTIONS[f].name}: ${Math.round(scene.s.rep[f])} rep (${REP_TIER_NAMES[repTier(scene.s.rep[f])]})`);
    });
    add(scene.add.image(332, 37, 'i_flask'));
    this.resText = add(T(scene, 380, 33, '', COL.dim));
    tip(add(scene.add.zone(326, 31, 150, 12).setOrigin(0).setInteractive()), () => {
      const a = scene.s.research.active;
      if (!scene.s.buildings.rdlab) return 'Research: build the R&D Lab first (Port Office).';
      if (!a.length) return 'Research: the lab is idle. Press R to pick a project.';
      return a.map((x) => `${RESEARCH_BY_ID[x.id].name}: ${Math.floor((x.progress / researchMinutes(scene.s, RESEARCH_BY_ID[x.id])) * 100)}%`).join('\n');
    });
    // window buttons (bottom right)
    const btns: [string, string, string, string][] = [
      ['i_ledger', 'board', 'C', 'Contract Board (C)'], ['i_ship', 'fleet', 'F', 'Fleet (F)'], ['i_map', 'map', 'M', 'Starmap (M)'],
      ['i_flask', 'research', 'R', 'Research tree (R)'], ['i_ledger', 'ledger', 'L', 'Ledger (L)'], ['i_office', 'office', 'O', 'Port Office (O)'], ['i_gear', 'menu', '', 'Menu and settings (Esc)'],
    ];
    btns.forEach(([icon, win, key, t], i) => {
      const b = new Btn(scene, 480 - 4 - (btns.length - i) * 17, 254, '', () => scene.win.open(win as any), { w: 15, h: 13, icon, tip: t });
      (b.list.find((c) => c instanceof Phaser.GameObjects.Image) as Phaser.GameObjects.Image)?.setX(7);
      if (key) { const k = T(scene, 9, -6, key, COL.hazard); b.add(k); }
      this.root.add(b);
    });
    // news ticker
    this.newsMask = scene.make.graphics({}, false);
    this.newsMask.fillStyle(0xffffff).fillRect(194, 3, 124, 11);
    this.news = add(T(scene, 320, 5, '', COL.amber));
    this.news.setMask(this.newsMask.createGeometryMask());
    this.setNews(scene.s.news.map((n) => n.text).join('  •  '));
    // tutorial objective
    this.objG = scene.add.graphics();
    this.objText = T(scene, 6, 4, '', COL.hazard);
    this.skip = new Btn(scene, 0, 2, 'Skip tutorial', () => { scene.send({ type: 'skipTutorial' }); this.refresh(); }, { h: 11, tip: 'Skip the tutorial (you can still do everything yourself)' });
    this.objective = scene.add.container(4, 34, [this.objG, this.objText, this.skip]).setScrollFactor(0).setDepth(6000);
    this.refresh();
  }

  setNews(s: string) {
    this.news.setText(`NEWS: ${s}`);
    this.newsX = 320;
  }

  refresh() {
    const s = this.scene.s;
    this.speedBtns.forEach((b, i) => b.setActive2([0, 1, 2, 4][i] === this.scene.speed));
    const t = s.tutorial;
    const showObj = !t.done && t.step < TUT.length;
    this.objective.setVisible(showObj);
    if (showObj) {
      this.objText.setText(`★ ${TUT[t.step]}`.replace('★', '>'));
      const w = Math.ceil(this.objText.width) + 12;
      this.objG.clear();
      panel(this.objG, 0, 0, w, 15, { fill: hex(C.nav0), rivets: false });
      this.skip.setX(w + 4);
    }
  }

  update(dt: number) {
    const s = this.scene.s;
    const clock = this.scene.sim.clock;
    this.clockText.setText(`Day ${clock.day} · ${clock.season.split(' ')[0]} ${clock.dayOfSeason} · ${clock.label}${this.scene.speed === 0 || this.scene.modalPause ? '  ‖' : ''}`);
    // credits tick-up
    const diff = s.credits - this.shown;
    if (Math.abs(diff) >= 1) {
      const step = Math.sign(diff) * Math.max(1, Math.ceil(Math.abs(diff) * Math.min(1, dt * 6)));
      this.shown += Math.abs(step) > Math.abs(diff) ? diff : step;
      this.tickTimer -= dt;
      if (this.tickTimer <= 0 && diff > 0) { audio.play('tick'); this.tickTimer = 0.05; }
    }
    this.credText.setText(fmt(this.shown)).setColor(diff > 0 ? COL.good : diff < 0 ? COL.bad : s.credits < 0 ? COL.bad : COL.hazard);
    this.dataText.setText(String(s.data)).setColor(COL.cyan);
    this.relicText.setText(String(s.relics)).setColor('#9C7BC4');
    this.relicIcon.setAlpha(s.relics ? 1 : 0.35);
    // ticker
    this.newsX -= dt * 22;
    if (this.newsX < 194 - this.news.width) this.newsX = 320;
    this.news.setX(Math.round(this.newsX));

    const g = this.g;
    g.clear();
    panel(g, 2, 2, 186, 30, { fill: hex(C.g1) });
    panel(g, 192, 2, 128, 14, { fill: hex(C.nav0), inset: true, rivets: false });
    panel(g, 324, 2, 154, 42, { fill: hex(C.g1) });
    // heat bar
    const heat = s.heat / 100;
    bar(g, 340, 21, 48, 4, heat, heat > 0.6 ? hex(C.rust) : heat > 0.3 ? hex(C.amber) : hex(C.teal));
    // rep pips
    FACTION_IDS.forEach((f, i) => {
      const x = 396 + i * 21;
      const tier = repTier(s.rep[f]);
      g.fillStyle(hex(FACTIONS[f].color), 1).fillRect(x, 20, 5, 6);
      g.fillStyle(hex(C.ink), 1).fillRect(x - 1, 19, 7, 1).fillRect(x - 1, 26, 7, 1);
      for (let k = 0; k < 3; k++) g.fillStyle(k < tier ? hex(C.hazard) : hex(C.g0), 1).fillRect(x + 7 + k * 3, 22, 2, 2);
    });
    // research
    const a = s.research.active[0];
    if (a) {
      const def = RESEARCH_BY_ID[a.id];
      bar(g, 340, 35, 36, 4, a.progress / researchMinutes(s, def), hex(C.cyan));
      this.resText.setText(def.name.length > 16 ? def.name.slice(0, 15) + '.' : def.name);
    } else {
      bar(g, 340, 35, 36, 4, 0, hex(C.cyan));
      this.resText.setText(s.buildings.rdlab ? 'Lab idle' : 'No lab yet');
    }
    if (s.research.active.length > 1) g.fillStyle(hex(C.cyan), 1).fillRect(377, 35, 2, 4);
  }
}
