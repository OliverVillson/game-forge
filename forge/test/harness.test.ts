import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { claudeArgs, runClaude, type AgentEvent } from '../src/claude';
import { resolveSettings } from '../src/config';
import { slugify } from '../src/project';
import { zipDir } from '../src/zip';

describe('claude args', () => {
  it('builds a headless command that never uses --bare', () => {
    const a = claudeArgs({ cwd: '.', prompt: 'hi', model: 'opus', effort: 'high', fallbackModel: 'sonnet', roleFile: 'r.md', allowedTools: ['Read', 'Edit(./src/game/**)'], disallowedTools: ['Edit(./src/kit/**)'], mcpConfig: 'm.json', maxTurns: 5, jsonSchema: { type: 'object' } }, 'sid');
    expect(a).not.toContain('--bare');
    expect(a.slice(0, 2)).toEqual(['-p', 'hi']);
    expect(a).toContain('stream-json');
    expect(a[a.indexOf('--permission-mode') + 1]).toBe('dontAsk');
    expect(a[a.indexOf('--allowedTools') + 1]).toBe('Read,Edit(./src/game/**)');
    expect(a[a.indexOf('--session-id') + 1]).toBe('sid');
    expect(a).toContain('--strict-mcp-config');
  });
  it('resumes instead of naming a new session', () => {
    const a = claudeArgs({ cwd: '.', prompt: 'x', model: 'sonnet', effort: 'low', allowedTools: [], resume: 'abc' }, 'abc');
    expect(a).toContain('--resume');
    expect(a).not.toContain('--session-id');
  });
});

describe('runClaude with a fake claude', () => {
  it('parses events, structured output and denials', async () => {
    const events: AgentEvent[] = [];
    const r = await runClaude({ cwd: tmpdir(), prompt: 'x', model: 'haiku', effort: 'low', allowedTools: ['Read'], claudeBin: resolve('forge/test/fake-claude.mjs'), onEvent: (e) => events.push(e) });
    expect(r.ok).toBe(true);
    expect((r.structured as any).model).toBe('haiku');
    expect(r.denials[0].tool).toBe('Bash');
    expect(events.some((e) => e.kind === 'tool' && e.summary === 'design/gdd.md')).toBe(true);
    expect(events.some((e) => e.kind === 'tool_error')).toBe(true);
  });
  it('reports a missing claude command clearly', async () => {
    const r = await runClaude({ cwd: tmpdir(), prompt: 'x', model: 'haiku', effort: 'low', allowedTools: [], claudeBin: 'definitely-not-claude-xyz' });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/Could not find/);
  });
});

describe('settings', () => {
  it('applies per-stage overrides on top of a preset', () => {
    const s = resolveSettings('fast', { engineer: { model: 'opus', effort: 'xhigh' } } as any);
    expect(s.engineer).toEqual({ model: 'opus', effort: 'xhigh' });
    expect(s.designer.model).toBe('sonnet');
  });
});

describe('zip and slug', () => {
  it('zips a folder that unpacks byte-identical', () => {
    const d = mkdtempSync(join(tmpdir(), 'z-'));
    mkdirSync(join(d, 'src', 'a'), { recursive: true });
    writeFileSync(join(d, 'index.html'), '<html>hello</html>');
    writeFileSync(join(d, 'src', 'a', 'b.js'), 'console.log(1)'.repeat(50));
    const out = join(tmpdir(), `t-${Date.now()}.zip`);
    expect(zipDir(d, out)).toBe(2);
    const buf = readFileSync(out);
    // first local header
    expect(buf.readUInt32LE(0)).toBe(0x04034b50);
    const nameLen = buf.readUInt16LE(26), compLen = buf.readUInt32LE(18);
    const name = buf.subarray(30, 30 + nameLen).toString();
    const data = inflateRawSync(buf.subarray(30 + nameLen, 30 + nameLen + compLen)).toString();
    expect(name).toBe('index.html');
    expect(data).toBe('<html>hello</html>');
  });
  it('slugifies titles', () => {
    expect(slugify('Lantern Row: Noodles!')).toBe('lantern-row-noodles');
  });
});
