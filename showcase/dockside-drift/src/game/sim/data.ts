/**
 * Static game data: cargo, destinations, ships, modules, buildings, factions,
 * managers, captains, research, charter bundles and tuning numbers.
 * Plain data only (no Phaser), shared by sim and view.
 */

// ---------------------------------------------------------------- tuning
export const N = {
  startCredits: 1500,
  startBerths: 2,
  maxBerths: 8,
  berthPrices: [0, 0, 3000, 6000, 12000, 20000, 30000, 42000, 56000],
  berthRent: 20,
  crewWage: 15,
  fuelPerDist: 3,
  /** game minutes per distance unit at speed 1.0 */
  minutesPerDist: 50,
  overnightMinutes: 240,
  repairCostPerHull: 4,
  heatDecay: 3,
  heatPerContraband: 8,
  heatFailComply: 6,
  heatRunFail: 20,
  heatRunSuccess: 4,
  raidHeat: 60,
  trustedHeat: 10,
  trustedCleanDays: 5,
  loanAmount: 1500,
  loanInterest: 0.15,
  loanDays: 14,
  loanOfferBelow: 300,
  warehouseBase: 20,
  warehouseBig: 80,
  friendshipPerHeart: 10,
  deedPrice: 50000,
  festivalFee: 200,
  dataPerDelivery: [1, 3] as [number, number],
};

// ---------------------------------------------------------------- factions
export type FactionId = 'miners' | 'verdant' | 'helix' | 'syndicate';
export const FACTIONS: Record<FactionId, { name: string; short: string; color: string }> = {
  miners: { name: "Miners' Union", short: 'Miners', color: '#C8553D' },
  verdant: { name: 'Verdant Collective', short: 'Verdant', color: '#2A9D8F' },
  helix: { name: 'Helix Corp', short: 'Helix', color: '#3A6EA5' },
  syndicate: { name: 'Bazaar Syndicate', short: 'Syndicate', color: '#FF4FA3' },
};
export const FACTION_IDS = Object.keys(FACTIONS) as FactionId[];
export const REP_TIERS = [0, 15, 40, 70];
export const REP_TIER_NAMES = ['Stranger', 'Known', 'Trusted', 'Partner'];
export function repTier(rep: number) {
  let t = 0;
  for (let i = 0; i < REP_TIERS.length; i++) if (rep >= REP_TIERS[i]) t = i;
  return t;
}

// ---------------------------------------------------------------- cargo
export type CargoId = 'ore' | 'food' | 'medical' | 'tech' | 'passengers' | 'livestock' | 'spice' | 'aicores' | 'artifacts' | 'blackfuel';
export interface CargoDef {
  name: string;
  short: string;
  /** credits per unit per distance-ish */
  rate: number;
  color: string;
  contraband?: boolean;
  perishes?: boolean;
  fragile?: boolean;
  needsCabin?: boolean;
  note: string;
  /** base market price per unit at Rustwater */
  price: number;
}
export const CARGO: Record<CargoId, CargoDef> = {
  ore: { name: 'Ore & Scrap', short: 'Ore', rate: 3, color: '#C8553D', note: 'Cheap, heavy, safe.', price: 8 },
  food: { name: 'Food & Hydroponics', short: 'Food', rate: 5, color: '#6E8B3D', perishes: true, note: 'Perishes: late delivery cuts pay.', price: 14 },
  medical: { name: 'Medical Supplies', short: 'Medical', rate: 9, color: '#F4E4C1', note: 'High pay, tight deadlines.', price: 30 },
  tech: { name: 'Tech Components', short: 'Tech', rate: 7, color: '#3A6EA5', fragile: true, note: 'Fragile: rough routes damage it.', price: 24 },
  passengers: { name: 'Passengers', short: 'Pax', rate: 8, color: '#FFB347', needsCabin: true, note: 'Needs a Cabin. Comfort raises pay.', price: 0 },
  livestock: { name: 'Livestock (space slugs)', short: 'Slugs', rate: 5, color: '#9C7BC4', note: 'Squishy. Prone to escaping.', price: 12 },
  spice: { name: 'Void Spice', short: 'Spice', rate: 15, color: '#FF4FA3', contraband: true, note: 'Contraband. Smells like regret.', price: 40 },
  aicores: { name: 'Unlicensed AI Cores', short: 'AI Cores', rate: 17, color: '#4FF0FF', contraband: true, fragile: true, note: 'Contraband. They hum when nervous.', price: 55 },
  artifacts: { name: 'Stolen Artifacts', short: 'Artifacts', rate: 16, color: '#F2C14E', contraband: true, note: 'Contraband. Please stop asking.', price: 50 },
  blackfuel: { name: 'Black-Market Fuel', short: 'B.Fuel', rate: 13, color: '#9B2D30', contraband: true, note: 'Contraband. Untaxed and unstable.', price: 30 },
};
export const CARGO_IDS = Object.keys(CARGO) as CargoId[];
export const CONTRABAND: CargoId[] = ['spice', 'aicores', 'artifacts', 'blackfuel'];
/** Goods that can be bought/sold on the market (no passengers). */
export const GOODS: CargoId[] = ['ore', 'food', 'medical', 'tech', 'livestock', 'spice', 'aicores', 'artifacts', 'blackfuel'];

