/**
 * The build pipeline: a fixed state machine. Agents do the creative work in
 * each step; plain code decides what runs next and checks the results.
 *
 *   design -> art direction -> plan -> [engineer milestones || sprite artist + art review]
 *   -> playtest/fix rounds -> polish -> export -> done
 *
 * Finished steps are recorded in .forge/state.json, so a stopped or failed
 * build resumes where it left off.
 */
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runClaude, type AgentEvent, type RunResult } from './claude';
import { runChecks, tail, type CheckResult } from './checks';
import { PIXEL_MCP_ENTRY, PLAYBOOKS_DIR, ROLES_DIR, readJsonSafe, type StageRole } from './config';
import { gameDir, git, loadState, refsOf, saveState, snapshot, type GameState, type Phase } from './project';
import { exportGame } from './export';

export type PipelineEvent =
  | { type: 'phase'; phase: Phase; step?: string }
  | { type: 'agent'; role: string; step: string; event: AgentEvent }
  | { type: 'check'; step: string; name: string; ok: boolean; ms: number; output?: string }
  | { type: 'checkline'; name: string; line: string }
  | { type: 'log'; level: 'info' | 'warn' | 'error'; message: string }
  | { type: 'state'; state: GameState };

const READ = ['Read', 'Glob', 'Grep', 'TodoWrite'];
const CODE_BASH = ['Bash(npm run *)', 'Bash(npx vitest *)', 'Bash(npx tsc *)', 'Bash(ls *)', 'Bash(git status*)', 'Bash(git diff*)', 'Bash(git log*)', 'Bash(cat *)'];
const KIT_DENY = ['Edit(./src/kit/**)', 'Edit(./scripts/**)', 'Edit(./src/main.ts)', 'Edit(./package.json)', 'Edit(./kit.lock.json)', 'Edit(./vite.config.ts)', 'Edit(./tsconfig.json)', 'Edit(./index.html)', 'Edit(./examples/**)', 'Bash(git commit*)', 'Bash(git reset*)', 'Bash(git checkout*)', 'Bash(npm install*)', 'Bash(npm i *)'];

const TOOLS: Record<StageRole, string[]> = {
  designer: [...READ, 'Edit(./design/**)', 'WebSearch', 'WebFetch'],
  artDirector: [...READ, 'Edit(./art/**)', 'mcp__pixel'],
  spriteArtist: [...READ, 'mcp__pixel'],
  planner: [...READ, 'Edit(./plan/**)'],
  engineer: [...READ, 'Edit(./src/game/**)', 'Edit(./tests/game/**)', 'Edit(./design/decisions.md)', ...CODE_BASH],
  fixer: [...READ, 'Edit(./src/game/**)', 'Edit(./tests/game/**)', 'Edit(./design/decisions.md)', ...CODE_BASH],
  polish: [...READ, 'Edit(./src/game/view/**)', ...CODE_BASH],
  playtester: [...READ, 'Edit(./qa/sessions/**)', 'Edit(./qa/report.json)', 'Bash(npm run play *)', 'Bash(npm run build)', 'Bash(ls *)'],
  editor: [...READ, 'Edit(./src/game/**)', 'Edit(./tests/game/**)', 'Edit(./design/**)', 'Edit(./art/asset-list.json)', 'Edit(./art/style-guide.md)', 'mcp__pixel', ...CODE_BASH],
};

const ROLE_FILES: Record<StageRole, string> = {
  designer: 'designer.md', artDirector: 'art-director.md', spriteArtist: 'sprite-artist.md', planner: 'planner.md',
  engineer: 'engineer.md', fixer: 'fixer.md', polish: 'polish.md', playtester: 'playtester.md', editor: 'editor.md',
};

const MAX_TURNS: Record<StageRole, number> = {
  designer: 40, artDirector: 60, spriteArtist: 150, planner: 30, engineer: 120, fixer: 80, polish: 60, playtester: 70, editor: 100,
};

