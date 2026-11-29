/** Fleet panel: every ship, its status, stats, modules and captain; assign, recall, repair, rename. */
import { CARGO, LOCS, MODULES, SHIPS, TIER_NAMES, CAPTAIN_PERKS } from '../../sim/data';
import { captainOf, repairCost, shipStats } from '../../sim/rules';
import { ensureShipTexture } from '../art/ships';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { COL, Win, bar, fmt, hoursLabel, panel } from '../ui';

export class FleetWin extends Win {
  scene: PortScene;
  sel: number | null = null;
  constructor(scene: PortScene) { super(scene, 'Fleet', 440, 232); this.scene = scene; this.pauses = false; }
  setArg(a: unknown) { if (typeof a === 'number') this.sel = a; }
  tickTimer = 0;

  render() {
    const sc = this.scene;
    const s = sc.s;
    if (this.sel == null || !s.ships.some((x) => x.id === this.sel)) this.sel = s.ships[0]?.id ?? null;
    const g = this.gfx();
    panel(g, 4, 2, 150, 208, { fill: hex(C.g0), inset: true, rivets: false });
    this.t(8, 4, `${s.ships.length} ships · ${s.berths} berths`, COL.dim);
    s.ships.forEach((sh, i) => {
      const y = 14 + i * 24;
      const st = shipStats(s, sh);
      g.fillStyle(sh.id === this.sel ? hex(C.g2) : i % 2 ? hex(C.g1) : hex(C.g0), 1).fillRect(6, y, 146, 23);
      this.img(15, y + 8, 'i_ship');
      this.t(24, y + 2, sh.name, COL.cream);
      const status = sh.status === 'docked' ? `Docked, berth ${sh.berth + 1}` : sh.trip!.holding ? 'Needs your call!' : `${sh.trip!.arrived ? 'Returning from' : 'To'} ${LOCS[sh.trip!.dest].name}`;
      this.t(24, y + 11, status, sh.trip?.holding ? COL.bad : sh.status === 'docked' ? COL.good : COL.dim);
      bar(g, 120, y + 4, 28, 3, sh.hull / st.maxHull, sh.hull / st.maxHull < 0.35 ? hex(C.rust) : hex(C.teal));
      this.hit(6, y, 146, 23, () => { this.sel = sh.id; this.refresh(); });
    });
    const ship = s.ships.find((x) => x.id === this.sel);
    if (!ship) return;
    const X = 162;
    const st = shipStats(s, ship);
    panel(g, X, 2, 100, 74, { fill: hex(C.nav0), inset: true, rivets: false });
    const key = ensureShipTexture(sc, ship);
    this.img(X + 50, 39, key, ship.status === 'docked' ? 0 : 1);
    this.t(X + 108, 2, ship.name, COL.amber);
    this.t(X + 108, 12, `${SHIPS[ship.cls].name} (Class ${SHIPS[ship.cls].cls})`, COL.dim);
    this.btn(X + 214, 0, 'Rename', () => sc.win.prompt.ask(`Rename ${ship.name}:`, ship.name, (v) => sc.send({ type: 'renameShip', shipId: ship.id, name: v })), { h: 11 });
    this.t(X + 108, 24, `Cargo ${st.cargo}   Speed ${st.speed.toFixed(2)}`);
    this.t(X + 108, 34, `Hull ${Math.round(ship.hull)}/${st.maxHull}   Wear ${Math.round(ship.wear)}%`);
    bar(g, X + 108, 45, 100, 4, ship.hull / st.maxHull, hex(C.teal));
    this.t(X + 108, 52, `Fuel`, COL.dim);
    bar(g, X + 134, 55, 74, 3, ship.fuel / 100, hex(C.amber));
    const cap = captainOf(s, ship);
    const hired = s.captains.filter((c) => c.hired);
    this.t(X + 108, 63, cap ? `Captain ${cap.name} (${CAPTAIN_PERKS[cap.perk].name} ${cap.level})` : 'No captain', cap ? COL.cream : COL.dim, { wrap: 160 });
    // modules
    this.t(X, 82, `Modules ${ship.modules.length}/${st.slots}:`, COL.dim);
    ship.modules.forEach((m, i) => {
      this.img(X + 6 + i * 58, 99, `i_m_${m.type}`);
      this.t(X + 13 + i * 58, 92, `${MODULES[m.type].short}\n${TIER_NAMES[m.tier]}`);
    });
    if (!ship.modules.length) this.t(X + 70, 82, 'none (visit the Upgrade Bay)', COL.dim);
    // trip
    const t = ship.trip;
    if (t) {
      const total = t.legMin * 2;
      const left = total - t.elapsed;
      this.t(X, 116, `${t.kind === 'trade' ? 'Trade run' : 'Contract'}: ${t.units} ${CARGO[t.cargo].short} to ${LOCS[t.dest].name}`, CARGO[t.cargo].contraband ? COL.magenta : COL.cream);
      this.t(X, 126, `${t.arrived ? (t.confiscated ? 'Cargo seized. Heading home' : 'Delivered. Heading home') : 'Outbound'} · back in ${hoursLabel(left)}`, COL.dim);
      bar(g, X, 138, 270, 4, t.elapsed / total, hex(C.cyan));
      if (t.notes.length) this.t(X, 146, t.notes[t.notes.length - 1], COL.dim, { wrap: 270 });
      if (!t.arrived && !t.holding) this.btn(X, 190, 'Recall (cancels job)', () => sc.send({ type: 'recall', shipId: ship.id }), { w: 130, h: 14 });
      this.btn(X + 140, 190, 'Show on Starmap', () => sc.win.open('map'), { w: 130, h: 14 });
    } else {
      this.t(X, 116, `Trips flown: ${ship.trips}`, COL.dim);
      this.btn(X, 130, 'Take a contract', () => sc.win.open('board', ship.id), { w: 132, h: 14, hazard: true });
      this.btn(X + 138, 130, 'Trade run (Market)', () => sc.win.open('market', { trade: ship.id }), { w: 132, h: 14 });
      const rc = repairCost(s, ship);
      this.btn(X, 148, rc > 0 ? `Repair ${fmt(rc)}` : 'Hull is fine', () => sc.send({ type: 'repair', shipId: ship.id }), { w: 132, h: 14, disabled: rc <= 0 });
      this.btn(X + 138, 148, 'Upgrade Bay', () => sc.win.open('upgrade', ship.id), { w: 132, h: 14 });
    }
    // captain assignment
    if (hired.length) {
      const idx = cap ? hired.findIndex((c) => c.id === cap.id) : -1;
      const next = hired[(idx + 1) % (hired.length + 1)] ?? null;
      this.btn(X, 172, next ? `Assign captain: ${next.name}` : 'Remove captain', () => sc.send(next ? { type: 'assignCaptain', captainId: next.id, shipId: ship.id } : { type: 'assignCaptain', captainId: cap!.id, shipId: null }), { w: 270, h: 13 });
    }
  }

  // refresh trip progress live
  preUpdate() {}
}
