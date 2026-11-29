/**
 * Tiny Plot: the kit's sample farming sim. Small on purpose: it shows how a
 * game is split into state, systems, commands, invariants and a bot.
 */
import { defineGame, makeGrid, type Ctx, type Rng } from '../../../src/kit/sim';
import N from '../numbers.json';

export type CropKind = keyof typeof N.crops;
export const CROP_KINDS = Object.keys(N.crops) as CropKind[];

export interface Crop { kind: CropKind; age: number; watered: boolean }
export interface Cell { tilled: boolean; crop: Crop | null }

export interface State {
  money: number;
  energy: number;
  seeds: Record<CropKind, number>;
  basket: Record<CropKind, number>;
  plot: Cell[][];
  totalEarned: number;
  upgrades: string[];
  won: boolean;
}

export type Cmd =
  | { type: 'till'; x: number; y: number }
  | { type: 'plant'; x: number; y: number; kind: CropKind }
  | { type: 'water'; x: number; y: number }
  | { type: 'harvest'; x: number; y: number }
  | { type: 'act'; x: number; y: number; kind?: CropKind }
  | { type: 'sell' }
  | { type: 'buySeeds'; kind: CropKind; count: number }
  | { type: 'buyUpgrade'; id: keyof typeof N.upgrades }
  | { type: 'sleep' };

export function isRipe(c: Crop) {
  return c.age >= N.crops[c.kind].daysToGrow;
}

/** Growth stage 0..stages-1, for picking the sprite. */
export function cropStage(c: Crop) {
  const def = N.crops[c.kind];
  return Math.min(def.stages - 1, Math.floor((c.age / def.daysToGrow) * (def.stages - 1)));
}

function cellAt(s: State, x: number, y: number): Cell | null {
  return s.plot[y]?.[x] ?? null;
}

function spend(ctx: Ctx<State>, cost: number): string | void {
  if (ctx.state.energy < cost) return 'too tired';
  ctx.state.energy -= cost;
}

function till(ctx: Ctx<State>, x: number, y: number) {
  const c = cellAt(ctx.state, x, y);
  if (!c) return 'outside the plot';
  if (c.tilled) return 'already tilled';
  const e = spend(ctx, N.energyCost.till);
  if (e) return e;
  c.tilled = true;
  ctx.emit('tilled', { x, y });
}

function plant(ctx: Ctx<State>, x: number, y: number, kind: CropKind) {
  const c = cellAt(ctx.state, x, y);
  if (!c) return 'outside the plot';
  if (!c.tilled) return 'till the soil first';
  if (c.crop) return 'something is already growing here';
  if ((ctx.state.seeds[kind] ?? 0) <= 0) return `no ${kind} seeds`;
  const e = spend(ctx, N.energyCost.plant);
  if (e) return e;
  ctx.state.seeds[kind] -= 1;
  c.crop = { kind, age: 0, watered: false };
  ctx.emit('planted', { x, y, kind });
}

function waterOne(ctx: Ctx<State>, x: number, y: number): boolean {
  const c = cellAt(ctx.state, x, y);
  if (!c?.crop || c.crop.watered || isRipe(c.crop)) return false;
  c.crop.watered = true;
  return true;
}

function water(ctx: Ctx<State>, x: number, y: number) {
  const c = cellAt(ctx.state, x, y);
  if (!c?.crop) return 'nothing to water';
  if (c.crop.watered) return 'already watered';
  if (isRipe(c.crop)) return 'ready to harvest';
  const e = spend(ctx, N.energyCost.water);
  if (e) return e;
  waterOne(ctx, x, y);
  if (ctx.state.upgrades.includes('bigCan')) {
    waterOne(ctx, x - 1, y);
    waterOne(ctx, x + 1, y);
  }
  ctx.emit('watered', { x, y });
}

function harvest(ctx: Ctx<State>, x: number, y: number) {
  const c = cellAt(ctx.state, x, y);
  if (!c?.crop) return 'nothing here';
  if (!isRipe(c.crop)) return 'not ripe yet';
  const e = spend(ctx, N.energyCost.harvest);
  if (e) return e;
  ctx.state.basket[c.crop.kind] += 1;
  ctx.emit('harvested', { x, y, kind: c.crop.kind });
  c.crop = null;
}

