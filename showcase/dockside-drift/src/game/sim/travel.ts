/** Trips: launch, move along, fire events, customs, delivery and docking. */
import type { Rng } from '../../kit/sim';
import { CARGO, LOCS, N, ROUTES, type CargoId, type LocId, type RouteId } from './data';
import { EVENTS, EVENT_BY_ID, INSPECTION, evCtx, type Outcome, type EvCtx } from './events';
import { NPCS } from './npcs';
import {
  addRep, captainOf, damageMult, eventChance, has, inspectionChance, legMinutes, luckBonus, payoutMult, shipStats, fuelCost, marketSellPrice, heatFloor,
} from './rules';
import type { Ship, State, Trip } from './state';

export interface Env {
  s: State;
  rng: Rng;
  emit: (type: string, data?: Record<string, unknown>) => void;
  day: number;
}

export function logMsg(s: State, day: number, text: string, tone: 'good' | 'bad' | 'info' = 'info') {
  s.log.push({ day, text, tone });
  if (s.log.length > 60) s.log.shift();
}

export function spend(s: State, n: number) {
  s.credits -= n;
  s.today.expense += n;
}
export function earn(s: State, n: number) {
  s.credits += n;
  s.today.income += n;
  s.stats.earned += n;
}
function money(s: State, n: number) {
  if (n >= 0) earn(s, n);
  else spend(s, -n);
}

export interface LaunchSpec {
  kind: Trip['kind'];
  contractId: number | null;
  dest: LocId;
  route: RouteId;
  cargo: CargoId;
  units: number;
  payout: number;
  deadlineDay: number;
  fold?: boolean;
}

export function launch(env: Env, ship: Ship, spec: LaunchSpec) {
  const { s, rng } = env;
  const legMin = spec.fold ? 5 : legMinutes(s, ship, spec.dest, spec.route);
  const fuel = fuelCost(s, ship, spec.dest, spec.route);
  spend(s, fuel);
  const eventAt: number[] = [];
  const tutorialTrip = !s.tutorial.done && s.tutorial.step <= 3 && !s.flags.tutEvent;
  if (tutorialTrip) {
    eventAt.push(Math.round(legMin * 0.5));
  } else if (!spec.fold && spec.kind !== 'scrap') {
    const p = eventChance(spec.dest, spec.route);
    if (rng.chance(p)) eventAt.push(Math.round(rng.range(0.2, 0.85) * legMin));
    if (rng.chance(p * 0.35)) eventAt.push(Math.round(legMin + rng.range(0.15, 0.8) * legMin));
  }
  ship.status = 'away';
  ship.fuel = 100;
  ship.trip = {
    contractId: spec.contractId, kind: spec.kind, dest: spec.dest, route: spec.route, cargo: spec.cargo, units: spec.units,
    legMin, elapsed: 0, payout: spec.payout, bonus: 0, deadlineDay: spec.deadlineDay, arrived: false, delivered: false,
    cargoLoss: 0, late: false, dataEarned: 0, eventAt: eventAt.sort((a, b) => a - b), holding: false, confiscated: false,
    repDelta: 0, heatDelta: 0, notes: [], folded: !!spec.fold, launchedDay: env.day,
  };
  if (CARGO[spec.cargo].contraband) {
    s.stats.contrabandRuns += 1;
    s.everContraband = true;
    if (spec.dest === 'helix') s.flags.smuggledHelix = 1;
  }
  env.emit('launch', { shipId: ship.id, dest: spec.dest });
  logMsg(s, env.day, `${ship.name} launched for ${LOCS[spec.dest].name}.`);
}

/** Advance one ship by `minutes`. Stops early when an event needs the player. */
export function advanceShip(env: Env, ship: Ship, minutes: number) {
  const t = ship.trip;
  if (!t) return;
  let left = minutes;
  let guard = 0;
  while (left > 0 && !t.holding && ship.trip && guard++ < 20) {
    const total = t.legMin * 2;
    const targets = [total];
    if (!t.arrived) targets.push(t.legMin);
    if (t.eventAt.length) targets.push(t.eventAt[0]);
    const next = Math.min(...targets.filter((x) => x >= t.elapsed));
    const step = Math.min(left, Math.max(0, next - t.elapsed));
    t.elapsed += step;
    left -= step;
    ship.fuel = Math.max(5, 100 - (t.elapsed / total) * 70);
    if (t.eventAt.length && t.elapsed >= t.eventAt[0]) {
      t.eventAt.shift();
      fireEvent(env, ship);
      continue;
    }
    if (!t.arrived && t.elapsed >= t.legMin) {
      arrive(env, ship);
      continue;
    }
    if (t.elapsed >= total) {
      dock(env, ship);
      return;
    }
    if (step === 0) break;
  }
}

function pushPending(env: Env, ship: Ship, eventId: string, vars: Record<string, number> = {}) {
  const { s } = env;
  ship.trip!.holding = true;
  s.pending.push({ uid: s.nextId++, eventId, shipId: ship.id, vars });
  s.stats.eventsSeen += 1;
  env.emit('travelEvent', { shipId: ship.id, eventId });
}

