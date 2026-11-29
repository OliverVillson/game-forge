/**
 * Game Forge local web app. Run `npm start`, then open http://localhost:4321.
 * Listens on 127.0.0.1 only: it can run commands on your computer, so it must
 * never be reachable from other machines.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as netServer } from 'node:net';
import { extname, join, normalize, resolve } from 'node:path';
import { EFFORTS, FORGE_DIR, GAMES_DIR, MODELS, PLAYBOOKS_DIR, PRESETS, resolveSettings, STAGES } from './config';
import { exportGame, hasRust } from './export';
import { Pipeline, type PipelineEvent } from './pipeline';
import { createGame, gameDir, listGames, loadState, saveState } from './project';

const PORT = Number(process.env.FORGE_PORT ?? 4321);
const WEB = join(FORGE_DIR, 'web');

const pipelines = new Map<string, Pipeline>();
const history = new Map<string, PipelineEvent[]>();
const clients = new Map<string, Set<ServerResponse>>();
const previews = new Map<string, { proc: ChildProcess; port: number }>();

function broadcast(id: string, e: PipelineEvent) {
  // Partial text deltas are not sent; keep the history compact.
  const h = history.get(id) ?? [];
  h.push(e);
  if (h.length > 3000) h.splice(0, h.length - 3000);
  history.set(id, h);
  for (const res of clients.get(id) ?? []) res.write(`data: ${JSON.stringify(e)}\n\n`);
}

function pipelineFor(id: string): Pipeline {
  let p = pipelines.get(id);
  if (!p) {
    p = new Pipeline(id);
    p.on('event', (e: PipelineEvent) => broadcast(id, e));
    pipelines.set(id, p);
  }
  return p;
}

function anyRunning(): string | null {
  for (const [id, p] of pipelines) if (p.isRunning) return id;
  return null;
}

function startBuild(id: string) {
  const busy = anyRunning();
  if (busy) throw new Error(`"${busy}" is still running. Game Forge runs one build at a time to protect your usage limits.`);
  const p = pipelineFor(id);
  p.state = loadState(id);
  void p.run();
}

async function body(req: IncomingMessage, limit = 60 * 1024 * 1024): Promise<any> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw new Error('request too large');
    chunks.push(c as Buffer);
  }
  const s = Buffer.concat(chunks).toString('utf8');
  return s ? JSON.parse(s) : {};
}

function json(res: ServerResponse, code: number, data: unknown) {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(data));
}

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.json': 'application/json', '.md': 'text/plain; charset=utf-8', '.zip': 'application/zip', '.dmg': 'application/x-apple-diskimage', '.svg': 'image/svg+xml' };

/** Resolve a path inside a game folder, refusing anything outside it. */
function safePath(id: string, rel: string): string | null {
  const base = resolve(gameDir(id));
  const p = resolve(base, normalize(rel));
  if (!p.startsWith(base + '/') && p !== base) return null;
  if (p.includes('/node_modules/') || p.includes('/.git/')) return null;
  return p;
}

function freePort(): Promise<number> {
  return new Promise((res, rej) => {
    const s = netServer();
    s.listen(0, '127.0.0.1', () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); });
    s.on('error', rej);
  });
}

