/**
 * Export a finished game:
 *  - web: a zip of the static build, ready to upload to itch.io as an HTML game
 *  - desktop: a Tauri app for the computer you run this on (Tauri wraps the web
 *    build in a small native window; it needs the Rust toolchain installed)
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { runNpm } from './checks';
import { readJsonSafe } from './config';
import { gameDir, loadState } from './project';
import { zipDir } from './zip';
import { blank, blit, fitInside, readImage, scaleNearest, writeImage } from '../../pixel-mcp/src/image';

function sh(cmd: string, args: string[], cwd: string, log: (m: string) => void): Promise<number> {
  return new Promise((res) => {
    const c = spawn(cmd, args, { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    const out = (d: Buffer) => { for (const l of d.toString().split('\n')) if (l.trim()) log(l.trim()); };
    c.stdout.on('data', out);
    c.stderr.on('data', out);
    c.on('close', (code) => res(code ?? 1));
    c.on('error', (e) => { log(String(e)); res(1); });
  });
}

export async function hasRust(): Promise<boolean> {
  return (await sh('cargo', ['--version'], process.cwd(), () => {})) === 0;
}

export async function exportGame(id: string, opts: { desktop?: boolean; log?: (m: string) => void } = {}) {
  const log = opts.log ?? console.log;
  const dir = gameDir(id);
  const st = loadState(id);
  const outDir = join(dir, 'exports');
  mkdirSync(outDir, { recursive: true });

  log('Export: building the web version');
  const b = await runNpm(dir, 'build');
  if (!b.ok) throw new Error(`npm run build failed:\n${b.output.slice(-2000)}`);
  const web = join(outDir, `${id}-web.zip`);
  const n = zipDir(join(dir, 'dist'), web);
  log(`Export: web build zipped (${n} files): ${web}. Upload it to itch.io as an HTML game.`);
  const result: { web?: string; desktop?: string[] } = { web };

  if (opts.desktop) {
    if (!(await hasRust())) {
      log('Export: skipped the desktop app because Rust is not installed (see README: "Desktop export").');
    } else {
      result.desktop = await exportDesktop(id, st.title, log);
    }
  }
  return result;
}

function makeIcon(dir: string): string {
  // Use the biggest character-like sprite as the icon, centred on the palette's darkest colour.
  const manifest = readJsonSafe<{ images?: Record<string, { file: string; w: number; h: number }>; sheets?: Record<string, { file: string; frameWidth: number; frameHeight: number }> }>(join(dir, 'public/assets/manifest.json'), {});
  const pal = readJsonSafe<{ colors?: { hex: string }[] }>(join(dir, 'art/palette.json'), {});
  const bgHex = pal.colors?.[0]?.hex ?? '#2a2238';
  const n = parseInt(bgHex.slice(1), 16);
  const icon = blank(1024, 1024, [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255]);
  const candidates = [
    ...Object.entries(manifest.sheets ?? {}).map(([k, s]) => ({ k, file: s.file, w: s.frameWidth, h: s.frameHeight })),
    ...Object.entries(manifest.images ?? {}).map(([k, s]) => ({ k, file: s.file, w: s.w, h: s.h })),
  ].filter((c) => !c.k.startsWith('tile') && existsSync(join(dir, 'public/assets', c.file)));
  const pick = candidates.find((c) => /player|hero|char|farmer|clerk|chef|keeper/.test(c.k)) ?? candidates.sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (pick) {
    const sheet = readImage(join(dir, 'public/assets', pick.file));
    const frame = blank(pick.w, pick.h);
    blit(frame, fitInside(sheet, sheet.w, sheet.h), 0, 0);
    const k = Math.floor(760 / Math.max(pick.w, pick.h));
    const big = scaleNearest(frame, k);
    blit(icon, big, Math.floor((1024 - big.w) / 2), Math.floor((1024 - big.h) / 2));
  }
  const p = join(dir, 'src-tauri', 'app-icon.png');
  writeImage(p, icon);
  return p;
}

async function exportDesktop(id: string, title: string, log: (m: string) => void): Promise<string[]> {
  const dir = gameDir(id);
  const td = join(dir, 'src-tauri');
  mkdirSync(join(td, 'src'), { recursive: true });
  const crate = id.replace(/[^a-z0-9_]/g, '_').replace(/^([0-9])/, 'g$1');
  writeFileSync(join(td, 'Cargo.toml'), `[package]
name = "${crate}"
version = "0.1.0"
edition = "2021"

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = [] }

[profile.release]
codegen-units = 1
lto = true
opt-level = "s"
panic = "abort"
strip = true
`);
  writeFileSync(join(td, 'build.rs'), 'fn main() {\n    tauri_build::build()\n}\n');
  writeFileSync(join(td, 'src', 'main.rs'), `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running the game");
}
`);
  const targets = process.platform === 'darwin' ? ['app', 'dmg'] : process.platform === 'win32' ? ['nsis'] : ['appimage', 'deb'];
  writeFileSync(join(td, 'tauri.conf.json'), JSON.stringify({
    $schema: 'https://schema.tauri.app/config/2',
    productName: title,
    version: '0.1.0',
    identifier: `com.gameforge.${crate.replace(/_/g, '')}`,
    build: { frontendDist: '../dist' },
    app: { windows: [{ title, width: 1440, height: 810, minWidth: 480, minHeight: 270, resizable: true, center: true }], security: { csp: null } },
    bundle: { active: true, targets, icon: ['icons/32x32.png', 'icons/128x128.png', 'icons/128x128@2x.png', 'icons/icon.icns', 'icons/icon.ico'] },
  }, null, 2));
  writeFileSync(join(td, '.gitignore'), 'target\n');

  const cli = createRequire(import.meta.url).resolve('@tauri-apps/cli/tauri.js');
  const iconSrc = makeIcon(dir);
  log('Export: generating app icons');
  if ((await sh(process.execPath, [cli, 'icon', iconSrc], dir, log)) !== 0) throw new Error('tauri icon failed');
  log('Export: building the desktop app with Tauri (the first build compiles Rust crates and can take 5-10 minutes)');
  if ((await sh(process.execPath, [cli, 'build'], dir, log)) !== 0) throw new Error('tauri build failed (see the log above)');
  const bundleDir = join(td, 'target', 'release', 'bundle');
  const outs: string[] = [];
  const outDir = join(dir, 'exports');
  if (existsSync(bundleDir)) {
    for (const kind of readdirSync(bundleDir)) {
      for (const f of readdirSync(join(bundleDir, kind))) {
        const src = join(bundleDir, kind, f);
        const dst = join(outDir, f);
        cpSync(src, dst, { recursive: statSync(src).isDirectory() });
        outs.push(dst);
      }
    }
  }
  log(`Export: desktop build ready: ${outs.join(', ') || '(no bundle found)'}`);
  return outs;
}