const USES_PIXEL: StageRole[] = ['artDirector', 'spriteArtist', 'editor'];

interface Milestone { id: number; title: string; goal: string; tests?: string[]; visual?: string[]; files?: string[]; notes?: string }

const SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['done', 'partial', 'failed'] },
    summary: { type: 'string', description: 'What you did, in 1-4 sentences' },
    problems: { type: 'array', items: { type: 'string' }, description: 'Anything left broken or undone' },
  },
  required: ['status', 'summary'],
};

export class Pipeline extends EventEmitter {
  state: GameState;
  readonly dir: string;
  private abort = new AbortController();
  private running = false;

  constructor(id: string) {
    super();
    this.state = loadState(id);
    this.dir = gameDir(id);
  }

  private emitE(e: PipelineEvent) { this.emit('event', e); }
  private log(message: string, level: 'info' | 'warn' | 'error' = 'info') { this.emitE({ type: 'log', level, message }); }
  private save() { saveState(this.state); this.emitE({ type: 'state', state: this.state }); }
  private setPhase(phase: Phase, step?: string) {
    this.state.phase = phase;
    this.state.currentStep = step;
    this.save();
    this.emitE({ type: 'phase', phase, step });
  }
  private isDone(step: string) { return this.state.done.includes(step); }
  private markDone(step: string, commitMsg?: string) {
    // A step cut short by Stop is never recorded as done, so Resume redoes it.
    this.guard();
    if (!this.isDone(step)) this.state.done.push(step);
    this.save();
    snapshot(this.dir, commitMsg ?? `Finished ${step}`);
  }
  get isRunning() { return this.running; }

  stop() {
    this.abort.abort();
  }

  private stopped() { return this.abort.signal.aborted; }

  /** Role instructions file = common rules + role, written into .forge/roles/. */
  private roleFile(role: StageRole): string {
    const out = join(this.dir, '.forge', 'roles', `${role}.md`);
    mkdirSync(join(this.dir, '.forge', 'roles'), { recursive: true });
    writeFileSync(out, readFileSync(join(ROLES_DIR, '_common.md'), 'utf8') + '\n' + readFileSync(join(ROLES_DIR, ROLE_FILES[role]), 'utf8'));
    return out;
  }

  private mcpConfig(): string {
    const p = join(this.dir, '.forge', 'mcp.json');
    const tsxCli = createRequire(import.meta.url).resolve('tsx/cli');
    writeFileSync(p, JSON.stringify({ mcpServers: { pixel: { type: 'stdio', command: process.execPath, args: [tsxCli, PIXEL_MCP_ENTRY], env: { GAME_DIR: this.dir } } } }, null, 2));
    return p;
  }

  /** One headless claude run for a role. */
  async agent(role: StageRole, step: string, prompt: string, opts: { resume?: string; schema?: object; maxTurns?: number } = {}): Promise<RunResult> {
    this.guard();
    const st = this.state.settings[role];
    const started = new Date().toISOString();
    const n = this.state.runs.length + 1;
    this.log(`${step}: ${role} (${st.model}, ${st.effort} effort)${opts.resume ? ', continuing its session' : ''}`);
    const res = await runClaude({
      cwd: this.dir,
      prompt,
      model: st.model,
      effort: st.effort,
      fallbackModel: this.state.settings.fallbackModel,
      roleFile: this.roleFile(role),
      allowedTools: TOOLS[role],
      disallowedTools: KIT_DENY,
      mcpConfig: USES_PIXEL.includes(role) ? this.mcpConfig() : undefined,
      maxTurns: opts.maxTurns ?? MAX_TURNS[role],
      resume: opts.resume,
      jsonSchema: opts.schema ?? SUMMARY_SCHEMA,
      logFile: join(this.dir, '.forge', 'logs', `${String(n).padStart(3, '0')}-${step}-${role}.jsonl`),
      signal: this.abort.signal,
      onEvent: (event) => this.emitE({ type: 'agent', role, step, event }),
    });
    this.state.runs.push({ role, step, sessionId: res.sessionId, model: st.model, effort: st.effort, ok: res.ok, turns: res.numTurns, ms: res.durationMs, costUsd: res.costUsd, started, error: res.error });
    if (['engineer', 'fixer', 'editor', 'polish'].includes(role) && res.ok) this.state.editSession = res.sessionId;
    this.save();
    if (!res.ok) this.log(`${role} run ended with a problem: ${res.error ?? 'unknown'}`, 'warn');
    if (res.denials.length) this.log(`${role} was refused ${res.denials.length} tool call(s), e.g. ${res.denials[0].tool} ${res.denials[0].input}`, 'warn');
    return res;
  }

