#!/usr/bin/env node
/**
 * Game Forge command line.
 *   npm run forge -- new <brief.md> [--name "Title"] [--refs a.png b.jpg] [--preset fast|balanced|best] [--desktop]
 *   npm run forge -- resume <game-id>
 *   npm run forge -- edit <game-id> "make the shop bigger"
 *   npm run forge -- export <game-id> [--desktop]
 *   npm run forge -- list
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { resolveSettings } from './config';
import { exportGame } from './export';
import { createGame, listGames } from './project';
import { Pipeline, type PipelineEvent } from './pipeline';

const argv = process.argv.slice(2);
const cmd = argv[0];
const flag = (n: string) => argv.includes(`--${n}`);
const opt = (n: string) => { const i = argv.indexOf(`--${n}`); return i > 0 ? argv[i + 1] : undefined; };
const list = (n: string) => { const i = argv.indexOf(`--${n}`); if (i < 0) return []; const out: string[] = []; for (let j = i + 1; j < argv.length && !argv[j].startsWith('--'); j++) out.push(argv[j]); return out; };

function printEvent(e: PipelineEvent) {
  const t = new Date().toLocaleTimeString();
  switch (e.type) {
    case 'phase': console.log(`\n[${t}] == ${e.phase}${e.step ? ` (${e.step})` : ''} ==`); break;
    case 'log': console.log(`[${t}] ${e.level === 'info' ? '' : e.level.toUpperCase() + ': '}${e.message}`); break;
    case 'check': console.log(`[${t}]   check ${e.name}: ${e.ok ? 'pass' : 'FAIL'} (${(e.ms / 1000).toFixed(1)}s)`); break;
    case 'agent': {
      const ev = e.event;
      if (ev.kind === 'tool') console.log(`[${t}]   ${e.role} > ${ev.name} ${ev.summary}`);
      else if (ev.kind === 'text') console.log(`[${t}]   ${e.role}: ${ev.text.replace(/\s+/g, ' ').slice(0, 200)}`);
      else if (ev.kind === 'tool_error') console.log(`[${t}]   ${e.role} ! ${ev.name}: ${ev.message.replace(/\s+/g, ' ').slice(0, 160)}`);
      else if (ev.kind === 'rate_limit') console.log(`[${t}]   usage limit notice: ${JSON.stringify(ev.info)}`);
      else if (ev.kind === 'done') console.log(`[${t}]   ${e.role} finished: ${ev.result.ok ? 'ok' : 'problem: ' + ev.result.error} (${ev.result.numTurns} turns, ${(ev.result.durationMs / 1000).toFixed(0)}s)`);
      break;
    }
  }
}

async function runPipeline(id: string) {
  const p = new Pipeline(id);
  p.on('event', printEvent);
  process.on('SIGINT', () => { console.log('\nStopping after the current step...'); p.stop(); });
  await p.run();
  const s = p.state;
  console.log(`\nGame "${s.title}" (${s.id}): ${s.phase}${s.error ? ' - ' + s.error : ''}`);
  console.log(`Folder: games/${s.id}   Play it: cd games/${s.id} && npm run dev`);
  if (s.exports?.web) console.log(`Web export: ${s.exports.web}`);
  for (const d of s.exports?.desktop ?? []) console.log(`Desktop export: ${d}`);
}

if (cmd === 'new') {
  const briefFile = argv[1];
  if (!briefFile) throw new Error('usage: forge new <brief.md>');
  const brief = readFileSync(briefFile, 'utf8');
  const title = opt('name') ?? (brief.match(/^##\s*Pitch\s*\n+(.+)/m)?.[1].split(/[.!?]/)[0].slice(0, 40) ?? basename(briefFile, '.md'));
  const preset = opt('preset') ?? 'balanced';
  const refs = list('refs').map((f) => ({ name: basename(f), data: readFileSync(f) }));
  const st = createGame({ name: opt('name') ?? basename(briefFile, '.md'), brief, refs, preset, settings: resolveSettings(preset), desktop: flag('desktop') });
  console.log(`Created games/${st.id} (${title}) with the ${preset} preset`);
  await runPipeline(st.id);
} else if (cmd === 'resume') {
  await runPipeline(argv[1]);
} else if (cmd === 'edit') {
  const p = new Pipeline(argv[1]);
  p.on('event', printEvent);
  const r = await p.edit(argv.slice(2).filter((a) => !a.startsWith('--')).join(' '));
  console.log(r.ok ? 'Edit done.' : `Edit had a problem: ${r.error}`);
} else if (cmd === 'export') {
  const r = await exportGame(argv[1], { desktop: flag('desktop') });
  console.log(r);
} else if (cmd === 'list') {
  for (const g of listGames()) console.log(`${g.id.padEnd(28)} ${g.phase.padEnd(10)} ${g.title}`);
} else {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(2, 9).join('\n'));
}
