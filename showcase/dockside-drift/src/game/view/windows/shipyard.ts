/** Shipyard (buy ships) and Upgrade Bay (modules, repair, paint). */
import { MODULES, MODULE_IDS, RESEARCH_BY_ID, SHIPS, SHIP_CLASSES, TIER_NAMES, type ShipClass } from '../../sim/data';
import { has, maxModuleTier, moduleAvailable, modulePrice, paintsAvailable, repairCost, shipPrice, shipStats } from '../../sim/rules';
import { ensureShipTexture } from '../art/ships';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { COL, Win, bar, fmt, panel } from '../ui';

export class ShipyardWin extends Win {
  scene: PortScene;
  sel: ShipClass = 'mule';
  constructor(scene: PortScene) { super(scene, 'Shipyard', 400, 200); this.scene = scene; }
  render() {
    const sc = this.scene;
    const s = sc.s;
    const g = this.gfx();
    panel(g, 4, 2, 128, 176, { fill: hex(C.g0), inset: true, rivets: false });
    SHIP_CLASSES.forEach((cls, i) => {
      const d = SHIPS[cls];
      const locked = d.research && !has(s, d.research);
      const y = 6 + i * 34;
      g.fillStyle(cls === this.sel ? hex(C.g2) : hex(C.g1), 1).fillRect(6, y, 124, 32);
      this.t(12, y + 4, d.name, locked ? COL.dim : COL.cream);
      this.t(12, y + 14, locked ? 'Needs research' : fmt(shipPrice(s, cls)), locked ? COL.dim : COL.hazard);
      if (locked) this.img(120, y + 9, 'i_lock');
      this.hit(6, y, 124, 32, () => { this.sel = cls; this.refresh(); });
    });
    const d = SHIPS[this.sel];
    const X = 140;
    panel(g, X, 2, 120, 90, { fill: hex(C.nav0), inset: true, rivets: false });
    const key = ensureShipTexture(sc, { cls: this.sel, modules: [], paint: this.sel === 'shadow' ? 0 : 0 });
    this.img(X + 60, 46, key, 0);
    this.t(X + 128, 2, `${d.name}`, COL.amber);
    this.t(X + 128, 12, `Class ${d.cls}`, COL.dim);
    this.t(X + 128, 24, d.blurb, COL.cream, { wrap: 120 });
    const stats: [string, number, number][] = [['Cargo', d.cargo, 45], ['Speed', d.speed, 1.8], ['Hull', d.hull, 140], ['Slots', d.slots, 4]];
    stats.forEach(([n, v, max], i) => {
      this.t(X, 100 + i * 12, `${n} ${v}`);
      bar(g, X + 60, 103 + i * 12, 60, 3, v / max, hex(C.teal));
    });
    if (d.hiddenHold) this.t(X, 150, 'Built-in hidden hold!', COL.magenta);
    const locked = d.research && !has(s, d.research);
    const full = s.ships.length >= s.berths;
    const price = shipPrice(s, this.sel);
    const why = locked ? `Research ${RESEARCH_BY_ID[d.research!].name} first` : full ? 'No free berth: lease one at the Port Office' : s.credits < price ? 'Not enough credits' : null;
    this.btn(X + 128, 150, why ?? `BUY FOR ${fmt(price)}`, () => sc.send({ type: 'buyShip', cls: this.sel }), { w: 120, h: 26, hazard: !why, disabled: !!why });
    this.t(X + 128, 100, `Berths used: ${s.ships.length}/${s.berths}`, full ? COL.bad : COL.dim);
    if (full) this.btn(X + 128, 112, 'Lease a berth', () => sc.win.open('office', 'berths'), { w: 120, h: 13 });
  }
}

