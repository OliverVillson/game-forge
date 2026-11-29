/** Research tree: circuit-board chips joined by glowing traces. Hotkey R. */
import { BRANCHES, RESEARCH, RESEARCH_BY_ID, type Branch, type ResearchDef } from '../../sim/data';
import { canStartResearch, researchMinutes, researchSlots, researchStatus } from '../../sim/rules';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { COL, Win, bar, fmt, panel } from '../ui';

const ROW: Record<Branch, number> = { eng: 28, log: 76, sha: 124, xen: 172 };
const COLS_LOG: Record<string, number> = { log1: 0, log2: 1, log3: 2, log7: 3, log4: 4, log5: 5, log6: 6 };
const CW = 48, CH = 24;

function pos(d: ResearchDef) {
  const col = d.branch === 'log' ? COLS_LOG[d.id] : d.col;
  const step = d.branch === 'log' ? 54 : 63;
  return { x: 62 + col * step, y: ROW[d.branch] + (d.id === 'log7' ? -10 : d.id === 'log4' ? 6 : 0) };
}

export class ResearchWin extends Win {
  scene: PortScene;
  pulse = 0;
  chips: { g: Phaser.GameObjects.Graphics; d: ResearchDef }[] = [];
  constructor(scene: PortScene) { super(scene, "R&D Lab · Dr. Quillix's research tree", 460, 236); this.scene = scene; }
  tick(dt: number) {
    this.pulse += dt;
    const a = 0.55 + 0.45 * Math.sin(this.pulse * 4);
    for (const c of this.chips) if (researchStatus(this.scene.s, c.d).status === 'available') c.g.setAlpha(a);
    if (Math.floor(this.pulse * 2) !== Math.floor((this.pulse - dt) * 2)) this.refreshHeader();
  }
  header?: Phaser.GameObjects.Container;
  refreshHeader() {}

  render() {
    const sc = this.scene;
    const s = sc.s;
    this.chips = [];
    const g = this.gfx();
    panel(g, 4, 2, 452, 212, { fill: hex('#10202a'), inset: true, rivets: false });
    // circuit-board texture
    for (let y = 8; y < 210; y += 8) for (let x = 8; x < 452; x += 16) if ((x * 7 + y * 3) % 5 === 0) g.fillStyle(hex('#173040'), 1).fillRect(x, y, 6, 1);
    const top = s.research.active.map((a) => `${RESEARCH_BY_ID[a.id].name} ${Math.floor((a.progress / researchMinutes(s, RESEARCH_BY_ID[a.id])) * 100)}%`).join('  ·  ');
    this.t(10, 6, `Data ${s.data}   Relics ${s.relics}   Lab slots ${s.research.active.length}/${researchSlots(s)}${top ? `   Now: ${top}` : '   The lab is idle: pick an amber chip.'}`, s.buildings.rdlab ? COL.cyan : COL.bad);
    if (!s.buildings.rdlab) {
      this.t(80, 100, 'No lab yet. Build the R&D Lab at the Port Office (from day 2).', COL.amber);
      this.btn(160, 120, 'Go to the Port Office', () => sc.win.open('office', 'build'), { w: 140, hazard: true });
      return;
    }
    // branch labels
    (Object.keys(BRANCHES) as Branch[]).forEach((b) => this.t(8, ROW[b] + 8, BRANCHES[b].name.split(' ')[0].slice(0, 9), BRANCHES[b].color));
    // traces
    for (const d of RESEARCH) {
      const p = pos(d);
      for (const n of d.needs) {
        const q = pos(RESEARCH_BY_ID[n]);
        const done = s.research.done.includes(n);
        const col = done ? hex(C.cyan) : hex('#2a4a58');
        const x0 = q.x + CW, y0 = q.y + CH / 2, x1 = p.x, y1 = p.y + CH / 2;
        const mx = Math.round((x0 + x1) / 2);
        g.fillStyle(col, 1).fillRect(x0, y0, mx - x0, 1).fillRect(mx, Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1).fillRect(mx, y1, x1 - mx, 1);
        if (done) g.fillStyle(hex(C.cyan), 0.25).fillRect(x0, y0 - 1, mx - x0, 3);
      }
    }
    // chips
    for (const d of RESEARCH) {
      const p = pos(d);
      const st = researchStatus(s, d).status;
      const cg = this.gfx();
      const fill = st === 'done' ? hex('#1d5a66') : st === 'active' ? hex('#3a5a3a') : st === 'available' ? hex(C.g2) : hex(C.g0);
      const border = st === 'done' ? hex(C.cyan) : st === 'active' ? hex('#8fd16a') : st === 'available' ? hex(C.amber) : hex(C.g1);
      cg.fillStyle(hex(C.ink), 1).fillRect(p.x - 1, p.y - 1, CW + 2, CH + 2);
      cg.fillStyle(fill, 1).fillRect(p.x, p.y, CW, CH);
      // chip pins
      for (let i = 4; i < CW - 2; i += 6) { cg.fillStyle(hex(C.g3), 1).fillRect(p.x + i, p.y - 2, 2, 2).fillRect(p.x + i, p.y + CH, 2, 2); }
      const bg = this.gfx();
      bg.lineStyle(1, border, 1).strokeRect(p.x + 0.5, p.y + 0.5, CW - 1, CH - 1);
      if (st === 'available') this.chips.push({ g: bg, d });
      const words = d.name.split(' ');
      const l1 = words.slice(0, Math.ceil(words.length / 2)).join(' ').slice(0, 8);
      const l2 = words.slice(Math.ceil(words.length / 2)).join(' ').slice(0, 8);
      this.t(p.x + 3, p.y + 3, l1, st === 'locked' ? COL.dim : COL.cream);
      this.t(p.x + 3, p.y + 12, l2, st === 'locked' ? COL.dim : COL.cream);
      if (st === 'locked') this.img(p.x + CW - 6, p.y + 6, 'i_lock').setScale(1);
      if (st === 'done') cg.fillStyle(hex(C.cyan), 1).fillRect(p.x + CW - 6, p.y + 3, 3, 3);
      const a = s.research.active.find((x) => x.id === d.id);
      if (a) bar(cg, p.x + 2, p.y + CH - 3, CW - 4, 2, a.progress / researchMinutes(s, d), hex('#8fd16a'));
      this.hit(p.x, p.y, CW, CH, () => {
        const why = canStartResearch(s, d);
        if (why) { sc.feed.push(`${d.name}: ${why}`, 'bad'); return; }
        sc.send({ type: 'startResearch', id: d.id });
      }, () => {
        const r = researchStatus(s, d);
        const days = researchMinutes(s, d) / 1440;
        return `${d.name}\n${d.effect}\nCost: ${d.data} Data, ${fmt(d.credits)}${d.relics ? `, ${d.relics} Xeno-Relics` : ''}\nTime: ${days.toFixed(1)} days${d.branch === 'sha' ? '\nShadow Ops: base Heat +2 forever' : ''}\n${r.status === 'done' ? 'DONE' : r.status === 'active' ? 'IN PROGRESS' : r.status === 'locked' ? `Locked: ${r.reason}` : canStartResearch(s, d) ? `Cannot start: ${canStartResearch(s, d)}` : 'Click to start'}`;
      });
    }
  }
}
