/** Rustwater Port: deck, wall and window, space backdrop, shopfronts, lots, pads and props. */
import Phaser from 'phaser';
import { C, Painter, makeSheet, makeTex, shade } from '../paint';
import { LOTS, PAD_H, PAD_W, SHOPS, WALL_H, WORLD_H, WORLD_W, padPos } from '../layout';

/** Invented alien glyphs (3x5) for neon signage. */
const GLYPHS = ['111101111', '101111101', '110011110', '011110011', '111010111', '100111001', '010111010', '111100111', '101010101', '001111100'];
function glyph(p: Painter, x: number, y: number, g: number, col: string) {
  const s = GLYPHS[g % GLYPHS.length];
  for (let i = 0; i < 9; i++) if (s[i] === '1') {
    const gx = i % 3, gy = Math.floor(i / 3);
    p.rect(x + gx, y + gy * 2, 1, 2, col);
  }
}
export function neonText(p: Painter, x: number, y: number, seed: number, n: number, col: string) {
  for (let i = 0; i < n; i++) glyph(p, x + i * 5, y, seed * 7 + i * 3, col);
}

function plateTile(p: Painter, x: number, y: number, v: number) {
  const base = v === 0 ? C.g1 : v === 1 ? shade(C.g1, -0.06) : shade(C.g1, 0.05);
  p.rect(x, y, 16, 16, base);
  p.rect(x, y, 16, 1, shade(base, 0.12));
  p.rect(x, y, 1, 16, shade(base, 0.06));
  p.rect(x, y + 15, 16, 1, C.g0);
  p.rect(x + 15, y, 1, 16, C.g0);
  // rivets
  for (const [rx, ry] of [[2, 2], [13, 2], [2, 13], [13, 13]]) { p.px(x + rx, y + ry, C.g2); p.px(x + rx + 1, y + ry + 1, C.g0); }
  // wear and stains (dithered)
  if (v === 1) p.speckle(x + 3, y + 4, 9, 8, shade(base, -0.12), 0.25, x * 7 + y);
  if (v === 2) { p.rect(x + 5, y + 6, 6, 1, shade(base, -0.1)); p.rect(x + 6, y + 9, 4, 1, shade(base, 0.08)); }
  if (v === 3) { p.dither(x + 2, y + 2, 12, 12, base, shade(base, -0.08)); p.ellipse(x + 8, y + 9, 3, 2, shade(C.rustD, -0.5)); }
}

function grateTile(p: Painter, x: number, y: number) {
  p.rect(x, y, 16, 16, C.g0);
  for (let i = 1; i < 16; i += 3) p.rect(x + i, y + 1, 1, 14, C.g1);
  p.rect(x, y, 16, 1, C.g2);
  p.rect(x, y + 15, 16, 1, C.ink);
}

export function makeFloor(scene: Phaser.Scene) {
  makeTex(scene, 'floor', WORLD_W, WORLD_H, (p) => {
    let seed = 7;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    for (let y = WALL_H; y < WORLD_H; y += 16) for (let x = 0; x < WORLD_W; x += 16) {
      const r = rnd();
      plateTile(p, x, y, r < 0.55 ? 0 : r < 0.75 ? 1 : r < 0.93 ? 2 : 3);
    }
    // walkway grates along the front of the shops
    for (let x = 0; x < WORLD_W; x += 16) grateTile(p, x, WALL_H + 32);
    // contact shadow below the wall
    p.dither(0, WALL_H, WORLD_W, 3, 'rgba(10,10,20,0.6)', 'rgba(10,10,20,0.35)');
    p.rect(0, WALL_H, WORLD_W, 1, C.ink);
    // painted lanes: hazard dashes from walkway to pads
    for (let y = WALL_H + 52; y < WORLD_H - 8; y += 10) { p.rect(212, y, 2, 6, C.hazardD); p.rect(744, y, 2, 6, C.hazardD); }
    for (let x = 220; x < 740; x += 10) { p.rect(x, 254, 6, 1, shade(C.hazardD, -0.2)); }
    // bottom cargo lane: darker
    p.dither(212, 440, WORLD_W - 212, 40, shade(C.g1, -0.12), C.g1);
    for (let x = 216; x < WORLD_W; x += 24) { p.rect(x, 446, 12, 2, C.hazardD); p.rect(x + 2, 446, 8, 1, C.hazard); }
    // lot outlines (painted)
    for (const l of Object.values(LOTS)) {
      for (let i = 0; i < l.w; i += 4) { p.rect(l.x + i, l.y + l.h - 2, 2, 1, C.hazardD); p.rect(l.x + i, l.y + 8, 2, 1, C.hazardD); }
    }
    // plaza tiles (bottom-left)
    for (let y = 336; y < 476; y += 8) for (let x = 8; x < 204; x += 8) {
      const v = ((x >> 3) + (y >> 3)) % 2;
      p.rect(x, y, 8, 8, v ? shade(C.g2, -0.25) : shade(C.g2, -0.32));
      p.px(x, y, shade(C.g2, -0.15));
    }
  });
}

