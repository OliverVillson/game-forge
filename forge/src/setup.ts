/**
 * npm run setup: one-time setup on your computer.
 *  1. checks Node, git and your claude command
 *  2. installs the game kit's packages (shared by every game)
 *  3. installs the Chromium browser Playwright uses for the boot check and playtests
 *  4. tells you whether desktop export (Rust + Tauri) is available
 * Add --check-claude to also run one tiny headless claude call (uses a little of your plan).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { KIT_DIR } from './config';

const ok = (m: string) => console.log(`  ok    ${m}`);
const warn = (m: string) => console.log(`  WARN  ${m}`);
const fail = (m: string) => { console.log(`  FAIL  ${m}`); process.exitCode = 1; };
const has = (cmd: string, args = ['--version']) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch { return null; } };
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

console.log('Game Forge setup\n');
const major = Number(process.versions.node.split('.')[0]);
major >= 20 ? ok(`Node ${process.versions.node}`) : fail(`Node ${process.versions.node}: version 20 or newer is needed`);
has('git') ? ok('git') : fail('git is not installed');
const claudeBin = process.env.FORGE_CLAUDE ?? 'claude';
const cv = has(claudeBin);
cv ? ok(`Claude Code: ${cv}`) : fail(`could not run "${claudeBin}". Install Claude Code and sign in with your Claude plan (run \`claude\` once and use /login).`);
if (process.env.ANTHROPIC_API_KEY) warn('ANTHROPIC_API_KEY is set in this shell. Game Forge removes it for agent runs so they use your subscription sign-in (set FORGE_ALLOW_API_KEY=1 to keep it).');

console.log('\nInstalling the game kit packages (shared by all games)...');
const r1 = spawnSync(npm, ['install', '--no-audit', '--no-fund'], { cwd: KIT_DIR, stdio: 'inherit' });
r1.status === 0 ? ok('kit packages installed') : fail('npm install in kit/ failed');

console.log('\nInstalling Chromium for Playwright (boot checks and playtests)...');
const r2 = spawnSync(npx, ['playwright', 'install', 'chromium'], { cwd: KIT_DIR, stdio: 'inherit' });
r2.status === 0 ? ok('Chromium installed') : warn('Playwright could not install Chromium; boot checks will fail until it does (try: cd kit && npx playwright install chromium)');

console.log('\nChecking the kit itself...');
const r3 = spawnSync(npm, ['run', 'check'], { cwd: KIT_DIR, stdio: 'inherit' });
r3.status === 0 ? ok('kit checks pass (typecheck, tests, soak, build, boot)') : fail('the kit checks failed; see the output above');

console.log('\nDesktop export:');
const cargo = has('cargo');
cargo ? ok(`Rust found (${cargo}); desktop export with Tauri is available`) : warn('Rust is not installed, so desktop export is off. To enable it, install Rust from https://rustup.rs (on macOS also run: xcode-select --install).');

if (process.argv.includes('--check-claude') && cv) {
  console.log('\nTesting one headless claude run (haiku, low effort)...');
  const t = spawnSync(claudeBin, ['-p', 'Reply with the single word READY.', '--model', 'haiku', '--effort', 'low', '--output-format', 'json', '--max-turns', '1'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ANTHROPIC_API_KEY: '' } });
  try {
    const j = JSON.parse(t.stdout);
    j.is_error ? fail(`claude answered with an error: ${j.result}`) : ok(`claude answered: ${String(j.result).trim()}`);
  } catch { fail(`claude did not answer as expected: ${(t.stderr || t.stdout).slice(0, 300)}`); }
}

console.log(existsSync(join(KIT_DIR, 'node_modules')) && !process.exitCode ? '\nAll set. Start the app with: npm start   (then open http://localhost:4321)' : '\nSetup finished with problems; fix the FAIL lines above and run npm run setup again.');
