/** Dockside Drift: game definition for the sim kit. */
import { defineGame, type Ctx, type System } from '../../kit/sim';
import { CARGO, BUILDINGS, RESEARCH, SHIPS, type CargoId } from './data';
import { autoAssign, dayEnd, dayStart, generateContracts, overnight, rollNews, driftPrices, advanceResearch } from './economy';
import { commands, envOf } from './commands';
import { EVENT_BY_ID } from './events';
import { NPC_IDS, npcVisible } from './npcs';
import { canCarry, canStartResearch, locLocked, shipStats } from './rules';
import { createState, type State } from './state';
import { advanceShip, type Env } from './travel';

export const CLOCK = { minutesPerTick: 1, startHour: 6, endHour: 26, daysPerSeason: 28, seasons: ['Spring Shift', 'Summer Shift', 'Autumn Shift', 'Winter Shift'] };

const travel: System<State> = {
  name: 'travel',
  onTick(ctx) {
    const env = envOf(ctx);
    for (const sh of ctx.state.ships) if (sh.trip && !sh.trip.holding) advanceShip(env, sh, 1);
    advanceResearch(env, 1);
  },
  onHour(ctx) {
    if (ctx.clock.hour24 >= 6 && ctx.clock.hour < 24) autoAssign(envOf(ctx));
  },
  onDayEnd(ctx) {
    const env = envOf(ctx);
    const now = ctx.clock.hour * 60 + ctx.clock.minute;
    const skipped = Math.max(0, CLOCK.endHour * 60 - now) + 240;
    overnight(env, skipped);
    dayEnd(env);
  },
  onDayStart(ctx) {
    dayStart(envOf(ctx), ctx.clock.dayOfSeason);
    autoAssign(envOf(ctx));
  },
};

export const game = defineGame<State>({
  name: 'dockside-drift',
  ticksPerSecond: 5,
  clock: CLOCK,
  createState: (rng) => {
    const s = createState(rng);
    const env: Env = { s, rng, emit: () => {}, day: 1 };
    rollNews(env);
    driftPrices(env);
    generateContracts(env);
    return s;
  },
  systems: [travel],
  commands: commands as any,
  invariants: [
    { name: 'credits finite', check: (s) => Number.isFinite(s.credits) },
    { name: 'heat 0..100', check: (s) => s.heat >= 0 && s.heat <= 100 },
    { name: 'ships fit berths', check: (s) => s.ships.length <= s.berths && s.berths <= 8 },
    { name: 'hull within max', check: (s) => s.ships.every((sh) => sh.hull >= 0 && sh.hull <= shipStats(s, sh).maxHull + 0.01) },
    { name: 'pending events valid', check: (s) => s.pending.every((p) => !!EVENT_BY_ID[p.eventId] && s.ships.some((sh) => sh.id === p.shipId && sh.trip)) },
    { name: 'away ships have trips', check: (s) => s.ships.every((sh) => (sh.status === 'away') === !!sh.trip) },
  ],
  metrics: (s) => ({ credits: s.credits, ships: s.ships.length, heat: s.heat, data: s.data, research: s.research.done.length, deliveries: s.stats.deliveries }),
  progress: (s) => s.stats.earned + s.research.done.length * 500 + s.ships.length * 1000,
  bot: (s, clock, rng) => {
    const cmds: any[] = [];
    if (!s.tutorial.done && clock.day === 1 && clock.hour === 6) cmds.push({ type: 'skipTutorial' });
    for (const p of s.pending) cmds.push({ type: 'resolveEvent', uid: p.uid, choice: p.eventId === 'inspection' ? rng.int(0, 2) : rng.int(0, EVENT_BY_ID[p.eventId].choices.length - 1) });
    for (const sh of s.ships) {
      if (sh.status !== 'docked') continue;
      if (sh.hull < shipStats(s, sh).maxHull * 0.5) cmds.push({ type: 'repair', shipId: sh.id });
      const c = s.contracts.filter((k) => !canCarry(s, sh, k.cargo, k.units) && !locLocked(s, k.dest, sh)).sort((a, b) => b.payout - a.payout)[0];
      if (c) cmds.push({ type: 'launchContract', contractId: c.id, shipId: sh.id, route: CARGO[c.cargo as CargoId].contraband ? 'shady' : rng.pick(['safe', 'fast']) });
    }
    if (clock.day >= 2 && !s.buildings.rdlab && s.credits > 1500) cmds.push({ type: 'build', building: 'rdlab' });
    for (const r of RESEARCH) if (!canStartResearch(s, r)) { cmds.push({ type: 'startResearch', id: r.id }); break; }
    if (s.credits > 9000 && s.ships.length < s.berths) cmds.push({ type: 'buyShip', cls: s.ships.length % 2 ? 'hauler' : 'mule' });
    if (s.credits > 9000 && s.ships.length >= s.berths) cmds.push({ type: 'buyBerth' });
    if (s.credits > 5000) for (const b of Object.keys(BUILDINGS)) if (!s.buildings[b as keyof State['buildings']]) { cmds.push({ type: 'build', building: b }); break; }
    if (s.credits < 200 && !s.loan) cmds.push({ type: 'takeLoan' });
    if (clock.hour === 10) for (const n of NPC_IDS) if (npcVisible(s, n)) cmds.push({ type: 'talk', npc: n });
    if (clock.hour === 12 && s.credits > 3000 && s.managers.length < 5) cmds.push({ type: 'hireManager', id: ['krrsh', 'grumble', 'miravel', 'pib', 'silk'][s.managers.length] });
    if (s.regatta && s.regatta.shipId == null) { const sh = s.ships.find((x) => x.status === 'docked'); if (sh) cmds.push({ type: 'enterRegatta', shipId: sh.id }); }
    if (clock.hour === 23) cmds.push({ type: 'endDay' });
    return cmds;
  },
});

export type { State };
export { SHIPS };
export type { Ctx };
