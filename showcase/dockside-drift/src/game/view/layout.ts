/** World layout of Rustwater Port (pixels, world space). */
import type { BuildingId } from '../sim/data';
import type { Spot } from '../sim/npcs';

export const WORLD_W = 768;
export const WORLD_H = 480;
export const WALL_H = 104;

export type ShopId = 'office' | 'board' | 'cantina' | 'market' | 'shipyard' | 'upgrade' | 'lab';
/** Shopfronts: x, width, height; bottom edge sits at `base`. Door = interaction point. */
export const SHOPS: Record<ShopId, { x: number; w: number; h: number; base: number; label: string; key: string }> = {
  office: { x: 22, w: 84, h: 76, base: 114, label: 'Port Office', key: 'O' },
  board: { x: 122, w: 44, h: 52, base: 132, label: 'Contract Board', key: 'C' },
  cantina: { x: 180, w: 96, h: 80, base: 114, label: 'Cantina', key: 'H' },
  market: { x: 290, w: 90, h: 70, base: 114, label: 'Market', key: 'K' },
  shipyard: { x: 394, w: 100, h: 82, base: 114, label: 'Shipyard', key: 'Y' },
  upgrade: { x: 506, w: 98, h: 78, base: 114, label: 'Upgrade Bay', key: 'U' },
  lab: { x: 618, w: 98, h: 80, base: 114, label: 'R&D Lab', key: 'R' },
};

/** Port upgrade lots on the deck. */
export const LOTS: Record<Exclude<BuildingId, 'rdlab' | 'neonsign'>, { x: number; y: number; w: number; h: number }> = {
  repairbay: { x: 10, y: 144, w: 64, h: 52 },
  fueldepot: { x: 82, y: 144, w: 64, h: 52 },
  warehouse: { x: 10, y: 214, w: 64, h: 52 },
  lounge: { x: 82, y: 214, w: 64, h: 52 },
  bribedesk: { x: 10, y: 284, w: 64, h: 44 },
};
export const NEON_SIGN = { x: 108, y: 6, w: 72, h: 26 };

export const PAD_W = 104;
export const PAD_H = 72;
export function padPos(i: number) {
  const col = i % 4, row = Math.floor(i / 4);
  return { x: 236 + col * 130, y: 186 + row * 118 };
}

export const SPOTS: Record<Spot, { x: number; y: number }> = {
  board: { x: 172, y: 140 },
  office: { x: 64, y: 128 },
  cantina: { x: 236, y: 128 },
  market: { x: 352, y: 126 },
  shipyard: { x: 470, y: 128 },
  upgrade: { x: 566, y: 128 },
  lab: { x: 690, y: 128 },
  pads: { x: 436, y: 254 },
  plaza: { x: 110, y: 420 },
  window: { x: 744, y: 126 },
  customs: { x: 96, y: 360 },
  vent: { x: 186, y: 300 },
};

export const VENTS = [{ x: 186, y: 282 }, { x: 742, y: 420 }, { x: 170, y: 458 }, { x: 560, y: 244 }];

/** Charter restoration spots. */
export const CHARTER_POS: Record<string, { x: number; y: number }> = {
  planters: { x: 150, y: 380 },
  arch: { x: 432, y: 150 },
  plaza: { x: 20, y: 336 },
  crane: { x: 700, y: 400 },
  clinic: { x: 26, y: 410 },
  dome: { x: 742, y: 40 },
  lanterns: { x: 110, y: 345 },
};
