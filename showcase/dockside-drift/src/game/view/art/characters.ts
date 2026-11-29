/** Characters drawn in code: the player (4-way walk) and nine alien neighbours (idle bob + blink). */
import Phaser from 'phaser';
import { C, Painter, anim, makeSheet, shade } from '../paint';

const PINK = '#e07a8a';

function eyes(p: Painter, x1: number, x2: number, y: number, blink: boolean, col = C.ink) {
  if (blink) {
    p.rect(x1, y + 1, 1, 1, col);
    p.rect(x2, y + 1, 1, 1, col);
  } else {
    p.rect(x1, y, 1, 2, col);
    p.rect(x2, y, 1, 2, col);
  }
}

// ------------------------------------------------------------------ player
function drawPlayer(p: Painter, dir: 'down' | 'up' | 'side', step: number) {
  const bob = step % 2 === 1 ? -1 : 0;
  const y0 = 1 + bob;
  const skin = C.skin, skinD = C.skinD;
  const jacket = C.rust, jacketD = C.rustD;
  const pants = C.nav2, boots = C.brown;
  // legs
  const lA = step === 1 ? 1 : 0, lB = step === 3 ? 1 : 0;
  if (dir === 'side') {
    const fwd = step === 1 ? 2 : step === 3 ? -2 : 0;
    p.rect(6 + fwd, 19, 3, 4, pants); p.rect(6 + fwd, 22, 3, 1, boots);
    p.rect(7 - fwd, 19, 3, 4, shade(pants, -0.2)); p.rect(7 - fwd, 22, 3, 1, shade(boots, -0.2));
  } else {
    p.rect(5, 19, 3, 4 - lA, pants); p.rect(5, 22 - lA, 3, 1, boots);
    p.rect(8, 19, 3, 4 - lB, shade(pants, -0.15)); p.rect(8, 22 - lB, 3, 1, shade(boots, -0.2));
  }
  // body
  const bx = dir === 'side' ? 5 : 4, bw = dir === 'side' ? 7 : 8;
  p.rect(bx, 12 + y0 - 1, bw, 8, jacket);
  p.rect(bx + bw - 2, 12 + y0 - 1, 2, 8, jacketD);
  p.rect(bx, 18 + y0, bw, 1, jacketD);
  if (dir === 'down') {
    p.rect(7, 12 + y0 - 1, 2, 2, C.cream); // collar
    p.rect(8, 13 + y0, 1, 5, jacketD); // zipper
    p.px(6, 15 + y0, C.hazard); // badge
  }
  // arms
  if (dir === 'side') {
    const sw = step === 1 ? 1 : step === 3 ? -1 : 0;
    p.rect(8 + sw, 13 + y0, 2, 5, jacketD); p.rect(8 + sw, 18 + y0, 2, 1, skin);
  } else {
    const sa = step === 1 ? -1 : step === 3 ? 1 : 0;
    p.rect(3, 13 + y0 + sa, 1, 5, jacket); p.px(3, 18 + y0 + sa, skin);
    p.rect(12, 13 + y0 - sa, 1, 5, jacketD); p.px(12, 18 + y0 - sa, skinD);
  }
  // head
  p.ball(8, 7 + y0, 5, 5, [skinD, skin, skin]);
  // beanie
  const hat = C.teal, hatD = C.tealD;
  if (dir === 'up') {
    p.ball(8, 6 + y0, 5, 5, [C.brown, shade(C.brown, 0.1), shade(C.brown, 0.15)]);
    p.rect(3, 2 + y0, 11, 4, hat); p.rect(3, 5 + y0, 11, 1, hatD);
  } else {
    p.rect(3, 1 + y0, 11, 4, hat); p.rect(4, y0, 9, 1, hat); p.rect(3, 4 + y0, 11, 1, hatD);
    p.rect(dir === 'side' ? 11 : 12, 1 + y0, 2, 3, hatD);
    p.px(7, y0, C.hazard); // pom
    if (dir === 'down') {
      p.rect(3, 5 + y0, 2, 3, C.brown); p.rect(12, 5 + y0, 2, 3, C.brown); // hair tufts
      eyes(p, 6, 10, 7 + y0, false);
      p.px(5, 10 + y0, PINK); p.px(11, 10 + y0, PINK);
      p.px(8, 10 + y0, skinD);
    } else {
      p.rect(3, 5 + y0, 3, 4, C.brown);
      eyes(p, 10, 10, 7 + y0, false);
      p.px(12, 10 + y0, PINK);
      p.px(13, 8 + y0, skin);
    }
  }
  p.outline(0, 0, 16, 24);
}