// Gift-only treats sold at Ozzle's stall
export type TreatId = 'tart' | 'tea' | 'bolt' | 'chart' | 'lily' | 'ink';
export const TREATS: Record<TreatId, { name: string; price: number; color: string }> = {
  tart: { name: 'Glowberry Tart', price: 25, color: '#FF4FA3' },
  tea: { name: 'Moss Tea', price: 15, color: '#6E8B3D' },
  bolt: { name: 'Polished Bolt', price: 20, color: '#8A939E' },
  chart: { name: 'Old Star Chart', price: 60, color: '#F4E4C1' },
  lily: { name: 'Lumen Lily', price: 35, color: '#4FF0FF' },
  ink: { name: 'Squid Ink Candy', price: 10, color: '#5B3F7A' },
};
export const TREAT_IDS = Object.keys(TREATS) as TreatId[];
export type GiftId = CargoId | TreatId;
export function giftName(id: string) {
  return (TREATS as any)[id]?.name ?? (CARGO as any)[id]?.name ?? id;
}

// ---------------------------------------------------------------- destinations
export type LocId = 'cinder' | 'verdance' | 'helix' | 'gutter' | 'rimefall' | 'relay' | 'lantern' | 'shoal' | 'ommatidia';
export interface LocDef {
  name: string;
  kind: string;
  faction: FactionId | null;
  dist: number;
  danger: number; // 0..3
  strict: number; // base inspection chance 0..1
  x: number; // starmap position (0..1)
  y: number;
  color: string;
  demand: Partial<Record<CargoId, number>>; // weights for contracts
  /** price multipliers vs Rustwater base */
  prices: Partial<Record<CargoId, number>>;
  onlyContraband?: boolean;
  unlock?: 'nav' | 'rep_verdant2' | 'research_first_contact';
  blurb: string;
}
export const LOCS: Record<LocId, LocDef> = {
  cinder: { name: 'Cinder Moon', kind: 'Mining moon', faction: 'miners', dist: 3, danger: 0, strict: 0.3, x: 0.3, y: 0.28, color: '#C8553D',
    demand: { food: 3, medical: 2, tech: 2, ore: 2, passengers: 1, livestock: 1 }, prices: { ore: 0.8, food: 1.35, medical: 1.3, tech: 1.2, livestock: 1.2 }, blurb: 'Dusty pits, big appetites, honest union folk.' },
  verdance: { name: 'Verdance', kind: 'Garden world', faction: 'verdant', dist: 5, danger: 0, strict: 0.35, x: 0.18, y: 0.62, color: '#6E8B3D',
    demand: { tech: 3, ore: 2, medical: 1, passengers: 2, livestock: 2 }, prices: { food: 0.7, tech: 1.3, ore: 1.25, livestock: 0.8 }, blurb: 'Endless greenhouses under a soft green sun.' },
  helix: { name: 'Helix Prime', kind: 'Corporate megastation', faction: 'helix', dist: 6, danger: 0, strict: 0.55, x: 0.52, y: 0.76, color: '#3A6EA5',
    demand: { ore: 3, food: 2, medical: 2, passengers: 2 }, prices: { tech: 0.75, ore: 1.4, food: 1.3, medical: 0.9 }, blurb: 'Glass towers, polite security drones, very strict customs.' },
  gutter: { name: 'Gutterstar Bazaar', kind: 'Pirate asteroid bazaar', faction: 'syndicate', dist: 4, danger: 2, strict: 0.4, x: 0.68, y: 0.2, color: '#FF4FA3',
    demand: { spice: 3, aicores: 2, artifacts: 2, blackfuel: 2 }, prices: { spice: 1.9, aicores: 1.8, artifacts: 1.9, blackfuel: 1.7, medical: 1.4 }, onlyContraband: true, blurb: 'Neon tunnels in a hollow rock. No questions, many prices.' },
  rimefall: { name: 'Rimefall', kind: 'Ice-trawler colony', faction: 'miners', dist: 8, danger: 1, strict: 0.25, x: 0.86, y: 0.5, color: '#4FF0FF',
    demand: { food: 3, medical: 3, tech: 2, livestock: 1, passengers: 1 }, prices: { food: 1.6, medical: 1.6, tech: 1.4, ore: 0.9 }, blurb: 'Trawlers haul comets for water. Everyone is cold and kind.' },
  relay: { name: 'Relay Nine', kind: 'Derelict relay', faction: null, dist: 7, danger: 3, strict: 0.15, x: 0.42, y: 0.1, color: '#8A939E',
    demand: { tech: 2, ore: 1, blackfuel: 1 }, prices: { tech: 1.1, ore: 1.0 }, blurb: 'A dead comms relay. Salvagers and ghosts.' },
  lantern: { name: 'Lantern Reach', kind: 'Far trade beacon', faction: 'helix', dist: 10, danger: 1, strict: 0.4, x: 0.9, y: 0.86, color: '#FFB347',
    demand: { medical: 3, tech: 3, food: 2, passengers: 2 }, prices: { medical: 1.7, tech: 1.5, food: 1.5 }, unlock: 'nav', blurb: 'The last lit buoy before deep space. Needs a Nav Computer.' },
  shoal: { name: 'The Shoal', kind: 'Nomad flotilla', faction: 'verdant', dist: 9, danger: 1, strict: 0.2, x: 0.08, y: 0.9, color: '#2A9D8F',
    demand: { ore: 2, tech: 2, medical: 2, livestock: 3 }, prices: { livestock: 1.8, tech: 1.5, ore: 1.4 }, unlock: 'rep_verdant2', blurb: 'A drifting city of lashed-together seed ships. Verdant friends only.' },
  ommatidia: { name: 'Ommatidia', kind: 'First-contact hive', faction: null, dist: 12, danger: 2, strict: 0.1, x: 0.97, y: 0.12, color: '#9C7BC4',
    demand: { food: 2, tech: 2, medical: 2, livestock: 2 }, prices: { food: 2.0, tech: 2.0, medical: 2.0, livestock: 2.2 }, unlock: 'research_first_contact', blurb: 'A crystal hive that hums in prime numbers. They pay in wonder (and credits).' },
};
export const LOC_IDS = Object.keys(LOCS) as LocId[];
/** Rustwater port position on the starmap */
export const HOME = { x: 0.5, y: 0.46 };

