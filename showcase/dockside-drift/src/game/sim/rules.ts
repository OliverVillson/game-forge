/**
 * Pure rule functions: ship stats, travel, fuel, inspection odds, upkeep,
 * prices, research availability. No state changes here (except helpers
 * explicitly named addRep), so tests can call them directly.
 */
import {
  N, BUILDINGS, CARGO, LOCS, MANAGERS, MODULES, RESEARCH, RESEARCH_BY_ID, ROUTES, SHIPS, CHARTER, repTier, PAINTS,
  type BuildingId, type CargoId, type FactionId, type LocId, type ModuleId, type ResearchDef, type RouteId,
} from './data';
import { hearts, NPC_IDS, type NpcId } from './npcs';
import type { Captain, Ship, State } from './state';

export const has = (s: State, id: string) => s.research.done.includes(id);
export const hasMgr = (s: State, id: string) => s.managers.includes(id as any);
export const npcPerk = (s: State, id: NpcId) => s.npcs[id]?.perk === true;

export function captainOf(s: State, ship: Ship): Captain | null {
  if (ship.captainId == null) return null;
  return s.captains.find((c) => c.id === ship.captainId && c.hired) ?? null;
}
function capLevel(s: State, ship: Ship, perk: string) {
  const c = captainOf(s, ship);
  return c && c.perk === perk ? c.level : 0;
}

export function moduleTier(ship: Ship, type: ModuleId): number {
  const m = ship.modules.find((x) => x.type === type);
  return m ? m.tier : -1;
}

export interface ShipStats {
  cargo: number;
  speed: number;
  maxHull: number;
  slots: number;
  shield: number;
  holdPass: number;
  jammer: number;
  nav: number;
  cabin: number;
  cold: boolean;
  hasNav: boolean;
}

export function shipStats(s: State, ship: Ship): ShipStats {
  const def = SHIPS[ship.cls];
  const v = (t: ModuleId) => {
    const tier = moduleTier(ship, t);
    return tier >= 0 ? MODULES[t].values[tier] : 0;
  };
  let slots = def.slots + (has(s, 'eng3') && def.cls <= 2 ? 1 : 0);
  let maxHull = def.hull + v('armor');
  if (has(s, 'eng1')) maxHull = Math.round(maxHull * 1.1);
  const wearPenalty = 1 - Math.min(0.15, ship.wear / 400);
  let holdPass = v('hold');
  if (def.hiddenHold) holdPass = Math.max(holdPass, 0.5) + (holdPass > 0 ? 0.15 : 0);
  return {
    cargo: def.cargo + v('pod'),
    speed: +(def.speed * (1 + v('engine')) * wearPenalty).toFixed(2),
    maxHull,
    slots,
    shield: v('shield'),
    holdPass: Math.min(0.92, holdPass),
    jammer: v('jammer'),
    nav: v('nav'),
    cabin: v('cabin'),
    cold: moduleTier(ship, 'cold') >= 1,
    hasNav: moduleTier(ship, 'nav') >= 1,
  };
}

/** Why a location is closed (null = open) for the fleet / a given ship. */
export function locLocked(s: State, loc: LocId, ship?: Ship): string | null {
  const d = LOCS[loc];
  if (d.unlock === 'nav') {
    if (ship) return shipStats(s, ship).hasNav ? null : 'needs a Nav Computer';
    return s.ships.some((sh) => shipStats(s, sh).hasNav) ? null : 'needs a Nav Computer';
  }
  if (d.unlock === 'rep_verdant2') return repTier(s.rep.verdant) >= 2 ? null : 'needs Verdant rep: Trusted';
  if (d.unlock === 'research_first_contact') return has(s, 'xen6') ? null : 'unknown';
  return null;
}
export function locVisible(s: State, loc: LocId) {
  return LOCS[loc].unlock !== 'research_first_contact' || has(s, 'xen6');
}

/** Minutes for one leg of a trip. */
export function legMinutes(s: State, ship: Ship, loc: LocId, route: RouteId): number {
  const st = shipStats(s, ship);
  let m = (LOCS[loc].dist * N.minutesPerDist * ROUTES[route].time) / Math.max(0.2, st.speed);
  m *= 1 - st.nav;
  if (has(s, 'log1')) m *= 0.9;
  m *= 1 - 0.08 * capLevel(s, ship, 'pilot');
  return Math.max(20, Math.round(m));
}

export function fuelCost(s: State, ship: Ship, loc: LocId, route: RouteId): number {
  const clsMult = SHIPS[ship.cls].cls === 3 ? 1.6 : SHIPS[ship.cls].cls === 2 ? 1.25 : 1;
  let c = LOCS[loc].dist * 2 * N.fuelPerDist * ROUTES[route].fuel * clsMult;
  if (s.buildings.fueldepot) c *= 0.7;
  if (has(s, 'log2')) c *= 0.8;
  return Math.max(1, Math.round(c));
}

export function heatFloor(s: State) {
  return s.research.done.filter((id) => id.startsWith('sha')).length * 2;
}