export function makePlayer(scene: Phaser.Scene) {
  makeSheet(scene, 'player', 16, 24, 12, (p, f) => {
    const dir = f < 4 ? 'down' : f < 8 ? 'up' : 'side';
    drawPlayer(p, dir, f % 4);
  });
  anim(scene, 'player_walk_down', 'player', [0, 1, 2, 3], 8);
  anim(scene, 'player_walk_up', 'player', [4, 5, 6, 7], 8);
  anim(scene, 'player_walk_side', 'player', [8, 9, 10, 11], 8);
}

// ------------------------------------------------------------------ NPCs
type NpcDraw = (p: Painter, bob: number, blink: boolean) => void;

const crab: NpcDraw = (p, b, bl) => {
  const red = C.rust, redD = C.rustD, redL = shade(C.rust, 0.18);
  // legs
  for (const lx of [3, 6, 17, 20]) { p.rect(lx, 15, 1, 4, redD); p.px(lx + (lx < 12 ? -1 : 1), 18, redD); }
  // shell
  p.ball(12, 12 + b, 9, 5, [redD, red, redL]);
  p.rect(5, 15 + b, 14, 1, redD);
  // shell spots
  p.px(9, 10 + b, redL); p.px(14, 9 + b, redL); p.px(16, 12 + b, redD);
  // upper arms holding clipboard
  p.rect(3, 6 + b, 2, 5, red); p.rect(19, 6 + b, 2, 5, red);
  p.ball(3, 5 + b, 2, 2, [redD, red, redL]); p.ball(21, 5 + b, 2, 2, [redD, red, redL]);
  // clipboard
  p.rect(14, 11 + b, 6, 5, C.cream); p.rect(14, 11 + b, 6, 1, C.brown); p.rect(15, 13 + b, 4, 1, C.g3); p.rect(15, 14 + b, 3, 1, C.g3);
  // lower arms
  p.rect(5, 13 + b, 3, 2, redD); p.rect(16, 15 + b, 3, 2, redD);
  // eye stalks
  p.rect(9, 3 + b, 1, 5, redD); p.rect(14, 3 + b, 1, 5, redD);
  p.ball(9, 3 + b, 2, 2, [C.g4, C.cream, C.glint]); p.ball(14, 3 + b, 2, 2, [C.g4, C.cream, C.glint]);
  if (!bl) { p.px(9, 3 + b, C.ink); p.px(14, 3 + b, C.ink); } else { p.rect(8, 3 + b, 3, 1, redD); p.rect(13, 3 + b, 3, 1, redD); }
  // mouth + hard hat
  p.rect(10, 11 + b, 4, 1, redD);
  p.rect(8, 7 + b, 8, 2, C.hazard); p.rect(9, 6 + b, 6, 1, C.hazard); p.rect(8, 8 + b, 8, 1, C.hazardD);
  p.outline(0, 0, 24, 22);
};