export type RouteId = 'safe' | 'fast' | 'shady';
export const ROUTES: Record<RouteId, { name: string; time: number; danger: number; inspect: number; fuel: number; desc: string }> = {
  safe: { name: 'Safe lane', time: 1.15, danger: 0.5, inspect: 1.0, fuel: 1.0, desc: 'Patrolled beacons. Slow and calm.' },
  fast: { name: 'Fast burn', time: 0.8, danger: 1.2, inspect: 1.0, fuel: 1.4, desc: 'Straight through rough space. Shakes cargo.' },
  shady: { name: 'Shady drift', time: 1.0, danger: 1.4, inspect: 0.55, fuel: 1.0, desc: 'Dark corridors patrols avoid. Pirates do not.' },
};

// ---------------------------------------------------------------- ships
export type ShipClass = 'mule' | 'hauler' | 'courier' | 'barge' | 'shadow';
export interface ShipClassDef { name: string; cls: 1 | 2 | 3; cargo: number; speed: number; hull: number; price: number; slots: number; research?: string; hiddenHold?: boolean; blurb: string }
export const SHIPS: Record<ShipClass, ShipClassDef> = {
  mule: { name: 'Mule', cls: 1, cargo: 10, speed: 1.0, hull: 50, price: 2000, slots: 2, blurb: 'A boxy little workhorse.' },
  hauler: { name: 'Hauler', cls: 2, cargo: 20, speed: 0.9, hull: 80, price: 6500, slots: 3, blurb: 'Twice the racks, nearly the pace.' },
  courier: { name: 'Courier', cls: 2, cargo: 8, speed: 1.8, hull: 40, price: 7000, slots: 3, blurb: 'Light, twitchy and very fast.' },
  barge: { name: 'Bulk Barge', cls: 3, cargo: 45, speed: 0.7, hull: 140, price: 18000, slots: 4, research: 'eng5', blurb: 'A flying warehouse. Slow as a sigh.' },
  shadow: { name: 'Shadowrunner', cls: 3, cargo: 15, speed: 1.5, hull: 70, price: 22000, slots: 4, research: 'sha3', hiddenHold: true, blurb: 'Matte hull, built-in hidden hold.' },
};
export const SHIP_CLASSES = Object.keys(SHIPS) as ShipClass[];
export const SHIP_NAMES = ['Dusty Pelican', 'Lucky Kettle', 'Sweet Margin', 'Rust Bucket II', 'Night Owl', 'Gentle Thunder', 'Moth Wing', 'Slow Biscuit', 'Comet Tail', 'Little Debt', 'Fair Winds', 'Copper Kite', 'Halfway Home', 'Second Breakfast', 'Starling', 'Brave Toaster'];
export const PAINTS = [
  { name: 'Factory Grey', color: '#8A939E', price: 0 },
  { name: 'Rust Orange', color: '#C8553D', price: 150 },
  { name: 'Teal Dream', color: '#2A9D8F', price: 150 },
  { name: 'Cargo Blue', color: '#3A6EA5', price: 150 },
  { name: 'Hazard Gold', color: '#F2C14E', price: 250 },
  { name: 'Faded Red', color: '#9B2D30', price: 150 },
  { name: 'Neon Bloom', color: '#FF4FA3', price: 400 },
  { name: 'Zix Stripes', color: '#4FF0FF', price: 0, secret: true },
] as { name: string; color: string; price: number; secret?: boolean }[];