export function makeWall(scene: Phaser.Scene) {
  makeTex(scene, 'wall', WORLD_W, WALL_H, (p) => {
    // ceiling band
    p.rect(0, 0, WORLD_W, 10, C.g0);
    p.rect(0, 8, WORLD_W, 2, C.ink);
    for (let x = 0; x < WORLD_W; x += 48) { p.rect(x + 4, 2, 20, 3, C.g1); p.rect(x + 4, 2, 20, 1, C.g2); }
    // lower wall panels
    for (let x = 0; x < WORLD_W; x += 32) {
      p.rect(x, 62, 32, WALL_H - 62, C.g1);
      p.dither(x + 2, 66, 28, 12, C.g1, shade(C.g1, 0.06));
      p.rect(x, 62, 32, 1, C.g2);
      p.rect(x + 31, 62, 1, WALL_H - 62, C.g0);
      for (const ry of [66, 98]) { p.px(x + 3, ry, C.g2); p.px(x + 28, ry, C.g2); }
    }
    p.rect(0, 80, WORLD_W, 2, C.g0); p.rect(0, 82, WORLD_W, 1, C.g2);
    // pipes
    p.rect(0, 86, WORLD_W, 4, shade(C.rust, -0.4)); p.rect(0, 86, WORLD_W, 1, C.rustD);
    for (let x = 30; x < WORLD_W; x += 90) p.rect(x, 85, 4, 6, C.g2);
    // window frame
    p.rect(14, 10, WORLD_W - 28, 52, C.g2);
    p.clear(22, 12, WORLD_W - 44, 46);
    p.rect(14, 58, WORLD_W - 28, 4, C.g3); p.rect(14, 61, WORLD_W - 28, 1, C.g1);
    p.rect(14, 10, WORLD_W - 28, 2, C.g1);
    for (let x = 22 + 96; x < WORLD_W - 30; x += 96) {
      p.rect(x - 2, 12, 5, 46, C.g2); p.rect(x - 2, 12, 1, 46, C.g3); p.rect(x + 2, 12, 1, 46, C.g0);
      p.px(x, 20, C.g4); p.px(x, 50, C.g4);
    }
    // glass glints (shiny: a few bright pixels only)
    for (let x = 40; x < WORLD_W - 40; x += 96) { p.px(x, 16, 'rgba(255,246,224,0.6)'); p.px(x + 1, 15, 'rgba(255,246,224,0.6)'); p.px(x + 2, 14, 'rgba(255,246,224,0.4)'); }
    // hanging cables (sag curves) over the window
    for (const [x0, x1, sag] of [[60, 180, 10], [300, 420, 14], [520, 610, 9], [640, 760, 12]] as const) {
      for (let x = x0; x <= x1; x++) {
        const t = (x - x0) / (x1 - x0);
        const y = 9 + Math.round(sag * 4 * t * (1 - t));
        p.px(x, y, C.ink); if ((x - x0) % 3 === 0) p.px(x, y + 1, C.g0);
      }
    }
  });
}

export function makeSpace(scene: Phaser.Scene) {
  makeTex(scene, 'stars', 256, 64, (p) => {
    p.vgrad(0, 0, 256, 64, [C.nav0, C.nav1, C.nav0]);
    let s = 3;
    const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let i = 0; i < 18; i++) { const x = Math.floor(r() * 256), y = Math.floor(r() * 64); p.speckle(x, y, 10, 4, C.nav2, 0.3, i); }
    for (let i = 0; i < 90; i++) {
      const x = Math.floor(r() * 256), y = Math.floor(r() * 64);
      const b = r();
      p.px(x, y, b > 0.9 ? C.glint : b > 0.6 ? C.g3 : C.g2);
      if (b > 0.97) { p.px(x - 1, y, C.g2); p.px(x + 1, y, C.g2); p.px(x, y - 1, C.g2); p.px(x, y + 1, C.g2); }
    }
  });
  makeTex(scene, 'stars_far', 128, 64, (p) => {
    let s = 11;
    const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for (let i = 0; i < 40; i++) p.px(Math.floor(r() * 128), Math.floor(r() * 64), r() > 0.5 ? C.g2 : C.nav2);
  });
  makeTex(scene, 'giant', 104, 104, (p) => {
    const cx = 52, cy = 52, R = 44;
    const bands = [C.amber, C.amberD, C.rust, shade(C.amber, 0.1), C.rustD, C.amberD, C.amber, C.rust];
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const d = Math.sqrt(x * x + y * y) / R;
      if (d > 1) continue;
      const bi = Math.floor(((y + R) / (2 * R)) * bands.length + Math.sin(x / 9) * 0.5);
      const band = bands[((bi % bands.length) + bands.length) % bands.length];
      const lit = (-x - y) / (R * 1.4) + 0.2;
      let col = band;
      if (lit < -0.25) col = shade(band, -0.45);
      else if (lit < 0.05) col = shade(band, -0.2);
      if (d > 0.9 && (x + y) % 2 === 0) col = shade(col, -0.3);
      p.px(cx + x, cy + y, col);
    }
    // the great storm
    p.ellipse(cx - 12, cy + 12, 6, 3, C.red); p.ellipse(cx - 12, cy + 12, 3, 1, shade(C.red, 0.2));
    // thin ring
    for (let x = -52; x <= 52; x++) {
      const y = Math.round(x * 0.18);
      if (Math.abs(x) < 40 && y > -4) continue;
      p.px(cx + x, cy + y + 4, 'rgba(244,228,193,0.55)');
    }
  });
}

