/** Contract Board: today's offers, pick a ship and a route, launch. */
import { CARGO, FACTIONS, LOCS, ROUTES, type RouteId } from '../../sim/data';
import { canCarry, dangerLevel, eventChance, fuelCost, has, hasMgr, inspectionChance, legMinutes, locLocked } from '../../sim/rules';
import type { Contract } from '../../sim/state';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { COL, Win, fmt, hoursLabel, panel, pct } from '../ui';

export function inspectLabel(scene: PortScene, p: number) {
  if (hasMgr(scene.s, 'pib')) return pct(p);
  return p < 0.2 ? 'Low' : p < 0.4 ? 'Medium' : 'High';
}

export class BoardWin extends Win {
  scene: PortScene;
  sel: number | null = null;
  shipId: number | null = null;
  route: RouteId = 'safe';
  fold = false;
  constructor(scene: PortScene) { super(scene, 'Contract Board', 440, 232); this.scene = scene; }
  setArg(a: unknown) { if (typeof a === 'number') this.shipId = a; }

  render() {
    const s = this.scene.s;
    const list = s.contracts;
    if (this.sel == null || !list.some((c) => c.id === this.sel)) this.sel = (list.find((c) => c.special === 'tutorial') ?? list[0])?.id ?? null;
    const g = this.gfx();
    panel(g, 4, 2, 214, 208, { fill: hex(C.g0), inset: true, rivets: false });
    this.t(8, 4, `${list.length} offers today`, COL.dim);
    list.slice(0, 9).forEach((c, i) => {
      const y = 14 + i * 21;
      const selected = c.id === this.sel;
      const contra = CARGO[c.cargo].contraband;
      g.fillStyle(selected ? hex(C.g2) : i % 2 ? hex(C.g1) : hex(C.g0), 1).fillRect(6, y, 210, 20);
      g.fillStyle(hex(CARGO[c.cargo].color), 1).fillRect(6, y, 3, 20);
      if (c.special === 'tutorial') g.lineStyle(1, hex(C.hazard), 1).strokeRect(6.5, y + 0.5, 209, 19);
      this.img(17, y + 10, `i_c_${c.cargo}`);
      this.t(25, y + 1, `${c.units} ${CARGO[c.cargo].short} → ${LOCS[c.dest].name}`, contra ? COL.magenta : COL.cream);
      const tag = c.special === 'scrap' ? 'Easy scrap run' : c.special === 'trusted' ? 'Trusted Hauler' : c.special === 'tutorial' ? 'Krrsh\'s pick' : FACTIONS[c.client].short;
      this.t(25, y + 11, `${tag} · due day ${c.deadlineDay}`, COL.dim);
      this.t(212, y + 6, fmt(c.payout), COL.hazard, { align: 'right' }).setOrigin(1, 0);
      this.hit(6, y, 210, 20, () => { this.sel = c.id; this.refresh(); });
    });
    const c = list.find((x) => x.id === this.sel);
    if (c) this.detail(c);
    else this.t(230, 40, 'No offers left today.\nNew contracts arrive every morning.', COL.dim);
  }