// ---------------------------------------------------------------- modules
export type ModuleId = 'engine' | 'pod' | 'armor' | 'shield' | 'hold' | 'jammer' | 'nav' | 'cabin' | 'cold';
export interface ModuleDef { name: string; desc: string; prices: [number, number, number, number]; values: [number, number, number, number]; short: string }
/** tier index 0 = Mk 0 (only Hidden Hold via research), 1..3 = Mk I..III */
export const MODULES: Record<ModuleId, ModuleDef> = {
  engine: { name: 'Engine', short: 'ENG', desc: 'Speed +', prices: [0, 600, 1800, 4500], values: [0, 0.15, 0.3, 0.5] },
  pod: { name: 'Cargo Pod', short: 'POD', desc: 'Capacity +', prices: [0, 500, 1500, 4000], values: [0, 5, 10, 18] },
  armor: { name: 'Armor', short: 'ARM', desc: 'Max hull +', prices: [0, 500, 1400, 3800], values: [0, 25, 50, 90] },
  shield: { name: 'Shield', short: 'SHD', desc: 'Event damage -', prices: [0, 700, 2000, 5000], values: [0, 0.25, 0.45, 0.65] },
  hold: { name: 'Hidden Hold', short: 'HID', desc: 'Pass a found search', prices: [300, 900, 2400, 5500], values: [0.25, 0.4, 0.6, 0.8] },
  jammer: { name: 'Scanner Jammer', short: 'JAM', desc: 'Inspection chance -', prices: [0, 800, 2200, 5200], values: [0, 0.1, 0.18, 0.26] },
  nav: { name: 'Nav Computer', short: 'NAV', desc: 'Trip time -, far routes', prices: [0, 900, 2200, 5000], values: [0, 0.08, 0.15, 0.22] },
  cabin: { name: 'Passenger Cabin', short: 'CAB', desc: 'Carry passengers, comfort', prices: [0, 600, 1500, 3500], values: [0, 1, 1.25, 1.5] },
  cold: { name: 'Cold Storage', short: 'CLD', desc: 'Food never perishes', prices: [0, 700, 1600, 3600], values: [0, 1, 1, 1] },
};
export const MODULE_IDS = Object.keys(MODULES) as ModuleId[];
export const TIER_NAMES = ['Mk 0', 'Mk I', 'Mk II', 'Mk III'];

