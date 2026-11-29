/** Ship sprites drawn from the ship's class, modules and paint, so upgrades show on the hull. */
import Phaser from 'phaser';
import { PAINTS, type ShipClass } from '../../sim/data';
import type { Ship } from '../../sim/state';
import { C, Painter, makeSheet, shade } from '../paint';

export const SHIP_SIZE: Record<ShipClass, [number, number]> = {
  mule: [40, 52],
  hauler: [48, 62],
  courier: [36, 54],
  barge: [62, 72],
  shadow: [48, 60],
};

const CONT = [C.rust, C.teal, C.red, C.blue, C.hazard];

function tierOf(ship: Pick<Ship, 'modules'>, t: string) {
  return ship.modules.find((m) => m.type === t)?.tier ?? -1;
}

export function shipKey(ship: Pick<Ship, 'cls' | 'modules' | 'paint'>) {
  return `ship_${ship.cls}_${ship.paint}_${ship.modules.map((m) => m.type + m.tier).sort().join('-')}`;
}

function drawShip(p: Painter, ship: Pick<Ship, 'cls' | 'modules' | 'paint'>, struts: boolean) {
  const [W, H] = SHIP_SIZE[ship.cls];
  let paint = PAINTS[ship.paint]?.color ?? C.g3;
  if (ship.cls === 'shadow' && ship.paint === 0) paint = C.g1;
  const L = shade(paint, 0.22), D = shade(paint, -0.35), DD = shade(paint, -0.6);
  const cx = Math.floor(W / 2);
  const courier = ship.cls === 'courier';
  const pods = tierOf(ship, 'pod');
  const armor = tierOf(ship, 'armor');
  const podW = pods >= 0 ? 4 + pods : 0;
  // hull box
  const hx = 6 + podW, hw = W - 12 - podW * 2;
  const hy = 14, hh = H - 26;
  // landing pads (short, tucked under the hull so they read as gear, not legs)
  if (struts) {
    p.rect(hx + 2, hy + hh + 1, 3, 3, C.g0); p.rect(hx + 1, hy + hh + 3, 5, 1, C.g2);
    p.rect(hx + hw - 5, hy + hh + 1, 3, 3, C.g0); p.rect(hx + hw - 6, hy + hh + 3, 5, 1, C.g2);
  }
  // swept rear fins (drawn first so the hull overlaps their root)
  if (ship.cls !== 'barge') {
    const fl = ship.cls === 'courier' || ship.cls === 'shadow' ? 6 : 4;
    for (let i = 0; i < 12; i++) {
      const w = Math.min(fl, Math.floor(i / 2));
      const y = hy + hh - 14 + i;
      if (w <= 0) continue;
      p.rect(hx - w, y, w, 1, i === 11 ? DD : D);
      p.rect(hx + hw, y, w, 1, i === 11 ? DD : shade(paint, -0.45));
    }
    p.px(hx - Math.min(fl, 5), hy + hh - 3, C.red); p.px(hx + hw + Math.min(fl, 5) - 1, hy + hh - 3, C.teal);
  }
  // engines (bottom)
  const eng = tierOf(ship, 'engine');
  const nz = 4 + Math.max(0, eng);
  const nozzles = ship.cls === 'barge' ? [cx - 16, cx - nz / 2, cx + 16 - nz] : [cx - nz - 3, cx + 3];
  for (const nx of nozzles) {
    p.rect(nx, hy + hh, nz, 5, C.g1);
    p.rect(nx + 1, hy + hh + 4, nz - 2, 2, C.ink);
    p.rect(nx, hy + hh, nz, 1, C.g3);
    if (eng >= 2) p.px(nx + 1, hy + hh + 1, C.amber);
  }
  // main hull top face
  if (courier) {
    for (let y = 0; y < hh; y++) {
      const inset = Math.max(0, Math.floor((hh * 0.4 - y) / 3));
      p.rect(hx + inset, hy + y, hw - inset * 2, 1, paint);
      p.px(hx + inset, hy + y, L);
      p.px(hx + hw - inset - 1, hy + y, D);
    }
  } else {
    p.rect(hx, hy, hw, hh, paint);
    p.rect(hx, hy, hw, 1, L);
    p.rect(hx, hy, 1, hh, L);
    p.rect(hx + hw - 1, hy, 1, hh, D);
  }
  // dithered metal wear
  p.speckle(hx + 1, hy + 1, hw - 2, hh - 2, shade(paint, -0.12), 0.08, hw + hh);
  // front face strip (south side)
  p.rect(hx, hy + hh - 4, hw, 4, D);
  p.rect(hx, hy + hh - 1, hw, 1, DD);
  for (let i = hx + 2; i < hx + hw - 2; i += 4) p.px(i, hy + hh - 3, shade(paint, -0.1));
  // shadowrunner stealth wedges
  if (ship.cls === 'shadow') {
    p.rect(hx - 3, hy + 8, 3, hh - 12, D); p.rect(hx + hw, hy + 8, 3, hh - 12, DD);
    p.line(hx, hy + 2, hx + hw - 1, hy + hh - 6, shade(paint, -0.2));
  }
  // cargo racks
  if (!courier) {
    const cols = Math.max(1, Math.floor((hw - 4) / 11));
    const cwid = Math.floor((hw - 4 - (cols - 1)) / cols);
    const rows = Math.max(1, Math.floor((hh - 12) / 9));
    let k = (ship.paint * 3 + ship.cls.length) % CONT.length;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = hx + 2 + c * (cwid + 1), y = hy + 4 + r * 9;
      p.container(x, y, cwid, 8, CONT[k++ % CONT.length]);
    }
  } else {
    p.rect(cx - 4, hy + 12, 8, 6, D); p.rect(cx - 3, hy + 13, 6, 4, C.g1);
    p.rect(cx - 1, hy + 4, 2, hh - 8, L);
  }
  // cab / nose: tapers toward the front
  const cw = Math.min(hw - 2, courier ? 12 : 22), cxl = cx - Math.floor(cw / 2);
  for (let y = 2; y < hy + 1; y++) {
    const inset = Math.max(0, Math.floor((6 - (y - 2)) / 2));
    p.rect(cxl + inset, y, cw - inset * 2, 1, paint);
    p.px(cxl + inset, y, L);
    p.px(cxl + cw - inset - 1, y, D);
  }
  p.rect(cxl + 3, 2, cw - 6, 1, L);
  p.rect(cxl, hy - 1, cw, 2, D);
  // cockpit glass (shiny)
  p.rect(cxl + 3, 5, cw - 6, 4, C.blueD);
  p.rect(cxl + 3, 5, cw - 6, 1, C.cyan);
  p.px(cxl + 4, 6, C.glint);
  p.px(cxl + 5, 6, C.glint);
  p.rect(cxl + 3, 9, cw - 6, 1, C.nav1);
  // headlights
  p.px(cxl + 3, 3, C.amber); p.px(cxl + cw - 4, 3, C.amber);
  // chassis rails between cab and racks
  p.rect(hx + 1, hy + 4, 1, hh - 8, D); p.rect(hx + hw - 2, hy + 4, 1, hh - 8, DD);
  // cargo pods (side)
  if (pods >= 0) {
    const n = 1 + pods;
    const ph = Math.floor((hh - 8) / Math.max(1, n));
    for (let i = 0; i < n; i++) {
      const py = hy + 3 + i * ph;
      p.container(hx - podW - 1, py, podW, Math.max(5, ph - 2), C.blue);
      p.container(hx + hw + 1, py, podW, Math.max(5, ph - 2), C.blue);
    }
  }
  // armor plates
  if (armor >= 0) {
    const plates = 2 + armor;
    for (let i = 0; i < plates; i++) {
      const y = hy + 4 + i * Math.floor((hh - 8) / plates);
      p.rect(hx - 1, y, 2, 4, C.g1); p.px(hx - 1, y + 1, C.g3);
      p.rect(hx + hw - 1, y, 2, 4, C.g0); p.px(hx + hw, y + 1, C.g2);
    }
    p.rect(cxl - 1, 1, cw + 2, 1, C.g1);
  }
  // shield emitters
  const sh = tierOf(ship, 'shield');
  if (sh >= 0) {
    for (const [x, y] of [[hx + 1, hy + 1], [hx + hw - 3, hy + 1], [hx + 1, hy + hh - 7], [hx + hw - 3, hy + hh - 7]]) {
      p.rect(x, y, 2, 2, C.cyan); if (sh >= 2) p.px(x, y, C.glint);
    }
  }
  // nav dome
  if (tierOf(ship, 'nav') >= 0) {
    p.ball(cx, 1, 2, 1, [C.g2, C.g4, C.glint]);
    p.rect(cxl + cw - 3, 0, 1, 3, C.g3); p.px(cxl + cw - 3, 0, C.magenta);
  }
  // jammer dish
  if (tierOf(ship, 'jammer') >= 0) {
    p.ball(hx + hw - 5, hy + hh - 9, 3, 2, [C.g1, C.g3, C.g4]); p.px(hx + hw - 5, hy + hh - 9, C.magenta);
  }
  // passenger cabin windows
  if (tierOf(ship, 'cabin') >= 0) {
    for (let i = hx + 2; i < hx + hw - 2; i += 3) p.px(i, hy + hh - 3, C.amber);
  }
  // cold storage unit
  if (tierOf(ship, 'cold') >= 0) {
    p.rect(hx + 2, hy + hh - 10, 7, 5, '#9fd8e8'); p.rect(hx + 2, hy + hh - 6, 7, 1, C.blueD);
    p.px(hx + 4, hy + hh - 9, C.glint); p.px(hx + 6, hy + hh - 8, C.blue);
  }
  // hidden hold: a nearly invisible seam
  if (tierOf(ship, 'hold') >= 0) p.rect(hx + 3, hy + hh - 5, hw - 6, 1, shade(paint, -0.18));
  // class stripe for big ships
  if (ship.cls === 'barge') p.rect(hx, hy + hh - 6, hw, 1, C.hazard);
  p.outline(0, 0, W, H);
}

export function ensureShipTexture(scene: Phaser.Scene, ship: Pick<Ship, 'cls' | 'modules' | 'paint'>): string {
  const key = shipKey(ship);
  if (scene.textures.exists(key)) return key;
  const [W, H] = SHIP_SIZE[ship.cls];
  makeSheet(scene, key, W, H, 2, (p, f) => drawShip(p, ship, f === 0));
  return key;
}

/** Small top-down ship icon for the starmap (8x8). */
export function makeMapIcons(scene: Phaser.Scene) {
  makeSheet(scene, 'map_ship', 9, 9, 1, (p) => {
    p.rect(3, 1, 3, 6, C.g4); p.rect(2, 3, 5, 3, C.g3); p.px(4, 1, C.cyan); p.rect(3, 7, 3, 1, C.amber);
    p.outline(0, 0, 9, 9);
  });
}
