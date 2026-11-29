/**
 * Soak test: play the game with its bot for N in-game days, as fast as the CPU
 * allows, and check that nothing breaks. Returns a report; never throws.
 */
import { Simulation, type GameDefinition } from './engine';

export interface SoakReport {
  game: string;
  seed: number;
  days: number;
  ticks: number;
  ms: number;
  passed: boolean;
  failures: string[];
  commandsSent: number;
  commandsOk: number;
  refusals: Record<string, number>;
  progressStart: number;
  progressEnd: number;
  /** Day when progress first rose above its starting value, or null. */
  firstProgressDay: number | null;
  /** One row of metrics per day. */
  daily: Record<string, number>[];
}

export function runSoak<S>(def: GameDefinition<S>, opts: { days?: number; seed?: number } = {}): SoakReport {
  const days = opts.days ?? 30;
  const seed = opts.seed ?? 1;
  const t0 = Date.now();
  const failures: string[] = [];
  const refusals: Record<string, number> = {};
  const daily: Record<string, number>[] = [];
  let commandsSent = 0;
  let commandsOk = 0;
  let sim: Simulation<S>;
  try {
    sim = new Simulation(def, seed);
  } catch (e) {
    return {
      game: def.name, seed, days, ticks: 0, ms: 0, passed: false,
      failures: [`createState threw: ${(e as Error).message}`],
      commandsSent, commandsOk, refusals, progressStart: 0, progressEnd: 0, firstProgressDay: null, daily,
    };
  }
  const progressStart = def.progress ? def.progress(sim.state) : 0;
  let firstProgressDay: number | null = null;
  let lastHour = -1;
  let lastDay = sim.clock.day;
  const brokenSeen = new Set<string>();
  const maxTicks = 5_000_000;

  try {
    while (sim.clock.day <= days && sim.tick < maxTicks) {
      const c = sim.clock;
      if (def.bot && c.hour !== lastHour) {
        lastHour = c.hour;
        for (const cmd of def.bot(sim.state, c, sim.rng)) {
          commandsSent++;
          const r = sim.send(cmd);
          if (r.ok) commandsOk++;
          else refusals[`${cmd.type}: ${r.error}`] = (refusals[`${cmd.type}: ${r.error}`] ?? 0) + 1;
          if (sim.clock.day !== c.day) break;
        }
      }
      sim.step1();
      for (const name of sim.checkInvariants()) {
        if (!brokenSeen.has(name)) {
          brokenSeen.add(name);
          failures.push(`invariant "${name}" broke on day ${sim.clock.day} at ${sim.clock.label}`);
        }
      }
      const p = def.progress ? def.progress(sim.state) : 0;
      if (firstProgressDay === null && p > progressStart) firstProgressDay = sim.clock.day;
      if (sim.clock.day !== lastDay) {
        lastDay = sim.clock.day;
        daily.push({ day: lastDay - 1, ...(def.metrics ? def.metrics(sim.state, sim.clock) : {}), progress: p });
      }
    }
  } catch (e) {
    failures.push(`sim threw on day ${sim.clock.day}: ${(e as Error).stack ?? e}`);
  }

  if (sim.tick >= maxTicks) failures.push(`did not reach day ${days} within ${maxTicks} ticks (clock stuck?)`);
  const progressEnd = def.progress ? def.progress(sim.state) : 0;
  if (def.progress && progressEnd <= progressStart) failures.push('progress never rose: the bot found no way to progress');
  if (def.bot && commandsOk === 0) failures.push('the bot never managed a successful command');
  for (const v of Object.values(sim.state as object)) {
    if (typeof v === 'number' && !Number.isFinite(v)) failures.push('a top-level number in state is NaN or Infinity');
  }

  return {
    game: def.name, seed, days, ticks: sim.tick, ms: Date.now() - t0,
    passed: failures.length === 0, failures, commandsSent, commandsOk, refusals,
    progressStart, progressEnd, firstProgressDay, daily,
  };
}