// ---------------------------------------------------------------- port buildings
export type BuildingId = 'rdlab' | 'repairbay' | 'fueldepot' | 'warehouse' | 'lounge' | 'bribedesk' | 'neonsign';
export const BUILDINGS: Record<BuildingId, { name: string; price: number; desc: string; minDay?: number }> = {
  rdlab: { name: 'R&D Lab', price: 800, desc: 'Unlocks research with Dr. Quillix.', minDay: 2 },
  repairbay: { name: 'Repair Bay', price: 2500, desc: 'Docked ships repair 15 hull overnight.' },
  fueldepot: { name: 'Fuel Depot', price: 2000, desc: 'Fuel costs 30% less.' },
  warehouse: { name: 'Warehouse', price: 1800, desc: 'Store 80 units of goods (up from 20).' },
  lounge: { name: 'Crew Lounge', price: 2200, desc: 'Happy crews: +5% payouts, captains learn faster.' },
  bribedesk: { name: 'Customs Bribe Desk', price: 3000, desc: 'Unlocks bribing customs officers.' },
  neonsign: { name: 'Neon Sign', price: 1500, desc: '+1 contract offer every day.' },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];

// ---------------------------------------------------------------- managers
export type ManagerId = 'krrsh' | 'miravel' | 'grumble' | 'silk' | 'pib';
export const MANAGERS: Record<ManagerId, { name: string; species: string; salary: number; hire: number; perk: string; line: string }> = {
  krrsh: { name: 'Krrsh', species: 'Four-armed crab', salary: 60, hire: 800, perk: 'Dockmaster: auto-assigns idle ships to the best safe contract.', line: 'Four arms, zero idle berths. That is the Krrsh promise.' },
  miravel: { name: 'Mira-Vel', species: 'Floating jellyfish', salary: 55, hire: 900, perk: 'Accountant: -15% upkeep, profit graphs in the Ledger.', line: 'Numbers are just feelings that learned to behave.' },
  grumble: { name: 'Grumblestone', species: 'Moss rock-person', salary: 50, hire: 700, perk: 'Mechanic: repairs 10 hull a night on all docked ships.', line: 'Hrm. Bring me the broken ones.' },
  silk: { name: 'Silk', species: 'Lanky moth', salary: 70, hire: 1200, perk: 'Smuggler: extra contraband contracts, -2 Heat a day.', line: 'Light is for people with nothing to hide, darling.' },
  pib: { name: 'Pib', species: 'Tiny frog, ex-customs', salary: 45, hire: 600, perk: 'Insider: shows exact inspection chance per route.', line: 'I know every scanner by its first name. Ribbit.' },
};
export const MANAGER_IDS = Object.keys(MANAGERS) as ManagerId[];

