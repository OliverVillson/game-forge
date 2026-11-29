/** Daily economy: contracts, news and prices, upkeep, heat, raids, loans, overnight work. */
import {
  CARGO, CONTRABAND, GOODS, LOCS, LOC_IDS, N, NEWS, repTier, FESTIVAL_DAY, RESEARCH_BY_ID,
  type CargoId, type FactionId, type LocId,
} from './data';
import { hearts, NPC_IDS } from './npcs';
import {
  contractsPerDay, has, hasMgr, heatFloor, locLocked, npcPerk, researchMinutes, shipStats, trusted, upkeep, canCarry, legMinutes,
} from './rules';
import { makeCaptain, type Contract, type State } from './state';
import { advanceShip, earn, logMsg, spend, type Env, launch } from './travel';

function maxFleetCap(s: State) {
  return Math.max(10, ...s.ships.map((sh) => shipStats(s, sh).cargo));
}

function contractPayout(s: State, cargo: CargoId, units: number, dest: LocId, rngMult: number, special?: string) {
  const fac = LOCS[dest].faction;
  const tier = fac ? repTier(s.rep[fac]) : 0;
  let p = units * CARGO[cargo].rate * (2 + LOCS[dest].dist) * (1 + 0.15 * tier) * rngMult * 0.75;
  if (special === 'trusted') p *= 1.6;
  // news effect
  for (const n of s.news) if (n.cargo === cargo && (!n.loc || n.loc === dest)) p *= 0.5 + n.mult * 0.5;
  return Math.round(p / 5) * 5;
}

function deadlineFor(dest: LocId, day: number, tight: boolean, extra: number) {
  const roundTripDays = (LOCS[dest].dist * N.minutesPerDist * 2.3) / 1200;
  return day + Math.ceil(roundTripDays) + (tight ? 0 : extra);
}

export function makeContract(env: Env, opts: { dest?: LocId; cargo?: CargoId; units?: number; special?: Contract['special']; client?: FactionId } = {}): Contract {
  const { s, rng, day } = env;
  const open = LOC_IDS.filter((l) => !locLocked(s, l) || LOCS[l].unlock === 'nav');
  const clean = open.filter((l) => !LOCS[l].onlyContraband);
  const dest = opts.dest ?? rng.pick(clean);
  const d = LOCS[dest];
  const cargo = opts.cargo ?? rng.weighted(Object.entries(d.demand).filter(([c]) => !CARGO[c as CargoId].contraband).map(([item, weight]) => ({ item: item as CargoId, weight: weight! })));
  const cap = maxFleetCap(s);
  const units = opts.units ?? Math.max(3, Math.min(Math.round(cap * 1.3), Math.round(rng.range(0.35, 1.15) * cap)));
  const client = opts.client ?? d.faction ?? rng.pick(['miners', 'verdant', 'helix'] as FactionId[]);
  return {
    id: s.nextId++,
    client,
    cargo,
    units,
    dest,
    deadlineDay: deadlineFor(dest, day, cargo === 'medical', rng.int(1, 2)),
    payout: contractPayout(s, cargo, units, dest, rng.range(0.9, 1.15), opts.special),
    risk: d.danger,
    special: opts.special,
  };
}

export function makeContrabandContract(env: Env): Contract {
  const { s, rng } = env;
  const dest: LocId = rng.chance(0.6) ? 'gutter' : rng.pick(LOC_IDS.filter((l) => !locLocked(s, l) && l !== 'gutter'));
  const cargo = rng.pick(CONTRABAND);
  const c = makeContract(env, { dest, cargo, client: 'syndicate', units: Math.max(3, Math.round(maxFleetCap(s) * rng.range(0.3, 0.9))) });
  c.risk = Math.min(3, LOCS[dest].danger + 1);
  return c;
}

