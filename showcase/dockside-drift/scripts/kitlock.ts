/**
 * npm run kitlock            verify kit files are unchanged (fails if an agent edited them)
 * npm run kitlock -- --write record current hashes (harness/kit maintainers only)
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LOCKED = ['src/kit', 'src/main.ts', 'scripts', 'index.html', 'vite.config.ts', 'tsconfig.json'];
const LOCK = 'kit.lock.json';

function walk(p: string, out: string[]) {
  if (!existsSync(p)) return;
  if (statSync(p).isDirectory()) for (const f of readdirSync(p).sort()) walk(join(p, f), out);
  else out.push(p);
}
const files: string[] = [];
for (const p of LOCKED) walk(p, files);
const hashes: Record<string, string> = {};
for (const f of files) hashes[f] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16);

if (process.argv.includes('--write')) {
  writeFileSync(LOCK, JSON.stringify(hashes, null, 2) + '\n');
  console.log(`kitlock: recorded ${files.length} files`);
  process.exit(0);
}
if (!existsSync(LOCK)) { console.log('kitlock: no lock file, skipping'); process.exit(0); }
const want: Record<string, string> = JSON.parse(readFileSync(LOCK, 'utf8'));
const problems: string[] = [];
for (const [f, h] of Object.entries(want)) {
  if (!hashes[f]) problems.push(`deleted: ${f}`);
  else if (hashes[f] !== h) problems.push(`modified: ${f}`);
}
for (const f of Object.keys(hashes)) if (!want[f]) problems.push(`added inside a kit folder: ${f}`);
if (problems.length) {
  console.error('kitlock: FAIL. Kit files are read-only; put game code in src/game/ instead.');
  for (const p of problems) console.error('  ' + p);
  console.error('Restore them with: git checkout -- ' + LOCKED.join(' '));
  process.exit(1);
}
console.log(`kitlock: PASS (${files.length} kit files unchanged)`);
