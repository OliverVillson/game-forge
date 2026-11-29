/** Port Office: berths, loans, port buildings, the Port Charter, the Station Deed and the Cargo Regatta. */
import Phaser from 'phaser';
import type { GameEvent } from '../../../kit/sim';
import { BUILDINGS, BUILDING_IDS, CHARTER, N } from '../../sim/data';
import { allCharter, berthPrice, buildingLocked, charterDone, charterProgress, shipStats } from '../../sim/rules';
import { ensureShipTexture } from '../art/ships';
import { audio } from '../audio';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { COL, Win, bar, fmt, panel } from '../ui';

type Tab = 'berths' | 'build' | 'charter' | 'regatta';

export class OfficeWin extends Win {
  scene: PortScene;
  tab: Tab = 'berths';
  race: { mine: number; rivals: number[]; t: number; place: number; shipId: number } | null = null;
  raceSprites: Phaser.GameObjects.Image[] = [];
  constructor(scene: PortScene) { super(scene, 'Port Office', 446, 236); this.scene = scene; }
  setArg(a: unknown) { if (typeof a === 'string') this.tab = a as Tab; }

  render() {
    const sc = this.scene;
    const s = sc.s;
    const tabs: [Tab, string][] = [['berths', 'Berths & loans'], ['build', 'Build'], ['charter', 'Port Charter']];
    if (s.regatta && s.regatta.day === sc.sim.clock.day) tabs.push(['regatta', 'Cargo Regatta!']);
    tabs.forEach(([t, n], i) => this.btn(4 + i * 92, 0, n, () => { this.tab = t; this.refresh(); }, { w: 88, h: 12, active: this.tab === t, hazard: t === 'regatta' && this.tab !== t }));
    if (this.tab === 'regatta' && !tabs.some((t) => t[0] === 'regatta')) this.tab = 'berths';
    if (this.tab === 'berths') this.berths();
    if (this.tab === 'build') this.build();
    if (this.tab === 'charter') this.charter();
    if (this.tab === 'regatta') this.regatta();
  }

  berths() {
    const sc = this.scene;
    const s = sc.s;
    const g = this.gfx();
    this.t(6, 18, `Berths owned: ${s.berths}/${N.maxBerths}   Ships: ${s.ships.length}`, COL.amber);
    for (let i = 0; i < 8; i++) {
      const x = 6 + i * 54;
      const own = i < s.berths;
      panel(g, x, 32, 50, 30, { fill: own ? hex(C.g2) : hex(C.g0), rivets: false });
      const ship = s.ships.find((sh) => sh.berth === i);
      this.t(x + 4, 35, `#${i + 1}`, own ? COL.hazard : COL.dim);
      this.t(x + 4, 46, own ? (ship ? ship.name.slice(0, 7) : 'empty') : 'lease', own ? COL.cream : COL.dim);
      if (s.lockedBerth === i && s.lockedUntilDay >= sc.sim.clock.day) this.t(x + 26, 35, 'LOCK', COL.bad);
    }
    const price = berthPrice(s);
    const full = s.berths >= N.maxBerths;
    this.btn(6, 68, full ? 'All 8 berths owned' : `Lease berth #${s.berths + 1} for ${fmt(price)}`, () => sc.send({ type: 'buyBerth' }), { w: 200, h: 16, hazard: !full && s.credits >= price, disabled: full || s.credits < price });
    // loans
    panel(g, 6, 94, 434, 52, { fill: hex(C.g0), inset: true, rivets: false });
    this.t(12, 98, 'Port Authority loans', COL.amber);
    if (s.loan) {
      this.t(12, 110, `You owe ${fmt(s.loan.amount)}, due day ${s.loan.dueDay}. Overdue loans are collected from your account.`, COL.cream, { wrap: 420 });
      this.btn(12, 128, 'Repay all', () => sc.send({ type: 'repayLoan' }), { w: 90, h: 13, disabled: s.credits <= 0 });
      this.btn(108, 128, 'Repay ₡500', () => sc.send({ type: 'repayLoan', amount: 500 }), { w: 90, h: 13, disabled: s.credits <= 0 });
    } else {
      const can = s.credits < N.loanOfferBelow * 3;
      this.t(12, 110, can ? `Running low? Borrow ${fmt(N.loanAmount)}, repay ${fmt(N.loanAmount * (1 + N.loanInterest))} within ${N.loanDays} days. An easy scrap run is always on the board too.` : 'No loans needed: your books look healthy. (Offered when you are short on credits.)', COL.dim, { wrap: 420 });
      if (can) this.btn(12, 128, `Take loan ${fmt(N.loanAmount)}`, () => sc.send({ type: 'takeLoan' }), { w: 120, h: 13, hazard: true });
    }
    this.btn(6, 154, 'End the shift (sleep and save)', () => sc.win.open('endday'), { w: 200, h: 16 });
    this.t(6, 176, `Station Deed: restore all 7 Charter bundles, then buy the deed for ${fmt(N.deedPrice)} and rename the port.`, COL.dim, { wrap: 430 });
  }

