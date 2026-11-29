import { Simulation, type GameEvent } from '../../../src/kit/sim';
import { Bar, Button, type PixelText, Panel, SimScene, TileLayer, popup, sfx, tex, text, tileCursor, toast, theme } from '../../../src/kit/view';
import { CROP_KINDS, cropStage, game, type CropKind, type State } from '../sim';
import N from '../numbers.json';

const T = 16;
const PLOT_X = 32;
const PLOT_Y = 48;

export class PlayScene extends SimScene<State> {
  private ground!: TileLayer;
  private crops!: TileLayer;
  private cursor!: () => { x: number; y: number } | null;
  private hud!: PixelText;
  private energy!: Bar;
  private seedKind: CropKind = 'turnip';
  private seedBtn!: Button;
  private shop?: Panel;

  constructor() {
    super('Play');
  }

  makeSim() {
    return new Simulation(game, Date.now() % 100000);
  }

  build() {
    const { w, h } = N.plot;
    // Grass border around the plot.
    const grass = new TileLayer(this, Math.ceil(480 / T), Math.ceil(270 / T), { depth: -2 });
    grass.sync(() => 'tile_grass');
    this.ground = new TileLayer(this, w, h, { x: PLOT_X, y: PLOT_Y, depth: -1 });
    this.crops = new TileLayer(this, w, h, { x: PLOT_X, y: PLOT_Y, depth: 1 });
    this.cursor = tileCursor(this, this.ground);

    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.shop) return;
      const c = this.ground.pick(p.worldX, p.worldY);
      if (!c) return;
      const r = this.sim.send({ type: 'act', x: c.x, y: c.y, kind: this.seedKind });
      if (!r.ok) { toast(this, r.error, theme.bad); sfx.play('error'); }
    });

    // HUD panel on the right.
    const hx = PLOT_X + w * T + 16;
    new Panel(this, hx, 8, 480 - hx - 8, 254);
    this.hud = text(this, hx + 6, 14, '', { size: 8 });
    text(this, hx + 6, 96, 'Energy', { size: 6, color: theme.textDim });
    this.energy = new Bar(this, hx + 6, 104, 480 - hx - 20, 6, 0x8fd16a);
    const bw = 480 - hx - 20;
    this.seedBtn = new Button(this, hx + 6, 120, '', () => this.cycleSeed(), { w: bw });
    new Button(this, hx + 6, 138, 'Sell basket', () => this.sim.send({ type: 'sell' }), { w: bw });
    new Button(this, hx + 6, 156, 'Shop', () => this.toggleShop(), { w: bw });
    new Button(this, hx + 6, 174, 'Sleep', () => this.sim.send({ type: 'sleep' }), { w: bw });
    text(this, hx + 6, 196, 'Click soil to till,\nplant, water and\nharvest.', { size: 6, color: theme.textDim });
    text(this, PLOT_X, 20, 'TINY PLOT', { size: 12, bold: true, color: '#e0a040' });
    this.cycleSeed(0);
  }

  private cycleSeed(step = 1) {
    const i = (CROP_KINDS.indexOf(this.seedKind) + step) % CROP_KINDS.length;
    this.seedKind = CROP_KINDS[i];
    this.seedBtn.setLabel(`Seed: ${this.seedKind}`);
  }

  private toggleShop() {
    if (this.shop) { this.shop.destroy(); this.shop = undefined; this.modalPause = false; return; }
    this.modalPause = true;
    const p = new Panel(this, 120, 60, 200, 130);
    p.add(text(this, 8, 6, 'SHOP', { size: 10, bold: true, color: '#e0a040' }));
    let y = 24;
    for (const k of CROP_KINDS) {
      const d = N.crops[k];
      p.add(new Button(this, 8, y, `${k} seeds x5  ${d.seedCost * 5}g`, () => this.buy({ type: 'buySeeds', kind: k, count: 5 }), { w: 184 }));
      y += 18;
    }
    for (const [id, u] of Object.entries(N.upgrades)) {
      p.add(new Button(this, 8, y, `${u.label}  ${u.cost}g`, () => this.buy({ type: 'buyUpgrade', id: id as 'bigCan' }), { w: 184, size: 6 }));
      y += 18;
    }
    p.add(new Button(this, 8, 108, 'Close', () => this.toggleShop(), { w: 184 }));
    p.setDepth(9000);
    this.shop = p;
  }

  private buy(cmd: Parameters<Simulation<State>['send']>[0]) {
    const r = this.sim.send(cmd);
    if (!r.ok) { toast(this, r.error, theme.bad); sfx.play('error'); }
  }

  onSimEvent(e: GameEvent) {
    const at = (x: unknown, y: unknown) => ({ x: PLOT_X + (x as number) * T + 8, y: PLOT_Y + (y as number) * T });
    switch (e.type) {
      case 'tilled': sfx.play('plant'); break;
      case 'planted': sfx.play('plant'); break;
      case 'watered': sfx.play('water'); break;
      case 'harvested': { sfx.play('harvest'); const p = at(e.x, e.y); popup(this, p.x, p.y, `+1 ${e.kind}`); break; }
      case 'sold': sfx.play('coin'); toast(this, `Sold for ${e.amount}g`, theme.good); this.cameras.main.shake(80, 0.004); break;
      case 'bought': sfx.play('coin'); break;
      case 'upgraded': sfx.play('levelup'); toast(this, 'Upgrade bought!', theme.good); break;
      case 'dayStart': sfx.play('day'); toast(this, `Day ${e.day}`); break;
      case 'won': sfx.play('levelup'); toast(this, 'You earned 1000g. You win!', theme.good); break;
    }
  }

  draw() {
    const s = this.sim.state;
    this.ground.sync((x, y) => {
      const c = s.plot[y][x];
      if (!c.tilled) return 'tile_grass_plot';
      return c.crop?.watered ? 'tile_soil_wet' : 'tile_soil';
    });
    this.crops.sync((x, y) => {
      const c = s.plot[y][x].crop;
      return c ? `crop_${c.kind}_${cropStage(c)}` : null;
    });
    this.cursor();
    const c = this.sim.clock;
    this.hud.setText([
      `Day ${c.day}  ${c.label}`,
      `${c.season}`,
      '',
      `Money  ${s.money}g`,
      `Seeds  ${CROP_KINDS.map((k) => s.seeds[k]).join('/')}`,
      `Basket ${CROP_KINDS.map((k) => s.basket[k]).join('/')}`,
      this.speed === 0 ? 'PAUSED' : `Speed ${this.speed}x`,
    ].join('\n'));
    this.energy.setValue(s.energy / N.maxEnergy);
  }
}

// Make placeholder art obvious in screenshots until real sprites exist.
export function placeholderKeys() {
  return ['tile_grass', 'tile_grass_plot', 'tile_soil', 'tile_soil_wet', ...CROP_KINDS.flatMap((k) => [0, 1, 2, 3].map((i) => `crop_${k}_${i}`))];
}
void tex;
