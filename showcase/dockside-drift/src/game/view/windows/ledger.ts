/** Ledger (L): income and expenses over the last 14 days, upkeep forecast, reputation, Heat and recent log. */
import { FACTIONS, FACTION_IDS, REP_TIER_NAMES, repTier } from '../../sim/data';
import { hasMgr, netWorth, trusted, upkeep } from '../../sim/rules';
import { C, hex } from '../paint';
import type { PortScene } from '../port';
import { COL, Win, bar, fmt, panel } from '../ui';

export class LedgerWin extends Win {
  scene: PortScene;
  constructor(scene: PortScene) { super(scene, 'Ledger', 446, 236); this.scene = scene; }
  render() {
    const sc = this.scene;
    const s = sc.s;
    const g = this.gfx();
    // chart
    const X = 6, Y = 4, W = 250, H = 104;
    panel(g, X, Y, W, H, { fill: hex(C.nav0), inset: true, rivets: false });
    const days = [...s.ledger.slice(-13), { day: sc.sim.clock.day, income: s.today.income, expense: s.today.expense }];
    const max = Math.max(200, ...days.map((d) => Math.max(d.income, d.expense)));
    const bw = Math.floor((W - 16) / 14);
    const base = Y + H - 14;
    for (let i = 1; i <= 3; i++) g.fillStyle(hex(C.g0), 1).fillRect(X + 4, base - ((H - 28) * i) / 3, W - 8, 1);
    days.forEach((d, i) => {
      const x = X + 8 + i * bw;
      const hi = Math.round(((H - 28) * d.income) / max), he = Math.round(((H - 28) * d.expense) / max);
      g.fillStyle(hex(C.teal), 1).fillRect(x, base - hi, Math.floor(bw / 2) - 1, hi);
      g.fillStyle(hex(C.rust), 1).fillRect(x + Math.floor(bw / 2) - 1, base - he, Math.floor(bw / 2) - 1, he);
      if (i % 2 === 0 || i === days.length - 1) this.t(x - 1, base + 3, String(d.day), COL.dim);
    });
    if (hasMgr(s, 'miravel')) {
      // profit line (Mira-Vel)
      let prev: [number, number] | null = null;
      days.forEach((d, i) => {
        const p = d.income - d.expense;
        const x = X + 8 + i * bw + Math.floor(bw / 2) - 1;
        const y = Math.round(base - ((H - 28) * Math.max(-max, Math.min(max, p))) / max / 2 - (H - 28) / 2 + (H - 28) / 2);
        g.fillStyle(hex(C.amber), 1).fillRect(x - 1, y - 1, 3, 3);
        if (prev) { g.lineStyle(1, hex(C.amber), 1).lineBetween(prev[0], prev[1], x, y); }
        prev = [x, y];
      });
      this.t(X + 6, Y + 4, 'Mira-Vel: amber line = daily profit', COL.amber);
    } else this.t(X + 6, Y + 4, 'Income (teal) vs expenses (rust)', COL.dim);
    // totals
    const last7 = s.ledger.slice(-7);
    const avg = last7.length ? Math.round(last7.reduce((a, d) => a + d.income - d.expense, 0) / last7.length) : 0;
    this.t(X, Y + H + 6, `Average profit, last ${last7.length || 0} days: ${fmt(avg)}`, avg >= 0 ? COL.good : COL.bad);
    this.t(X, Y + H + 16, `Today: +${fmt(s.today.income)}  -${fmt(s.today.expense)}`);
    this.t(X, Y + H + 26, `Net worth (credits + fleet): ${fmt(netWorth(s))}`, COL.dim);
    if (s.loan) this.t(X, Y + H + 36, `Loan: ${fmt(s.loan.amount)} due day ${s.loan.dueDay}`, COL.bad);
    // upkeep forecast
    const u = upkeep(s);
    const UX = 266;
    this.t(UX, 4, 'Tonight\'s upkeep forecast', COL.amber);
    const rows: [string, number][] = [['Berth rent', u.berths], ['Crew wages', u.crew], ['Manager salaries', u.managers], ['Captain wages', u.captains]];
    rows.forEach(([n, v], i) => { this.t(UX, 16 + i * 10, n, COL.dim); this.t(440, 16 + i * 10, fmt(v)).setOrigin(1, 0); });
    if (u.discount) { this.t(UX, 56, 'Mira-Vel savings', COL.good); this.t(440, 56, `-${fmt(u.discount)}`, COL.good).setOrigin(1, 0); }
    g.fillStyle(hex(C.g2), 1).fillRect(UX, 67, 174, 1);
    this.t(UX, 70, 'Total'); this.t(440, 70, fmt(u.total), COL.hazard).setOrigin(1, 0);
    // reputation + heat
    this.t(UX, 86, 'Reputation', COL.amber);
    FACTION_IDS.forEach((f, i) => {
      const y = 98 + i * 12;
      this.t(UX, y, FACTIONS[f].short, FACTIONS[f].color);
      bar(g, UX + 56, y + 3, 50, 3, s.rep[f] / 100, hex(FACTIONS[f].color));
      this.t(440, y, REP_TIER_NAMES[repTier(s.rep[f])], COL.dim).setOrigin(1, 0);
    });
    this.t(UX, 148, `Heat ${Math.round(s.heat)}/100${trusted(s) ? '  · Trusted Hauler' : ''}`, s.heat >= 60 ? COL.bad : COL.cream);
    bar(g, UX, 160, 174, 4, s.heat / 100, s.heat >= 60 ? hex(C.rust) : hex(C.amber));
    this.t(UX, 168, `Deliveries ${s.stats.deliveries} · Contraband runs ${s.stats.contrabandRuns}\nCustoms scans ${s.stats.inspections} · Events ${s.stats.eventsSeen}`, COL.dim, { wrap: 176 });
    // log
    this.t(X, 154, 'Recent', COL.amber);
    s.log.slice(-5).reverse().forEach((l, i) => this.t(X, 164 + i * 10, `D${l.day} ${l.text}`.slice(0, 42), l.tone === 'good' ? COL.good : l.tone === 'bad' ? COL.bad : COL.dim));
  }
}
