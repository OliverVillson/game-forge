/** Player commands. Each returns a string to refuse, or nothing to accept. */
import type { Ctx } from '../../kit/sim';
import {
  BUILDINGS, CARGO, CHARTER, GOODS, LOCS, MANAGERS, MODULES, N, PAINTS, RESEARCH_BY_ID, SHIPS, SHIP_NAMES, TREATS,
  type BuildingId, type CargoId, type LocId, type ManagerId, type ModuleId, type RouteId, type ShipClass,
} from './data';
import { giftReaction, hearts, NPCS, npcVisible, pickLine, type NpcId } from './npcs';
import {
  berthPrice, buildingLocked, canCarry, canStartResearch, charterDone, has, locLocked, marketBuyPrice, moduleAvailable, modulePrice,
  repairCost, shipPrice, shipStats, stockUsed, warehouseCap, allCharter, marketSellPrice, paintsAvailable, legMinutes,
} from './rules';
import type { State } from './state';
import { earn, launch, logMsg, resolveEvent, spend, type Env } from './travel';

export function envOf(ctx: Ctx<State>): Env {
  return { s: ctx.state, rng: ctx.rng, emit: ctx.emit, day: ctx.clock.day };
}
const shipById = (s: State, id: unknown) => s.ships.find((x) => x.id === Number(id));
const DEBT_LIMIT = -500;

type C<T> = { type: string } & T;