function fireEvent(env: Env, ship: Ship) {
  const { s, rng } = env;
  if (!s.tutorial.done && !s.flags.tutEvent) {
    s.flags.tutEvent = 1;
    pushPending(env, ship, 'tut_anomaly');
    return;
  }
  const c = evCtx(s, ship);
  const pool = EVENTS.map((e) => ({ item: e, weight: e.weight(c) })).filter((x) => x.weight > 0);
  // Avoid repeating the last event seen.
  const last = s.flags.lastEvent;
  const filtered = pool.filter((p) => EVENTS.indexOf(p.item) !== last);
  const pick = rng.weighted(filtered.length ? filtered : pool);
  s.flags.lastEvent = EVENTS.indexOf(pick);
  pushPending(env, ship, pick.id);
}

function arrive(env: Env, ship: Ship) {
  const { s, rng } = env;
  const t = ship.trip!;
  t.arrived = true;
  t.late = env.day > t.deadlineDay;
  if (CARGO[t.cargo].contraband && !t.folded) {
    const p = inspectionChance(s, ship, t.dest, t.route);
    if (rng.chance(p)) {
      s.stats.inspections += 1;
      const st = shipStats(s, ship);
      if (st.holdPass > 0 && rng.chance(st.holdPass)) {
        t.notes.push('Customs scanned the ship, but the hidden hold fooled them.');
        logMsg(s, env.day, `${ship.name}: customs scan fooled by the hidden hold!`, 'good');
        env.emit('holdPass', { shipId: ship.id });
      } else {
        pushPending(env, ship, 'inspection');
        return;
      }
    }
  }
  deliver(env, ship);
}

export function deliver(env: Env, ship: Ship) {
  const { s, rng } = env;
  const t = ship.trip!;
  if (t.delivered) return;
  t.delivered = true;
  const st = shipStats(s, ship);
  const c = CARGO[t.cargo];
  let mult = 1 - t.cargoLoss;
  // Kinds of cargo trouble
  if (c.fragile && t.route === 'fast' && rng.chance(0.5)) {
    mult *= 0.85;
    t.notes.push('Rough ride: some fragile crates cracked (-15%).');
  }
  if (c.perishes) {
    const shortTrip = t.legMin * 2 < 2 * 1440;
    const protectedFood = st.cold || (has(s, 'log4') && shortTrip);
    if (t.late && !protectedFood) {
      mult *= 0.6;
      t.notes.push('Late and wilted: food lost 40% of its value.');
    }
  } else if (t.late && t.kind === 'contract') {
    mult *= 0.75;
    t.notes.push('Late delivery: client paid 25% less.');
  }
  if (t.confiscated) mult = 0;
  let value = t.payout;
  if (t.kind === 'trade') value = t.units * marketSellPrice(s, t.dest, t.cargo);
  if (t.kind === 'contract' && c.needsCabin) value = Math.round(value * st.cabin);
  value = Math.round(value * mult * (t.kind === 'trade' ? 1 : payoutMult(s, ship)));
  t.payout = value;
  if (t.kind === 'trade' && s.prices[t.dest]) {
    // selling pushes the price down a bit
    s.prices[t.dest][t.cargo] = Math.max(1, Math.round(s.prices[t.dest][t.cargo] * (1 - Math.min(0.25, t.units / 200))));
  }
  if (!t.confiscated && t.kind !== 'regatta') {
    const units = Math.round(t.units * (1 - t.cargoLoss));
    s.stats.delivered[t.cargo] = (s.stats.delivered[t.cargo] ?? 0) + units;
    s.stats.deliveries += 1;
    t.dataEarned += rng.int(N.dataPerDelivery[0], N.dataPerDelivery[1]) + (LOCS[t.dest].dist >= 8 ? 1 : 0);
    const fac = LOCS[t.dest].faction;
    if (fac && t.kind !== 'scrap') t.repDelta += t.late ? 1 : 3 + Math.floor(t.units / 15);
    if (c.contraband) {
      t.heatDelta += N.heatPerContraband;
      t.dataEarned += t.dest === 'gutter' ? 2 : 0; // the Syndicate "shares notes"
      if (t.dest !== 'gutter') addRep(s, 'helix', -2);
      s.cleanDays = 0;
    }
  }
}