// ----------------------------------------------------------------- shopfronts
function awning(p: Painter, x: number, y: number, w: number, a: string, b: string) {
  for (let i = 0; i < w; i++) {
    const col = Math.floor(i / 6) % 2 ? a : b;
    p.rect(x + i, y, 1, 6, col);
    p.px(x + i, y + 6 + ((i % 6) < 3 ? 0 : 1), shade(col, -0.3));
  }
  p.rect(x, y, w, 1, shade(a, 0.2));
}
function door(p: Painter, x: number, y: number, w: number, h: number, lit: string) {
  p.rect(x, y, w, h, C.ink);
  p.rect(x + 1, y + 1, w - 2, h - 1, shade(lit, -0.55));
  p.rect(x + 1, y + 1, w - 2, 2, shade(lit, -0.3));
  p.dither(x + 1, y + 3, w - 2, h - 4, shade(lit, -0.55), shade(lit, -0.45));
}
function lampWindow(p: Painter, x: number, y: number, w: number, h: number) {
  p.rect(x - 1, y - 1, w + 2, h + 2, C.g0);
  p.rect(x, y, w, h, C.amber);
  p.rect(x, y, w, 1, shade(C.amber, 0.35));
  p.rect(x, y + h - 2, w, 2, C.amberD);
  p.px(x + 1, y + 1, C.glint);
  p.rect(x + Math.floor(w / 2), y, 1, h, C.g0);
}
function sign(p: Painter, x: number, y: number, w: number, col: string, seed: number) {
  p.rect(x, y, w, 9, C.ink);
  p.rect(x + 1, y + 1, w - 2, 7, C.nav0);
  neonText(p, x + 3, y + 2, seed, Math.floor((w - 4) / 5), col);
}
function building(p: Painter, w: number, h: number, wallCol: string, roofCol: string) {
  // roof top face
  p.rect(0, 0, w, 10, roofCol);
  p.rect(0, 0, w, 1, shade(roofCol, 0.2));
  p.dither(1, 2, w - 2, 7, roofCol, shade(roofCol, -0.08));
  p.rect(0, 9, w, 1, shade(roofCol, -0.4));
  // front wall
  p.rect(0, 10, w, h - 10, wallCol);
  p.rect(0, 10, 1, h - 10, shade(wallCol, 0.1));
  p.rect(w - 2, 10, 2, h - 10, shade(wallCol, -0.25));
  p.speckle(2, 12, w - 4, h - 14, shade(wallCol, -0.08), 0.06, w * h);
  for (let x = 4; x < w - 3; x += 8) { p.px(x, 12, shade(wallCol, 0.15)); p.px(x, h - 3, shade(wallCol, -0.2)); }
  p.rect(0, h - 2, w, 2, shade(wallCol, -0.45));
}

