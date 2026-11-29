/** Starmap (M): destinations, dotted routes, and ships moving in real time. Does not pause the game. */
import Phaser from 'phaser';
import { CARGO, FACTIONS, HOME, LOCS, LOC_IDS, ROUTES, type LocId } from '../../sim/data';
import { locLocked, locVisible } from '../../sim/rules';
import type { Ship } from '../../sim/state';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { COL, T, Win, hoursLabel, panel, tip } from '../ui';

const MX = 12, MY = 6, MW = 452, MH = 206;
const mp = (x: number, y: number) => ({ x: MX + x * MW, y: MY + y * MH });

export class MapWin extends Win {
  scene: PortScene;
  icons = new Map<number, { img: Phaser.GameObjects.Image; label: ReturnType<typeof T> }>();
  time = 0;
  dots: Phaser.GameObjects.Graphics | null = null;
  constructor(scene: PortScene) { super(scene, 'Starmap', 476, 244); this.scene = scene; this.pauses = false; }

  render() {
    const sc = this.scene;
    const s = sc.s;
    this.icons.clear();
    const g = this.gfx();
    panel(g, MX - 4, MY - 2, MW + 8, MH + 6, { fill: hex(C.nav0), inset: true, rivets: false });
    // stars + faint nebula
    let seed = 5;
    const r = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let i = 0; i < 160; i++) g.fillStyle(r() > 0.9 ? 0xfff6e0 : r() > 0.5 ? 0x59616c : 0x2a3260, 1).fillRect(MX + Math.floor(r() * MW), MY + Math.floor(r() * MH), 1, 1);
    for (let i = 0; i < 6; i++) g.fillStyle([0x5b3f7a, 0x1b2140, 0x26486e][i % 3], 0.25).fillEllipse(MX + r() * MW, MY + r() * MH, 80 + r() * 60, 30 + r() * 30);
    this.dots = this.gfx();
    const home = mp(HOME.x, HOME.y);
    for (const id of LOC_IDS) {
      if (!locVisible(s, id)) continue;
      const L = LOCS[id];
      const p = mp(L.x, L.y);
      const locked = locLocked(s, id);
      // dotted route
      const d = Math.hypot(p.x - home.x, p.y - home.y);
      const n = Math.floor(d / 5);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        g.fillStyle(locked ? 0x3c424b : hex(L.color), locked ? 0.6 : 0.55).fillRect(Math.round(home.x + (p.x - home.x) * t), Math.round(home.y + (p.y - home.y) * t), 1, 1);
      }
      const img = this.img(p.x, p.y, `planet_${id}`).setAlpha(locked ? 0.45 : 1);
      img.setInteractive();
      tip(img, () => {
        const lk = locLocked(s, id);
        return `${L.name} · ${L.kind}\n${L.blurb}\nFaction: ${L.faction ? FACTIONS[L.faction].name : 'none'}  Distance: ${L.dist} AU\nDanger: ${L.danger}/3  Customs: ${Math.round(L.strict * 100)}%${L.onlyContraband ? '\nBuys contraband only' : ''}${lk ? `\nLocked: ${lk}` : ''}`;
      });
      this.t(p.x, p.y + 12, L.name, locked ? COL.dim : L.color, { align: 'center' }).setOrigin(0.5, 0);
      if (locked) this.img(p.x + 9, p.y - 8, 'i_lock');
    }
    this.img(home.x, home.y, 'planet_home');
    this.t(home.x, home.y + 13, s.portName, COL.amber).setOrigin(0.5, 0);
    // ships
    for (const sh of s.ships) {
      if (!sh.trip) continue;
      const img = this.img(home.x, home.y, 'map_ship');
      const label = this.t(home.x, home.y, '', COL.cream);
      img.setInteractive({ useHandCursor: true });
      tip(img, () => this.shipTip(sh.id));
      img.on('pointerup', () => sc.win.open('fleet', sh.id));
      this.icons.set(sh.id, { img, label });
    }
    const away = s.ships.filter((x) => x.trip).length;
    this.t(MX, MH + 8, away ? `${away} ship${away > 1 ? 's' : ''} in flight. Hover a ship for ETA, click to open it.` : 'No ships in flight. Launch from the Contract Board (C).', COL.dim);
    this.tick(0);
  }

  shipTip(id: number) {
    const sh = this.scene.s.ships.find((x) => x.id === id);
    if (!sh?.trip) return '';
    const t = sh.trip;
    const left = t.legMin * 2 - t.elapsed;
    return `${sh.name}\n${t.units} ${CARGO[t.cargo].name} · ${ROUTES[t.route].name}\n${t.arrived ? 'Returning home' : `Outbound to ${LOCS[t.dest].name}, arrives in ${hoursLabel(t.legMin - t.elapsed)}`}\nHome in ${hoursLabel(left)}${t.holding ? '\nWaiting for your decision!' : ''}`;
  }

  tick(dt: number) {
    this.time += dt;
    const s = this.scene.s;
    const home = mp(HOME.x, HOME.y);
    // any ship launched or docked since render? re-render
    const flying = s.ships.filter((x) => x.trip).map((x) => x.id);
    if (flying.length !== this.icons.size || flying.some((id) => !this.icons.has(id))) { this.refresh(); return; }
    for (const [id, v] of this.icons) {
      const sh = s.ships.find((x) => x.id === id) as Ship;
      const t = sh.trip!;
      const L = LOCS[t.dest as LocId];
      const p = mp(L.x, L.y);
      const k = t.elapsed <= t.legMin ? t.elapsed / t.legMin : 1 - (t.elapsed - t.legMin) / t.legMin;
      // curved path: bow the route a little to the side
      const nx = -(p.y - home.y), ny = p.x - home.x;
      const len = Math.hypot(nx, ny) || 1;
      const bow = Math.sin(k * Math.PI) * 10 * (t.arrived ? -1 : 1);
      const x = home.x + (p.x - home.x) * k + (nx / len) * bow;
      const y = home.y + (p.y - home.y) * k + (ny / len) * bow;
      v.img.setPosition(Math.round(x), Math.round(y));
      const ang = Math.atan2(t.arrived ? home.y - p.y : p.y - home.y, t.arrived ? home.x - p.x : p.x - home.x);
      v.img.setRotation(ang + Math.PI / 2);
      v.img.setTint(t.holding ? (Math.floor(this.time * 4) % 2 ? 0xff6b5a : 0xffffff) : 0xffffff);
      v.label.setText(sh.name).setPosition(Math.round(x + 7), Math.round(y - 4));
    }
  }
}
