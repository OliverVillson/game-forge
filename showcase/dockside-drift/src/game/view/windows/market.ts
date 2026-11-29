/** Market: buy and sell goods at Rustwater, buy gift treats, and send ships on speculative trade runs. */
import { CARGO, GOODS, LOCS, LOC_IDS, ROUTES, TREATS, TREAT_IDS, type CargoId, type LocId, type RouteId } from '../../sim/data';
import { canCarry, has, legMinutes, locLocked, locVisible, marketBuyPrice, marketSellPrice, shipStats, stockUsed, warehouseCap, inspectionChance } from '../../sim/rules';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { COL, Win, fmt, hoursLabel, panel } from '../ui';
import { inspectLabel } from './board';

export class MarketWin extends Win {
  scene: PortScene;
  tab: 'goods' | 'trade' = 'goods';
  shipId: number | null = null;
  good: CargoId | null = null;
  dest: LocId = 'cinder';
  route: RouteId = 'safe';
  constructor(scene: PortScene) { super(scene, "Ozzle's Market", 446, 236); this.scene = scene; }
  setArg(a: unknown) { if (a && typeof a === 'object' && 'trade' in (a as any)) { this.tab = 'trade'; this.shipId = (a as any).trade; } }
  render() {
    this.btn(4, 0, 'Goods & treats', () => { this.tab = 'goods'; this.refresh(); }, { w: 90, h: 12, active: this.tab === 'goods' });
    this.btn(98, 0, 'Trade run', () => { this.tab = 'trade'; this.refresh(); }, { w: 70, h: 12, active: this.tab === 'trade' });
    const s = this.scene.s;
    this.t(440, 2, `Warehouse ${stockUsed(s)}/${warehouseCap(s)}`, COL.dim).setOrigin(1, 0);
    if (this.tab === 'goods') this.goods(); else this.trade();
  }

  goods() {
    const sc = this.scene;
    const s = sc.s;
    const g = this.gfx();
    const forecast = has(s, 'log3');
    this.t(6, 16, 'Good', COL.dim); this.t(118, 16, 'Buy', COL.dim); this.t(150, 16, 'Sell', COL.dim); this.t(184, 16, forecast ? 'Tmrw' : '', COL.dim); this.t(214, 16, 'Have', COL.dim);
    GOODS.forEach((good, i) => {
      const y = 27 + i * 18;
      g.fillStyle(i % 2 ? hex(C.g1) : hex(C.g0), 1).fillRect(4, y - 2, 436, 17);
      this.img(12, y + 5, `i_c_${good}`);
      this.t(20, y + 1, CARGO[good].name.length > 15 ? CARGO[good].short : CARGO[good].name, CARGO[good].contraband ? COL.magenta : COL.cream);
      this.hit(4, y - 2, 110, 17, () => {}, () => `${CARGO[good].name}: ${CARGO[good].note}`);
      this.t(118, y + 1, fmt(marketBuyPrice(s, good)), COL.hazard);
      this.t(150, y + 1, fmt(marketSellPrice(s, 'home', good)), COL.dim);
      if (forecast) { const tr = s.trend.home[good]; this.t(190, y + 1, tr > 0 ? '↑' : tr < 0 ? '↓' : '-', tr > 0 ? COL.good : tr < 0 ? COL.bad : COL.dim); }
      this.t(220, y + 1, String(s.stock[good] ?? 0));
      this.btn(244, y, 'Buy 1', () => sc.send({ type: 'buy', good, units: 1 }), { w: 40, h: 13 });
      this.btn(288, y, 'Buy 5', () => sc.send({ type: 'buy', good, units: 5 }), { w: 40, h: 13 });
      this.btn(332, y, 'Sell 1', () => sc.send({ type: 'sell', good, units: 1 }), { w: 40, h: 13, disabled: !(s.stock[good] > 0) });
      this.btn(376, y, 'Sell all', () => sc.send({ type: 'sell', good, units: s.stock[good] }), { w: 50, h: 13, disabled: !(s.stock[good] > 0) });
    });
    // treats
    const ty = 27 + GOODS.length * 18 + 2;
    this.t(6, ty, 'Gift treats:', COL.dim);
    TREAT_IDS.forEach((id, i) => {
      this.btn(76 + i * 61, ty - 3, `${TREATS[id].price}`, () => sc.send({ type: 'buy', good: id, units: 1 }), { w: 58, h: 13, icon: `i_t_${id}`, tip: `${TREATS[id].name} (you have ${s.stock[id] ?? 0}). A gift for a neighbour.` });
    });
  }