/** Chance that customs inspects a contraband ship on this route (0..1). */
export function inspectionChance(s: State, ship: Ship, loc: LocId, route: RouteId): number {
  const st = shipStats(s, ship);
  let p = LOCS[loc].strict + s.heat * 0.004;
  p *= ROUTES[route].inspect;
  p -= st.jammer;
  if (has(s, 'sha2')) p -= 0.15;
  p -= 0.05 * capLevel(s, ship, 'smooth');
  return Math.max(0.03, Math.min(0.95, p));
}

export function dangerLevel(loc: LocId, route: RouteId) {
  return LOCS[loc].danger * ROUTES[route].danger + (route === 'shady' ? 0.6 : 0) + (route === 'fast' ? 0.3 : 0);
}

/** Probability of at least one travel event. */
export function eventChance(loc: LocId, route: RouteId) {
  return Math.min(0.85, 0.3 + dangerLevel(loc, route) * 0.13);
}

export function bribeCost(s: State) {
  let c = 150 + s.heat * 12;
  if (has(s, 'sha5')) c *= 0.7;
  if (npcPerk(s, 'silk')) c *= 0.75;
  return Math.round(c);
}

export function runOdds(s: State, ship: Ship) {
  const st = shipStats(s, ship);
  return Math.max(0.1, Math.min(0.92, 0.15 + st.speed * 0.3 + 0.06 * capLevel(s, ship, 'pilot') + 0.06 * capLevel(s, ship, 'lucky')));
}

export function luckBonus(s: State, ship: Ship) {
  return 0.06 * capLevel(s, ship, 'lucky');
}

export function damageMult(s: State, ship: Ship) {
  const st = shipStats(s, ship);
  return (1 - st.shield) * (1 - 0.12 * capLevel(s, ship, 'tough'));
}

export function payoutMult(s: State, ship: Ship | null) {
  let m = 1;
  if (s.buildings.lounge) m += 0.05;
  if (npcPerk(s, 'miravel')) m += 0.05;
  if (ship) m += 0.06 * capLevel(s, ship, 'haggler');
  return m;
}

export function repGain(s: State, n: number) {
  return n > 0 && has(s, 'xen5') ? Math.round(n * 1.25 * 10) / 10 : n;
}

export function addRep(s: State, f: FactionId, n: number) {
  s.rep[f] = Math.max(0, Math.min(100, Math.round((s.rep[f] + repGain(s, n)) * 10) / 10));
}

export function upkeep(s: State) {
  const berths = s.berths * N.berthRent;
  const crew = s.ships.length * N.crewWage;
  let mgr = s.managers.reduce((a, m) => a + MANAGERS[m].salary, 0);
  if (has(s, 'xen3')) mgr *= 0.9;
  let caps = s.captains.filter((c) => c.hired).reduce((a, c) => a + c.wage, 0);
  if (npcPerk(s, 'nonna')) caps *= 0.75;
  let total = berths + crew + mgr + caps;
  const discount = hasMgr(s, 'miravel') ? Math.round(total * 0.15) : 0;
  total -= discount;
  return { berths, crew, managers: Math.round(mgr), captains: Math.round(caps), discount, total: Math.round(total) };
}

export function berthPrice(s: State) {
  const base = N.berthPrices[s.berths] ?? 99999;
  return Math.round(npcPerk(s, 'krrsh') ? base * 0.85 : base);
}

export function shipPrice(s: State, cls: keyof typeof SHIPS) {
  let p = SHIPS[cls].price;
  if ((cls === 'hauler' || cls === 'barge') && repTier(s.rep.miners) >= 2) p *= 0.85;
  if (cls === 'courier' && repTier(s.rep.helix) >= 2) p *= 0.85;
  return Math.round(p);
}

export function maxModuleTier(s: State) {
  return has(s, 'eng4') ? 3 : has(s, 'eng2') ? 2 : 1;
}
export function moduleAvailable(s: State, type: ModuleId, tier: number): string | null {
  if (tier === 0) return type === 'hold' ? (has(s, 'sha1') ? null : "needs Smuggler's Lining") : 'n/a';
  if (tier > maxModuleTier(s)) return tier === 2 ? 'needs Tier-2 Modules' : 'needs Tier-3 Modules';
  return null;
}
export function modulePrice(type: ModuleId, tier: number) {
  return MODULES[type].prices[tier];
}
export function repairCost(s: State, ship: Ship) {
  const missing = shipStats(s, ship).maxHull - ship.hull;
  let c = Math.max(0, missing) * N.repairCostPerHull + Math.round(ship.wear * 2);
  if (npcPerk(s, 'grumble')) c *= 0.5;
  return Math.round(c);
}

