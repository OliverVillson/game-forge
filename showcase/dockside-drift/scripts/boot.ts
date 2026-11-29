/**
 * npm run boot
 * Builds nothing: serves dist/ (run `npm run build` first), opens the game in
 * headless Chromium with ?test, waits for the test hook, fails on any console
 * error or page error, advances the sim a little and saves screenshots to qa/screens/.
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve('dist');
if (!existsSync(join(root, 'index.html'))) {
  console.error('boot: dist/index.html missing, run `npm run build` first');
  process.exit(1);
}
const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const server = createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let p = join(root, url);
  if (!p.startsWith(root)) { res.writeHead(403).end(); return; }
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
  res.end(readFileSync(p));
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;

const errors: string[] = [];
const warnings: string[] = [];
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.on('console', (m) => {
    // 404s are reported with their URL by the response handler below.
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(`console.error: ${m.text()}`);
    if (m.type() === 'warning') warnings.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('favicon.ico')) errors.push(`HTTP ${r.status()} for ${r.url().replace(/^http:\/\/127.0.0.1:\d+/, '')}`);
  });
  page.on('requestfailed', (r) => { if (!r.url().endsWith('favicon.ico')) errors.push(`request failed: ${r.url()}`); });
  await page.goto(`http://127.0.0.1:${port}/?test`);
  try {
    await page.waitForFunction(() => (window as any).__game?.ready === true, null, { timeout: 15000 });
  } catch {
    errors.push('test hook never became ready (window.__game.ready). Does the play scene extend SimScene?');
  }
  mkdirSync('qa/screens', { recursive: true });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'qa/screens/boot-0.png' });
  if (errors.length === 0) {
    await page.evaluate(() => (window as any).__game.step(300));
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'qa/screens/boot-1.png' });
    const state = await page.evaluate(() => (window as any).__game.getState());
    if (!state || typeof state !== 'object') errors.push('getState() returned nothing');
  }
  await page.waitForTimeout(500);
} finally {
  await browser.close();
  server.close();
}
const missing = warnings.filter((w) => w.includes('[assets] missing'));
if (missing.length) console.log(`boot: ${missing.length} asset files missing (placeholders used)`);
if (errors.length) {
  console.error('boot: FAIL');
  for (const e of errors) console.error('  ' + e);
  process.exit(1);
}
console.log('boot: PASS (screenshots in qa/screens/)');
