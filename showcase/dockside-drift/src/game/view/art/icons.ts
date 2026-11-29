/** Icons (10x10), event vignettes (112x56) and starmap planets, all drawn in code. */
import Phaser from 'phaser';
import { LOCS, type LocId } from '../../sim/data';
import { C, Painter, makeTex, shade } from '../paint';

type Draw = (p: Painter) => void;
const I: Record<string, Draw> = {
  credits: (p) => { p.ball(5, 5, 4, 4, [C.hazardD, C.hazard, C.glint]); p.rect(4, 3, 2, 5, C.hazardD); p.rect(3, 4, 1, 1, C.hazardD); p.rect(6, 6, 1, 1, C.hazardD); },
  data: (p) => { p.rect(1, 2, 8, 6, C.tealD); p.rect(2, 3, 6, 4, C.cyan); p.rect(3, 4, 4, 2, C.tealD); for (const x of [2, 4, 6]) { p.px(x, 1, C.g3); p.px(x, 8, C.g3); } },
  heat: (p) => { p.ellipse(5, 6, 3, 3, C.rust); p.rect(4, 1, 2, 4, C.rust); p.px(3, 2, C.rust); p.ellipse(5, 7, 1, 2, C.hazard); p.px(5, 8, C.glint); },
  relic: (p) => { p.rect(4, 1, 2, 8, C.lav); p.rect(2, 3, 6, 4, C.lav); p.rect(3, 4, 4, 2, C.purple); p.px(4, 4, C.glint); p.px(5, 2, C.cyan); },
  flask: (p) => { p.rect(4, 1, 2, 3, C.g4); p.rect(3, 0, 4, 1, C.g3); p.ball(5, 6, 3, 3, [C.tealD, C.teal, C.cyan]); p.px(4, 5, C.glint); },
  ship: (p) => { p.rect(3, 1, 4, 7, C.g3); p.rect(1, 3, 8, 4, C.g2); p.rect(4, 2, 2, 2, C.cyan); p.rect(3, 8, 4, 1, C.amber); },
  map: (p) => { p.rect(1, 1, 8, 8, C.nav1); p.px(2, 2, C.g4); p.px(7, 3, C.hazard); p.px(4, 6, C.cyan); p.line(2, 2, 4, 6, C.g2); p.line(4, 6, 7, 3, C.g2); p.frame(1, 1, 8, 8, C.g3); },
  ledger: (p) => { p.rect(2, 1, 6, 8, C.rust); p.rect(3, 2, 4, 6, C.cream); p.rect(4, 3, 2, 1, C.g2); p.rect(4, 5, 2, 1, C.g2); },
  office: (p) => { p.rect(1, 4, 8, 5, C.g3); p.rect(0, 3, 10, 1, C.g4); p.rect(4, 6, 2, 3, C.amber); p.rect(4, 0, 2, 3, C.g3); },
  gear: (p) => { p.ball(5, 5, 3, 3, [C.g2, C.g3, C.g4]); for (const [x, y] of [[5, 0], [5, 9], [0, 5], [9, 5], [1, 1], [8, 8], [1, 8], [8, 1]]) p.px(x, y, C.g3); p.ball(5, 5, 1, 1, [C.ink, C.ink, C.ink]); },
  clock: (p) => { p.ball(5, 5, 4, 4, [C.g2, C.g4, C.cream]); p.rect(5, 2, 1, 3, C.ink); p.rect(5, 5, 2, 1, C.ink); },
  pause: (p) => { p.rect(2, 2, 2, 6, C.cream); p.rect(6, 2, 2, 6, C.cream); },
  play1: (p) => { p.rect(3, 2, 1, 6, C.cream); p.rect(4, 3, 1, 4, C.cream); p.rect(5, 4, 1, 2, C.cream); },
  play2: (p) => { for (const o of [1, 5]) { p.rect(o, 2, 1, 6, C.cream); p.rect(o + 1, 3, 1, 4, C.cream); p.rect(o + 2, 4, 1, 2, C.cream); } },
  play4: (p) => { for (const o of [0, 3, 6]) { p.rect(o, 3, 1, 4, C.cream); p.rect(o + 1, 4, 1, 2, C.cream); } },
  heart: (p) => { p.rect(1, 2, 3, 3, C.magenta); p.rect(6, 2, 3, 3, C.magenta); p.rect(1, 4, 8, 2, C.magenta); p.rect(2, 6, 6, 1, C.magenta); p.rect(3, 7, 4, 1, C.magenta); p.rect(4, 8, 2, 1, C.magenta); p.px(2, 2, C.glint); },
  heart_e: (p) => { p.rect(1, 2, 3, 3, C.g1); p.rect(6, 2, 3, 3, C.g1); p.rect(1, 4, 8, 2, C.g1); p.rect(2, 6, 6, 1, C.g1); p.rect(3, 7, 4, 1, C.g1); p.rect(4, 8, 2, 1, C.g1); },
  lock: (p) => { p.rect(2, 4, 6, 5, C.g3); p.rect(3, 1, 4, 1, C.g3); p.rect(2, 2, 1, 2, C.g3); p.rect(7, 2, 1, 2, C.g3); p.px(5, 6, C.ink); },
  bell: (p) => { p.ball(5, 4, 3, 3, [C.hazardD, C.hazard, C.glint]); p.rect(1, 6, 8, 2, C.hazard); p.px(5, 8, C.hazardD); },
  people: (p) => { p.ball(3, 3, 2, 2, [C.skinD, C.skin, C.skin]); p.rect(1, 5, 5, 4, C.blue); p.ball(7, 3, 2, 2, [C.mossD, C.moss, C.moss]); p.rect(5, 5, 5, 4, C.rust); },
  // cargo
  c_ore: (p) => { p.ball(5, 6, 4, 3, [C.g1, C.g2, C.g3]); p.px(3, 5, C.rust); p.px(6, 6, C.rust); p.px(5, 4, C.g4); },
  c_food: (p) => { p.ball(5, 6, 3, 3, [C.mossD, C.moss, shade(C.moss, 0.3)]); p.rect(5, 1, 1, 3, C.mossD); p.rect(6, 1, 2, 1, C.moss); },
  c_medical: (p) => { p.rect(1, 2, 8, 7, C.cream); p.rect(4, 3, 2, 5, C.red); p.rect(2, 4, 6, 2, C.red); },
  c_tech: (p) => { p.rect(2, 2, 6, 6, C.blueD); p.rect(3, 3, 4, 4, C.blue); p.px(4, 4, C.cyan); for (const x of [2, 4, 6]) { p.px(x, 1, C.g4); p.px(x, 8, C.g4); } },
  c_passengers: (p) => { p.ball(5, 3, 2, 2, [C.skinD, C.skin, C.skin]); p.rect(2, 5, 6, 4, C.amber); p.rect(2, 5, 6, 1, C.amberD); },
  c_livestock: (p) => { p.ball(5, 6, 4, 2, [C.purple, C.lav, shade(C.lav, 0.3)]); p.rect(7, 2, 1, 3, C.lav); p.px(7, 1, C.ink); p.px(4, 6, C.ink); },
  c_spice: (p) => { p.rect(3, 2, 4, 1, C.g3); p.rect(2, 3, 6, 6, C.magenta); p.rect(3, 4, 2, 3, shade(C.magenta, 0.4)); p.speckle(2, 3, 6, 6, shade(C.magenta, -0.3), 0.2, 4); },
  c_aicores: (p) => { p.ball(5, 5, 4, 4, [C.tealD, C.cyan, C.glint]); p.ball(5, 5, 2, 2, [C.nav1, C.nav1, C.nav1]); p.px(5, 5, C.magenta); },
  c_artifacts: (p) => { p.ellipse(5, 6, 3, 3, C.hazard); p.rect(4, 1, 2, 3, C.hazard); p.rect(3, 1, 4, 1, C.hazardD); p.px(4, 5, C.glint); p.rect(3, 7, 4, 1, C.hazardD); },
  c_blackfuel: (p) => { p.rect(2, 1, 6, 8, C.redD); p.rect(2, 3, 6, 1, C.g3); p.rect(2, 6, 6, 1, C.g3); p.px(3, 2, C.red); p.rect(4, 0, 2, 1, C.g2); },
  // treats
  t_tart: (p) => { p.ellipse(5, 6, 4, 2, C.amberD); p.ellipse(5, 5, 3, 2, C.magenta); p.px(4, 4, C.glint); },
  t_tea: (p) => { p.rect(2, 3, 5, 5, C.cream); p.rect(7, 4, 2, 2, C.cream); p.rect(3, 3, 3, 1, C.moss); p.px(4, 1, C.g3); p.px(5, 0, C.g3); },
  t_bolt: (p) => { p.rect(4, 1, 2, 7, C.g4); p.rect(2, 1, 6, 2, C.g3); p.px(3, 1, C.glint); },
  t_chart: (p) => { p.rect(1, 2, 8, 6, C.cream); p.rect(1, 2, 1, 6, C.brown); p.rect(8, 2, 1, 6, C.brown); p.px(4, 4, C.blue); p.px(6, 5, C.red); p.line(4, 4, 6, 5, C.g2); },
  t_lily: (p) => { p.rect(5, 5, 1, 4, C.moss); p.ball(5, 3, 3, 2, [C.tealD, C.cyan, C.glint]); },
  t_ink: (p) => { p.ball(5, 5, 3, 3, [C.nav1, C.purple, C.lav]); p.rect(1, 4, 2, 1, C.cream); p.rect(7, 4, 2, 1, C.cream); },
  // modules
  m_engine: (p) => { p.rect(2, 1, 6, 5, C.g3); p.rect(3, 6, 4, 2, C.g2); p.rect(3, 8, 4, 1, C.amber); p.px(3, 2, C.g4); },
  m_pod: (p) => { p.container(1, 2, 8, 7, C.blue); },
  m_armor: (p) => { p.rect(1, 1, 8, 8, C.g2); p.frame(1, 1, 8, 8, C.g1); p.px(2, 2, C.g4); p.px(7, 2, C.g4); p.px(2, 7, C.g4); p.px(7, 7, C.g4); },
  m_shield: (p) => { p.rect(2, 1, 6, 5, C.cyan); p.rect(3, 6, 4, 2, C.cyan); p.px(5, 8, C.cyan); p.rect(4, 2, 2, 4, C.tealD); },
  m_hold: (p) => { p.rect(1, 3, 8, 5, C.g1); p.rect(1, 3, 8, 1, C.g2); p.rect(4, 5, 2, 1, C.magenta); },
  m_jammer: (p) => { p.ball(4, 5, 3, 2, [C.g1, C.g3, C.g4]); p.rect(6, 2, 1, 4, C.g3); p.px(7, 1, C.magenta); },
  m_nav: (p) => { p.ball(5, 5, 4, 4, [C.nav1, C.blue, C.cyan]); p.line(5, 5, 8, 2, C.hazard); },
  m_cabin: (p) => { p.rect(1, 2, 8, 6, C.g2); for (const x of [2, 4, 6]) p.rect(x, 4, 1, 2, C.amber); },
  m_cold: (p) => { p.rect(2, 1, 6, 8, '#9fd8e8'); p.rect(2, 4, 6, 1, C.blue); p.px(3, 2, C.glint); },
};