export function marketBuyPrice(s: State, good: string) {
  const base = s.prices.home[good] ?? 10;
  return Math.max(1, Math.round(base * (npcPerk(s, 'ozzle') ? 0.9 : 1)));
}
export function marketSellPrice(s: State, loc: string, good: string) {
  return Math.max(1, Math.round((s.prices[loc]?.[good] ?? 1) * 0.92));
}
export function warehouseCap(s: State) {
  return s.buildings.warehouse ? N.warehouseBig : N.warehouseBase;
}
export function stockUsed(s: State) {
  return Object.entries(s.stock).filter(([k]) => k in CARGO).reduce((a, [, v]) => a + v, 0);
}

export function contractsPerDay(s: State) {
  const tiers = Object.values(s.rep).reduce((a, r) => a + repTier(r), 0);
  let n = 4 + Math.min(3, Math.floor(tiers / 2));
  if (s.buildings.neonsign) n += 1;
  if (has(s, 'log5')) n += 1;
  return Math.min(9, n);
}

export function trusted(s: State) {
  return s.heat <= N.trustedHeat && s.cleanDays >= N.trustedCleanDays && s.stats.deliveries >= 4;
}

export function researchSlots(s: State) {
  return has(s, 'log7') ? 2 : 1;
}
export function researchMinutes(s: State, def: ResearchDef) {
  return Math.round(def.days * 1440 / (npcPerk(s, 'quillix') ? 1.2 : 1));
}
export type ResearchStatus = 'done' | 'active' | 'available' | 'locked';
export function researchStatus(s: State, def: ResearchDef): { status: ResearchStatus; reason: string | null } {
  if (has(s, def.id)) return { status: 'done', reason: null };
  if (s.research.active.some((a) => a.id === def.id)) return { status: 'active', reason: null };
  const missing = def.needs.filter((n) => !has(s, n));
  if (missing.length) return { status: 'locked', reason: `needs ${missing.map((m) => RESEARCH_BY_ID[m].name).join(', ')}` };
  if (def.rep && repTier(s.rep[def.rep.f]) < def.rep.tier) return { status: 'locked', reason: `needs ${def.rep.f === 'miners' ? "Miners' Union" : def.rep.f === 'helix' ? 'Helix Corp' : def.rep.f === 'verdant' ? 'Verdant' : 'Syndicate'} rep: Known` };
  return { status: 'available', reason: null };
}
export function canStartResearch(s: State, def: ResearchDef): string | null {
  if (!s.buildings.rdlab) return 'build the R&D Lab first';
  const st = researchStatus(s, def);
  if (st.status !== 'available') return st.reason ?? st.status;
  if (s.research.active.length >= researchSlots(s)) return 'lab is busy';
  if (s.data < def.data) return 'not enough Data';
  if (s.credits < def.credits) return 'not enough credits';
  if ((def.relics ?? 0) > s.relics) return `needs ${def.relics} Xeno-Relics`;
  return null;
}

export function buildingLocked(s: State, b: BuildingId, day: number): string | null {
  const d = BUILDINGS[b];
  if (s.buildings[b]) return 'built';
  if (d.minDay && day < d.minDay) return `available from day ${d.minDay}`;
  return null;
}

export function charterDone(s: State, id: string): boolean {
  const d = s.stats.delivered;
  switch (id) {
    case 'food': return (d.food ?? 0) >= 40;
    case 'fleet': return s.ships.length >= 3;
    case 'clean': return (s.flags.cleanAfterContraband ?? 0) > 0;
    case 'ore': return (d.ore ?? 0) >= 120;
    case 'medical': return (d.medical ?? 0) >= 25;
    case 'science': return s.research.done.length >= 6;
    case 'friends': return NPC_IDS.filter((n) => hearts(s, n) >= 3).length >= 4;
  }
  return false;
}
export function charterProgress(s: State, id: string): [number, number] {
  const d = s.stats.delivered;
  switch (id) {
    case 'food': return [Math.min(40, d.food ?? 0), 40];
    case 'fleet': return [Math.min(3, s.ships.length), 3];
    case 'clean': return [charterDone(s, id) ? 1 : 0, 1];
    case 'ore': return [Math.min(120, d.ore ?? 0), 120];
    case 'medical': return [Math.min(25, d.medical ?? 0), 25];
    case 'science': return [Math.min(6, s.research.done.length), 6];
    case 'friends': return [Math.min(4, NPC_IDS.filter((n) => hearts(s, n) >= 3).length), 4];
  }
  return [0, 1];
}
export const allCharter = (s: State) => CHARTER.every((c) => s.charter.includes(c.id));

export function canCarry(s: State, ship: Ship, cargo: CargoId, units: number): string | null {
  const st = shipStats(s, ship);
  if (units > st.cargo) return `needs ${units} cargo space (has ${st.cargo})`;
  if (CARGO[cargo].needsCabin && st.cabin <= 0) return 'needs a Passenger Cabin';
  return null;
}

export function paintsAvailable(s: State) {
  return PAINTS.map((p, i) => ({ ...p, i })).filter((p) => !p.secret || (s.flags.zixPaint ?? 0) > 0);
}

export function netWorth(s: State) {
  return s.credits + s.ships.reduce((a, sh) => a + SHIPS[sh.cls].price * 0.6, 0);
}

export { RESEARCH };
