/** Cantina: hire alien managers and captains, hear gossip. */
import { CAPTAIN_PERKS, MANAGERS, MANAGER_IDS } from '../../sim/data';
import { has, trusted } from '../../sim/rules';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { COL, Win, fmt, panel } from '../ui';

const GOSSIP = [
  'Nonna: Food spoils if it arrives late. Cold Storage modules stop that.',
  'Nonna: Gutterstar only buys contraband. And they pay in Data too, if you ask nicely.',
  'Nonna: Helix Prime has the strictest customs. Shady drifts dodge patrols, not pirates.',
  'Nonna: Keep your Heat low and clean for a few days: Helix offers Trusted Hauler jobs.',
  'Nonna: Krrsh can run your idle ships for you. Hire him and he will pick safe jobs.',
  'Nonna: Every 28 days we hold the Cargo Regatta. Fast ships win prizes!',
  'Nonna: Talk to folks every day. Friends give gifts back, in their way.',
  'Nonna: Captains with the Ace Pilot perk fly faster. Haggers squeeze clients for more.',
  'Nonna: The Port Charter board restores the old port. Ask at the Port Office.',
  'Nonna: Xeno-Relics turn up in derelicts and at the Regatta. Quillix wants them badly.',
];

export class CantinaWin extends Win {
  scene: PortScene;
  tab: 'managers' | 'captains' = 'managers';
  constructor(scene: PortScene) { super(scene, 'Cantina: The Rusty Spoon', 440, 232); this.scene = scene; }
  render() {
    const sc = this.scene;
    const s = sc.s;
    this.btn(4, 0, 'Managers', () => { this.tab = 'managers'; this.refresh(); }, { w: 70, h: 12, active: this.tab === 'managers' });
    this.btn(78, 0, 'Captains', () => { this.tab = 'captains'; this.refresh(); }, { w: 70, h: 12, active: this.tab === 'captains' });
    const g = this.gfx();
    const gossip = GOSSIP[(sc.sim.clock.day * 3 + s.stats.deliveries) % GOSSIP.length];
    panel(g, 4, 187, 432, 24, { fill: hex(C.nav0), inset: true, rivets: false });
    this.t(10, 190, trusted(s) ? 'Nonna: Helix folks call you a Trusted Hauler now. Fancy!' : gossip, COL.amber, { wrap: 420 });
    if (this.tab === 'managers') {
      this.t(156, 2, 'Managers run parts of the port. Hover for a quote.', COL.dim);
      MANAGER_IDS.forEach((id, i) => {
        const m = MANAGERS[id];
        const y = 16 + i * 34;
        const hired = s.managers.includes(id);
        g.fillStyle(i % 2 ? hex(C.g1) : hex(C.g0), 1).fillRect(4, y, 432, 33);
        const img = this.img(20, y + 31, `npc_${id}`, 0).setOrigin(0.5, 1);
        if (img.height > 30) img.setScale(30 / img.height);
        this.t(40, y + 2, `${m.name}  ·  ${m.species}`, hired ? COL.good : COL.amber);
        this.t(40, y + 12, m.perk, COL.cream, { wrap: 312 });
        this.hit(4, y, 352, 33, () => {}, () => `${m.name}: "${m.line}"`);
        this.t(430, y + 2, `${fmt(m.salary)}/day`, COL.dim).setOrigin(1, 0);
        if (hired) this.btn(360, y + 14, 'Let go', () => sc.send({ type: 'fireManager', id }), { w: 70, h: 13 });
        else this.btn(360, y + 14, `Hire ${fmt(m.hire)}`, () => sc.send({ type: 'hireManager', id }), { w: 70, h: 13, hazard: s.credits >= m.hire, disabled: s.credits < m.hire });
      });
    } else {
      this.t(156, 2, has(s, 'xen4') ? 'Captains gain XP and level up.' : 'Captains give travel bonuses. Assign in Fleet.', COL.dim);
      const list = [...s.captains.filter((c) => c.hired), ...s.captains.filter((c) => !c.hired)];
      list.slice(0, 5).forEach((c, i) => {
        const y = 16 + i * 34;
        g.fillStyle(i % 2 ? hex(C.g1) : hex(C.g0), 1).fillRect(4, y, 432, 33);
        this.img(20, y + 16, `cap_${c.species}`);
        const ship = s.ships.find((sh) => sh.captainId === c.id);
        this.t(40, y + 2, `${c.name} (${c.species})`, c.hired ? COL.good : COL.amber);
        this.t(40, y + 12, `${CAPTAIN_PERKS[c.perk].name} Lv${c.level}: ${CAPTAIN_PERKS[c.perk].desc}`, COL.cream, { wrap: 312 });
        this.t(220, y + 2, c.hired ? (ship ? `Flying ${ship.name}` : 'Waiting for a ship (Fleet panel)') : `Wage ${fmt(c.wage)}/day`, COL.dim);
        if (c.hired) this.btn(360, y + 14, 'Dismiss', () => sc.send({ type: 'dismissCaptain', captainId: c.id }), { w: 70, h: 13 });
        else this.btn(360, y + 14, `Hire ${fmt(c.hireCost)}`, () => sc.send({ type: 'hireCaptain', id: c.id }), { w: 70, h: 13, disabled: s.credits < c.hireCost });
      });
      if (!list.length) this.t(40, 40, 'No captains around today. New faces arrive every week.', COL.dim);
    }
  }
}
