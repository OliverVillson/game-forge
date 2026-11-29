/** The one serializable GameState and its starting values. */
import type { Rng } from '../../kit/sim';
import {
  N, FACTION_IDS, type BuildingId, type CaptainPerk, type CargoId, type FactionId, type GiftId, type LocId, type ManagerId,
  type ModuleId, type RouteId, type ShipClass, GOODS, LOC_IDS, CARGO, LOCS, CAPTAIN_FIRST, CAPTAIN_LAST, CAPTAIN_PERKS, CAPTAIN_SPECIES,
} from './data';
import type { NpcId } from './npcs';
import { NPC_IDS } from './npcs';

export interface Module { type: ModuleId; tier: number }

export interface Trip {
  contractId: number | null;
  kind: 'contract' | 'trade' | 'scrap' | 'regatta';
  dest: LocId;
  route: RouteId;
  cargo: CargoId;
  units: number;
  /** minutes for one leg */
  legMin: number;
  /** minutes elapsed in total trip (0 .. 2*legMin) */
  elapsed: number;
  payout: number;
  /** credits gained or lost on the way (events) */
  bonus: number;
  deadlineDay: number;
  arrived: boolean;
  delivered: boolean;
  /** fraction of cargo lost/damaged 0..1 */
  cargoLoss: number;
  late: boolean;
  dataEarned: number;
  /** event trigger points (elapsed minutes) not yet fired */
  eventAt: number[];
  holding: boolean;
  confiscated: boolean;
  repDelta: number;
  heatDelta: number;
  notes: string[];
  folded?: boolean;
  /** game minute stamp when launched (for view) */
  launchedDay: number;
}

export interface Ship {
  id: number;
  name: string;
  cls: ShipClass;
  hull: number;
  wear: number;
  fuel: number;
  modules: Module[];
  paint: number;
  captainId: number | null;
  status: 'docked' | 'away';
  berth: number;
  trip: Trip | null;
  trips: number;
}

export interface Contract {
  id: number;
  client: FactionId;
  cargo: CargoId;
  units: number;
  dest: LocId;
  deadlineDay: number;
  payout: number;
  risk: number; // 0..3
  special?: 'scrap' | 'trusted' | 'tutorial';
}

export interface Captain {
  id: number;
  name: string;
  species: string;
  perk: CaptainPerk;
  level: number;
  xp: number;
  wage: number;
  hireCost: number;
  hired: boolean;
}

export interface PendingEvent {
  uid: number;
  eventId: string;
  shipId: number;
  /** extra vars, e.g. bribe cost */
  vars: Record<string, number>;
}

export interface NpcState { points: number; talkedDay: number; giftedDay: number; scenes: number[]; perk: boolean; known: string[] }

export interface LedgerDay { day: number; income: number; expense: number }

export interface State {
  credits: number;
  data: number;
  relics: number;
  heat: number;
  cleanDays: number;
  everContraband: boolean;
  rep: Record<FactionId, number>;
  berths: number;
  lockedBerth: number; // berth index locked by raid, -1 none
  lockedUntilDay: number;
  buildings: Record<BuildingId, boolean>;
  ships: Ship[];
  nextId: number;
  contracts: Contract[];
  /** price per unit at each location (and 'home' = Rustwater) */
  prices: Record<string, Record<string, number>>;
  /** tomorrow's trend +1/0/-1 per loc per good (for forecasting) */
  trend: Record<string, Record<string, number>>;
  stock: Record<string, number>; // warehouse goods + treats
  news: { text: string; cargo: CargoId; loc?: LocId; mult: number }[];
  managers: ManagerId[];
  captains: Captain[];
  npcs: Record<NpcId, NpcState>;
  research: { done: string[]; active: { id: string; progress: number }[] };
  charter: string[];
  deedOwned: boolean;
  portName: string;
  stats: { delivered: Record<string, number>; deliveries: number; contrabandRuns: number; inspections: number; earned: number; eventsSeen: number; daysPlayed: number };
  ledger: LedgerDay[];
  today: { income: number; expense: number };
  loan: { amount: number; dueDay: number } | null;
  loanOffered: boolean;
  pending: PendingEvent[];
  tutorial: { step: number; done: boolean };
  flags: Record<string, number>;
  log: { day: number; text: string; tone: 'good' | 'bad' | 'info' }[];
  regatta: { day: number; shipId: number | null; result: string } | null;
}

export function createState(rng: Rng): State {
  const npcs = {} as Record<NpcId, NpcState>;
  for (const id of NPC_IDS) npcs[id] = { points: 0, talkedDay: 0, giftedDay: 0, scenes: [], perk: false, known: [] };
  const rep = {} as Record<FactionId, number>;
  for (const f of FACTION_IDS) rep[f] = 5;
  const s: State = {
    credits: N.startCredits,
    data: 0,
    relics: 0,
    heat: 0,
    cleanDays: 0,
    everContraband: false,
    rep,
    berths: N.startBerths,
    lockedBerth: -1,
    lockedUntilDay: 0,
    buildings: { rdlab: false, repairbay: false, fueldepot: false, warehouse: false, lounge: false, bribedesk: false, neonsign: false },
    ships: [],
    nextId: 1,
    contracts: [],
    prices: {},
    trend: {},
    stock: {},
    news: [],
    managers: [],
    captains: [],
    npcs,
    research: { done: [], active: [] },
    charter: [],
    deedOwned: false,
    portName: 'Rustwater Port',
    stats: { delivered: {}, deliveries: 0, contrabandRuns: 0, inspections: 0, earned: 0, eventsSeen: 0, daysPlayed: 0 },
    ledger: [],
    today: { income: 0, expense: 0 },
    loan: null,
    loanOffered: false,
    pending: [],
    tutorial: { step: 0, done: false },
    flags: {},
    log: [],
    regatta: null,
  };
  s.ships.push({ id: s.nextId++, name: 'Old Bessie', cls: 'mule', hull: 50, wear: 30, fuel: 100, modules: [], paint: 1, captainId: null, status: 'docked', berth: 0, trip: null, trips: 0 });
  // base prices
  for (const loc of ['home', ...LOC_IDS]) {
    s.prices[loc] = {};
    s.trend[loc] = {};
    for (const g of GOODS) {
      const mult = loc === 'home' ? 1 : (LOCS[loc as LocId].prices[g] ?? 1);
      s.prices[loc][g] = Math.max(1, Math.round(CARGO[g].price * mult * rng.range(0.9, 1.1)));
      s.trend[loc][g] = 0;
    }
  }
  return s;
}

export function makeCaptain(s: State, rng: Rng): Captain {
  const perks = Object.keys(CAPTAIN_PERKS) as CaptainPerk[];
  const level = rng.chance(0.25) ? 2 : 1;
  return {
    id: s.nextId++,
    name: `${rng.pick(CAPTAIN_FIRST)} ${rng.pick(CAPTAIN_LAST)}`,
    species: rng.pick(CAPTAIN_SPECIES),
    perk: rng.pick(perks),
    level,
    xp: 0,
    wage: 20 + level * 10,
    hireCost: 300 + level * 250,
    hired: false,
  };
}

export type { GiftId };
