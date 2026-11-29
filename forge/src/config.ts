/** Paths, presets and per-stage settings. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Effort } from './claude';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

// Cloud containers ship a preinstalled Chromium; use it for the boot check if Playwright's own is absent.
if (!process.env.PW_CHROMIUM_PATH && existsSync('/opt/pw-browsers/chromium')) process.env.PW_CHROMIUM_PATH = '/opt/pw-browsers/chromium';
export const KIT_DIR = join(ROOT, 'kit');
export const FORGE_DIR = join(ROOT, 'forge');
export const ROLES_DIR = join(FORGE_DIR, 'roles');
export const PLAYBOOKS_DIR = join(FORGE_DIR, 'playbooks');
export const PIXEL_MCP_ENTRY = join(ROOT, 'pixel-mcp', 'src', 'index.ts');
export const GAMES_DIR = resolve(process.env.FORGE_GAMES_DIR ?? join(ROOT, 'games'));

export const STAGES = ['designer', 'artDirector', 'spriteArtist', 'planner', 'engineer', 'playtester', 'fixer', 'polish', 'editor'] as const;
export type StageRole = (typeof STAGES)[number];

export interface StageSetting { model: string; effort: Effort }
export type Settings = Record<StageRole, StageSetting> & { fallbackModel: string; maxParallel: number; fixRounds: number; milestoneRetries: number };

const s = (model: string, effort: Effort): StageSetting => ({ model, effort });

/** Presets from the plan. Tune after the first few builds. */
export const PRESETS: Record<'fast' | 'balanced' | 'best', Settings> = {
  fast: {
    designer: s('sonnet', 'medium'), artDirector: s('sonnet', 'medium'), spriteArtist: s('sonnet', 'low'), planner: s('sonnet', 'medium'),
    engineer: s('sonnet', 'medium'), playtester: s('haiku', 'medium'), fixer: s('sonnet', 'medium'), polish: s('sonnet', 'medium'), editor: s('sonnet', 'medium'),
    fallbackModel: 'sonnet', maxParallel: 2, fixRounds: 1, milestoneRetries: 2,
  },
  balanced: {
    designer: s('opus', 'high'), artDirector: s('opus', 'medium'), spriteArtist: s('sonnet', 'medium'), planner: s('opus', 'medium'),
    engineer: s('opus', 'medium'), playtester: s('sonnet', 'medium'), fixer: s('sonnet', 'high'), polish: s('sonnet', 'medium'), editor: s('opus', 'medium'),
    fallbackModel: 'sonnet', maxParallel: 2, fixRounds: 3, milestoneRetries: 3,
  },
  best: {
    designer: s('fable', 'high'), artDirector: s('opus', 'high'), spriteArtist: s('opus', 'high'), planner: s('opus', 'high'),
    engineer: s('opus', 'xhigh'), playtester: s('opus', 'medium'), fixer: s('opus', 'high'), polish: s('opus', 'medium'), editor: s('opus', 'high'),
    fallbackModel: 'opus', maxParallel: 2, fixRounds: 3, milestoneRetries: 3,
  },
};

export const MODELS = ['haiku', 'sonnet', 'opus', 'fable'];
export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max'];

export function resolveSettings(preset: string | undefined, overrides?: Partial<Settings>): Settings {
  const base = PRESETS[(preset as keyof typeof PRESETS) ?? 'balanced'] ?? PRESETS.balanced;
  const out = structuredClone(base) as Settings;
  for (const [k, v] of Object.entries(overrides ?? {})) {
    if (v && typeof v === 'object' && k in out) Object.assign((out as any)[k], v);
    else if (v !== undefined) (out as any)[k] = v;
  }
  return out;
}

export function readJsonSafe<T>(p: string, fallback: T): T {
  if (!existsSync(p)) return fallback;
  try { return JSON.parse(readFileSync(p, 'utf8')) as T; } catch { return fallback; }
}