  async checks(step: string, which?: readonly string[]): Promise<{ ok: boolean; results: CheckResult[]; failed?: CheckResult }> {
    this.guard();
    this.log(`${step}: running checks`);
    const r = await runChecks(this.dir, (name, line) => this.emitE({ type: 'checkline', name, line }), which);
    for (const c of r.results) this.emitE({ type: 'check', step, name: c.name, ok: c.ok, ms: c.ms, output: c.ok ? undefined : tail(c.output, 3000) });
    writeFileSync(join(this.dir, 'qa', 'last-checks.json'), JSON.stringify(r.results.map((c) => ({ name: c.name, ok: c.ok, ms: c.ms, output: tail(c.output, 4000) })), null, 1));
    return r;
  }

  private file(rel: string) { return join(this.dir, rel); }
  private has(rel: string) { return existsSync(this.file(rel)); }
  private validJson(rel: string) { return readJsonSafe<unknown>(this.file(rel), null) !== null; }

  private playbookFor(): string {
    const brief = readFileSync(this.file('design/brief.md'), 'utf8').toLowerCase();
    const names = readdirSync(PLAYBOOKS_DIR).map((f) => f.replace(/\.md$/, ''));
    const named = names.find((n) => brief.includes(n));
    if (named) return named;
    if (/inspect|document|stamp|papers|desk|clerk|border|checkpoint/.test(brief)) return 'desk-inspection';
    if (/farm|crop|harvest|garden|plant/.test(brief)) return 'farming-life';
    if (/shop|stall|cafe|restaurant|customer|bakery|store/.test(brief)) return 'shop';
    if (/colony|village|settlers|town build/.test(brief)) return 'colony';
    if (/factory|conveyor|automation|machine/.test(brief)) return 'factory';
    return 'farming-life';
  }

  // ---------------------------------------------------------------- stages

  async run(): Promise<void> {
    if (this.running) throw new Error('already running');
    this.running = true;
    this.abort = new AbortController();
    this.state.error = undefined;
    try {
      await this.stageDesign();
      await this.stageArt();
      await this.stagePlan();
      await this.stageBuild();
      await this.stagePlaytest();
      await this.stagePolish();
      await this.stageExport();
      this.setPhase('done');
      this.log(`Finished. ${this.state.runs.length} agent runs in total.`);
    } catch (e) {
      if (this.stopped()) {
        this.setPhase('stopped');
        this.log('Stopped. Press Resume to continue from the last finished step.', 'warn');
      } else {
        this.state.error = (e as Error).message;
        this.setPhase('failed');
        this.log(`Build failed: ${(e as Error).message}`, 'error');
      }
    } finally {
      this.running = false;
    }
  }

  private guard() { if (this.stopped()) throw new Error('stopped'); }