const jelly: NpcDraw = (p, b, bl) => {
  const y = 2 + b;
  const L = C.lav, D = C.purple, H = shade(C.lav, 0.35);
  // tentacles (sway with bob)
  for (let i = 0; i < 5; i++) {
    const x = 4 + i * 2;
    for (let j = 0; j < 9; j++) p.px(x + ((j + i + b) % 4 < 2 ? 0 : 1), y + 10 + j, j % 3 === 2 ? D : L);
  }
  // bell
  p.ball(8, y + 6, 6, 5, [D, L, H]);
  p.rect(2, y + 9, 13, 2, D);
  p.dither(4, y + 9, 9, 1, L, D);
  // glow spots
  p.px(5, y + 3, C.cyan); p.px(11, y + 4, C.cyan); p.px(8, y + 2, C.glint);
  // glasses & face
  p.rect(4, y + 6, 3, 2, C.ink); p.rect(9, y + 6, 3, 2, C.ink); p.rect(7, y + 6, 2, 1, C.ink);
  if (!bl) { p.px(5, y + 6, C.cyan); p.px(10, y + 6, C.cyan); }
  p.px(4, y + 9, PINK); p.px(12, y + 9, PINK);
  p.outline(0, 0, 16, 24);
};

const rock: NpcDraw = (p, b, bl) => {
  const S = C.g2, SD = C.g1, SL = C.g3;
  // legs
  p.rect(5, 20, 4, 3, SD); p.rect(11, 20, 4, 3, SD);
  // body
  p.ball(10, 14 + b, 8, 7, [SD, S, SL]);
  p.rect(3, 18 + b, 14, 2, SD);
  // cracks
  p.line(6, 13 + b, 8, 16 + b, SD); p.line(14, 15 + b, 15, 18 + b, SD);
  // head
  p.ball(10, 6 + b, 6, 5, [SD, S, SL]);
  // moss on top & shoulders
  p.rect(5, 1 + b, 10, 3, C.moss); p.rect(4, 3 + b, 3, 2, C.mossD); p.rect(12, 2 + b, 4, 2, C.mossD);
  p.px(7, 0 + b, C.moss); p.px(11, 0 + b, C.moss); p.speckle(5, 1 + b, 10, 3, C.mossD, 0.25, 3);
  p.rect(2, 10 + b, 4, 2, C.moss); p.rect(15, 11 + b, 3, 2, C.moss);
  p.px(13, 1 + b, PINK); // tiny flower
  // big hands
  p.ball(2, 16 + b, 2, 3, [SD, S, SL]); p.ball(18, 16 + b, 2, 3, [SD, S, SL]);
  // face: heavy brow, small eyes
  p.rect(6, 5 + b, 8, 1, SD);
  eyes(p, 8, 12, 6 + b, bl, C.amber);
  p.rect(8, 9 + b, 4, 1, SD);
  // wrench on belt
  p.rect(13, 17 + b, 4, 1, C.g4); p.px(17, 16 + b, C.g4); p.px(17, 18 + b, C.g4);
  p.outline(0, 0, 20, 24);
};

const moth: NpcDraw = (p, b, bl) => {
  const coat = C.purple, coatD = shade(C.purple, -0.35), coatL = shade(C.purple, 0.15);
  const fur = C.cream, furD = shade(C.cream, -0.25);
  // wings folded like a cape behind
  p.rect(1, 9 + b, 3, 14, shade(C.lav, -0.3)); p.rect(12, 9 + b, 3, 14, shade(C.lav, -0.4));
  p.px(2, 12 + b, C.amber); p.px(13, 13 + b, C.amber);
  // long coat
  p.rect(3, 10 + b, 10, 17 - b, coat);
  p.rect(10, 10 + b, 3, 17 - b, coatD);
  p.rect(3, 10 + b, 1, 17 - b, coatL);
  p.rect(7, 11 + b, 1, 15, coatD); // opening
  p.rect(4, 17 + b, 2, 1, coatD); p.rect(10, 17 + b, 2, 1, C.ink); // pockets
  p.px(8, 13 + b, C.hazard); p.px(8, 16 + b, C.hazard); // buttons
  // feet
  p.rect(5, 26, 2, 2, C.ink); p.rect(9, 26, 2, 2, C.ink);
  // fuzzy collar & head
  p.rect(4, 9 + b, 8, 2, fur); p.speckle(4, 9 + b, 8, 2, furD, 0.3, 5);
  p.ball(8, 6 + b, 4, 4, [furD, fur, fur]);
  // antennae (feathery)
  for (let i = 0; i < 4; i++) { p.px(5 - i, 2 + b - i, furD); p.px(4 - i, 2 + b - i, fur); p.px(11 + i, 2 + b - i, furD); p.px(12 + i, 2 + b - i, fur); }
  // big dark eyes
  p.rect(5, 5 + b, 2, bl ? 1 : 3, C.ink); p.rect(9, 5 + b, 2, bl ? 1 : 3, C.ink);
  if (!bl) { p.px(5, 5 + b, C.g3); p.px(9, 5 + b, C.g3); }
  p.outline(0, 0, 16, 28);
};

