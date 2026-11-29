/**
 * npm run soak [-- --days 30 --seeds 3]
 * Plays the game with its bot for N in-game days on several seeds and checks
 * invariants. Writes qa/soak.json. Exits 1 on any failure.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { runSoak } from '../src/kit/sim/soak';
import { game } from '../src/game/sim-entry';

const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};
const days = arg('days', 30);
const seeds = arg('seeds', 3);

const reports = [];
for (let seed = 1; seed <= seeds; seed++) reports.push(runSoak(game, { days, seed }));
mkdirSync('qa', { recursive: true });
writeFileSync('qa/soak.json', JSON.stringify(reports, null, 2));

let failed = false;
for (const r of reports) {
  const last = r.daily[r.daily.length - 1] ?? {};
  console.log(`seed ${r.seed}: ${r.passed ? 'PASS' : 'FAIL'}  ${r.ticks} ticks in ${r.ms} ms, commands ok ${r.commandsOk}/${r.commandsSent}, progress ${r.progressStart} -> ${r.progressEnd}, first progress on day ${r.firstProgressDay ?? 'never'}`);
  console.log(`  last day metrics: ${JSON.stringify(last)}`);
  for (const f of r.failures) { console.log(`  FAIL: ${f}`); failed = true; }
}
if (failed) process.exit(1);
