/**
 * Runs your installed `claude` command in headless (print) mode and streams
 * its JSON events. Uses your own signed-in Claude Code, so runs draw from your
 * subscription. Never uses --bare (that mode ignores your sign-in and needs an API key).
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

export interface RunOptions {
  cwd: string;
  prompt: string;
  model: string;
  effort: Effort;
  fallbackModel?: string;
  /** Role instructions appended to Claude Code's own system prompt. */
  roleFile?: string;
  allowedTools: string[];
  disallowedTools?: string[];
  /** Path to an MCP config JSON file. */
  mcpConfig?: string;
  maxTurns?: number;
  /** New session id (UUID). A random one is used if not given. */
  sessionId?: string;
  /** Resume this earlier session instead of starting a new one. */
  resume?: string;
  /** JSON Schema the final answer must match (read from result.structured_output). */
  jsonSchema?: object;
  /** Extra directories the agent may read (e.g. reference pictures). */
  addDirs?: string[];
  /** Raw stream-json lines are appended here. */
  logFile?: string;
  onEvent?: (e: AgentEvent) => void;
  signal?: AbortSignal;
  /** Executable, default env FORGE_CLAUDE or "claude". */
  claudeBin?: string;
}

/** Simplified events for the UI's live log. */
export type AgentEvent =
  | { kind: 'start'; sessionId: string; model: string; args: string[] }
  | { kind: 'text'; text: string }
  | { kind: 'thinking' }
  | { kind: 'tool'; name: string; summary: string }
  | { kind: 'tool_error'; name: string; message: string }
  | { kind: 'denied'; name: string; input: string }
  | { kind: 'rate_limit'; info: unknown }
  | { kind: 'stderr'; text: string }
  | { kind: 'done'; result: RunResult };

export interface RunResult {
  ok: boolean;
  /** Final text answer. */
  text: string;
  structured?: unknown;
  sessionId: string;
  numTurns: number;
  durationMs: number;
  /** What the run would have cost on the API (informational; subscription runs aren't billed per token). */
  costUsd: number;
  exitCode: number | null;
  error?: string;
  denials: { tool: string; input: string }[];
}

export function claudeArgs(o: RunOptions, sessionId: string): string[] {
  const args = ['-p', o.prompt, '--output-format', 'stream-json', '--verbose', '--model', o.model, '--effort', o.effort];
  if (o.fallbackModel && o.fallbackModel !== o.model) args.push('--fallback-model', o.fallbackModel);
  if (o.roleFile) args.push('--append-system-prompt-file', o.roleFile);
  // dontAsk: anything not on the allowlist is refused instead of waiting for a person.
  args.push('--permission-mode', 'dontAsk');
  if (o.allowedTools.length) args.push('--allowedTools', o.allowedTools.join(','));
  if (o.disallowedTools?.length) args.push('--disallowedTools', o.disallowedTools.join(','));
  if (o.mcpConfig) args.push('--mcp-config', o.mcpConfig, '--strict-mcp-config');
  if (o.maxTurns) args.push('--max-turns', String(o.maxTurns));
  if (o.jsonSchema) args.push('--json-schema', JSON.stringify(o.jsonSchema));
  for (const d of o.addDirs ?? []) args.push('--add-dir', d);
  if (o.resume) args.push('--resume', o.resume);
  else args.push('--session-id', sessionId);
  return args;
}