const frog: NpcDraw = (p, b, bl) => {
  const G = C.teal, GD = C.tealD, GL = shade(C.teal, 0.25);
  // feet
  p.rect(2, 20, 4, 2, GD); p.rect(10, 20, 4, 2, GD);
  // body with tiny uniform jacket
  p.ball(8, 16 + b, 5, 4, [GD, G, GL]);
  p.rect(4, 15 + b, 8, 4, C.blue); p.rect(10, 15 + b, 2, 4, C.blueD); p.px(6, 16 + b, C.hazard);
  // head
  p.ball(8, 11 + b, 6, 3, [GD, G, GL]);
  p.ball(5, 9 + b, 2, 2, [GD, GL, GL]); p.ball(11, 9 + b, 2, 2, [GD, GL, GL]);
  if (!bl) { p.rect(5, 9 + b, 1, 2, C.ink); p.rect(11, 9 + b, 1, 2, C.ink); } else { p.rect(4, 9 + b, 3, 1, GD); p.rect(10, 9 + b, 3, 1, GD); }
  p.rect(6, 13 + b, 4, 1, GD);
  // oversized customs cap
  p.rect(1, 3 + b, 14, 4, C.blue); p.rect(2, 2 + b, 12, 1, C.blue); p.rect(1, 6 + b, 14, 1, C.blueD);
  p.rect(0, 7 + b, 16, 1, C.ink); p.rect(6, 3 + b, 4, 2, C.hazard); p.px(7, 3 + b, C.glint);
  p.outline(0, 0, 16, 22);
};

const owl: NpcDraw = (p, b, bl) => {
  const F = C.brown, FD = shade(C.brown, -0.35), FL = shade(C.brown, 0.25);
  // talons
  p.rect(5, 22, 2, 2, C.hazardD); p.rect(9, 22, 2, 2, C.hazardD);
  // lab coat body
  p.ball(8, 16 + b, 6, 6, [shade(C.cream, -0.3), C.cream, C.cream]);
  p.rect(7, 12 + b, 2, 9, FL); p.speckle(7, 12 + b, 2, 9, F, 0.4, 2);
  p.rect(3, 15 + b, 2, 1, C.g3); p.px(11, 17 + b, C.cyan); // pocket pen
  // head
  p.ball(8, 7 + b, 7, 6, [FD, F, FL]);
  p.px(2, 1 + b, F); p.px(3, 2 + b, F); p.px(14, 1 + b, F); p.px(13, 2 + b, F); // ear tufts
  // facial disk
  p.ellipse(8, 8 + b, 5, 3, FL);
  // three eyes
  const ey = 7 + b;
  for (const ex of [4, 8, 12]) {
    p.ball(ex, ey + (ex === 8 ? -2 : 0), 1, 1, [C.hazardD, C.hazard, C.hazard]);
    if (!bl) p.px(ex, ey + (ex === 8 ? -2 : 0), C.ink);
    else p.rect(ex - 1, ey + (ex === 8 ? -2 : 0), 3, 1, FD);
  }
  // beak
  p.rect(7, 10 + b, 2, 2, C.amber); p.px(7, 11 + b, C.amberD);
  p.outline(0, 0, 16, 24);
};