export function generateContracts(env: Env) {
  const { s, rng, day } = env;
  // keep unexpired contracts that were not taken (max 2)
  const keep = s.contracts.filter((c) => c.deadlineDay > day + 1 && c.special !== 'scrap').slice(0, 2);
  const list: Contract[] = [...keep];
  if (day === 1 && !s.tutorial.done) {
    list.push({ ...makeContract(env, { dest: 'cinder', cargo: 'food', units: 8 }), special: 'tutorial' });
  }
  const n = contractsPerDay(s);
  let contraband = 1 + (hasMgr(s, 'silk') ? 2 : 0) + (repTier(s.rep.syndicate) >= 2 ? 1 : 0);
  if (day < 2) contraband = 0;
  while (list.length < n) {
    if (contraband > 0 && rng.chance(0.5)) {
      list.push(makeContrabandContract(env));
      contraband--;
    } else list.push(makeContract(env));
  }
  for (let i = 0; i < contraband; i++) list.push(makeContrabandContract(env));
  if (trusted(s)) {
    list.push(makeContract(env, { dest: 'helix', special: 'trusted', cargo: rng.pick(['medical', 'tech', 'passengers'] as CargoId[]) }));
  }
  // The always-available easy scrap run
  const smallest = Math.min(...s.ships.map((sh) => shipStats(s, sh).cargo), 10);
  list.push({ id: s.nextId++, client: 'miners', cargo: 'ore', units: smallest, dest: 'cinder', deadlineDay: day + 3, payout: Math.round(smallest * 13), risk: 0, special: 'scrap' });
  s.contracts = list;
}

export function rollNews(env: Env) {
  const { s, rng } = env;
  const count = rng.chance(0.4) ? 2 : 1;
  s.news = rng.shuffle(NEWS).slice(0, count).map((n) => ({ ...n }));
}

export function driftPrices(env: Env) {
  const { s, rng } = env;
  for (const loc of ['home', ...LOC_IDS]) {
    for (const g of GOODS) {
      const base = CARGO[g].price * (loc === 'home' ? 1 : LOCS[loc as LocId].prices[g] ?? 1);
      const cur = s.prices[loc][g];
      // apply yesterday's trend, revert toward base, add noise
      const trend = s.trend[loc][g] ?? 0;
      let next = cur * (1 + trend * 0.08) * 0.85 + base * 0.15;
      next *= rng.range(0.94, 1.06);
      s.prices[loc][g] = Math.max(1, Math.round(next));
      s.trend[loc][g] = rng.pick([-1, 0, 0, 1]);
    }
  }
  for (const n of s.news) {
    const locs = n.loc ? [n.loc] : LOC_IDS;
    for (const l of locs) s.prices[l][n.cargo] = Math.max(1, Math.round(s.prices[l][n.cargo] * n.mult));
  }
}

/** Advance research by minutes. */
export function advanceResearch(env: Env, minutes: number) {
  const { s } = env;
  if (!s.buildings.rdlab) return;
  for (const a of [...s.research.active]) {
    a.progress += minutes;
    const def = RESEARCH_BY_ID[a.id];
    if (a.progress >= researchMinutes(s, def)) {
      s.research.active = s.research.active.filter((x) => x !== a);
      s.research.done.push(a.id);
      env.emit('researchDone', { id: a.id, name: def.name });
      logMsg(s, env.day, `Research complete: ${def.name}!`, 'good');
      if (a.id.startsWith('sha')) s.heat = Math.max(s.heat, heatFloor(s));
    }
  }
}

/** Ships and research move during the skipped night (and any skipped evening). */
export function overnight(env: Env, minutes: number) {
  const { s } = env;
  for (let m = 0; m < minutes; m += 10) {
    const step = Math.min(10, minutes - m);
    for (const sh of s.ships) if (sh.trip) advanceShip(env, sh, step);
    advanceResearch(env, step);
  }
}