// ---------------------------------------------------------------- captains
export type CaptainPerk = 'pilot' | 'haggler' | 'lucky' | 'smooth' | 'tough';
export const CAPTAIN_PERKS: Record<CaptainPerk, { name: string; desc: string }> = {
  pilot: { name: 'Ace Pilot', desc: 'Trips 8% faster per level.' },
  haggler: { name: 'Haggler', desc: 'Payouts +6% per level.' },
  lucky: { name: 'Lucky', desc: 'Event odds +6% per level.' },
  smooth: { name: 'Smooth Talker', desc: 'Inspection chance -5% per level.' },
  tough: { name: 'Tough Hide', desc: 'Event damage -12% per level.' },
};
export const CAPTAIN_FIRST = ['Vex', 'Nim', 'Orla', 'Bram', 'Teo', 'Quen', 'Sol', 'Ada', 'Fizz', 'Hob', 'Juno', 'Rook', 'Mags', 'Pell', 'Wren', 'Dax'];
export const CAPTAIN_LAST = ['Ironsong', 'Duskwater', 'Patchwork', 'Longhaul', 'Brightbolt', 'Quickfin', 'Mosswell', 'Starkettle', 'Redfern', 'Halfmoon'];
export const CAPTAIN_SPECIES = ['human', 'lizard', 'squid', 'bear'];