const snail: NpcDraw = (p, b, bl) => {
  const body = '#d9b38c', bodyD = '#a07a5a';
  // foot
  p.rect(1, 17, 18, 4, bodyD); p.rect(2, 17, 16, 2, body);
  // shell (spiral)
  p.ball(12, 11 + b, 7, 7, [C.amberD, C.amber, shade(C.amber, 0.2)]);
  p.ellipse(12, 11 + b, 4, 4, C.amberD); p.ellipse(12, 11 + b, 3, 3, C.amber); p.ellipse(12, 11 + b, 1, 1, C.amberD);
  // body/head
  p.rect(2, 8 + b, 6, 10, body); p.rect(6, 8 + b, 2, 10, bodyD);
  // apron
  p.rect(2, 12 + b, 5, 5, C.cream); p.rect(2, 12 + b, 5, 1, C.red);
  // four eye stalks
  const st = [[2, 2], [4, 1], [6, 2], [8, 3]];
  for (const [x, y] of st) { p.rect(x, y + 2 + b, 1, 5 - y, bodyD); p.ball(x, y + 1 + b, 1, 1, [C.g4, C.cream, C.cream]); if (!bl) p.px(x, y + 1 + b, C.ink); }
  p.px(3, 10 + b, PINK); p.rect(3, 10 + b, 3, 1, bodyD);
  p.outline(0, 0, 20, 22);
};

const shroom: NpcDraw = (p, b, bl) => {
  const cap = C.red, capD = C.redD, capL = shade(C.red, 0.2);
  // feet
  p.rect(4, 24, 3, 2, C.brown); p.rect(9, 24, 3, 2, C.brown);
  // stalk body + vest
  p.rect(4, 12 + b, 8, 12 - b, C.cream); p.rect(10, 12 + b, 2, 12 - b, shade(C.cream, -0.25));
  p.rect(4, 15 + b, 3, 7, C.teal); p.rect(9, 15 + b, 3, 7, C.tealD); p.px(8, 17 + b, C.hazard);
  // arms
  p.rect(2, 15 + b, 2, 5, shade(C.cream, -0.15)); p.rect(12, 15 + b, 2, 5, shade(C.cream, -0.3));
  // coin in hand
  p.ball(13, 20 + b, 1, 1, [C.hazardD, C.hazard, C.glint]);
  // cap
  p.ball(8, 6 + b, 8, 5, [capD, cap, capL]);
  p.rect(0, 9 + b, 16, 2, capD);
  p.ellipse(4, 5 + b, 1, 1, C.cream); p.ellipse(10, 3 + b, 1, 1, C.cream); p.px(13, 7 + b, C.cream); p.px(7, 7 + b, C.cream);
  // face under cap
  eyes(p, 6, 10, 12 + b, bl);
  p.rect(7, 15 + b, 2, 1, shade(C.cream, -0.35));
  p.outline(0, 0, 16, 26);
};

const kid: NpcDraw = (p, b, bl) => {
  const K = C.cyan, KD = shade(C.cyan, -0.45), KL = shade(C.cyan, 0.4);
  p.rect(3, 14, 2, 2, KD); p.rect(8, 14, 2, 2, KD);
  p.ball(6, 11 + b, 4, 3, [KD, K, KL]);
  p.rect(3, 10 + b, 7, 2, C.hazard); // scarf
  p.ball(6, 5 + b, 5, 4, [KD, K, KL]);
  p.px(3, 0 + b, KD); p.px(9, 0 + b, KD); p.px(2, 1 + b, K); p.px(10, 1 + b, K);
  for (const [x, y] of [[3, 4], [5, 3], [7, 3], [9, 4]]) { if (bl) p.px(x, y + 1 + b, KD); else p.px(x, y + b, C.ink); }
  p.px(6, 7 + b, KD);
  p.outline(0, 0, 13, 17);
};