  private async stageDesign() {
    if (this.isDone('design')) return;
    this.setPhase('design', 'design');
    const playbook = this.playbookFor();
    this.state.playbook = playbook;
    const refs = refsOf(this.state.id);
    const prompt = [
      'Task: write the game design for this brief.',
      `Brief: design/brief.md. Genre playbook: ${join(PLAYBOOKS_DIR, playbook + '.md')} (read it).`,
      refs.length ? `Reference pictures (open each with Read): ${refs.join(', ')}` : 'No reference pictures were given.',
      'Write design/gdd.md, design/numbers.json and design/decisions.md as your role describes.',
      'Finish with the JSON summary.',
    ].join('\n');
    for (let attempt = 1; attempt <= 2; attempt++) {
      this.guard();
      await this.agent('designer', 'design', attempt === 1 ? prompt : prompt + '\n\nA previous attempt did not produce valid files. Make sure design/gdd.md exists and design/numbers.json is valid JSON.');
      if (this.has('design/gdd.md') && this.validJson('design/numbers.json')) {
        const m = readFileSync(this.file('design/gdd.md'), 'utf8').match(/^#\s+(.+)$/m);
        if (m) this.state.title = m[1].replace(/^(game design( document)?|gdd)\s*[:\-–]\s*/i, '').replace(/\s*[:\-–(]\s*(game design( document)?|gdd)\)?\s*$/i, '').trim().slice(0, 60);
        this.markDone('design', 'Design: GDD and numbers');
        return;
      }
    }
    throw new Error('the designer did not produce design/gdd.md and a valid design/numbers.json');
  }

  private async stageArt() {
    if (this.isDone('art')) return;
    this.setPhase('art', 'art');
    const refs = refsOf(this.state.id);
    const prompt = [
      'Task: art direction for this game.',
      'Read design/gdd.md and design/brief.md.',
      refs.length ? `Reference pictures: ${refs.join(', ')}. Analyse each with mcp__pixel__analyze_reference and look at it with Read.` : 'There are no reference pictures: derive the look from the brief and the genre.',
      'Produce the palette (mcp__pixel__set_palette with rules), art/style-guide.md and art/asset-list.json.',
      'Finish with the JSON summary.',
    ].join('\n');
    for (let attempt = 1; attempt <= 2; attempt++) {
      this.guard();
      await this.agent('artDirector', 'art', attempt === 1 ? prompt : prompt + '\n\nA previous attempt left files missing. Required: art/palette.json (via set_palette), art/style-guide.md, art/asset-list.json (valid JSON with an "assets" array).');
      const list = readJsonSafe<{ assets?: unknown[] }>(this.file('art/asset-list.json'), {});
      if (this.has('art/palette.json') && this.has('art/style-guide.md') && Array.isArray(list.assets) && list.assets.length) {
        this.markDone('art', 'Art direction: palette, style guide, asset list');
        return;
      }
    }
    throw new Error('the art director did not produce palette, style guide and asset list');
  }

  private milestones(): Milestone[] {
    return readJsonSafe<{ milestones?: Milestone[] }>(this.file('plan/milestones.json'), {}).milestones ?? [];
  }

  private async stagePlan() {
    if (this.isDone('plan')) return;
    this.setPhase('plan', 'plan');
    const prompt = 'Task: write plan/milestones.json (4 to 8 milestones) for this game, as your role describes. Finish with the JSON summary.';
    for (let attempt = 1; attempt <= 2; attempt++) {
      this.guard();
      await this.agent('planner', 'plan', attempt === 1 ? prompt : prompt + '\n\nThe previous attempt did not produce a valid plan/milestones.json with a "milestones" array.');
      const ms = this.milestones();
      if (ms.length >= 1 && ms.length <= 10) {
        this.state.milestones = ms.length;
        this.markDone('plan', 'Plan: milestones');
        return;
      }
    }
    throw new Error('the planner did not produce a valid plan/milestones.json');
  }

  private async stageBuild() {
    this.setPhase('build', 'build');
    // Sprite art runs alongside the engineer (at most maxParallel agents at once).
    const art = this.state.settings.maxParallel >= 2 ? this.artTrack() : null;
    let codeError: unknown = null;
    try {
      await this.codeTrack();
    } catch (e) {
      codeError = e;
      if (art) this.log('Waiting for the sprite artist to finish before stopping', 'warn');
    }
    if (art) await art;
    else await this.artTrack();
    if (codeError) throw codeError;
    this.guard();
    // Art may have changed what the game loads; confirm everything still passes.
    if (!this.isDone('build-verify')) {
      const r = await this.checks('build-verify');
      if (!r.ok) await this.repairChecks('build-verify', r.failed!);
      this.markDone('build-verify', 'All milestones and art in place');
    }
  }

  private async codeTrack() {
    const ms = this.milestones();
    for (const m of ms) {
      const step = `m${m.id}`;
      if (this.isDone(step)) continue;
      this.guard();
      this.state.currentStep = step;
      this.save();
      this.emitE({ type: 'phase', phase: 'build', step });
      const prompt = [
        `Task: implement milestone ${m.id} of ${ms.length}: "${m.title}".`,
        '```json', JSON.stringify(m, null, 2), '```',
        m.id === ms[0].id
          ? 'This is the first milestone: replace the Tiny Plot sample wiring. src/game/index.ts and src/game/sim-entry.ts must export THIS game and must no longer import anything from examples/.'
          : `Milestones ${ms.filter((x) => x.id < m.id).map((x) => x.id).join(', ')} are already done; build on the existing code.`,
        'When done, `npm run check` must pass. Finish with the JSON summary.',
      ].join('\n');
      let res = await this.agent('engineer', step, prompt);
      for (let attempt = 1; ; attempt++) {
        this.guard();
        const problems = this.extraChecks(m.id === ms[0].id);
        const r = problems.length ? null : await this.checks(step);
        if (!problems.length && r?.ok) break;
        if (attempt > this.state.settings.milestoneRetries) {
          throw new Error(`milestone ${m.id} still fails its checks after ${attempt} tries: ${problems[0] ?? r?.failed?.name}`);
        }
        const why = problems.length ? problems.join('\n') : `\`npm run ${r!.failed!.name}\` failed:\n\n${tail(r!.failed!.output)}`;
        this.log(`${step}: checks failed (${problems.length ? 'structure' : r!.failed!.name}), engineer try ${attempt + 1}`, 'warn');
        const fixPrompt = `The harness ran the checks for milestone ${m.id} and they failed.\n\n${why}\n\nFix the cause (not the check), then run \`npm run check\` until it passes. Finish with the JSON summary.`;
        res = await this.agent('engineer', `${step}-fix${attempt}`, fixPrompt, res.ok || res.sessionId ? { resume: res.sessionId } : {});
      }
      this.markDone(step, `Milestone ${m.id}: ${m.title}`);
    }
  }

  /** Structural checks the npm scripts can't see. */
  private extraChecks(first: boolean): string[] {
    const out: string[] = [];
    const idx = this.has('src/game/index.ts') ? readFileSync(this.file('src/game/index.ts'), 'utf8') : '';
    const sim = this.has('src/game/sim-entry.ts') ? readFileSync(this.file('src/game/sim-entry.ts'), 'utf8') : '';
    if (/examples\//.test(idx) || /examples\//.test(sim)) out.push('src/game/index.ts or src/game/sim-entry.ts still imports the Tiny Plot sample from examples/. They must export this game.');
    if (first && !existsSync(this.file('tests/game')) ) out.push('There are no tests in tests/game/.');
    try {
      const testFiles = readdirSync(this.file('tests/game')).filter((f) => f.endsWith('.test.ts'));
      if (!testFiles.length) out.push('There are no Vitest files in tests/game/ (*.test.ts).');
    } catch { /* reported above */ }
    return out;
  }

  /** Ask the fixer to make failing checks pass (used after art or polish). */
  private async repairChecks(step: string, failed: CheckResult) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      this.guard();
      await this.agent('fixer', `${step}-repair${attempt}`, `The harness checks fail: \`npm run ${failed.name}\`:\n\n${tail(failed.output)}\n\nFix the cause in src/game or tests/game, then run \`npm run check\` until it passes. Finish with the JSON summary.`);
      const r = await this.checks(step);
      if (r.ok) return;
      failed = r.failed!;
    }
    throw new Error(`checks still fail after repair: ${failed.name}`);
  }

