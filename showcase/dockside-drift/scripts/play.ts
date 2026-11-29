/**
 * npm run play -- qa/sessions/<name>.json
 * Plays a scripted session against the built game (dist/) in headless Chromium,
 * for the playtester. Saves screenshots, state snapshots and errors to qa/play/<name>/.
 *
 * Session file:
 * {
 *   "name": "first-day",
 *   "manual": true,                         // only `step` advances time (default true)
 *   "steps": [
 *     { "do": "screenshot", "name": "start" },
 *     { "do": "send", "command": { "type": "till", "x": 1, "y": 1 } },
 *     { "do": "step", "ticks": 300 },
 *     { "do": "click", "x": 100, "y": 80 },          // game pixels on the 480x270 screen
 *     { "do": "key", "key": "Space" },
 *     { "do": "wait", "ms": 500 },                    // real time, for animations
 *     { "do": "realtime", "on": true },               // let the clock run in real time
 *     { "do": "state", "label": "after-harvest" },    // save getState() + clock
 *     { "do": "expect", "path": "money", "op": ">", "value": 50 }
 *   ]
 * }
 * Output: qa/play/<name>/result.json with every step's outcome, plus PNG screenshots.
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

type Step =
  | { do: 'screenshot'; name: string }
  | { do: 'send'; command: Record<string, unknown> }
  | { do: 'step'; ticks: number }
  | { do: 'click'; x: number; y: number; button?: 'left' | 'right' }
  | { do: 'drag'; from: [number, number]; to: [number, number] }
  | { do: 'key'; key: string }
  | { do: 'wait'; ms: number }
  | { do: 'realtime'; on: boolean }
  | { do: 'state'; label: string }
  | { do: 'expect'; path: string; op: '>' | '<' | '>=' | '<=' | '==' | '!='; value: unknown };

const file = process.argv[2];
if (!file || !existsSync(file)) { console.error('usage: npm run play -- qa/sessions/<name>.json'); process.exit(2); }
const session = JSON.parse(readFileSync(file, 'utf8')) as { name?: string; manual?: boolean; steps: Step[] };
const name = (session.name ?? basename(file, '.json')).replace(/[^a-z0-9_-]/gi, '_');
const outDir = join('qa/play', name);
mkdirSync(outDir, { recursive: true });

const root = resolve('dist');
if (!existsSync(join(root, 'index.html'))) { console.error('play: run `npm run build` first'); process.exit(1); }
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const server = createServer((req, res) => {
  let p = join(root, decodeURIComponent((req.url ?? '/').split('?')[0]));
  if (!p.startsWith(root)) { res.writeHead(403).end(); return; }
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' }).end(readFileSync(p));
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;

const get = (o: any, path: string) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const results: { i: number; step: Step; ok: boolean; info?: unknown }[] = [];
const errors: string[] = [];
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = false;
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  await page.goto(`http://127.0.0.1:${port}/?test`);
  await page.waitForFunction(() => (window as any).__game?.ready === true, null, { timeout: 15000 });
  if (session.manual !== false) await page.evaluate(() => (window as any).__game.setManual(true));
  const canvas = page.locator('canvas');
  const toScreen = async (x: number, y: number) => {
    const box = (await canvas.boundingBox())!;
    return { x: box.x + (x / 480) * box.width, y: box.y + (y / 270) * box.height };
  };
  for (const [i, step] of session.steps.entries()) {
    let ok = true;
    let info: unknown;
    try {
      switch (step.do) {
        case 'screenshot': await page.waitForTimeout(150); await canvas.screenshot({ path: join(outDir, `${String(i).padStart(2, '0')}-${step.name}.png`) }); info = `${outDir}/${String(i).padStart(2, '0')}-${step.name}.png`; break;
        case 'send': info = await page.evaluate((c) => (window as any).__game.send(c), step.command); ok = (info as any)?.ok !== false; break;
        case 'step': info = await page.evaluate((n) => (window as any).__game.step(n), step.ticks); await page.waitForTimeout(100); break;
        case 'click': { const p = await toScreen(step.x, step.y); await page.mouse.click(p.x, p.y, { button: step.button ?? 'left' }); await page.waitForTimeout(100); break; }
        case 'drag': { const a = await toScreen(...step.from); const b = await toScreen(...step.to); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(100); break; }
        case 'key': await page.keyboard.press(step.key); await page.waitForTimeout(100); break;
        case 'wait': await page.waitForTimeout(Math.min(step.ms, 10000)); break;
        case 'realtime': await page.evaluate((on) => (window as any).__game.setManual(!on), step.on); break;
        case 'state': info = await page.evaluate(() => ({ clock: (window as any).__game.clock(), state: (window as any).__game.getState() })); writeFileSync(join(outDir, `${String(i).padStart(2, '0')}-${step.label}.json`), JSON.stringify(info, null, 1)); info = `saved ${step.label}`; break;
        case 'expect': {
          const v = get(await page.evaluate(() => (window as any).__game.getState()), step.path);
          const w = step.value as any;
          ok = step.op === '>' ? v > w : step.op === '<' ? v < w : step.op === '>=' ? v >= w : step.op === '<=' ? v <= w : step.op === '==' ? JSON.stringify(v) === JSON.stringify(w) : JSON.stringify(v) !== JSON.stringify(w);
          info = { actual: v };
          break;
        }
        default: ok = false; info = `unknown step ${(step as any).do}`;
      }
    } catch (e) { ok = false; info = (e as Error).message; }
    if (!ok) failed = true;
    results.push({ i, step, ok, info });
  }
  await canvas.screenshot({ path: join(outDir, 'zz-final.png') });
} finally {
  await browser.close();
  server.close();
}
const summary = { session: name, passed: !failed && errors.length === 0, consoleErrors: errors, steps: results };
writeFileSync(join(outDir, 'result.json'), JSON.stringify(summary, null, 1));
console.log(`play ${name}: ${summary.passed ? 'PASS' : 'ISSUES'} (${results.filter((r) => !r.ok).length} failed steps, ${errors.length} console errors). Output in ${outDir}/`);
for (const r of results.filter((x) => !x.ok)) console.log(`  step ${r.i} ${JSON.stringify(r.step)} -> ${JSON.stringify(r.info)}`);
for (const e of errors) console.log(`  console: ${e}`);