export const NPC_ART: Record<string, { w: number; h: number; draw: NpcDraw }> = {
  krrsh: { w: 24, h: 22, draw: crab },
  miravel: { w: 16, h: 24, draw: jelly },
  grumble: { w: 20, h: 24, draw: rock },
  silk: { w: 16, h: 28, draw: moth },
  pib: { w: 16, h: 22, draw: frog },
  quillix: { w: 16, h: 24, draw: owl },
  nonna: { w: 20, h: 22, draw: snail },
  ozzle: { w: 16, h: 26, draw: shroom },
  zix: { w: 13, h: 17, draw: kid },
};

export function makeNpcs(scene: Phaser.Scene) {
  for (const [id, a] of Object.entries(NPC_ART)) {
    makeSheet(scene, `npc_${id}`, a.w, a.h, 3, (p, f) => a.draw(p, f === 1 ? -1 : 0, f === 2));
    anim(scene, `npc_${id}_idle`, `npc_${id}`, [0, 0, 1, 1, 0, 0, 1, 1, 0, 2, 0, 1], 4);
    anim(scene, `npc_${id}_move`, `npc_${id}`, [0, 1], 8);
  }
}

// ------------------------------------------------------------------ captain portraits (24x24)
export function makeCaptainPortraits(scene: Phaser.Scene) {
  const species: Record<string, (p: Painter) => void> = {
    human: (p) => {
      p.rect(5, 17, 14, 7, C.blue); p.rect(15, 17, 4, 7, C.blueD);
      p.ball(12, 11, 6, 6, [C.skinD, C.skin, C.skin]);
      p.rect(6, 4, 12, 4, C.brown); p.rect(5, 6, 3, 5, C.brown);
      eyes(p, 10, 14, 10, false); p.px(8, 13, PINK); p.px(16, 13, PINK);
      p.rect(4, 3, 16, 2, C.g1); p.rect(10, 2, 4, 1, C.hazard);
    },
    lizard: (p) => {
      p.rect(5, 17, 14, 7, C.rust); p.rect(15, 17, 4, 7, C.rustD);
      p.ball(12, 11, 6, 6, [C.mossD, C.moss, shade(C.moss, 0.25)]);
      p.rect(15, 11, 5, 4, C.moss); p.rect(15, 14, 5, 1, C.mossD);
      p.px(10, 9, C.hazard); p.px(14, 9, C.hazard); p.px(10, 10, C.ink); p.px(14, 10, C.ink);
      p.px(8, 5, C.mossD); p.px(11, 4, C.mossD); p.px(14, 5, C.mossD);
    },
    squid: (p) => {
      p.rect(5, 17, 14, 7, C.teal); p.rect(15, 17, 4, 7, C.tealD);
      for (let i = 0; i < 4; i++) p.rect(7 + i * 3, 14, 2, 6, C.magenta);
      p.ball(12, 9, 7, 6, [shade(C.magenta, -0.4), C.magenta, shade(C.magenta, 0.3)]);
      eyes(p, 9, 15, 9, false);
      p.px(12, 4, C.glint);
    },
    bear: (p) => {
      p.rect(4, 17, 16, 7, C.g2); p.rect(15, 17, 5, 7, C.g1);
      p.ball(12, 11, 7, 6, [shade(C.brown, -0.3), C.brown, shade(C.brown, 0.2)]);
      p.ball(6, 5, 2, 2, [shade(C.brown, -0.3), C.brown, C.brown]); p.ball(18, 5, 2, 2, [shade(C.brown, -0.3), C.brown, C.brown]);
      p.ellipse(12, 13, 3, 2, C.cream); p.rect(11, 12, 2, 1, C.ink);
      eyes(p, 9, 15, 9, false);
    },
  };
  for (const [k, fn] of Object.entries(species)) {
    makeSheet(scene, `cap_${k}`, 24, 24, 1, (p) => { fn(p); p.outline(0, 0, 24, 24); });
  }
}