export function dayEnd(env: Env) {
  const { s } = env;
  const up = upkeep(s);
  spend(s, up.total);
  if (has(s, 'log6')) earn(s, 250 + s.ships.length * 40);
  // Loan: overdue loans are repaid from what is there
  if (s.loan && env.day >= s.loan.dueDay && s.credits > 0) {
    const pay = Math.min(s.credits, s.loan.amount);
    spend(s, pay);
    s.loan.amount -= pay;
    logMsg(s, env.day, `Port Authority collected ₡${pay} of your overdue loan.`, 'bad');
    if (s.loan.amount <= 0) s.loan = null;
  }
  // Overnight repairs on docked ships
  for (const sh of s.ships) {
    if (sh.status !== 'docked') continue;
    const max = shipStats(s, sh).maxHull;
    let r = 0;
    if (hasMgr(s, 'grumble')) r += 10;
    if (s.buildings.repairbay) r += 15;
    if (r) sh.hull = Math.min(max, sh.hull + r);
  }
  // Heat cools
  const decay = N.heatDecay + (hasMgr(s, 'silk') ? 2 : 0) + (npcPerk(s, 'pib') ? 1 : 0);
  const before = s.heat;
  s.heat = Math.max(heatFloor(s), s.heat - decay);
  if (s.everContraband && before > 0 && s.heat === 0) s.flags.cleanAfterContraband = 1;
  if (s.everContraband && s.heat === 0) s.flags.cleanAfterContraband = 1;
  s.cleanDays += 1;
  s.ledger.push({ day: env.day, income: s.today.income, expense: s.today.expense });
  if (s.ledger.length > 28) s.ledger.shift();
  s.today = { income: 0, expense: 0 };
  s.stats.daysPlayed += 1;
}

export function dayStart(env: Env, seasonDay: number) {
  const { s, rng, day } = env;
  rollNews(env);
  driftPrices(env);
  generateContracts(env);
  if (s.lockedUntilDay < day) s.lockedBerth = -1;
  // Cantina captains refresh weekly
  if (s.captains.filter((c) => !c.hired).length === 0 || day % 7 === 1) {
    s.captains = s.captains.filter((c) => c.hired);
    for (let i = 0; i < 3; i++) s.captains.push(makeCaptain(s, rng));
  }
  // Raids at high Heat
  if (s.heat >= N.raidHeat && rng.chance((s.heat - 50) / 100)) {
    const fine = Math.round(200 + s.heat * 8);
    spend(s, fine);
    const docked = s.ships.filter((sh) => sh.status === 'docked');
    s.lockedBerth = docked.length ? rng.pick(docked).berth : 0;
    s.lockedUntilDay = day;
    s.heat = Math.max(heatFloor(s), s.heat - 10);
    env.emit('raid', { fine, berth: s.lockedBerth });
    logMsg(s, day, `Customs raid! Fined ₡${fine}; berth ${s.lockedBerth + 1} locked today.`, 'bad');
  }
  // Loan offer when broke
  if (s.credits < N.loanOfferBelow && !s.loan) {
    if (!s.loanOffered) env.emit('loanOffer', {});
    s.loanOffered = true;
  }
  // Festival: Cargo Regatta
  if (seasonDay === FESTIVAL_DAY) {
    s.regatta = { day, shipId: null, result: '' };
    env.emit('festival', {});
  } else if (s.regatta && s.regatta.day < day) s.regatta = null;
  for (const id of NPC_IDS) {
    if (hearts(s, id) >= 5 && !s.npcs[id].perk) s.npcs[id].perk = true;
  }
  if (has(s, 'eng6')) s.flags.foldUsed = 0;
}

/** Krrsh: assign every idle docked ship to the best safe contract it can carry. */
export function autoAssign(env: Env) {
  const { s } = env;
  if (!hasMgr(s, 'krrsh')) return 0;
  let n = 0;
  for (const ship of s.ships) {
    if (ship.status !== 'docked' || ship.berth === s.lockedBerth) continue;
    if (ship.hull < shipStats(s, ship).maxHull * 0.3) continue;
    const options = s.contracts
      .filter((c) => !CARGO[c.cargo].contraband && c.risk <= 1 && !canCarry(s, ship, c.cargo, c.units) && !locLocked(s, c.dest, ship))
      .map((c) => ({ c, score: c.payout / legMinutes(s, ship, c.dest, 'safe') }))
      .sort((a, b) => b.score - a.score);
    const best = options[0]?.c;
    if (!best) continue;
    s.contracts = s.contracts.filter((c) => c !== best);
    launch(env, ship, { kind: best.special === 'scrap' ? 'scrap' : 'contract', contractId: best.id, dest: best.dest, route: 'safe', cargo: best.cargo, units: best.units, payout: best.payout, deadlineDay: best.deadlineDay });
    env.emit('autoAssign', { shipId: ship.id, contractId: best.id });
    logMsg(s, env.day, `Krrsh sent ${ship.name} to ${LOCS[best.dest].name}.`);
    n++;
  }
  return n;
}