  build() {
    const sc = this.scene;
    const s = sc.s;
    const g = this.gfx();
    BUILDING_IDS.forEach((b, i) => {
      const d = BUILDINGS[b];
      const y = 16 + i * 28;
      g.fillStyle(i % 2 ? hex(C.g1) : hex(C.g0), 1).fillRect(4, y, 436, 27);
      const built = s.buildings[b];
      this.t(10, y + 4, d.name, built ? COL.good : COL.amber);
      this.t(10, y + 14, d.desc, COL.cream);
      const why = buildingLocked(s, b, sc.sim.clock.day);
      if (built) this.t(432, y + 9, 'BUILT', COL.good).setOrigin(1, 0);
      else this.btn(340, y + 7, why ? why.replace('available ', '') : `Build ${fmt(d.price)}`, () => sc.send({ type: 'build', building: b }), { w: 96, h: 13, hazard: !why && s.credits >= d.price, disabled: !!why || s.credits < d.price, tip: why ?? '' });
    });
  }

  charter() {
    const sc = this.scene;
    const s = sc.s;
    const g = this.gfx();
    this.t(6, 16, 'Restore the old port, section by section. Each bundle changes the deck and pays a reward.', COL.dim);
    CHARTER.forEach((c, i) => {
      const y = 28 + i * 23;
      const done = s.charter.includes(c.id);
      const ready = !done && charterDone(s, c.id);
      g.fillStyle(i % 2 ? hex(C.g1) : hex(C.g0), 1).fillRect(4, y, 436, 22);
      this.t(10, y + 2, c.name, done ? COL.good : COL.amber);
      this.t(10, y + 12, `${c.desc}  ·  ${c.reward}`, COL.dim);
      const [a, b] = charterProgress(s, c.id);
      bar(g, 262, y + 9, 80, 4, a / b, done ? hex(C.teal) : hex(C.amber));
      this.t(262, y + 1, `${a}/${b}`, COL.dim);
      if (done) this.t(432, y + 7, 'RESTORED', COL.good).setOrigin(1, 0);
      else this.btn(350, y + 4, ready ? 'Claim!' : 'In progress', () => sc.send({ type: 'claimCharter', id: c.id }), { w: 84, h: 13, hazard: ready, disabled: !ready });
    });
    const y = 28 + CHARTER.length * 23 + 2;
    if (s.deedOwned) this.t(10, y + 2, `You own the station: ${s.portName}.`, COL.good);
    else {
      const ok = allCharter(s) && s.credits >= N.deedPrice;
      this.btn(6, y, allCharter(s) ? `Buy the Station Deed (${fmt(N.deedPrice)})` : `Station Deed: restore all bundles first (${s.charter.length}/7)`, () => {
        sc.win.prompt.ask('Name your port:', 'Rustwater Port', (v) => sc.send({ type: 'buyDeed', name: v }));
      }, { w: 434, h: 16, hazard: ok, disabled: !ok });
    }
  }

  regatta() {
    const sc = this.scene;
    const s = sc.s;
    const r = s.regatta!;
    const g = this.gfx();
    this.t(6, 16, 'Cargo Regatta! Haulers race three laps around the gas giant. Entry ₡200. Prizes: ₡1,500 + a Xeno-Relic, ₡600, ₡250.', COL.amber, { wrap: 430 });
    panel(g, 6, 40, 434, 100, { fill: hex(C.nav0), inset: true, rivets: false });
    for (let i = 0; i < 4; i++) g.fillStyle(hex(C.g0), 1).fillRect(10, 52 + i * 22, 426, 1);
    g.fillStyle(hex(C.hazard), 1).fillRect(420, 44, 2, 92);
    if (r.shipId == null) {
      const docked = s.ships.filter((x) => x.status === 'docked');
      this.t(12, 150, 'Enter a docked ship:', COL.dim);
      docked.slice(0, 4).forEach((sh, i) => this.btn(12 + i * 106, 162, `${sh.name.slice(0, 10)} (${shipStats(s, sh).speed.toFixed(1)})`, () => sc.send({ type: 'enterRegatta', shipId: sh.id }), { w: 102, h: 14, hazard: true, disabled: s.credits < N.festivalFee }));
      if (!docked.length) this.t(12, 162, 'No ships docked. Recall one, or wait for someone to come home.', COL.bad);
    } else {
      this.t(12, 150, r.result, COL.good);
    }
    this.raceSprites = [];
    if (this.race) {
      const ship = s.ships.find((x) => x.id === this.race!.shipId);
      const keys = [ship ? ensureShipTexture(sc, ship) : 'map_ship', ensureShipTexture(sc, { cls: 'hauler', modules: [], paint: 5 }), ensureShipTexture(sc, { cls: 'courier', modules: [], paint: 2 }), ensureShipTexture(sc, { cls: 'mule', modules: [], paint: 4 })];
      keys.forEach((k, i) => {
        const im = this.img(20, 52 + i * 22, k, 1).setScale(0.5).setAngle(90);
        this.raceSprites.push(im);
      });
    }
  }

  onRegatta(e: GameEvent) {
    this.race = { mine: e.mine as number, rivals: e.rivals as number[], t: 0, place: e.place as number, shipId: e.shipId as number };
    audio.play('fanfare');
    this.tab = 'regatta';
    if (!this.isOpen) this.open(); else this.refresh();
  }

  tick(dt: number) {
    if (!this.race || this.tab !== 'regatta' || !this.raceSprites.length) return;
    this.race.t = Math.min(4, this.race.t + dt);
    const scores = [this.race.mine, ...this.race.rivals];
    const best = Math.max(...scores);
    this.raceSprites.forEach((im, i) => {
      const k = this.race!.t / 4;
      const wob = Math.sin(this.race!.t * 6 + i) * 4 * (1 - k);
      const x = 20 + (398 * k * scores[i]) / best + wob;
      im.setX(Math.min(418, x));
    });
  }
}