export function makeShops(scene: Phaser.Scene) {
  const S = SHOPS;
  makeTex(scene, 'shop_office', S.office.w, S.office.h, (p) => {
    const { w, h } = S.office;
    building(p, w, h, C.g2, C.g1);
    sign(p, 8, 14, w - 16, C.amber, 1);
    lampWindow(p, 6, 30, 22, 14);
    lampWindow(p, w - 28, 30, 22, 14);
    door(p, w / 2 - 8, h - 26, 16, 24, C.amber);
    p.rect(w / 2 - 10, h - 28, 20, 2, C.hazard);
    // little antenna
    p.rect(w - 12, 0, 1, 6, C.g3); p.px(w - 12, 0, C.red);
    p.outline(0, 0, w, h);
  });
  makeTex(scene, 'shop_board', S.board.w, S.board.h, (p) => {
    const { w, h } = S.board;
    // posts
    p.rect(4, 10, 3, h - 10, C.g1); p.rect(w - 7, 10, 3, h - 10, C.g0);
    // board
    p.rect(1, 2, w - 2, 34, C.brown);
    p.rect(1, 2, w - 2, 1, shade(C.brown, 0.25));
    p.dither(3, 4, w - 6, 30, shade(C.brown, -0.1), C.brown);
    p.rect(1, 35, w - 2, 2, shade(C.brown, -0.5));
    // pinned notes (container colours)
    const notes = [[4, 5, C.cream], [14, 7, C.hazard], [26, 4, C.cream], [6, 18, C.teal], [18, 20, C.cream], [30, 17, C.rust]] as const;
    for (const [x, y, c] of notes) {
      p.rect(x, y, 9, 10, c); p.rect(x, y + 9, 9, 1, shade(c, -0.35));
      p.rect(x + 2, y + 3, 5, 1, shade(c, -0.4)); p.rect(x + 2, y + 5, 4, 1, shade(c, -0.4));
      p.px(x + 4, y, C.red);
    }
    // roof
    p.rect(0, 0, w, 3, C.g2); p.rect(0, 0, w, 1, C.g3);
    p.outline(0, 0, w, h);
  });
  makeTex(scene, 'shop_cantina', S.cantina.w, S.cantina.h, (p) => {
    const { w, h } = S.cantina;
    building(p, w, h, C.rustD, shade(C.rustD, -0.3));
    sign(p, 14, 14, w - 28, C.magenta, 4);
    // round porthole windows
    for (const x of [16, w - 16]) { p.ball(x, 40, 8, 8, [C.g0, C.g2, C.g3]); p.ball(x, 40, 6, 6, [C.amberD, C.amber, shade(C.amber, 0.3)]); p.px(x - 2, 37, C.glint); }
    // round door
    p.rect(w / 2 - 9, h - 30, 18, 28, C.g0);
    p.ball(w / 2, h - 30, 9, 4, [C.g0, C.g0, C.g0]);
    door(p, w / 2 - 7, h - 30, 14, 28, C.amber);
    // barrels outside
    for (const x of [6, 82]) { p.ball(x + 4, h - 8, 4, 6, [C.brown, shade(C.brown, 0.15), shade(C.brown, 0.25)]); p.rect(x, h - 10, 9, 1, C.g2); }
    p.outline(0, 0, w, h);
  });
  makeTex(scene, 'shop_market', S.market.w, S.market.h, (p) => {
    const { w, h } = S.market;
    building(p, w, h, C.g1, C.g0);
    awning(p, 0, 20, w, C.teal, C.cream);
    sign(p, 18, 10, w - 36, C.cyan, 7);
    // counter with goods
    p.rect(4, h - 24, w - 8, 22, shade(C.brown, -0.2));
    p.rect(4, h - 24, w - 8, 3, C.brown); p.rect(4, h - 24, w - 8, 1, shade(C.brown, 0.3));
    for (let i = 0; i < 6; i++) {
      const x = 7 + i * 13;
      const col = [C.rust, C.moss, C.cream, C.blue, C.lav, C.magenta][i];
      p.ball(x + 4, h - 27, 4, 3, [shade(col, -0.35), col, shade(col, 0.2)]);
      p.speckle(x + 1, h - 29, 7, 3, shade(col, -0.2), 0.3, i);
    }
    // crates
    p.box(w - 22, h - 14, 14, 12, 5, C.brown);
    p.outline(0, 0, w, h);
  });
  makeTex(scene, 'shop_shipyard', S.shipyard.w, S.shipyard.h, (p) => {
    const { w, h } = S.shipyard;
    building(p, w, h, C.blueD, C.g1);
    sign(p, 10, 12, w - 20, C.hazard, 2);
    // big hangar door with hazard stripes
    p.rect(10, 26, w - 20, h - 28, C.g1);
    for (let y = 28; y < h - 2; y += 4) { p.rect(11, y, w - 22, 3, C.g2); p.rect(11, y, w - 22, 1, C.g3); }
    for (let x = 10; x < w - 10; x += 1) if (Math.floor((x - 10) / 5) % 2 === 0) p.rect(x, h - 6, 1, 4, C.hazard); else p.rect(x, h - 6, 1, 4, C.ink);
    // blueprint poster
    p.rect(w - 30, 30, 16, 12, C.blue); p.frame(w - 30, 30, 16, 12, C.cream); p.rect(w - 26, 34, 8, 4, C.cream);
    p.outline(0, 0, w, h);
  });
  makeTex(scene, 'shop_upgrade', S.upgrade.w, S.upgrade.h, (p) => {
    const { w, h } = S.upgrade;
    building(p, w, h, shade(C.tealD, -0.2), C.g0);
    sign(p, 10, 12, w - 20, C.cyan, 5);
    // open bay with tool wall
    p.rect(8, 26, w - 16, h - 28, C.g0);
    p.dither(9, 27, w - 18, h - 30, C.g0, shade(C.g0, -0.2));
    for (let i = 0; i < 6; i++) { p.rect(14 + i * 12, 30, 2, 8, C.g3); p.rect(13 + i * 12, 30, 4, 2, C.g4); }
    // workbench
    p.box(12, h - 22, 36, 18, 7, C.brown);
    p.rect(16, h - 24, 8, 3, C.cyan); p.px(17, h - 23, C.glint);
    // robot arm
    p.rect(w - 30, h - 40, 4, 36, C.hazard); p.rect(w - 30, h - 40, 16, 4, C.hazard); p.rect(w - 16, h - 40, 4, 10, C.hazardD);
    p.ball(w - 28, h - 4, 4, 2, [C.g0, C.g2, C.g3]);
    p.outline(0, 0, w, h);
  });
  makeTex(scene, 'shop_lab', S.lab.w, S.lab.h, (p) => {
    const { w, h } = S.lab;
    building(p, w, h, C.purple, C.g1);
    // glass dome on top (shiny)
    p.ball(w / 2, 10, 22, 10, [C.blueD, C.blue, C.cyan]);
    p.px(w / 2 - 10, 4, C.glint); p.px(w / 2 - 9, 3, C.glint);
    sign(p, 16, 20, w - 32, C.cyan, 9);
    // cyan windows
    for (const x of [8, w - 30]) { p.rect(x, 34, 22, 14, C.tealD); p.rect(x, 34, 22, 2, C.cyan); p.dither(x + 1, 36, 20, 12, C.tealD, C.teal); }
    door(p, w / 2 - 8, h - 28, 16, 26, C.cyan);
    // dish
    p.rect(w - 10, 0, 2, 12, C.g3); p.ball(w - 9, 1, 4, 2, [C.g2, C.g3, C.g4]);
    p.outline(0, 0, w, h);
  });
  makeTex(scene, 'shop_lab_lot', S.lab.w, S.lab.h, (p) => {
    const { w, h } = S.lab;
    // bare frame with scaffolding and hazard tape
    p.rect(4, 20, w - 8, h - 22, 'rgba(20,18,28,0.55)');
    for (let x = 6; x < w - 4; x += 14) { p.rect(x, 18, 3, h - 18, C.g2); p.rect(x, 18, 1, h - 18, C.g3); }
    for (let y = 26; y < h; y += 14) { p.rect(4, y, w - 8, 2, C.g2); p.rect(4, y, w - 8, 1, C.g3); }
    for (let x = 0; x < w; x++) if (Math.floor(x / 4) % 2) p.rect(x, h - 14, 1, 3, C.hazard); else p.rect(x, h - 14, 1, 3, C.ink);
    p.rect(w / 2 - 16, h - 40, 32, 14, C.cream); p.frame(w / 2 - 16, h - 40, 32, 14, C.ink); neonText(p, w / 2 - 12, h - 37, 3, 5, C.rust);
    p.outline(0, 0, w, h);
  });
}