export const commands = {
  tutNext(ctx: Ctx<State>) {
    const t = ctx.state.tutorial;
    if (t.done) return 'no tutorial';
    if (t.step === 0) t.step = 1;
  },
  skipTutorial(ctx: Ctx<State>) {
    ctx.state.tutorial.done = true;
    ctx.state.flags.tutEvent = 1;
    ctx.state.contracts.forEach((c) => { if (c.special === 'tutorial') c.special = undefined; });
    ctx.emit('tutorial', { step: -1 });
  },

  launchContract(ctx: Ctx<State>, cmd: C<{ contractId: number; shipId: number; route: RouteId; fold?: boolean }>) {
    const s = ctx.state;
    const ship = shipById(s, cmd.shipId);
    const c = s.contracts.find((x) => x.id === Number(cmd.contractId));
    if (!ship) return 'no such ship';
    if (!c) return 'contract is gone';
    if (ship.status !== 'docked') return `${ship.name} is away`;
    if (ship.berth === s.lockedBerth) return 'berth is locked down by customs today';
    if (!['safe', 'fast', 'shady'].includes(cmd.route)) return 'pick a route';
    const why = canCarry(s, ship, c.cargo, c.units) ?? locLocked(s, c.dest, ship);
    if (why) return why;
    if (ship.hull <= 5) return 'hull too damaged, repair first';
    if (cmd.fold) {
      if (!has(s, 'eng6')) return 'needs Fold Drive';
      if ((s.flags.foldUsed ?? 0) > 0) return 'Fold Drive already used today';
      s.flags.foldUsed = 1;
    }
    s.contracts = s.contracts.filter((x) => x !== c);
    launch(envOf(ctx), ship, { kind: c.special === 'scrap' ? 'scrap' : 'contract', contractId: c.id, dest: c.dest, route: cmd.route, cargo: c.cargo, units: c.units, payout: c.payout, deadlineDay: c.deadlineDay, fold: !!cmd.fold });
    if (!s.tutorial.done && s.tutorial.step <= 1) s.tutorial.step = 2;
  },

  launchTrade(ctx: Ctx<State>, cmd: C<{ shipId: number; dest: LocId; route: RouteId; good: CargoId; units: number }>) {
    const s = ctx.state;
    const ship = shipById(s, cmd.shipId);
    if (!ship) return 'no such ship';
    if (ship.status !== 'docked') return `${ship.name} is away`;
    if (ship.berth === s.lockedBerth) return 'berth is locked down by customs today';
    const dest = LOCS[cmd.dest];
    if (!dest) return 'no such destination';
    const units = Math.floor(Number(cmd.units));
    if (!(units > 0)) return 'load some goods';
    if ((s.stock[cmd.good] ?? 0) < units) return 'not enough goods in the warehouse';
    if (dest.onlyContraband && !CARGO[cmd.good].contraband) return 'Gutterstar only buys contraband';
    const why = canCarry(s, ship, cmd.good, units) ?? locLocked(s, cmd.dest, ship);
    if (why) return why;
    s.stock[cmd.good] -= units;
    launch(envOf(ctx), ship, { kind: 'trade', contractId: null, dest: cmd.dest, route: cmd.route, cargo: cmd.good, units, payout: 0, deadlineDay: 9999 });
  },

  recall(ctx: Ctx<State>, cmd: C<{ shipId: number }>) {
    const s = ctx.state;
    const ship = shipById(s, cmd.shipId);
    const t = ship?.trip;
    if (!ship || !t) return 'ship is not travelling';
    if (t.arrived) return 'already on the way home';
    if (t.holding) return 'deal with the event first';
    t.elapsed = t.legMin * 2 - t.elapsed;
    t.arrived = true;
    t.delivered = true;
    t.eventAt = [];
    if (t.kind === 'trade') s.stock[t.cargo] = (s.stock[t.cargo] ?? 0) + t.units;
    t.payout = 0;
    const fac = LOCS[t.dest].faction;
    if (fac && t.kind === 'contract') s.rep[fac] = Math.max(0, s.rep[fac] - 2);
    t.notes.push('Recalled: the contract was cancelled.');
    ctx.emit('recall', { shipId: ship.id });
  },

  resolveEvent(ctx: Ctx<State>, cmd: C<{ uid: number; choice: number }>) {
    const s = ctx.state;
    const p = s.pending.find((x) => x.uid === Number(cmd.uid));
    const r = resolveEvent(envOf(ctx), Number(cmd.uid), Number(cmd.choice));
    if (r.error) return r.error;
    if (p?.eventId === 'tut_anomaly' && !s.tutorial.done && s.tutorial.step <= 2) s.tutorial.step = 3;
  },

  buyShip(ctx: Ctx<State>, cmd: C<{ cls: ShipClass; name?: string }>) {
    const s = ctx.state;
    const def = SHIPS[cmd.cls];
    if (!def) return 'no such ship';
    if (def.research && !has(s, def.research)) return `needs ${RESEARCH_BY_ID[def.research].name}`;
    if (s.ships.length >= s.berths) return 'no free berth: buy one at the Port Office';
    const price = shipPrice(s, cmd.cls);
    if (s.credits < price) return 'not enough credits';
    spend(s, price);
    const used = new Set(s.ships.map((x) => x.berth));
    let berth = 0;
    while (used.has(berth)) berth++;
    const taken = new Set(s.ships.map((x) => x.name));
    const name = (cmd.name && String(cmd.name).slice(0, 18)) || SHIP_NAMES.find((n) => !taken.has(n)) || `Ship ${s.nextId}`;
    const ship = { id: s.nextId++, name, cls: cmd.cls, hull: def.hull, wear: 0, fuel: 100, modules: [], paint: 0, captainId: null, status: 'docked' as const, berth, trip: null, trips: 0 };
    ship.hull = shipStats(s, ship).maxHull;
    s.ships.push(ship);
    ctx.emit('buyShip', { shipId: ship.id });
    logMsg(s, ctx.clock.day, `Bought a ${def.name}: ${name}!`, 'good');
  },

  renameShip(ctx: Ctx<State>, cmd: C<{ shipId: number; name: string }>) {
    const ship = shipById(ctx.state, cmd.shipId);
    const name = String(cmd.name ?? '').trim().slice(0, 18);
    if (!ship) return 'no such ship';
    if (!name) return 'name cannot be empty';
    ship.name = name;
  },

  buyBerth(ctx: Ctx<State>) {
    const s = ctx.state;
    if (s.berths >= N.maxBerths) return 'the port is full: 8 berths';
    const price = berthPrice(s);
    if (s.credits < price) return 'not enough credits';
    spend(s, price);
    s.berths += 1;
    ctx.emit('buyBerth', { berth: s.berths - 1 });
    logMsg(s, ctx.clock.day, `Berth ${s.berths} leased!`, 'good');
  },

  installModule(ctx: Ctx<State>, cmd: C<{ shipId: number; module: ModuleId; tier: number }>) {
    const s = ctx.state;
    const ship = shipById(s, cmd.shipId);
    const tier = Number(cmd.tier);
    if (!ship) return 'no such ship';
    if (ship.status !== 'docked') return 'ship must be docked';
    if (!MODULES[cmd.module]) return 'no such module';
    const na = moduleAvailable(s, cmd.module, tier);
    if (na) return na;
    const existing = ship.modules.find((m) => m.type === cmd.module);
    if (existing && existing.tier >= tier) return 'already installed';
    if (!existing && ship.modules.length >= shipStats(s, ship).slots) return 'no free module slot';
    const price = modulePrice(cmd.module, tier);
    if (s.credits < price) return 'not enough credits';
    spend(s, price);
    const oldMax = shipStats(s, ship).maxHull;
    if (existing) existing.tier = tier;
    else ship.modules.push({ type: cmd.module, tier });
    const newMax = shipStats(s, ship).maxHull;
    if (newMax > oldMax) ship.hull += newMax - oldMax;
    ctx.emit('install', { shipId: ship.id, module: cmd.module, tier });
    if (!s.tutorial.done && s.tutorial.step === 4) s.tutorial.step = 5;
  },

  removeModule(ctx: Ctx<State>, cmd: C<{ shipId: number; module: ModuleId }>) {
    const s = ctx.state;
    const ship = shipById(s, cmd.shipId);
    if (!ship) return 'no such ship';
    if (ship.status !== 'docked') return 'ship must be docked';
    const m = ship.modules.find((x) => x.type === cmd.module);
    if (!m) return 'not installed';
    ship.modules = ship.modules.filter((x) => x !== m);
    earn(s, Math.round(modulePrice(m.type, m.tier) * 0.4));
    ship.hull = Math.min(ship.hull, shipStats(s, ship).maxHull);
  },

  repair(ctx: Ctx<State>, cmd: C<{ shipId: number }>) {
    const s = ctx.state;
    const ship = shipById(s, cmd.shipId);
    if (!ship) return 'no such ship';
    if (ship.status !== 'docked') return 'ship must be docked';
    const cost = repairCost(s, ship);
    if (cost <= 0) return 'already in top shape';
    if (s.credits < cost) return 'not enough credits';
    spend(s, cost);
    ship.hull = shipStats(s, ship).maxHull;
    ship.wear = 0;
    ctx.emit('repair', { shipId: ship.id });
  },

  paint(ctx: Ctx<State>, cmd: C<{ shipId: number; paint: number }>) {
    const s = ctx.state;
    const ship = shipById(s, cmd.shipId);
    const p = paintsAvailable(s).find((x) => x.i === Number(cmd.paint));
    if (!ship) return 'no such ship';
    if (!p) return 'no such paint';
    if (ship.paint === p.i) return 'already that colour';
    if (s.credits < p.price) return 'not enough credits';
    spend(s, p.price);
    ship.paint = p.i;
    ctx.emit('paint', { shipId: ship.id });
  },

  build(ctx: Ctx<State>, cmd: C<{ building: BuildingId }>) {
    const s = ctx.state;
    const b = BUILDINGS[cmd.building];
    if (!b) return 'no such building';
    const why = buildingLocked(s, cmd.building, ctx.clock.day);
    if (why) return why;
    if (s.credits < b.price) return 'not enough credits';
    spend(s, b.price);
    s.buildings[cmd.building] = true;
    ctx.emit('build', { building: cmd.building });
    logMsg(s, ctx.clock.day, `${b.name} built!`, 'good');
    if (cmd.building === 'rdlab' && !s.tutorial.done) {
      s.tutorial.done = true;
      s.tutorial.step = 6;
      ctx.emit('tutorial', { step: 6 });
    }
  },

  hireManager(ctx: Ctx<State>, cmd: C<{ id: ManagerId }>) {
    const s = ctx.state;
    const m = MANAGERS[cmd.id];
    if (!m) return 'no such manager';
    if (s.managers.includes(cmd.id)) return 'already hired';
    if (s.credits < m.hire) return 'not enough credits';
    spend(s, m.hire);
    s.managers.push(cmd.id);
    ctx.emit('hire', { id: cmd.id });
    logMsg(s, ctx.clock.day, `${m.name} joined your staff.`, 'good');
  },
  fireManager(ctx: Ctx<State>, cmd: C<{ id: ManagerId }>) {
    const s = ctx.state;
    if (!s.managers.includes(cmd.id)) return 'not hired';
    s.managers = s.managers.filter((x) => x !== cmd.id);
  },

  hireCaptain(ctx: Ctx<State>, cmd: C<{ id: number }>) {
    const s = ctx.state;
    const c = s.captains.find((x) => x.id === Number(cmd.id));
    if (!c) return 'no such captain';
    if (c.hired) return 'already hired';
    if (s.credits < c.hireCost) return 'not enough credits';
    spend(s, c.hireCost);
    c.hired = true;
    const free = s.ships.find((sh) => sh.captainId == null);
    if (free) free.captainId = c.id;
    ctx.emit('hireCaptain', { id: c.id });
  },
  assignCaptain(ctx: Ctx<State>, cmd: C<{ captainId: number; shipId: number | null }>) {
    const s = ctx.state;
    const c = s.captains.find((x) => x.id === Number(cmd.captainId) && x.hired);
    if (!c) return 'no such captain';
    for (const sh of s.ships) if (sh.captainId === c.id) sh.captainId = null;
    if (cmd.shipId != null) {
      const ship = shipById(s, cmd.shipId);
      if (!ship) return 'no such ship';
      ship.captainId = c.id;
    }
  },
  dismissCaptain(ctx: Ctx<State>, cmd: C<{ captainId: number }>) {
    const s = ctx.state;
    const c = s.captains.find((x) => x.id === Number(cmd.captainId) && x.hired);
    if (!c) return 'no such captain';
    for (const sh of s.ships) if (sh.captainId === c.id) sh.captainId = null;
    s.captains = s.captains.filter((x) => x !== c);
  },

  talk(ctx: Ctx<State>, cmd: C<{ npc: NpcId }>) {
    const s = ctx.state;
    const id = cmd.npc;
    const n = s.npcs[id];
    if (!n || !npcVisible(s, id)) return 'nobody there';
    const day = ctx.clock.day;
    let gained = 0;
    if (n.talkedDay !== day) {
      n.talkedDay = day;
      gained = 2 + (has(s, 'xen1') ? 1 : 0);
      n.points = Math.min(50, n.points + gained);
    }
    const h = hearts(s, id);
    let scene: string[] | null = null;
    if (h >= 2 && !n.scenes.includes(2)) { n.scenes.push(2); scene = NPCS[id].scenes[0]; }
    else if (h >= 4 && !n.scenes.includes(4)) { n.scenes.push(4); scene = NPCS[id].scenes[1]; }
    let perk = false;
    if (h >= 5 && !n.perk) {
      n.perk = true;
      perk = true;
      if (id === 'zix') { s.flags.zixPaint = 1; s.relics += 1; }
      logMsg(s, day, `${NPCS[id].name} at 5 hearts: ${NPCS[id].perk}`, 'good');
    }
    ctx.emit('talk', { npc: id, line: pickLine(s, id, day), gained, scene, perk, hearts: h });
  },

  gift(ctx: Ctx<State>, cmd: C<{ npc: NpcId; item: string }>) {
    const s = ctx.state;
    const id = cmd.npc;
    const n = s.npcs[id];
    if (!n || !npcVisible(s, id)) return 'nobody there';
    if ((s.stock[cmd.item] ?? 0) <= 0) return 'you do not have that';
    if (n.giftedDay === ctx.clock.day) return 'one gift a day is plenty';
    s.stock[cmd.item] -= 1;
    n.giftedDay = ctx.clock.day;
    const r = giftReaction(id, cmd.item);
    const pts = r === 'love' ? 10 : r === 'like' ? 6 : r === 'dislike' ? -2 : 3;
    n.points = Math.max(0, Math.min(50, n.points + pts));
    if (!n.known.includes(cmd.item)) n.known.push(cmd.item);
    ctx.emit('gift', { npc: id, item: cmd.item, reaction: r, pts });
  },

  buy(ctx: Ctx<State>, cmd: C<{ good: string; units: number }>) {
    const s = ctx.state;
    const units = Math.floor(Number(cmd.units));
    if (!(units > 0)) return 'how many?';
    const isTreat = cmd.good in TREATS;
    if (!isTreat && !GOODS.includes(cmd.good as CargoId)) return 'not sold here';
    const price = isTreat ? TREATS[cmd.good as keyof typeof TREATS].price : marketBuyPrice(s, cmd.good);
    if (!isTreat && stockUsed(s) + units > warehouseCap(s)) return `warehouse full (${warehouseCap(s)} units)`;
    if (s.credits < price * units) return 'not enough credits';
    spend(s, price * units);
    s.stock[cmd.good] = (s.stock[cmd.good] ?? 0) + units;
    if (!isTreat && CARGO[cmd.good as CargoId].contraband) s.heat = Math.min(100, s.heat + 1);
    ctx.emit('buy', { good: cmd.good, units });
  },
  sell(ctx: Ctx<State>, cmd: C<{ good: string; units: number }>) {
    const s = ctx.state;
    const units = Math.floor(Number(cmd.units));
    if (!(units > 0) || (s.stock[cmd.good] ?? 0) < units) return 'not enough in stock';
    if (cmd.good in TREATS) return 'treats are for gifting';
    s.stock[cmd.good] -= units;
    earn(s, marketSellPrice(s, 'home', cmd.good) * units);
    ctx.emit('sell', { good: cmd.good, units });
  },

  startResearch(ctx: Ctx<State>, cmd: C<{ id: string }>) {
    const s = ctx.state;
    const def = RESEARCH_BY_ID[cmd.id];
    if (!def) return 'no such research';
    const why = canStartResearch(s, def);
    if (why) return why;
    s.data -= def.data;
    spend(s, def.credits);
    s.relics -= def.relics ?? 0;
    s.research.active.push({ id: def.id, progress: 0 });
    ctx.emit('researchStart', { id: def.id });
  },

  takeLoan(ctx: Ctx<State>) {
    const s = ctx.state;
    if (s.loan) return 'you already have a loan';
    if (s.credits >= N.loanOfferBelow * 3) return 'the Port Authority says you look fine';
    earn(s, N.loanAmount);
    s.loan = { amount: Math.round(N.loanAmount * (1 + N.loanInterest)), dueDay: ctx.clock.day + N.loanDays };
    s.loanOffered = false;
    ctx.emit('loan', {});
  },
  repayLoan(ctx: Ctx<State>, cmd: C<{ amount?: number }>) {
    const s = ctx.state;
    if (!s.loan) return 'no loan';
    const amt = Math.min(s.loan.amount, Math.floor(Number(cmd.amount ?? s.loan.amount)), Math.max(0, s.credits));
    if (amt <= 0) return 'not enough credits';
    spend(s, amt);
    s.loan.amount -= amt;
    if (s.loan.amount <= 0) s.loan = null;
    ctx.emit('repay', { amt });
  },

  claimCharter(ctx: Ctx<State>, cmd: C<{ id: string }>) {
    const s = ctx.state;
    const c = CHARTER.find((x) => x.id === cmd.id);
    if (!c) return 'no such bundle';
    if (s.charter.includes(c.id)) return 'already restored';
    if (!charterDone(s, c.id)) return 'not complete yet';
    s.charter.push(c.id);
    switch (c.id) {
      case 'food': earn(s, 800); break;
      case 'fleet': s.data += 8; break;
      case 'clean': for (const f of Object.keys(s.rep) as (keyof State['rep'])[]) s.rep[f] = Math.min(100, s.rep[f] + 10); break;
      case 'ore': earn(s, 1200); break;
      case 'medical': s.relics += 1; break;
      case 'science': s.relics += 1; break;
      case 'friends': earn(s, 1500); break;
    }
    ctx.emit('charter', { id: c.id });
    logMsg(s, ctx.clock.day, `Charter restored: ${c.name}!`, 'good');
  },
  buyDeed(ctx: Ctx<State>, cmd: C<{ name: string }>) {
    const s = ctx.state;
    if (s.deedOwned) return 'you already own the station';
    if (!allCharter(s)) return 'restore every Charter bundle first';
    if (s.credits < N.deedPrice) return `needs ₡${N.deedPrice.toLocaleString('en-US')}`;
    const name = String(cmd.name ?? '').trim().slice(0, 20) || 'Rustwater Port';
    spend(s, N.deedPrice);
    s.deedOwned = true;
    s.portName = name;
    ctx.emit('deed', { name });
  },

  enterRegatta(ctx: Ctx<State>, cmd: C<{ shipId: number }>) {
    const s = ctx.state;
    const r = s.regatta;
    if (!r || r.day !== ctx.clock.day) return 'no regatta today';
    if (r.shipId != null) return 'already raced';
    const ship = shipById(s, cmd.shipId);
    if (!ship || ship.status !== 'docked') return 'pick a docked ship';
    if (s.credits < N.festivalFee) return 'not enough credits';
    spend(s, N.festivalFee);
    const st = shipStats(s, ship);
    const mine = st.speed * 10 + ctx.rng.range(0, 6);
    const rivals = [ctx.rng.range(9, 17), ctx.rng.range(8, 15), ctx.rng.range(10, 19)];
    const place = 1 + rivals.filter((x) => x > mine).length;
    const prize = place === 1 ? 1500 : place === 2 ? 600 : place === 3 ? 250 : 0;
    if (prize) earn(s, prize);
    if (place === 1) s.relics += 1;
    r.shipId = ship.id;
    r.result = place === 1 ? `1st place! ₡1,500 and a Xeno-Relic trophy!` : place === 4 ? 'Last place, but the crowd loved the paint job.' : `${place === 2 ? '2nd' : '3rd'} place! ₡${prize}.`;
    ctx.emit('regatta', { shipId: ship.id, place, prize, mine, rivals });
  },

  endDay(ctx: Ctx<State>) {
    if (ctx.clock.hour < 8) return 'the day has barely started';
    ctx.endDay();
  },
};

export function canAfford(s: State, n: number) {
  return s.credits - n >= DEBT_LIMIT;
}

export { legMinutes, PAINTS };
