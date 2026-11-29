/** Runs the game's check scripts (plain code, no AI) and captures their output. */
import { spawn } from 'node:child_process';

export interface CheckResult { name: string; ok: boolean; output: string; ms: number }

export const CHECK_ORDER = ['kitlock', 'typecheck', 'test', 'soak', 'build', 'boot'] as const;

export function runNpm(cwd: string, script: string, timeoutMs = 300_000, onLine?: (l: string) => void): Promise<CheckResult> {
  const t0 = Date.now();
  return new Promise((res) => {
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', '--silent', script], { cwd, env: { ...process.env, CI: '1', FORCE_COLOR: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const add = (d: Buffer) => {
      const s = d.toString();
      out += s;
      if (out.length > 200_000) out = out.slice(-200_000);
      if (onLine) for (const l of s.split('\n')) if (l.trim()) onLine(l);
    };
    child.stdout.on('data', add);
    child.stderr.on('data', add);
    const timer = setTimeout(() => { out += `\n[timed out after ${timeoutMs / 1000}s]`; child.kill('SIGTERM'); }, timeoutMs);
    child.on('close', (code) => { clearTimeout(timer); res({ name: script, ok: code === 0, output: out, ms: Date.now() - t0 }); });
    child.on('error', (e) => { clearTimeout(timer); res({ name: script, ok: false, output: String(e), ms: Date.now() - t0 }); });
  });
}

/** Run checks in order, stopping at the first failure. */
export async function runChecks(cwd: string, onLine?: (check: string, line: string) => void, which: readonly string[] = CHECK_ORDER): Promise<{ ok: boolean; results: CheckResult[]; failed?: CheckResult }> {
  const results: CheckResult[] = [];
  for (const name of which) {
    const r = await runNpm(cwd, name, name === 'boot' ? 120_000 : 300_000, onLine ? (l) => onLine(name, l) : undefined);
    results.push(r);
    if (!r.ok) return { ok: false, results, failed: r };
  }
  return { ok: true, results };
}

/** Last part of a check's output, trimmed for prompts. */
export function tail(s: string, max = 6000) {
  const t = s.trim();
  return t.length > max ? '...\n' + t.slice(-max) : t;
}