// ----------------------------------------------------------------- lots (port upgrades)
export function makeLots(scene: Phaser.Scene) {
  const W = 64, H = 52;
  makeTex(scene, 'lot_empty', W, H, (p) => {
    for (const x of [2, W - 6]) { p.rect(x, 14, 4, 30, C.g2); p.rect(x, 14, 4, 2, C.hazard); }
    for (let x = 2; x < W - 2; x++) if (Math.floor(x / 4) % 2) p.rect(x, 22, 1, 2, C.hazard); else p.rect(x, 22, 1, 2, C.ink);
    p.rect(20, 28, 24, 12, C.cream); p.frame(20, 28, 24, 12, C.ink); neonText(p, 23, 30, 6, 4, C.g2);
    p.outline(0, 0, W, H);
  });
  makeTex(scene, 'lot_repairbay', W, H, (p) => {
    // gantry with two arms
    p.rect(4, 6, 4, 44, C.hazard); p.rect(W - 8, 6, 4, 44, C.hazardD); p.rect(4, 6, W - 8, 4, C.hazard); p.rect(4, 9, W - 8, 1, C.hazardD);
    p.rect(20, 10, 2, 14, C.g3); p.rect(42, 10, 2, 18, C.g3);
    p.ball(21, 26, 3, 2, [C.g1, C.g3, C.g4]); p.ball(43, 30, 3, 2, [C.g1, C.g3, C.g4]);
    p.px(43, 33, C.cyan); p.px(21, 29, C.amber);
    p.box(14, 38, 36, 12, 5, C.g2, { rivets: true });
    p.outline(0, 0, W, H);
  });
  makeTex(scene, 'lot_fueldepot', W, H, (p) => {
    for (const [x, c] of [[4, C.red], [24, C.red], [44, C.rust]] as const) {
      p.ball(x + 8, 18, 8, 5, [shade(c, -0.4), c, shade(c, 0.2)]);
      p.rect(x, 18, 17, 26, c); p.rect(x, 18, 2, 26, shade(c, 0.15)); p.rect(x + 13, 18, 4, 26, shade(c, -0.35));
      p.rect(x, 44, 17, 3, shade(c, -0.5));
      p.rect(x + 3, 26, 11, 3, C.hazard); p.rect(x + 3, 28, 11, 1, C.hazardD);
    }
    p.rect(0, 40, W, 2, C.g2);
    p.outline(0, 0, W, H);
  });
  makeTex(scene, 'lot_warehouse', W, H, (p) => {
    building(p, W, H, C.g2, C.g1);
    p.rect(8, 20, W - 16, H - 22, C.g1);
    for (let y = 22; y < H - 2; y += 3) p.rect(9, y, W - 18, 2, C.g3);
    p.container(2, H - 14, 12, 12, C.teal); p.container(W - 14, H - 12, 12, 10, C.rust);
    p.outline(0, 0, W, H);
  });
  makeTex(scene, 'lot_lounge', W, H, (p) => {
    // rug, couch, lamp, plant
    p.rect(4, 26, 56, 22, C.purple); p.dither(6, 28, 52, 18, C.purple, shade(C.purple, 0.1)); p.frame(4, 26, 56, 22, C.lav);
    p.box(10, 14, 34, 18, 8, C.rust);
    p.rect(10, 20, 4, 12, C.rustD); p.rect(40, 20, 4, 12, C.rustD);
    p.rect(50, 4, 2, 30, C.g3); p.ball(51, 4, 5, 3, [C.amberD, C.amber, C.cream]);
    p.ball(8, 38, 5, 5, [C.mossD, C.moss, shade(C.moss, 0.2)]); p.rect(5, 42, 7, 6, C.brown);
    p.outline(0, 0, W, H);
  });
  makeTex(scene, 'lot_bribedesk', W, 44, (p) => {
    building(p, W, 44, C.g1, C.g0);
    p.rect(6, 14, W - 12, 9, C.ink); neonText(p, 10, 16, 8, 9, C.magenta);
    p.box(8, 28, 30, 14, 6, C.brown);
    // curtain
    p.rect(42, 24, 16, 18, C.red); for (let x = 43; x < 58; x += 3) p.rect(x, 24, 1, 18, C.redD);
    p.ball(20, 26, 2, 2, [C.hazardD, C.hazard, C.glint]);
    p.outline(0, 0, W, 44);
  });
  makeSheet(scene, 'neonsign', 72, 26, 2, (p, f) => {
    p.rect(0, 0, 72, 26, C.ink);
    p.rect(1, 1, 70, 24, C.nav0);
    p.frame(2, 2, 68, 22, f ? C.magenta : shade(C.magenta, -0.6));
    neonText(p, 8, 6, 12, 6, f ? C.cyan : shade(C.cyan, -0.6));
    neonText(p, 14, 14, 2, 9, f ? C.amber : shade(C.amber, -0.6));
    p.rect(30, 26 - 1, 2, 1, C.g2);
  });
}