// ---------------------------------------------------------------- research
export type Branch = 'eng' | 'log' | 'sha' | 'xen';
export const BRANCHES: Record<Branch, { name: string; color: string }> = {
  eng: { name: 'Engineering', color: '#F2C14E' },
  log: { name: 'Logistics', color: '#2A9D8F' },
  sha: { name: 'Shadow Ops', color: '#FF4FA3' },
  xen: { name: 'Xenology', color: '#9C7BC4' },
};
export interface ResearchDef { id: string; branch: Branch; name: string; effect: string; data: number; credits: number; days: number; relics?: number; needs: string[]; rep?: { f: FactionId; tier: number }; col: number }
export const RESEARCH: ResearchDef[] = [
  { id: 'eng1', branch: 'eng', col: 0, name: 'Reinforced Struts', effect: '+10% hull on all ships.', data: 3, credits: 300, days: 1, needs: [] },
  { id: 'eng2', branch: 'eng', col: 1, name: 'Tier-2 Modules', effect: 'Unlocks Mk II modules.', data: 6, credits: 600, days: 2, needs: ['eng1'] },
  { id: 'eng3', branch: 'eng', col: 2, name: 'Modular Racks', effect: '+1 module slot on Class 1 and 2 ships.', data: 10, credits: 1200, days: 3, needs: ['eng2'] },
  { id: 'eng4', branch: 'eng', col: 3, name: 'Tier-3 Modules', effect: 'Unlocks Mk III modules.', data: 16, credits: 2500, days: 4, needs: ['eng3'], rep: { f: 'miners', tier: 1 } },
  { id: 'eng5', branch: 'eng', col: 4, name: 'Bulk Barge Blueprint', effect: 'Bulk Barge appears in the Shipyard.', data: 22, credits: 3500, days: 5, needs: ['eng4'] },
  { id: 'eng6', branch: 'eng', col: 5, name: 'Fold Drive', effect: 'Once a day, one ship can jump instantly.', data: 32, credits: 6000, days: 7, relics: 2, needs: ['eng5'] },
  { id: 'log1', branch: 'log', col: 0, name: 'Route Optimization', effect: '-10% travel time.', data: 3, credits: 300, days: 1, needs: [] },
  { id: 'log2', branch: 'log', col: 1, name: 'Fuel Efficiency', effect: '-20% fuel cost.', data: 5, credits: 500, days: 2, needs: ['log1'] },
  { id: 'log3', branch: 'log', col: 2, name: 'Market Forecasting', effect: "Shows tomorrow's price trends on the Market.", data: 9, credits: 1000, days: 3, needs: ['log2'] },
  { id: 'log7', branch: 'log', col: 3, name: 'Parallel Labs', effect: 'Run 2 research projects at once.', data: 12, credits: 1800, days: 3, needs: ['log3'] },
  { id: 'log4', branch: 'log', col: 3, name: 'Cold Chain', effect: 'Food never perishes on trips under 2 days.', data: 12, credits: 1500, days: 3, needs: ['log3'] },
  { id: 'log5', branch: 'log', col: 4, name: 'Automated Cranes', effect: 'Instant unloading, +1 contract a day.', data: 20, credits: 3000, days: 5, needs: ['log4'], rep: { f: 'helix', tier: 1 } },
  { id: 'log6', branch: 'log', col: 5, name: 'Interstellar Franchise', effect: 'A satellite depot pays passive income daily.', data: 30, credits: 6000, days: 7, needs: ['log5'] },
  { id: 'sha1', branch: 'sha', col: 0, name: "Smuggler's Lining", effect: 'Unlocks a cheap Mk 0 Hidden Hold.', data: 3, credits: 250, days: 1, needs: [] },
  { id: 'sha2', branch: 'sha', col: 1, name: 'Forged Manifests', effect: '-15% inspection chance.', data: 6, credits: 700, days: 2, needs: ['sha1'] },
  { id: 'sha3', branch: 'sha', col: 2, name: 'Shadowrunner Blueprint', effect: 'Shadowrunner appears in the Shipyard.', data: 12, credits: 2000, days: 3, needs: ['sha2'], rep: { f: 'syndicate', tier: 1 } },
  { id: 'sha4', branch: 'sha', col: 3, name: 'Ghost Transponder', effect: 'Failed "run for it" checks do half damage.', data: 16, credits: 2500, days: 4, needs: ['sha3'] },
  { id: 'sha5', branch: 'sha', col: 4, name: 'Syndicate Contacts', effect: 'Bribes cost 30% less.', data: 20, credits: 3000, days: 5, needs: ['sha4'] },
  { id: 'sha6', branch: 'sha', col: 5, name: 'Clean Slate Protocol', effect: 'Once a season, reset Heat to 0.', data: 28, credits: 5000, days: 6, needs: ['sha5'] },
  { id: 'xen1', branch: 'xen', col: 0, name: 'Universal Translator', effect: '+1 friendship point when talking.', data: 3, credits: 300, days: 1, needs: [] },
  { id: 'xen2', branch: 'xen', col: 1, name: 'Species Studies', effect: "Reveals every NPC's liked and disliked gifts.", data: 6, credits: 600, days: 2, needs: ['xen1'] },
  { id: 'xen3', branch: 'xen', col: 2, name: 'Crew Quarters', effect: 'Manager salaries -10%.', data: 10, credits: 1200, days: 3, needs: ['xen2'] },
  { id: 'xen4', branch: 'xen', col: 3, name: 'Captain Academy', effect: 'Captains gain XP and level up perks.', data: 14, credits: 2000, days: 4, needs: ['xen3'] },
  { id: 'xen5', branch: 'xen', col: 4, name: 'Diplomatic Protocols', effect: 'Faction reputation gains +25%.', data: 20, credits: 3000, days: 5, needs: ['xen4'], rep: { f: 'verdant', tier: 1 } },
  { id: 'xen6', branch: 'xen', col: 5, name: 'First Contact', effect: 'Unlocks a hidden 9th destination: Ommatidia.', data: 30, credits: 6000, days: 7, relics: 3, needs: ['xen5'] },
];
export const RESEARCH_BY_ID: Record<string, ResearchDef> = Object.fromEntries(RESEARCH.map((r) => [r.id, r]));