function summarizeInput(name: string, input: Record<string, unknown>): string {
  const s = (v: unknown) => String(v ?? '');
  switch (name) {
    case 'Read': case 'Write': case 'Edit': case 'MultiEdit': return s(input.file_path).replace(/^.*\/(src|design|art|plan|qa|tests|docs|public)\//, '$1/');
    case 'Bash': return s(input.command).slice(0, 120);
    case 'Glob': case 'Grep': return s(input.pattern);
    case 'WebSearch': return s(input.query);
    case 'WebFetch': return s(input.url);
    default:
      if (name.startsWith('mcp__pixel__')) return s(input.name ?? input.path ?? '');
      return JSON.stringify(input).slice(0, 100);
  }
}

export function runClaude(o: RunOptions): Promise<RunResult> {
  const sessionId = o.resume ?? o.sessionId ?? randomUUID();
  const bin = o.claudeBin ?? process.env.FORGE_CLAUDE ?? 'claude';
  const args = claudeArgs(o, sessionId);
  const emit = (e: AgentEvent) => { try { o.onEvent?.(e); } catch { /* UI errors must not kill runs */ } };
  let log: ReturnType<typeof createWriteStream> | null = null;
  if (o.logFile) {
    mkdirSync(dirname(o.logFile), { recursive: true });
    log = createWriteStream(o.logFile, { flags: 'a' });
  }
  emit({ kind: 'start', sessionId, model: o.model, args: args.map((a) => (a === o.prompt ? '<prompt>' : a)) });

  return new Promise((resolveRun) => {
    const env = { ...process.env };
    // Make sure an API key in the environment can't silently switch billing away from the subscription.
    if (!process.env.FORGE_ALLOW_API_KEY) delete env.ANTHROPIC_API_KEY;
    const child = spawn(bin, args, { cwd: o.cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const onAbort = () => child.kill('SIGTERM');
    o.signal?.addEventListener('abort', onAbort, { once: true });
    const toolNames = new Map<string, string>();
    let buf = '';
    let final: Partial<RunResult> | null = null;
    let lastText = '';
    let stderr = '';
    const denials: { tool: string; input: string }[] = [];

    const handle = (line: string) => {
      if (!line.trim()) return;
      log?.write(line + '\n');
      let e: any;
      try { e = JSON.parse(line); } catch { emit({ kind: 'stderr', text: line }); return; }
      if (e.type === 'assistant') {
        for (const c of e.message?.content ?? []) {
          if (c.type === 'text' && c.text?.trim()) { lastText = c.text; emit({ kind: 'text', text: c.text }); }
          else if (c.type === 'thinking') emit({ kind: 'thinking' });
          else if (c.type === 'tool_use') {
            toolNames.set(c.id, c.name);
            emit({ kind: 'tool', name: c.name, summary: summarizeInput(c.name, c.input ?? {}) });
          }
        }
      } else if (e.type === 'user') {
        for (const c of e.message?.content ?? []) {
          if (c.type === 'tool_result' && c.is_error) {
            const msg = typeof c.content === 'string' ? c.content : JSON.stringify(c.content);
            emit({ kind: 'tool_error', name: toolNames.get(c.tool_use_id) ?? '?', message: msg.slice(0, 400) });
          }
        }
      } else if (e.type === 'rate_limit_event') {
        if (e.rate_limit_info?.status !== 'allowed') emit({ kind: 'rate_limit', info: e.rate_limit_info });
      } else if (e.type === 'result') {
        for (const d of e.permission_denials ?? []) denials.push({ tool: d.tool_name, input: JSON.stringify(d.tool_input).slice(0, 200) });
        final = {
          ok: e.subtype === 'success' && !e.is_error,
          text: typeof e.result === 'string' ? e.result : lastText,
          structured: e.structured_output,
          numTurns: e.num_turns ?? 0,
          durationMs: e.duration_ms ?? 0,
          costUsd: e.total_cost_usd ?? 0,
          error: e.subtype !== 'success' ? `${e.subtype}${e.api_error_status ? ` (${e.api_error_status})` : ''}` : undefined,
        };
      }
    };

    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d: string) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) { handle(buf.slice(0, i)); buf = buf.slice(i + 1); }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d: string) => {
      stderr += d;
      if (stderr.length > 20000) stderr = stderr.slice(-20000);
      for (const l of d.split('\n')) if (l.trim()) emit({ kind: 'stderr', text: l });
    });
    child.on('error', (err) => {
      final = { ok: false, text: '', error: (err as NodeJS.ErrnoException).code === 'ENOENT' ? `Could not find the "${bin}" command. Install Claude Code and sign in, or set FORGE_CLAUDE.` : err.message };
    });
    child.on('close', (code) => {
      if (buf.trim()) handle(buf);
      o.signal?.removeEventListener('abort', onAbort);
      log?.end();
      const f: Partial<RunResult> = final ?? {};
      const result: RunResult = {
        ok: !!f.ok && code === 0,
        text: f.text ?? lastText,
        structured: f.structured,
        sessionId,
        numTurns: f.numTurns ?? 0,
        durationMs: f.durationMs ?? 0,
        costUsd: f.costUsd ?? 0,
        exitCode: code,
        error: f.error ?? (code !== 0 ? (o.signal?.aborted ? 'stopped' : `claude exited with code ${code}: ${stderr.trim().split('\n').slice(-3).join(' ')}`) : undefined),
        denials,
      };
      emit({ kind: 'done', result });
      resolveRun(result);
    });
  });
}
