/** Game folders: creating one from the kit, its state file, and git snapshots. */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { GAMES_DIR, KIT_DIR, readJsonSafe, type Settings } from './config';

export type Phase = 'created' | 'design' | 'art' | 'plan' | 'build' | 'playtest' | 'polish' | 'export' | 'done' | 'failed' | 'stopped' | 'editing';

export interface RunRecord {
  role: string;
  step: string;
  sessionId: string;
  model: string;
  effort: string;
  ok: boolean;
  turns: number;
  ms: number;
  costUsd: number;
  started: string;
  error?: string;
}

export interface GameState {
  id: string;
  title: string;
  created: string;
  updated: string;
  phase: Phase;
  /** Steps already finished, e.g. "design", "art", "plan", "m1", "sprites", "playtest1", "polish". */
  done: string[];
  preset: string;
  settings: Settings;
  playbook?: string;
  milestones?: number;
  currentStep?: string;
  /** Latest engineer-like session, resumed for chat edits. */
  editSession?: string;
  runs: RunRecord[];
  error?: string;
  exports?: { web?: string; desktop?: string[] };
  openBugs?: number;
  /** Also build a desktop app with Tauri at the end. */
  desktop?: boolean;
}

export function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'game';
}

export function gameDir(id: string) {
  return join(GAMES_DIR, id);
}

export function statePath(id: string) {
  return join(gameDir(id), '.forge', 'state.json');
}

export function loadState(id: string): GameState {
  const p = statePath(id);
  if (!existsSync(p)) throw new Error(`no game "${id}" in ${GAMES_DIR}`);
  return JSON.parse(readFileSync(p, 'utf8')) as GameState;
}

export function saveState(s: GameState) {
  s.updated = new Date().toISOString();
  writeFileSync(statePath(s.id), JSON.stringify(s, null, 2));
}

export function listGames(): GameState[] {
  if (!existsSync(GAMES_DIR)) return [];
  return readdirSync(GAMES_DIR)
    .filter((d) => existsSync(statePath(d)))
    .map((d) => { try { return loadState(d); } catch { return null; } })
    .filter((x): x is GameState => !!x)
    .sort((a, b) => b.updated.localeCompare(a.updated));
}

const SKIP = new Set(['node_modules', 'dist', '.git', 'qa', 'src-tauri', 'exports']);

export function git(dir: string, args: string[]) {
  return execFileSync('git', ['-c', 'user.name=Game Forge', '-c', 'user.email=forge@localhost', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Commit everything as a snapshot. Never throws. */
export function snapshot(dir: string, message: string) {
  try {
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '--allow-empty', '-m', message]);
  } catch { /* nothing to commit, or git missing */ }
}

export function createGame(opts: { name: string; brief: string; refs: { name: string; data: Buffer }[]; preset: string; settings: Settings; desktop?: boolean }): GameState {
  mkdirSync(GAMES_DIR, { recursive: true });
  let id = slugify(opts.name);
  let n = 2;
  while (existsSync(gameDir(id))) id = `${slugify(opts.name)}-${n++}`;
  const dir = gameDir(id);
  if (!existsSync(join(KIT_DIR, 'node_modules'))) throw new Error('The kit has no node_modules. Run `npm run setup` in the Game Forge folder first.');
  cpSync(KIT_DIR, dir, { recursive: true, filter: (src) => !SKIP.has(basename(src)) || src === KIT_DIR });
  // Share the kit's installed packages instead of installing per game.
  symlinkSync(join(KIT_DIR, 'node_modules'), join(dir, 'node_modules'), 'dir');
  for (const d of ['qa', 'design', 'art', 'plan']) mkdirSync(join(dir, d), { recursive: true });
  mkdirSync(join(dir, 'refs'), { recursive: true });
  mkdirSync(join(dir, '.forge', 'logs'), { recursive: true });
  mkdirSync(join(dir, 'tests', 'game'), { recursive: true });
  writeFileSync(join(dir, 'design', 'brief.md'), opts.brief.trim() + '\n');
  opts.refs.forEach((r, i) => {
    const ext = extname(r.name).toLowerCase() || '.png';
    const safe = basename(r.name, extname(r.name)).replace(/[^a-z0-9_-]/gi, '_').slice(0, 30);
    writeFileSync(join(dir, 'refs', `${String(i + 1).padStart(2, '0')}-${safe}${ext}`), r.data);
  });
  writeFileSync(join(dir, '.gitignore'), 'node_modules\ndist\nqa/screens\nqa/play\nsrc-tauri/target\nexports\n.forge/logs\n');
  const now = new Date().toISOString();
  const state: GameState = { id, title: opts.name, created: now, updated: now, phase: 'created', done: [], preset: opts.preset, settings: opts.settings, runs: [], desktop: opts.desktop ?? false };
  writeFileSync(statePath(id), JSON.stringify(state, null, 2));
  try { git(dir, ['init', '-q', '-b', 'main']); } catch { /* git optional */ }
  snapshot(dir, 'Start from the sim kit');
  return state;
}

export function refsOf(id: string): string[] {
  const d = join(gameDir(id), 'refs');
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => statSync(join(d, f)).isFile()).map((f) => `refs/${f}`);
}

export function readGameJson<T>(id: string, rel: string, fallback: T): T {
  return readJsonSafe(join(gameDir(id), rel), fallback);
}