export function dock(env: Env, ship: Ship) {
  const { s } = env;
  const t = ship.trip!;
  if (!t.delivered) deliver(env, ship);
  ship.status = 'docked';
  ship.trips += 1;
  ship.wear = Math.min(100, ship.wear + (t.route === 'fast' ? 4 : 2));
  ship.fuel = 100;
  const total = t.payout;
  if (total > 0) earn(s, total);
  s.data += t.dataEarned;
  if (t.repDelta) {
    const fac = LOCS[t.dest].faction;
    if (fac) addRep(s, fac, t.repDelta);
  }
  if (t.heatDelta) s.heat = Math.min(100, s.heat + t.heatDelta);
  if (t.kind === 'trade' && total > 0) s.flags.tradeProfit = (s.flags.tradeProfit ?? 0) + 1;
  // Captain XP (Captain Academy)
  const cap = captainOf(s, ship);
  if (cap && has(s, 'xen4')) {
    cap.xp += s.buildings.lounge ? 2 : 1;
    if (cap.xp >= cap.level * 3 && cap.level < 5) {
      cap.xp = 0;
      cap.level += 1;
      env.emit('captainLevel', { name: cap.name, level: cap.level });
      logMsg(s, env.day, `Captain ${cap.name} reached level ${cap.level}!`, 'good');
    }
  }
  if (!s.tutorial.done && s.tutorial.step <= 3) s.tutorial.step = 4;
  env.emit('dock', { shipId: ship.id, payout: total, data: t.dataEarned, notes: t.notes, dest: t.dest, cargo: t.cargo, confiscated: t.confiscated });
  logMsg(s, env.day, `${ship.name} docked: +₡${total}${t.dataEarned ? `, +${t.dataEarned} Data` : ''}.`, total > 0 ? 'good' : 'bad');
  ship.trip = null;
}

export function applyOutcome(env: Env, ship: Ship, o: Outcome) {
  const { s } = env;
  const t = ship.trip!;
  if (o.credits) money(s, o.credits);
  if (o.data) s.data += o.data;
  if (o.relic) {
    s.relics += o.relic;
    env.emit('relic', {});
  }
  if (o.hull) {
    const dmg = Math.max(1, Math.round(o.hull * damageMult(s, ship)));
    ship.hull = Math.max(1, ship.hull - dmg);
    env.emit('damage', { shipId: ship.id, dmg });
  }
  if (o.heat) s.heat = Math.max(Math.min(heatFloor(s), s.heat), Math.min(100, s.heat + o.heat));
  if (o.rep) {
    const fac = LOCS[t.dest].faction;
    if (fac) addRep(s, fac, o.rep);
  }
  if (o.repF) addRep(s, o.repF[0] as any, o.repF[1]);
  if (o.delay) {
    t.elapsed = Math.max(0, t.elapsed - o.delay);
    if (o.delay < 0) {
      // Never skip past arrival or the end of the trip
      const cap = t.arrived ? t.legMin * 2 - 1 : t.legMin - 1;
      t.elapsed = Math.min(t.elapsed, cap);
    } else if (t.arrived) {
      t.elapsed = Math.max(t.elapsed, t.legMin);
    }
  }
  if (o.cargoLoss) t.cargoLoss = Math.min(1, t.cargoLoss + o.cargoLoss);
  if (o.flag) s.flags[o.flag] = 1;
  if (o.npc) {
    const n = s.npcs[o.npc[0]];
    if (n) n.points = Math.max(0, Math.min(50, n.points + o.npc[1]));
  }
  if (o.stock) s.stock[o.stock[0]] = (s.stock[o.stock[0]] ?? 0) + o.stock[1];
  if (o.confiscate) {
    t.confiscated = true;
    s.cleanDays = 0;
  }
}

export function choiceOdds(c: EvCtx, eventId: string, i: number): number | null {
  const e = EVENT_BY_ID[eventId];
  const ch = e?.choices[i];
  if (!ch?.odds) return null;
  return Math.max(0.05, Math.min(0.95, ch.odds(c) + luckBonus(c.s, c.ship)));
}

/** Resolve the player's choice for a pending event. Returns an error string or the outcome text. */
export function resolveEvent(env: Env, uid: number, choice: number): { error?: string; text?: string; success?: boolean } {
  const { s, rng } = env;
  const idx = s.pending.findIndex((p) => p.uid === uid);
  if (idx < 0) return { error: 'no such event' };
  const p = s.pending[idx];
  const ship = s.ships.find((x) => x.id === p.shipId);
  if (!ship || !ship.trip) {
    s.pending.splice(idx, 1);
    return { error: 'ship is gone' };
  }
  const e = EVENT_BY_ID[p.eventId];
  const ch = e.choices[choice];
  if (!ch) return { error: 'no such choice' };
  const c = evCtx(s, ship);
  const req = ch.req?.(c);
  if (req) return { error: req };
  const odds = choiceOdds(c, p.eventId, choice);
  const success = odds == null ? true : rng.chance(odds);
  const raw = success ? ch.ok : ch.fail ?? ch.ok;
  const o = typeof raw === 'function' ? raw(c) : raw;
  if (o.credits && o.credits < 0 && s.credits + o.credits < -2000) return { error: 'not enough credits' };
  s.pending.splice(idx, 1);
  applyOutcome(env, ship, o);
  ship.trip.holding = false;
  ship.trip.notes.push(o.text);
  if (p.eventId === 'inspection') {
    if (choice === 0) s.cleanDays = 0;
    if (!success) s.cleanDays = 0;
    deliver(env, ship);
  }
  env.emit('eventResolved', { shipId: ship.id, eventId: p.eventId, success, text: o.text });
  return { text: o.text, success };
}

export { INSPECTION, ROUTES, NPCS };