export function makeIcons(scene: Phaser.Scene) {
  for (const [k, d] of Object.entries(I)) makeTex(scene, `i_${k}`, 10, 10, (p) => { d(p); if (!['pause', 'play1', 'play2', 'play4'].includes(k)) p.outline(0, 0, 10, 10); });
}

// ------------------------------------------------------------- vignettes
function spaceBg(p: Painter, w: number, h: number, seed: number, tint = C.nav1) {
  p.vgrad(0, 0, w, h, [C.nav0, tint, C.nav0]);
  p.speckle(0, 0, w, h, C.g2, 0.03, seed);
  p.speckle(0, 0, w, h, C.glint, 0.006, seed + 1);
}
function hull(p: Painter, x: number, y: number, w: number, h: number, col: string) {
  p.rect(x, y, w, h, col); p.rect(x, y, w, 1, shade(col, 0.25)); p.rect(x, y + h - 2, w, 2, shade(col, -0.4));
  p.rect(x + w - 2, y, 2, h, shade(col, -0.3));
}
const V: Record<string, Draw> = {
  beacon: (p) => { spaceBg(p, 112, 56, 1); hull(p, 40, 26, 28, 12, C.g2); p.rect(66, 30, 10, 6, C.g3); p.rect(44, 28, 6, 3, C.cyan); p.ball(52, 20, 3, 3, [C.redD, C.red, C.magenta]); for (let r = 6; r < 18; r += 5) for (let a = 0; a < 360; a += 20) p.px(52 + Math.round(Math.cos(a / 57.3) * r), 20 + Math.round(Math.sin(a / 57.3) * r * 0.6), r < 12 ? C.red : C.redD); p.speckle(68, 34, 8, 6, C.g4, 0.4, 3); },
  pirates: (p) => { spaceBg(p, 112, 56, 2, C.purple); hull(p, 30, 22, 46, 14, C.g0); p.rect(26, 26, 6, 6, C.g1); for (let i = 0; i < 5; i++) p.line(36 + i * 8, 22, 40 + i * 8, 14, C.g1); p.rect(70, 26, 12, 4, C.magenta); p.px(40, 26, C.magenta); p.px(48, 26, C.magenta); p.rect(56, 28, 6, 3, C.red); p.ellipse(22, 29, 4, 2, C.magenta); },
  asteroids: (p) => { spaceBg(p, 112, 56, 3); const r = [[20, 18, 9], [52, 34, 12], [86, 16, 7], [96, 42, 6], [34, 44, 5], [70, 10, 4]]; for (const [x, y, s] of r) { p.ball(x, y, s, Math.round(s * 0.8), [C.g0, C.g2, C.g3]); p.px(x - 2, y - 1, C.g1); p.px(x + 1, y + 2, C.g1); } },
  kid: (p) => { p.rect(0, 0, 112, 56, C.g1); p.dither(0, 40, 112, 16, C.g1, C.g0); p.container(30, 18, 52, 30, C.rust); p.rect(46, 18, 20, 8, C.ink); p.ball(56, 24, 5, 4, [shade(C.cyan, -0.4), C.cyan, shade(C.cyan, 0.4)]); for (const x of [53, 55, 57, 59]) p.px(x, 23, C.ink); p.rect(50, 18, 12, 2, C.rustD); },
  whale: (p) => { spaceBg(p, 112, 56, 4, C.nav2); p.ellipse(54, 28, 34, 11, C.blueD); p.ellipse(54, 25, 32, 7, C.blue); p.ellipse(56, 33, 22, 4, C.cream); p.rect(86, 22, 14, 4, C.blueD); p.rect(96, 16, 6, 14, C.blueD); p.px(30, 26, C.ink); p.px(30, 25, C.glint); for (let i = 0; i < 6; i++) p.px(40 + i * 6, 18 + (i % 2), C.cyan); },
  slugs: (p) => { p.rect(0, 0, 112, 56, C.g1); p.dither(0, 0, 112, 56, C.g1, shade(C.g1, -0.1)); for (const [x, y] of [[20, 40], [46, 30], [72, 44], [90, 22], [34, 14], [60, 10]]) { p.ellipse(x, y, 6, 3, C.lav); p.ellipse(x, y - 1, 4, 2, shade(C.lav, 0.3)); p.rect(x + 4, y - 5, 1, 3, C.lav); p.px(x + 4, y - 6, C.ink); p.px(x - 1, y, C.purple); } },
  race: (p) => { spaceBg(p, 112, 56, 5); hull(p, 20, 14, 30, 10, C.red); p.rect(14, 16, 6, 6, C.amber); hull(p, 46, 32, 30, 10, C.rust); p.rect(40, 34, 6, 6, C.amber); for (let x = 0; x < 14; x += 3) { p.px(x, 19, C.g3); p.px(x + 26, 37, C.g3); } p.rect(26, 16, 6, 3, C.cyan); p.rect(52, 34, 6, 3, C.cyan); },
  derelict: (p) => { spaceBg(p, 112, 56, 6); hull(p, 24, 18, 60, 22, C.g1); p.rect(48, 18, 14, 22, C.nav0); p.line(48, 18, 54, 26, C.g2); p.line(62, 40, 56, 30, C.g2); p.speckle(26, 20, 20, 18, C.rustD, 0.25, 6); p.px(70, 24, C.amber); p.rect(84, 26, 8, 3, C.g2); },
  patrol: (p) => { spaceBg(p, 112, 56, 7); hull(p, 36, 18, 40, 14, C.cream); p.rect(36, 24, 40, 2, C.blue); p.rect(30, 22, 6, 6, C.g3); p.ellipse(80, 25, 4, 3, C.cyan); for (let i = 0; i < 20; i++) p.dither(82 + i, 20 - Math.floor(i / 3), 1, 10 + Math.floor(i / 1.5), 'rgba(79,240,255,0.25)', 'rgba(0,0,0,0)'); p.px(44, 21, C.red); p.px(48, 21, C.blue); },
  engine: (p) => { p.rect(0, 0, 112, 56, C.g0); p.rect(30, 10, 52, 32, C.g2); p.rect(30, 10, 52, 2, C.g3); p.ellipse(56, 26, 12, 10, C.g1); p.ellipse(56, 26, 7, 6, C.ink); p.ellipse(56, 26, 3, 3, C.rustD); for (const [x, y] of [[70, 8], [76, 4], [84, 6], [90, 2]]) p.ball(x, y, 4, 3, ['rgba(138,147,158,0.6)', 'rgba(196,202,208,0.7)', 'rgba(244,240,232,0.8)']); p.px(40, 16, C.amber); p.px(42, 16, C.red); },
  anomaly: (p) => { spaceBg(p, 112, 56, 8); for (let r = 4; r < 26; r += 4) for (let a = 0; a < 360; a += 6) { const x = 56 + Math.round(Math.cos(a / 57.3) * r * 1.6), y = 28 + Math.round(Math.sin(a / 57.3 + r) * r * 0.8); p.px(x, y, r % 8 ? C.cyan : C.lav); } p.ball(56, 28, 3, 3, [C.lav, C.cyan, C.glint]); },
  storm: (p) => { spaceBg(p, 112, 56, 9, C.purple); for (const [x, y, r] of [[20, 20, 14], [56, 14, 16], [90, 24, 14], [40, 40, 12], [80, 44, 12]]) p.ball(x, y, r, Math.round(r * 0.6), [C.nav2, C.purple, C.lav]); p.line(60, 10, 54, 26, C.glint); p.line(54, 26, 60, 30, C.glint); p.line(60, 30, 52, 48, C.cyan); },
  trader: (p) => { spaceBg(p, 112, 56, 10); p.ball(56, 28, 16, 12, [C.tealD, C.teal, shade(C.teal, 0.3)]); p.rect(40, 26, 32, 4, C.hazard); for (let x = 42; x < 72; x += 4) p.px(x, 27, (x / 4) % 2 ? C.magenta : C.cyan); p.rect(52, 18, 8, 4, C.amber); p.px(53, 19, C.glint); },
  comet: (p) => { spaceBg(p, 112, 56, 11); for (let i = 0; i < 60; i++) p.dither(30 + i, 26 - Math.round(i * 0.25), 1, 3 + Math.round(i / 8), i < 30 ? C.cyan : 'rgba(79,240,255,0.4)', 'rgba(0,0,0,0)'); p.ball(28, 28, 6, 5, [C.g3, C.g4, C.glint]); },
  nebula: (p) => { spaceBg(p, 112, 56, 12, C.purple); for (const [x, y, r, c] of [[30, 24, 18, C.magenta], [70, 30, 22, C.amber], [90, 16, 12, C.cyan], [50, 44, 14, C.lav]] as const) for (let j = -r; j < r; j++) for (let i = -r * 2; i < r * 2; i++) if ((i * i) / 4 + j * j < r * r && (i + j + x) % 3 === 0) p.px(x + i, y + Math.round(j * 0.6), c); },
  relic: (p) => { spaceBg(p, 112, 56, 13); hull(p, 16, 30, 30, 14, C.g1); hull(p, 70, 12, 24, 10, C.g1); p.rect(52, 18, 8, 16, C.lav); p.rect(49, 22, 14, 8, C.lav); p.rect(52, 22, 8, 8, C.purple); p.px(55, 24, C.glint); for (let r = 10; r < 18; r += 4) for (let a = 0; a < 360; a += 30) p.px(56 + Math.round(Math.cos(a / 57.3) * r), 26 + Math.round(Math.sin(a / 57.3) * r * 0.7), C.lav); },
  robot: (p) => { spaceBg(p, 112, 56, 14); p.ball(56, 26, 10, 10, [C.g1, C.g3, C.g4]); p.rect(48, 22, 16, 5, C.ink); p.px(51, 23, C.cyan); p.px(60, 23, C.cyan); p.rect(70, 14, 26, 14, C.cream); p.frame(70, 14, 26, 14, C.brown); p.rect(74, 18, 18, 1, C.g2); p.rect(74, 21, 14, 1, C.g2); p.rect(66, 24, 6, 2, C.g3); },
  cargo: (p) => { spaceBg(p, 112, 56, 15); p.container(38, 16, 36, 24, C.blue); p.rect(54, 12, 4, 4, C.g3); p.px(55, 12, C.red); p.speckle(40, 18, 32, 20, C.blueD, 0.15, 4); },
};