  private async artTrack() {
    if (this.isDone('sprites')) return;
    const list = readJsonSafe<{ assets?: { key: string; priority?: number; w: number; h: number }[] }>(this.file('art/asset-list.json'), {}).assets ?? [];
    const sorted = [...list].sort((a, b) => (a.priority ?? 1) - (b.priority ?? 1));
    const BATCH = 10;
    for (let i = 0; i < sorted.length; i += BATCH) {
      const step = `sprites-${i / BATCH + 1}`;
      if (this.isDone(step)) continue;
      this.guard();
      const keys = sorted.slice(i, i + BATCH).map((a) => `${a.key} (${a.w}x${a.h})`);
      await this.agent('spriteArtist', step, [
        `Task: draw these ${keys.length} assets from art/asset-list.json (batch ${i / BATCH + 1} of ${Math.ceil(sorted.length / BATCH)}):`,
        keys.map((k) => `- ${k}`).join('\n'),
        'Follow art/style-guide.md and docs/house-style.md section 3 exactly. Characters start from mcp__pixel__character_base. Look at already drawn sprites with mcp__pixel__contact_sheet first so the new ones match them.',
        'End with mcp__pixel__lint_style on your sprites and fix any errors. Finish with the JSON summary.',
      ].join('\n'));
      this.markDone(step, `Sprites batch ${i / BATCH + 1}`);
    }
    // Art review: the art director looks at everything together, the artist redraws what breaks the guide.
    const rounds = 2; // art always gets two review rounds: polish matters
    for (let round = 1; round <= rounds; round++) {
      const step = `art-review${round}`;
      if (this.isDone(step)) continue;
      this.guard();
      const review = await this.agent('artDirector', step,
        'Task: review all drawn sprites, strictly. Call mcp__pixel__asset_status, mcp__pixel__lint_style and mcp__pixel__contact_sheet (with the reference pictures), and view_sprite on anything that looks weak. List every sprite that is missing, breaks art/style-guide.md, fails the polish checklist at the end of docs/house-style.md section 3 (flat areas, missing outline, fewer than 3 tones, no shadow, too glossy or shiny), reads poorly at 1x, has characters not built on character_base proportions, or doesn\'t look like it belongs to the same set. Put the weakest first and give a concrete fix in each reason (e.g. "add grain lines and a highlight on the top-left edge"). Do not draw anything yourself. Finish with the JSON: {"redraw": [{"key": "...", "reason": "..."}], "summary": "..."}; an empty redraw list means the art is good.',
        { schema: { type: 'object', properties: { redraw: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, reason: { type: 'string' } }, required: ['key', 'reason'] } }, summary: { type: 'string' } }, required: ['redraw', 'summary'] } });
      const redraw = ((review.structured as { redraw?: { key: string; reason: string }[] })?.redraw ?? []).slice(0, 20);
      this.markDone(step, `Art review ${round}`);
      if (!redraw.length) break;
      this.guard();
      await this.agent('spriteArtist', `art-fix${round}`, `Task: the art director asked for these redraws:\n${redraw.map((r) => `- ${r.key}: ${r.reason}`).join('\n')}\n\nRedraw each (draw_sprite or edit_sprite with the same key and size), check with contact_sheet, then lint_style. Finish with the JSON summary.`);
      this.markDone(`art-fix${round}`, `Art fixes ${round}`);
    }
    this.markDone('sprites', 'Sprites drawn and reviewed');
  }

  private async stagePlaytest() {
    const rounds = this.state.settings.fixRounds;
    for (let round = 1; round <= rounds; round++) {
      const step = `playtest${round}`;
      if (this.isDone(step)) {
        if (this.isDone(`fix${round}-clean`)) break;
        if (this.isDone(`fix${round}`)) continue;
      }
      this.setPhase('playtest', step);
      if (!this.isDone(step)) {
        this.guard();
        await this.checks(step, ['build']);
        await this.agent('playtester', step, `Task: playtest round ${round} of ${rounds}. Play the game with session files and npm run play, judge it with the rubric, and write qa/report.json with "round": ${round}. Finish with the JSON summary.`);
        this.markDone(step, `Playtest round ${round}`);
      }
      const report = readJsonSafe<{ bugs?: { severity: string; title: string }[] }>(this.file('qa/report.json'), {});
      const bugs = report.bugs ?? [];
      const high = bugs.filter((b) => b.severity === 'high').length;
      const medium = bugs.filter((b) => b.severity === 'medium').length;
      this.state.openBugs = high + medium;
      this.log(`Playtest round ${round}: ${high} high, ${medium} medium, ${bugs.length - high - medium} low severity bugs`);
      // Clean: nothing to fix. Otherwise always fix (the last round fixes without a re-test).
      if (high === 0 && medium === 0) { this.markDone(`fix${round}-clean`); break; }
      this.guard();
      this.setPhase('playtest', `fix${round}`);
      await this.agent('fixer', `fix${round}`, `Task: fix the bugs in qa/report.json (round ${round}): all high severity first, then medium. Low only if trivial. Finish with the JSON summary listing which bug ids you fixed.`);
      const r = await this.checks(`fix${round}`);
      if (!r.ok) await this.repairChecks(`fix${round}`, r.failed!);
      this.markDone(`fix${round}`, `Fixes after playtest ${round}`);
    }
  }

  private async stagePolish() {
    if (this.isDone('polish')) return;
    this.setPhase('polish', 'polish');
    let before = '';
    try { before = git(this.dir, ['rev-parse', 'HEAD']).trim(); } catch { /* no git */ }
    await this.agent('polish', 'polish', 'Task: add juice to the game from your checklist, without changing rules or numbers. Finish with the JSON summary.');
    const r = await this.checks('polish');
    if (!r.ok) {
      this.log('Polish broke the checks; undoing the polish pass', 'warn');
      if (before) { try { git(this.dir, ['checkout', before, '--', 'src/game']); } catch { /* ignore */ } }
      const again = await this.checks('polish-revert');
      if (!again.ok) await this.repairChecks('polish-revert', again.failed!);
    }
    this.markDone('polish', 'Polish pass');
  }

  private async stageExport() {
    if (this.isDone('export')) return;
    this.setPhase('export', 'export');
    try {
      this.state.exports = await exportGame(this.state.id, { desktop: !!this.state.desktop, log: (m) => this.log(m) });
    } catch (e) {
      this.log(`Export failed: ${(e as Error).message}. The game itself is fine; you can export again from the app.`, 'warn');
    }
    this.markDone('export', 'Export');
  }

  /** Chat edit: resume the latest engineer session with the person's request. */
  async edit(request: string): Promise<RunResult> {
    if (this.running) throw new Error('a build or edit is already running');
    this.running = true;
    this.abort = new AbortController();
    const prevPhase = this.state.phase;
    try {
      this.setPhase('editing', 'edit');
      const prompt = `The game's owner asks for this change:\n\n"""${request}"""\n\nMake the change as your role describes, then run \`npm run check\` until it passes. Finish with the JSON summary.`;
      let res = await this.agent('editor', 'edit', prompt);
      for (let attempt = 1; attempt <= 2; attempt++) {
        const r = await this.checks('edit');
        if (r.ok) break;
        res = await this.agent('editor', `edit-fix${attempt}`, `The checks fail after your change: \`npm run ${r.failed!.name}\`:\n\n${tail(r.failed!.output)}\n\nFix it. Finish with the JSON summary.`, { resume: res.sessionId });
      }
      snapshot(this.dir, `Edit: ${request.slice(0, 60)}`);
      this.setPhase(prevPhase === 'editing' ? 'done' : prevPhase);
      return res;
    } finally {
      this.running = false;
    }
  }
}