// ----------------------------------------------------------------- landing pads
export function makePads(scene: Phaser.Scene) {
  const W = PAD_W, H = PAD_H;
  const drawPad = (p: Painter, owned: boolean) => {
    const base = owned ? C.g2 : shade(C.g1, -0.1);
    p.rect(2, 2, W - 4, H - 4, base);
    p.dither(4, 4, W - 8, H - 8, base, shade(base, -0.07));
    p.rect(2, 2, W - 4, 1, shade(base, 0.2));
    p.rect(2, H - 3, W - 4, 1, C.ink);
    // hazard chevron border
    for (let i = 0; i < W - 4; i++) {
      const on = Math.floor(i / 4) % 2 === 0;
      const c = owned ? (on ? C.hazard : C.ink) : (on ? C.hazardD : C.g0);
      p.px(2 + i, 4, c); p.px(2 + i, 5, c); p.px(2 + i, H - 6, c); p.px(2 + i, H - 5, c);
    }
    // landing circle
    const cx = W / 2, cy = H / 2;
    for (let a = 0; a < 360; a += 2) {
      const x = Math.round(cx + Math.cos((a * Math.PI) / 180) * 26), y = Math.round(cy + Math.sin((a * Math.PI) / 180) * 18);
      p.px(x, y, owned ? C.cream : C.g2);
    }
    p.rect(cx - 8, cy, 16, 1, owned ? C.cream : C.g2); p.rect(cx, cy - 6, 1, 12, owned ? C.cream : C.g2);
    p.frame(0, 0, W, H, C.ink);
    p.frame(1, 1, W - 2, H - 2, C.g0);
  };
  makeTex(scene, 'pad', W, H, (p) => drawPad(p, true));
  makeTex(scene, 'pad_lease', W, H, (p) => {
    drawPad(p, false);
    // fence
    for (let x = 6; x < W - 6; x += 10) p.rect(x, 10, 2, H - 20, C.g2);
    p.rect(6, 14, W - 12, 1, C.g3); p.rect(6, H - 16, W - 12, 1, C.g3);
    p.rect(W / 2 - 20, H / 2 - 7, 40, 14, C.cream); p.frame(W / 2 - 20, H / 2 - 7, 40, 14, C.ink); neonText(p, W / 2 - 16, H / 2 - 4, 4, 7, C.red);
  });
  makeTex(scene, 'pad_tape', W, H, (p) => {
    for (let i = 0; i < W; i++) {
      const y = Math.round((i / W) * H);
      const c = Math.floor(i / 4) % 2 ? C.red : C.cream;
      p.rect(i, y, 1, 3, c); p.rect(i, H - y - 3, 1, 3, c);
    }
  });
  makeSheet(scene, 'edgelight', 3, 3, 2, (p, f) => { p.rect(0, 0, 3, 3, C.ink); p.px(1, 1, f ? C.amber : C.amberD); if (f) { p.px(0, 1, C.amberD); p.px(2, 1, C.amberD); } });
}