// ---------------------------------------------------------------- charter bundles
export interface CharterDef { id: string; name: string; desc: string; reward: string; area: string }
export const CHARTER: CharterDef[] = [
  { id: 'food', name: 'Green Deck', desc: 'Deliver 40 Food', reward: '₡800 + hydro planters', area: 'planters' },
  { id: 'fleet', name: 'Fleet Pride', desc: 'Own 3 ships', reward: '8 Data + neon arch', area: 'arch' },
  { id: 'clean', name: 'Clean Hands', desc: 'Reach Heat 0 after a contraband run', reward: '+10 rep with all + customs plaza', area: 'plaza' },
  { id: 'ore', name: 'Heavy Lifting', desc: 'Deliver 120 Ore & Scrap', reward: '₡1,200 + second crane', area: 'crane' },
  { id: 'medical', name: 'Mercy Runs', desc: 'Deliver 25 Medical', reward: '1 Xeno-Relic + clinic', area: 'clinic' },
  { id: 'science', name: 'Bright Minds', desc: 'Complete 6 research projects', reward: '1 Xeno-Relic + observatory', area: 'dome' },
  { id: 'friends', name: 'Friends in Low Places', desc: 'Reach 3 hearts with 4 neighbours', reward: '₡1,500 + lantern garden', area: 'lanterns' },
];

// ---------------------------------------------------------------- news
export interface NewsDef { text: string; loc?: LocId; cargo: CargoId; mult: number }
export const NEWS: NewsDef[] = [
  { text: 'Cave-in at Cinder Moon! Medical prices up.', loc: 'cinder', cargo: 'medical', mult: 1.5 },
  { text: 'Bumper glowberry harvest on Verdance: food is cheap.', loc: 'verdance', cargo: 'food', mult: 0.7 },
  { text: 'Helix Prime launches new tower. Ore in demand.', loc: 'helix', cargo: 'ore', mult: 1.45 },
  { text: 'Syndicate feast week: Void Spice prices soar at Gutterstar.', loc: 'gutter', cargo: 'spice', mult: 1.5 },
  { text: 'Rimefall trawler fleet freezes in: food urgently needed.', loc: 'rimefall', cargo: 'food', mult: 1.5 },
  { text: 'Chip shortage! Tech components scarce everywhere.', cargo: 'tech', mult: 1.35 },
  { text: 'Slug racing craze sweeps Verdance.', loc: 'verdance', cargo: 'livestock', mult: 1.5 },
  { text: 'Helix audit drones decommission AI cores. Black market spikes.', loc: 'gutter', cargo: 'aicores', mult: 1.45 },
  { text: 'Ore glut after Miners strike ends. Prices slump.', cargo: 'ore', mult: 0.75 },
  { text: 'Plague of space-mites at Helix Prime. Medical demand up.', loc: 'helix', cargo: 'medical', mult: 1.4 },
  { text: 'Museum heist on Helix Prime. Artifact prices wobble.', loc: 'gutter', cargo: 'artifacts', mult: 1.35 },
  { text: 'Fuel tax hike! Black-market fuel booming.', cargo: 'blackfuel', mult: 1.4 },
  { text: 'Quiet day on the lanes. Captains report nothing but stars.', cargo: 'ore', mult: 1.0 },
  { text: 'Verdance greenhouses need new sensors: tech wanted.', loc: 'verdance', cargo: 'tech', mult: 1.4 },
  { text: 'Rimefall hospital opens a new wing.', loc: 'rimefall', cargo: 'medical', mult: 1.35 },
];

export const FESTIVAL_DAY = 28;