  trade() {
    const sc = this.scene;
    const s = sc.s;
    const docked = s.ships.filter((x) => x.status === 'docked');
    if (this.shipId == null || !docked.some((x) => x.id === this.shipId)) this.shipId = docked[0]?.id ?? null;
    const stocked = GOODS.filter((g) => (s.stock[g] ?? 0) > 0);
    if (!this.good || !stocked.includes(this.good)) this.good = stocked[0] ?? null;
    this.t(6, 16, 'Buy goods here, haul them where they sell for more. Prices drift daily with the news.', COL.dim);
    this.t(6, 30, 'Ship:', COL.dim);
    docked.slice(0, 6).forEach((sh, i) => this.btn(40 + i * 66, 27, sh.name.slice(0, 10), () => { this.shipId = sh.id; this.refresh(); }, { w: 64, h: 13, active: sh.id === this.shipId }));
    if (!docked.length) this.t(40, 30, 'No ships docked.', COL.bad);
    this.t(6, 48, 'Load:', COL.dim);
    stocked.forEach((good, i) => this.btn(40 + i * 44, 45, String(s.stock[good]), () => { this.good = good; this.refresh(); }, { w: 42, h: 13, icon: `i_c_${good}`, active: good === this.good, tip: CARGO[good].name }));
    if (!stocked.length) this.t(40, 48, 'Your warehouse is empty: buy goods first.', COL.bad);
    const ship = s.ships.find((x) => x.id === this.shipId);
    if (!ship || !this.good) return;
    const good = this.good;
    const units = Math.min(s.stock[good] ?? 0, shipStats(s, ship).cargo);
    const paid = marketBuyPrice(s, good);
    const g = this.gfx();
    this.t(6, 64, `Destination (selling ${units} ${CARGO[good].short}, you paid about ${fmt(paid)} each):`, COL.dim);
    const locs = LOC_IDS.filter((l) => locVisible(s, l));
    locs.forEach((l, i) => {
      const y = 76 + i * 13;
      const price = marketSellPrice(s, l, good);
      const profit = (price - paid) * units;
      const lock = locLocked(s, l, ship) ?? (LOCS[l].onlyContraband && !CARGO[good].contraband ? 'buys contraband only' : null);
      g.fillStyle(l === this.dest ? hex(C.g2) : i % 2 ? hex(C.g1) : hex(C.g0), 1).fillRect(4, y - 1, 300, 12);
      this.t(8, y + 1, LOCS[l].name, lock ? COL.dim : COL.cream);
      this.t(110, y + 1, lock ? lock : `${fmt(price)} each`, lock ? COL.dim : COL.hazard);
      if (!lock) this.t(200, y + 1, `${profit >= 0 ? '+' : ''}${fmt(profit)}`, profit >= 0 ? COL.good : COL.bad);
      if (!lock && has(s, 'log3')) { const tr = s.trend[l][good]; this.t(290, y + 1, tr > 0 ? '↑' : tr < 0 ? '↓' : '', tr > 0 ? COL.good : COL.bad); }
      if (!lock) this.hit(4, y - 1, 300, 12, () => { this.dest = l; this.refresh(); });
    });
    const X = 312;
    (['safe', 'fast', 'shady'] as RouteId[]).forEach((r, i) => this.btn(X, 76 + i * 15, ROUTES[r].name, () => { this.route = r; this.refresh(); }, { w: 126, h: 13, active: r === this.route, tip: ROUTES[r].desc }));
    const leg = legMinutes(s, ship, this.dest, this.route);
    this.t(X, 124, `Trip ${hoursLabel(leg * 2)}`, COL.dim);
    if (CARGO[good].contraband) this.t(X, 134, `Scan: ${inspectLabel(sc, inspectionChance(s, ship, this.dest, this.route))}`, COL.magenta);
    const why = units <= 0 ? 'nothing to load' : canCarry(s, ship, good, units) ?? locLocked(s, this.dest, ship) ?? (LOCS[this.dest].onlyContraband && !CARGO[good].contraband ? 'contraband only' : null);
    this.btn(X, 192, why ? `Cannot: ${why}` : 'LAUNCH TRADE RUN', () => {
      if (sc.send({ type: 'launchTrade', shipId: ship.id, dest: this.dest, route: this.route, good, units })) this.close();
    }, { w: 126, h: 18, hazard: !why, disabled: !!why });
  }
}