// ----------------------------------------------------------------- props
export function makeProps(scene: Phaser.Scene) {
  makeTex(scene, 'stack_a', 36, 30, (p) => {
    p.container(1, 12, 34, 17, C.rust);
    p.container(4, 1, 26, 14, C.teal);
    p.outline(0, 0, 36, 30);
  });
  makeTex(scene, 'stack_b', 36, 30, (p) => {
    p.container(1, 12, 16, 17, C.blue);
    p.container(19, 12, 16, 17, C.red);
    p.container(8, 2, 20, 13, C.hazard);
    p.outline(0, 0, 36, 30);
  });
  makeTex(scene, 'stack_c', 20, 18, (p) => { p.container(1, 1, 18, 16, C.teal); p.outline(0, 0, 20, 18); });
  makeTex(scene, 'crate', 12, 12, (p) => { p.box(1, 1, 10, 10, 4, C.brown); p.line(2, 2, 9, 6, shade(C.brown, -0.3)); });
  makeTex(scene, 'barrel', 10, 13, (p) => { p.ball(5, 6, 4, 6, [C.redD, C.red, shade(C.red, 0.2)]); p.rect(1, 4, 9, 1, C.g3); p.rect(1, 9, 9, 1, C.g3); p.outline(0, 0, 10, 13); });
  makeTex(scene, 'lamp', 10, 34, (p) => {
    p.rect(4, 6, 2, 26, C.g1); p.rect(4, 6, 1, 26, C.g2);
    p.rect(1, 31, 8, 3, C.g0);
    p.rect(1, 2, 8, 5, C.g0); p.rect(2, 4, 6, 3, C.amber); p.px(3, 4, C.glint);
    p.outline(0, 0, 10, 34);
  });
  makeTex(scene, 'vent', 18, 9, (p) => {
    p.box(1, 1, 16, 7, 3, C.g1);
    for (let x = 3; x < 16; x += 3) p.rect(x, 2, 1, 3, C.ink);
  });
  makeTex(scene, 'crane', 44, 112, (p) => {
    // tall gantry crane: two legs, top beam, hook
    p.rect(2, 18, 5, 92, C.hazard); p.rect(2, 18, 1, 92, shade(C.hazard, 0.2)); p.rect(6, 18, 1, 92, C.hazardD);
    p.rect(37, 18, 5, 92, C.hazardD); p.rect(41, 18, 1, 92, shade(C.hazardD, -0.3));
    for (let y = 22; y < 106; y += 10) { p.line(7, y, 36, y + 8, C.hazardD); }
    p.rect(0, 10, 44, 8, C.hazard); p.rect(0, 10, 44, 1, shade(C.hazard, 0.3)); p.rect(0, 17, 44, 1, C.hazardD);
    for (let x = 2; x < 44; x += 6) p.px(x, 13, C.hazardD);
    p.rect(14, 4, 14, 7, C.g2); p.rect(16, 5, 6, 3, C.cyan); p.px(17, 5, C.glint);
    p.rect(0, 108, 9, 4, C.g0); p.rect(35, 108, 9, 4, C.g0);
    p.outline(0, 0, 44, 112);
  });
  makeTex(scene, 'hook', 10, 40, (p) => {
    p.rect(4, 0, 1, 30, C.g0); p.rect(5, 0, 1, 30, C.g2);
    p.rect(2, 30, 6, 4, C.g2); p.rect(2, 34, 2, 4, C.g3); p.rect(6, 34, 2, 2, C.g3);
    p.outline(0, 0, 10, 40);
  });
  makeTex(scene, 'bench', 28, 12, (p) => { p.box(1, 2, 26, 9, 4, C.brown); p.rect(3, 9, 2, 3, C.g0); p.rect(23, 9, 2, 3, C.g0); });
  makeTex(scene, 'kiosk', 28, 34, (p) => {
    // customs booth (Pib's old post)
    building(p, 28, 34, C.blue, C.blueD);
    p.rect(4, 14, 20, 8, C.cyan); p.dither(5, 15, 18, 6, C.tealD, C.cyan); p.px(6, 15, C.glint);
    p.rect(2, 26, 24, 6, C.g1);
    p.outline(0, 0, 28, 34);
  });
  makeTex(scene, 'tarp', 40, 22, (p) => {
    p.ball(20, 14, 18, 7, [shade(C.blue, -0.4), shade(C.blue, -0.2), C.blue]);
    for (let x = 4; x < 38; x += 6) p.line(x, 8, x + 2, 20, shade(C.blue, -0.45));
    p.rect(2, 18, 36, 1, C.hazard);
    p.outline(0, 0, 40, 22);
  });
  // charter restorations
  makeTex(scene, 'planters', 52, 24, (p) => {
    for (const x of [0, 18, 36]) {
      p.box(x + 1, 12, 14, 11, 5, C.brown);
      p.ball(x + 8, 9, 6, 5, [C.mossD, C.moss, shade(C.moss, 0.2)]);
      p.px(x + 5, 6, C.magenta); p.px(x + 10, 8, C.hazard); p.px(x + 8, 4, C.cream);
    }
    p.outline(0, 0, 52, 24);
  });
  makeSheet(scene, 'arch', 112, 40, 2, (p, f) => {
    p.rect(2, 8, 6, 32, C.g1); p.rect(104, 8, 6, 32, C.g1);
    p.rect(0, 2, 112, 10, C.ink); p.rect(1, 3, 110, 8, C.nav0);
    neonText(p, 10, 4, 5, 18, f ? C.magenta : shade(C.magenta, -0.2));
    p.frame(0, 2, 112, 10, f ? C.cyan : shade(C.cyan, -0.3));
  });
  makeTex(scene, 'clinic', 40, 40, (p) => {
    building(p, 40, 40, C.cream, C.g3);
    p.rect(16, 14, 8, 8, C.red); p.rect(19, 12, 2, 12, C.cream); p.rect(14, 17, 12, 2, C.cream); p.rect(19, 15, 2, 8, C.red); p.rect(16, 18, 8, 0, C.red);
    door(p, 14, 26, 12, 12, C.cyan);
    p.outline(0, 0, 40, 40);
  });
  makeTex(scene, 'dome', 24, 22, (p) => {
    p.ball(12, 12, 10, 9, [C.blueD, C.blue, C.cyan]);
    p.rect(2, 16, 21, 6, C.g2); p.rect(8, 8, 8, 2, C.g1); p.px(6, 7, C.glint);
    p.outline(0, 0, 24, 22);
  });
  makeSheet(scene, 'lanterns', 90, 16, 2, (p, f) => {
    for (let x = 0; x < 90; x++) { const y = 3 + Math.round(6 * Math.sin((x / 90) * Math.PI)); p.px(x, y, C.ink); }
    for (let i = 0; i < 8; i++) {
      const x = 6 + i * 11, y = 4 + Math.round(6 * Math.sin((x / 90) * Math.PI));
      const cols = [C.amber, C.magenta, C.cyan, C.hazard];
      const c = cols[(i + f) % 4];
      p.rect(x - 1, y + 1, 3, 4, c); p.px(x, y + 2, C.glint);
    }
  });
  makeTex(scene, 'crane2', 40, 60, (p) => {
    p.rect(18, 8, 4, 50, C.teal); p.rect(18, 8, 1, 50, shade(C.teal, 0.2));
    p.rect(2, 6, 36, 5, C.teal); p.rect(2, 10, 36, 1, C.tealD);
    p.rect(14, 56, 12, 4, C.g0); p.rect(30, 11, 1, 20, C.g0); p.rect(28, 30, 5, 3, C.g2);
    p.outline(0, 0, 40, 60);
  });
  // particles
  makeTex(scene, 'puff', 8, 8, (p) => { p.ball(4, 4, 3, 3, ['rgba(196,202,208,0.55)', 'rgba(220,224,228,0.7)', 'rgba(244,240,232,0.8)']); });
  makeTex(scene, 'spark', 2, 2, (p) => { p.rect(0, 0, 2, 2, C.amber); p.px(0, 0, C.glint); });
  makeTex(scene, 'coin', 6, 6, (p) => { p.ball(3, 3, 2, 2, [C.hazardD, C.hazard, C.glint]); p.outline(0, 0, 6, 6); });
  makeTex(scene, 'flame', 6, 10, (p) => {
    p.ellipse(3, 3, 2, 3, C.amber); p.ellipse(3, 2, 1, 2, C.glint); p.px(3, 7, C.amberD); p.px(2, 8, C.rust);
  });
  makeTex(scene, 'flame_blue', 6, 10, (p) => {
    p.ellipse(3, 3, 2, 3, C.cyan); p.ellipse(3, 2, 1, 2, C.glint); p.px(3, 7, C.blue); p.px(2, 8, C.blueD);
  });
  makeTex(scene, 'shadow', 16, 6, (p) => {
    p.ellipse(8, 3, 7, 2, 'rgba(8,8,16,0.35)'); p.ellipse(8, 3, 5, 1, 'rgba(8,8,16,0.35)');
  });
  makeTex(scene, 'arrow', 9, 8, (p) => {
    p.rect(3, 0, 3, 3, C.hazard); p.rect(0, 3, 9, 1, C.hazard); p.rect(1, 4, 7, 1, C.hazard); p.rect(2, 5, 5, 1, C.hazard); p.rect(3, 6, 3, 1, C.hazard); p.px(4, 7, C.hazard);
    p.outline(0, 0, 9, 8);
  });
  makeTex(scene, 'robot', 12, 14, (p) => {
    p.ball(6, 6, 5, 5, [C.g1, C.g3, C.g4]); p.rect(3, 5, 6, 2, C.ink); p.px(4, 5, C.cyan); p.px(7, 5, C.cyan);
    p.rect(2, 11, 8, 2, C.g1); p.px(6, 0, C.red);
    p.outline(0, 0, 12, 14);
  });
}