export const game = defineGame<State>({
  name: 'tiny-plot',
  ticksPerSecond: 10,
  // 1 tick = 2 game minutes, so a day (06:00 to 24:00) is 54 real seconds at 1x.
  clock: { minutesPerTick: 2, startHour: 6, endHour: 24, daysPerSeason: 28 },

  createState: (_rng: Rng) => ({
    money: N.startMoney,
    energy: N.maxEnergy,
    seeds: { turnip: 3, carrot: 0 },
    basket: { turnip: 0, carrot: 0 },
    plot: makeGrid(N.plot.w, N.plot.h, () => ({ tilled: false, crop: null })),
    totalEarned: 0,
    upgrades: [],
    won: false,
  }),

  systems: [
    {
      name: 'growth',
      onDayStart(ctx) {
        for (const row of ctx.state.plot) {
          for (const cell of row) {
            if (!cell.crop) continue;
            if (cell.crop.watered && !isRipe(cell.crop)) cell.crop.age += 1;
            cell.crop.watered = false;
          }
        }
      },
    },
    {
      name: 'rest',
      onDayStart(ctx) {
        ctx.state.energy = N.maxEnergy;
      },
    },
    {
      name: 'goal',
      onTick(ctx) {
        if (!ctx.state.won && ctx.state.totalEarned >= N.goalMoney) {
          ctx.state.won = true;
          ctx.emit('won');
        }
      },
    },
  ],

  commands: {
    till: (ctx, c: Extract<Cmd, { type: 'till' }>) => till(ctx, c.x, c.y),
    plant: (ctx, c: Extract<Cmd, { type: 'plant' }>) => plant(ctx, c.x, c.y, c.kind),
    water: (ctx, c: Extract<Cmd, { type: 'water' }>) => water(ctx, c.x, c.y),
    harvest: (ctx, c: Extract<Cmd, { type: 'harvest' }>) => harvest(ctx, c.x, c.y),
    /** Context action for a mouse click: does the obvious next thing for that tile. */
    act: (ctx, c: Extract<Cmd, { type: 'act' }>) => {
      const cell = cellAt(ctx.state, c.x, c.y);
      if (!cell) return 'outside the plot';
      if (!cell.tilled) return till(ctx, c.x, c.y);
      if (!cell.crop) {
        const kind = c.kind ?? CROP_KINDS.find((k) => ctx.state.seeds[k] > 0);
        if (!kind) return 'no seeds: buy some at the shop';
        return plant(ctx, c.x, c.y, kind);
      }
      if (isRipe(cell.crop)) return harvest(ctx, c.x, c.y);
      return water(ctx, c.x, c.y);
    },
    sell: (ctx) => {
      let earned = 0;
      for (const k of CROP_KINDS) {
        earned += ctx.state.basket[k] * N.crops[k].sellPrice;
        ctx.state.basket[k] = 0;
      }
      if (earned === 0) return 'nothing to sell';
      ctx.state.money += earned;
      ctx.state.totalEarned += earned;
      ctx.emit('sold', { amount: earned });
    },
    buySeeds: (ctx, c: Extract<Cmd, { type: 'buySeeds' }>) => {
      const def = N.crops[c.kind];
      if (!def) return 'unknown crop';
      const count = Math.max(1, Math.floor(c.count));
      const cost = def.seedCost * count;
      if (ctx.state.money < cost) return 'not enough money';
      ctx.state.money -= cost;
      ctx.state.seeds[c.kind] += count;
      ctx.emit('bought', { kind: c.kind, count });
    },
    buyUpgrade: (ctx, c: Extract<Cmd, { type: 'buyUpgrade' }>) => {
      const def = N.upgrades[c.id];
      if (!def) return 'unknown upgrade';
      if (ctx.state.upgrades.includes(c.id)) return 'already owned';
      if (ctx.state.money < def.cost) return 'not enough money';
      ctx.state.money -= def.cost;
      ctx.state.upgrades.push(c.id);
      ctx.emit('upgraded', { id: c.id });
    },
    sleep: (ctx) => {
      ctx.endDay();
    },
  },

  invariants: [
    { name: 'money is never negative', check: (s) => s.money >= 0 },
    { name: 'energy stays within 0..max', check: (s) => s.energy >= 0 && s.energy <= N.maxEnergy },
    { name: 'seed counts are never negative', check: (s) => CROP_KINDS.every((k) => s.seeds[k] >= 0) },
  ],

  metrics: (s) => ({
    money: s.money,
    totalEarned: s.totalEarned,
    planted: s.plot.flat().filter((c) => c.crop).length,
  }),

  progress: (s) => s.totalEarned + s.upgrades.length * 100,

  /** Bot: harvest, sell, buy seeds, upgrade, till, plant, water, then sleep. */
  bot: (s, clock) => {
    const cmds: Cmd[] = [];
    if (clock.hour >= 20 || s.energy <= 1) return [{ type: 'sleep' }];
    s.plot.forEach((row, y) => row.forEach((c, x) => { if (c.crop && isRipe(c.crop)) cmds.push({ type: 'harvest', x, y }); }));
    cmds.push({ type: 'sell' });
    if (!s.upgrades.includes('bigCan') && s.money >= N.upgrades.bigCan.cost + 40) cmds.push({ type: 'buyUpgrade', id: 'bigCan' });
    const kind: CropKind = s.money >= 200 ? 'carrot' : 'turnip';
    const free = s.plot.flat().filter((c) => !c.crop).length;
    const want = Math.min(free, Math.floor(s.money / N.crops[kind].seedCost / 2));
    if (want > 0 && s.seeds[kind] < want) cmds.push({ type: 'buySeeds', kind, count: want - s.seeds[kind] });
    let budget = 4;
    s.plot.forEach((row, y) => row.forEach((c, x) => {
      if (budget <= 0) return;
      if (!c.crop) { budget--; cmds.push({ type: 'act', x, y, kind: s.seeds[kind] > 0 ? kind : undefined }); }
    }));
    s.plot.forEach((row, y) => row.forEach((c, x) => { if (c.crop && !c.crop.watered && !isRipe(c.crop)) cmds.push({ type: 'water', x, y }); }));
    return cmds;
  },
});