  detail(c: Contract) {
    const sc = this.scene;
    const s = sc.s;
    const X = 226;
    const cargo = CARGO[c.cargo];
    const loc = LOCS[c.dest];
    this.t(X, 2, cargo.name, cargo.contraband ? COL.magenta : COL.amber);
    this.t(X, 12, cargo.note, COL.dim, { wrap: 206 });
    this.t(X, 30, `Client: ${FACTIONS[c.client].name}`);
    this.t(X, 40, `To: ${loc.name}, ${loc.dist} AU away`);
    this.t(X, 50, `Units: ${c.units}   Pay: ${fmt(c.payout)}`);
    const daysLeft = c.deadlineDay - sc.sim.clock.day;
    this.t(X, 60, `Deadline: day ${c.deadlineDay} (${daysLeft <= 0 ? 'today' : `${daysLeft} day${daysLeft > 1 ? 's' : ''}`})   Danger: ${'•'.repeat(c.risk)}${'·'.repeat(3 - c.risk)}`);
    // ships
    this.t(X, 74, 'Ship:', COL.dim);
    const docked = s.ships.filter((x) => x.status === 'docked');
    if (this.shipId == null || !docked.some((x) => x.id === this.shipId)) {
      const ok = docked.find((x) => !canCarry(s, x, c.cargo, c.units) && !locLocked(s, c.dest, x));
      this.shipId = (ok ?? docked[0])?.id ?? null;
    }
    if (!docked.length) this.t(X + 30, 74, 'All ships are away.', COL.bad);
    docked.slice(0, 4).forEach((sh, i) => {
      const why = canCarry(s, sh, c.cargo, c.units) ?? locLocked(s, c.dest, sh) ?? (sh.berth === s.lockedBerth ? 'berth locked by customs' : null);
      this.btn(X + (i % 2) * 104, 84 + Math.floor(i / 2) * 15, sh.name.slice(0, 15), () => { this.shipId = sh.id; this.refresh(); }, { w: 100, h: 13, active: sh.id === this.shipId, color: why ? '#8A939E' : undefined, tip: why ? `Cannot take this job: ${why}` : `${sh.name}: ready` });
    });
    const ship = s.ships.find((x) => x.id === this.shipId);
    // routes
    const ry = 118;
    this.t(X, ry, 'Route:', COL.dim);
    (['safe', 'fast', 'shady'] as RouteId[]).forEach((r, i) => {
      this.btn(X + 34 + i * 58, ry - 3, ROUTES[r].name.split(' ')[0], () => { this.route = r; this.refresh(); }, { w: 56, h: 13, active: this.route === r, tip: ROUTES[r].desc });
    });
    if (ship) {
      const leg = legMinutes(s, ship, c.dest, this.route);
      const fuel = fuelCost(s, ship, c.dest, this.route);
      const ev = eventChance(c.dest, this.route);
      this.t(X, ry + 14, `Trip: ${hoursLabel(leg * 2)} round   Fuel: ${fmt(fuel)}`);
      this.t(X, ry + 24, `Event chance: ${pct(ev)}   Danger: ${dangerLevel(c.dest, this.route).toFixed(1)}`);
      if (cargo.contraband) {
        const p = inspectionChance(s, ship, c.dest, this.route);
        this.t(X, ry + 34, `Customs scan chance: ${inspectLabel(sc, p)}${hasMgr(s, 'pib') ? ' (Pib)' : ''}   Heat +8`, COL.magenta);
      }
      const eta = sc.sim.clock.day + Math.floor((sc.sim.clock.hour * 60 + leg) / 1440);
      if (eta > c.deadlineDay) this.t(X, ry + 44, 'Will arrive after the deadline!', COL.bad);
      if (has(s, 'eng6')) {
        this.btn(X, ry + 56, `Fold Drive: ${this.fold ? 'ON' : 'off'}`, () => { this.fold = !this.fold; this.refresh(); }, { w: 100, h: 12, active: this.fold, disabled: (s.flags.foldUsed ?? 0) > 0, tip: 'Instant jump, once a day. No events, no customs.' });
      }
      const why = canCarry(s, ship, c.cargo, c.units) ?? locLocked(s, c.dest, ship);
      this.btn(X, 190, why ? `Cannot launch: ${why}` : `LAUNCH ${ship.name.toUpperCase()}`, () => {
        if (sc.send({ type: 'launchContract', contractId: c.id, shipId: ship.id, route: this.route, fold: this.fold })) {
          this.fold = false;
          this.close();
          if (!s.tutorial.done && s.tutorial.step === 2) { sc.feed.push('Bessie is off! Opening the Starmap so you can watch her fly.', 'info'); sc.win.open('map'); }
        }
      }, { w: 206, h: 18, hazard: !why, disabled: !!why });
    }
  }
}