async function startPreview(id: string): Promise<number> {
  const existing = previews.get(id);
  if (existing && existing.proc.exitCode === null) return existing.port;
  const port = await freePort();
  const proc = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: gameDir(id), stdio: 'ignore', env: { ...process.env, PORT: String(port) } });
  previews.set(id, { proc, port });
  // Wait until it answers.
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/`); if (r.ok) break; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return port;
}

function gameDetail(id: string) {
  const dir = gameDir(id);
  const read = (rel: string) => (existsSync(join(dir, rel)) ? readFileSync(join(dir, rel), 'utf8') : null);
  const parse = (rel: string) => { const t = read(rel); try { return t ? JSON.parse(t) : null; } catch { return null; } };
  const refs = existsSync(join(dir, 'refs')) ? readdirSync(join(dir, 'refs')) : [];
  const exportsDir = join(dir, 'exports');
  const exportsList = existsSync(exportsDir) ? readdirSync(exportsDir).filter((f) => statSync(join(exportsDir, f)).isFile()) : [];
  const p = pipelines.get(id);
  return {
    state: loadState(id),
    running: !!p?.isRunning,
    brief: read('design/brief.md'),
    gdd: read('design/gdd.md'),
    decisions: read('design/decisions.md'),
    styleGuide: read('art/style-guide.md'),
    milestones: parse('plan/milestones.json'),
    report: parse('qa/report.json'),
    soak: parse('qa/soak.json'),
    assets: parse('art/asset-list.json'),
    palette: parse('art/palette.json'),
    hasContactSheet: existsSync(join(dir, 'art/contact-sheet.png')),
    screens: existsSync(join(dir, 'qa/screens')) ? readdirSync(join(dir, 'qa/screens')).filter((f) => f.endsWith('.png')) : [],
    refs,
    exports: exportsList,
  };
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
    const parts = url.pathname.split('/').filter(Boolean);
    // Only accept requests addressed to localhost (blocks DNS-rebinding tricks from web pages).
    const host = (req.headers.host ?? '').split(':')[0];
    if (!['localhost', '127.0.0.1'].includes(host)) { res.writeHead(403).end('forbidden'); return; }

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'content-type': TYPES['.html'] }).end(readFileSync(join(WEB, 'index.html')));
      return;
    }
    if (req.method === 'GET' && parts[0] === 'static' && parts[1]) {
      const p = join(WEB, parts[1].replace(/[^a-z0-9_.-]/gi, ''));
      if (existsSync(p)) { res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(readFileSync(p)); return; }
    }
    if (parts[0] !== 'api') { res.writeHead(404).end('not found'); return; }

    // Mutating requests must come from this app's own page (blocks cross-site form posts).
    if (req.method !== 'GET') {
      const origin = req.headers.origin;
      if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) { res.writeHead(403).end('forbidden origin'); return; }
      if (!String(req.headers['content-type'] ?? '').includes('application/json')) { res.writeHead(415).end('json only'); return; }
    }

    if (parts[1] === 'meta') {
      json(res, 200, {
        presets: PRESETS, models: MODELS, efforts: EFFORTS, stages: STAGES,
        playbooks: readdirSync(PLAYBOOKS_DIR).map((f) => f.replace(/\.md$/, '')),
        cameras: Object.fromEntries(readdirSync(PLAYBOOKS_DIR).map((f) => [f.replace(/\.md$/, ''), /Default camera: \*\*(.+?)\*\*/.exec(readFileSync(join(PLAYBOOKS_DIR, f), 'utf8'))?.[1] ?? ''])),
        template: readFileSync(join(FORGE_DIR, 'templates', 'brief.md'), 'utf8'),
        rust: await hasRust(), gamesDir: GAMES_DIR, running: anyRunning(),
      });
      return;
    }
    if (parts[1] === 'games' && parts.length === 2) {
      if (req.method === 'GET') { json(res, 200, listGames().map((g) => ({ ...g, running: !!pipelines.get(g.id)?.isRunning }))); return; }
      if (req.method === 'POST') {
        const b = await body(req);
        if (!b.brief || !String(b.brief).includes('Pitch')) { json(res, 400, { error: 'the brief needs a Pitch' }); return; }
        const busy = anyRunning();
        if (busy) { json(res, 409, { error: `"${busy}" is still running. One build at a time.` }); return; }
        const refs = (b.refs ?? []).slice(0, 8).map((r: { name: string; data: string }) => ({ name: String(r.name), data: Buffer.from(String(r.data).replace(/^data:[^,]+,/, ''), 'base64') }));
        const st = createGame({ name: String(b.name || 'Untitled game'), brief: String(b.brief), refs, preset: String(b.preset ?? 'balanced'), settings: resolveSettings(b.preset, b.settings), desktop: !!b.desktop });
        startBuild(st.id);
        json(res, 201, { id: st.id });
        return;
      }
    }
    const id = parts[2];
    if (parts[1] === 'games' && id) {
      if (!/^[a-z0-9-]+$/.test(id) || !existsSync(gameDir(id))) { json(res, 404, { error: 'no such game' }); return; }
      const action = parts[3];
      if (!action && req.method === 'GET') { json(res, 200, gameDetail(id)); return; }
      if (action === 'events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        for (const e of history.get(id) ?? []) res.write(`data: ${JSON.stringify(e)}\n\n`);
        const set = clients.get(id) ?? new Set();
        set.add(res);
        clients.set(id, set);
        const ping = setInterval(() => res.write(': ping\n\n'), 20000);
        req.on('close', () => { clearInterval(ping); set.delete(res); });
        return;
      }
      if (action === 'raw' && req.method === 'GET') {
        const p = safePath(id, url.searchParams.get('path') ?? '');
        if (!p || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404).end(); return; }
        const headers: Record<string, string> = { 'content-type': TYPES[extname(p).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' };
        if (url.searchParams.has('download')) headers['content-disposition'] = `attachment; filename="${p.split('/').pop()}"`;
        res.writeHead(200, headers).end(readFileSync(p));
        return;
      }
      if (req.method !== 'POST') { res.writeHead(405).end(); return; }
      const b = await body(req);
      if (action === 'resume') { startBuild(id); json(res, 200, { ok: true }); return; }
      if (action === 'stop') { pipelines.get(id)?.stop(); json(res, 200, { ok: true }); return; }
      if (action === 'settings') {
        const st = loadState(id);
        st.settings = resolveSettings(b.preset ?? st.preset, b.settings);
        if (b.preset) st.preset = b.preset;
        if (typeof b.desktop === 'boolean') st.desktop = b.desktop;
        saveState(st);
        const p = pipelines.get(id);
        if (p && !p.isRunning) p.state = st;
        json(res, 200, { ok: true });
        return;
      }
      if (action === 'edit') {
        const busy = anyRunning();
        if (busy) { json(res, 409, { error: `"${busy}" is still running.` }); return; }
        const msg = String(b.message ?? '').trim();
        if (!msg) { json(res, 400, { error: 'empty message' }); return; }
        const p = pipelineFor(id);
        p.state = loadState(id);
        broadcast(id, { type: 'log', level: 'info', message: `You asked: ${msg}` });
        void p.edit(msg).catch((e) => broadcast(id, { type: 'log', level: 'error', message: String(e.message ?? e) }));
        json(res, 200, { ok: true });
        return;
      }
      if (action === 'export') {
        broadcast(id, { type: 'log', level: 'info', message: 'Export started' });
        void exportGame(id, { desktop: !!b.desktop, log: (m) => broadcast(id, { type: 'log', level: 'info', message: m }) })
          .then((r) => { const st = loadState(id); st.exports = r; saveState(st); broadcast(id, { type: 'state', state: st }); })
          .catch((e) => broadcast(id, { type: 'log', level: 'error', message: `Export failed: ${e.message}` }));
        json(res, 200, { ok: true });
        return;
      }
      if (action === 'preview') {
        const port = await startPreview(id);
        json(res, 200, { url: `http://localhost:${port}/` });
        return;
      }
    }
    json(res, 404, { error: 'not found' });
  } catch (e) {
    json(res, 500, { error: (e as Error).message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Game Forge is running: http://localhost:${PORT}`);
  console.log(`Games folder: ${GAMES_DIR}`);
});

const shutdown = () => {
  for (const p of pipelines.values()) p.stop();
  for (const v of previews.values()) v.proc.kill();
  setTimeout(() => process.exit(0), 500);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