export function makeVignettes(scene: Phaser.Scene) {
  for (const [k, d] of Object.entries(V)) makeTex(scene, `v_${k}`, 112, 56, (p) => { d(p); p.frame(0, 0, 112, 56, C.ink); });
}

export function makePlanets(scene: Phaser.Scene) {
  for (const id of Object.keys(LOCS) as LocId[]) {
    const col = LOCS[id].color;
    makeTex(scene, `planet_${id}`, 22, 22, (p) => {
      if (id === 'gutter' || id === 'relay') {
        p.ball(11, 11, 8, 7, [C.g0, C.g2, C.g3]);
        p.px(8, 9, C.g1); p.px(13, 13, C.g1);
        for (let i = 0; i < 4; i++) p.px(6 + i * 3, 11, col);
      } else if (id === 'helix' || id === 'lantern') {
        p.rect(9, 2, 4, 18, C.g3); p.rect(4, 8, 14, 6, C.g2); p.rect(9, 2, 1, 18, C.g4);
        for (let y = 4; y < 19; y += 3) p.px(11, y, col);
      } else if (id === 'shoal') {
        for (const [x, y] of [[6, 8], [12, 6], [15, 12], [8, 14]]) { p.rect(x, y, 5, 3, C.g2); p.px(x + 1, y, col); }
      } else {
        p.ball(11, 11, 9, 9, [shade(col, -0.5), col, shade(col, 0.3)]);
        p.speckle(4, 4, 14, 14, shade(col, -0.25), 0.1, id.length);
        if (id === 'ommatidia') for (let a = 0; a < 6; a++) p.px(11 + Math.round(Math.cos(a) * 6), 11 + Math.round(Math.sin(a) * 6), C.glint);
      }
      p.outline(0, 0, 22, 22);
    });
  }
  makeTex(scene, 'planet_home', 24, 24, (p) => {
    p.rect(4, 10, 16, 5, C.g2); p.rect(10, 2, 4, 20, C.g3); p.ball(12, 12, 4, 4, [C.amberD, C.amber, C.glint]);
    p.px(5, 12, C.hazard); p.px(18, 12, C.hazard);
    p.outline(0, 0, 24, 24);
  });
}