export class UpgradeWin extends Win {
  scene: PortScene;
  sel: number | null = null;
  constructor(scene: PortScene) { super(scene, 'Upgrade Bay', 452, 238); this.scene = scene; }
  setArg(a: unknown) { if (typeof a === 'number') this.sel = a; }
  render() {
    const sc = this.scene;
    const s = sc.s;
    if (this.sel == null || !s.ships.some((x) => x.id === this.sel)) this.sel = (s.ships.find((x) => x.status === 'docked') ?? s.ships[0])?.id ?? null;
    // ship tabs
    s.ships.forEach((sh, i) => {
      this.btn(4 + i * 56, 0, sh.name.length > 9 ? sh.name.slice(0, 8) + '.' : sh.name, () => { this.sel = sh.id; this.refresh(); }, { w: 54, h: 12, active: sh.id === this.sel, color: sh.status === 'docked' ? undefined : '#8A939E', tip: sh.status === 'docked' ? sh.name : `${sh.name} is away` });
    });
    const ship = s.ships.find((x) => x.id === this.sel);
    if (!ship) return;
    const st = shipStats(s, ship);
    const g = this.gfx();
    panel(g, 4, 16, 120, 96, { fill: hex(C.nav0), inset: true, rivets: false });
    this.img(64, 64, ensureShipTexture(sc, ship), 0);
    this.t(6, 116, `Slots ${ship.modules.length}/${st.slots}`, COL.dim);
    for (let i = 0; i < st.slots; i++) {
      const m = ship.modules[i];
      g.fillStyle(m ? hex(C.teal) : hex(C.g0), 1).fillRect(62 + i * 12, 117, 10, 6);
    }
    this.t(6, 128, `Hull ${Math.round(ship.hull)}/${st.maxHull}  Wear ${Math.round(ship.wear)}%`);
    const rc = repairCost(s, ship);
    const away = ship.status !== 'docked';
    this.btn(4, 140, away ? 'Ship is away' : rc > 0 ? `Repair ${fmt(rc)}` : 'No repairs needed', () => sc.send({ type: 'repair', shipId: ship.id }), { w: 120, h: 13, disabled: away || rc <= 0 });
    this.t(6, 158, 'Paint job:', COL.dim);
    paintsAvailable(s).forEach((p, i) => {
      const x = 6 + (i % 4) * 30, y = 170 + Math.floor(i / 4) * 16;
      const b = this.btn(x, y, '', () => sc.send({ type: 'paint', shipId: ship.id, paint: p.i }), { w: 26, h: 12, fill: hex(p.color), active: false, tip: `${p.name}${p.price ? ` (${fmt(p.price)})` : ' (free)'}` });
      if (ship.paint === p.i) { const gg = this.gfx(); gg.lineStyle(1, 0xfff6e0, 1).strokeRect(x - 1.5, y - 1.5, 29, 15); }
      void b;
    });
    // catalogue: one row per module, one column per tier (Mk 0 only exists for the Hidden Hold)
    const X = 132;
    const maxT = maxModuleTier(s);
    const col = (tier: number) => X + 104 + tier * 46;
    this.t(X + 4, 16, 'Module', COL.dim);
    TIER_NAMES.forEach((n, tier) => this.t(col(tier) + 22, 16, n, tier > maxT ? COL.dim : COL.cream, { align: 'center' }).setOrigin(0.5, 0));
    MODULE_IDS.forEach((type, i) => {
      const y = 28 + i * 18;
      const cur = ship.modules.find((m) => m.type === type);
      g.fillStyle(i % 2 ? hex(C.g1) : hex(C.g0), 1).fillRect(X, y - 2, 316, 17);
      this.img(X + 8, y + 6, `i_m_${type}`);
      this.t(X + 16, y + 2, MODULES[type].name, cur ? COL.amber : COL.cream);
      this.hit(X, y - 2, 102, 17, () => {}, () => `${MODULES[type].name}: ${MODULES[type].desc}${cur ? ` (${TIER_NAMES[cur.tier]} installed)` : ''}`);
      const tiers = type === 'hold' ? [0, 1, 2, 3] : [1, 2, 3];
      tiers.forEach((tier) => {
        const na = moduleAvailable(s, type, tier);
        const owned = cur && cur.tier >= tier;
        const noSlot = !cur && ship.modules.length >= st.slots;
        const price = modulePrice(type, tier);
        const disabled = !!na || !!owned || away || noSlot || s.credits < price;
        const label = owned ? 'ok' : fmt(price);
        this.btn(col(tier), y, label, () => sc.send({ type: 'installModule', shipId: ship.id, module: type, tier }), {
          w: 44, h: 13, disabled, active: !!owned,
          tip: owned ? 'Installed' : na ? `${TIER_NAMES[tier]}: ${na}` : away ? 'Ship must be docked' : noSlot ? 'No free slot (remove a module or research Modular Racks)' : `${TIER_NAMES[tier]} ${MODULES[type].name}: ${MODULES[type].desc} ${fmtVal(type, tier)}`,
        });
      });
      if (cur) this.btn(X + 290, y, 'x', () => sc.send({ type: 'removeModule', shipId: ship.id, module: type }), { w: 13, h: 13, disabled: away, tip: 'Remove (refunds 40%)' });
    });
    this.t(X + 4, 28 + MODULE_IDS.length * 18 + 2, maxT < 3 ? `Research unlocks ${TIER_NAMES[maxT + 1]} and up. Hover for details.` : 'All tiers unlocked. Hover for details.', COL.dim);
  }
}

function fmtVal(type: string, tier: number) {
  const v = MODULES[type as keyof typeof MODULES].values[tier];
  if (type === 'pod' || type === 'armor') return `+${v}`;
  if (type === 'cabin') return `comfort x${v}`;
  if (type === 'cold') return '';
  return `${Math.round(v * 100)}%`;
}
