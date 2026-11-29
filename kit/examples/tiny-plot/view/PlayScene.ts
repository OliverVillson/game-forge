/**
 * Tiny Plot view. It shows the house-style screen pattern:
 *  - the world fills the whole 480x270 screen
 *  - a minimal HUD: HudChips top-left, IconButtons top-right
 *  - everything else (shop, seeds) lives in Drawers that are closed by default
 *  - lighting: dim ambient, warm lamp lights, drop shadows under objects
 */
import Phaser from 'phaser';
import { Simulation, type GameEvent } from '../../../src/kit/sim';
import { Bar, Button, Drawer, HudChip, IconButton, SimScene, TileLayer, addShadow, popup, sfx, tex, text, tileCursor, toast, theme } from '../../../src/kit/view';
import { CROP_KINDS, cropStage, game, type CropKind, type State } from '../sim';
import N from '../numbers.json';

const T = 16;
// Centre the plot in the world.
const PLOT_X = Math.round((480 - N.plot.w * T) / 2);
const PLOT_Y = Math.round((270 - N.plot.h * T) / 2) + 8;

export class PlayScene extends SimScene<State> {
  private ground!: TileLayer;
  private crops!: TileLayer;
  private cursor!: () => { x: number; y: number } | null;
  private money!: HudChip;
  private clockChip!: HudChip;
  private seedsChip!: HudChip;
  private energy!: Bar;
  private seedKind: CropKind = 'turnip';
  private shop!: Drawer;

  constructor() {
    super('Play');
  }

  makeSim() {
    return new Simulation(game, Date.now() % 100000);
  }

  build() {
    const { w, h } = N.plot;
    // World: grass everywhere, the plot in the middle, a shed and two lamps.
    const grass = new TileLayer(this, Math.ceil(480 / T), Math.ceil(270 / T), { depth: -2 });
    grass.sync(() => 'tile_grass');
    this.ground = new TileLayer(this, w, h, { x: PLOT_X, y: PLOT_Y, depth: -1 });
    this.crops = new TileLayer(this, w, h, { x: PLOT_X, y: PLOT_Y, depth: 1 });
    this.cursor = tileCursor(this, this.ground);
    const shed = this.add.image(PLOT_X - 40, PLOT_Y + 20, tex(this, 'shed', 32, 40)).setOrigin(0.5, 1).setDepth(PLOT_Y + 20);
    addShadow(shed);
    for (const [lx, ly] of [[PLOT_X - 12, PLOT_Y - 4], [PLOT_X + w * T + 12, PLOT_Y + h * T]]) {
      const lamp = this.add.image(lx, ly, tex(this, 'lamp_post', 8, 24)).setOrigin(0.5, 1).setDepth(ly);
      addShadow(lamp);
      this.lighting.addLight({ x: lx, y: ly - 20, radius: 70, color: 0xffc070, intensity: 0.9, flicker: 0.06 });
    }

    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.shop.isOpen) return;
      const c = this.ground.pick(p.worldX, p.worldY);
      if (!c) return;
      const r = this.sim.send({ type: 'act', x: c.x, y: c.y, kind: this.seedKind });
      if (!r.ok) { toast(this, r.error, theme.bad); sfx.play('error'); }
    });

    // Minimal HUD: three chips top-left, icon buttons top-right.
    this.clockChip = new HudChip(this, 4, 4, 'icon_clock');
    this.money = new HudChip(this, 4, 19, 'icon_coin');
    this.seedsChip = new HudChip(this, 4, 34, 'icon_seed');
    this.energy = new Bar(this, 4, 50, 48, 4, 0x8fd16a).setScrollFactor(0).setDepth(6000);
    new IconButton(this, 480 - 20, 4, 'icon_shop', 'Shop', () => this.shop.toggle(), { hotkey: 'S' });
    new IconButton(this, 480 - 40, 4, 'icon_seed', 'Switch seed', () => this.cycleSeed(), { hotkey: 'Q' });
    new IconButton(this, 480 - 60, 4, 'icon_sell', 'Sell basket', () => this.sim.send({ type: 'sell' }), { hotkey: 'E' });
    new IconButton(this, 480 - 80, 4, 'icon_sleep', 'Sleep', () => this.sim.send({ type: 'sleep' }), { hotkey: 'Z' });

    // Shop: closed until opened.
    this.shop = new Drawer(this, { title: 'Shop', side: 'right', w: 170 });
    let y = 4;
    for (const k of CROP_KINDS) {
      const d = N.crops[k];
      this.shop.content.add(new Button(this, 6, y, `${k} seeds x5  ${d.seedCost * 5}g`, () => this.buy({ type: 'buySeeds', kind: k, count: 5 }), { w: 158 }));
      y += 18;
    }
    for (const [id, u] of Object.entries(N.upgrades)) {
      this.shop.content.add(text(this, 6, y + 2, u.label, { size: 8, wrap: 158, color: theme.textDim }));
      this.shop.content.add(new Button(this, 6, y + 24, `Buy  ${u.cost}g`, () => this.buy({ type: 'buyUpgrade', id: id as 'bigCan' }), { w: 158 }));
      y += 44;
    }
  }

  private cycleSeed() {
    const i = (CROP_KINDS.indexOf(this.seedKind) + 1) % CROP_KINDS.length;
    this.seedKind = CROP_KINDS[i];
    toast(this, `Planting ${this.seedKind}`);
  }

  private buy(cmd: Parameters<Simulation<State>['send']>[0]) {
    const r = this.sim.send(cmd);
    if (!r.ok) { toast(this, r.error, theme.bad); sfx.play('error'); }
  }

  onSimEvent(e: GameEvent) {
    const at = (x: unknown, y: unknown) => ({ x: PLOT_X + (x as number) * T + 8, y: PLOT_Y + (y as number) * T });
    switch (e.type) {
      case 'tilled': case 'planted': sfx.play('plant'); break;
      case 'watered': sfx.play('water'); break;
      case 'harvested': { sfx.play('harvest'); const p = at(e.x, e.y); popup(this, p.x, p.y, `+1 ${e.kind}`); break; }
      case 'sold': sfx.play('coin'); popup(this, 40, 26, `+${e.amount}g`); this.cameras.main.shake(80, 0.004); break;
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
    this.clockChip.setValue(`Day ${c.day} ${c.label}${this.speed === 0 ? ' II' : this.speed > 1 ? ` x${this.speed}` : ''}`);
    this.money.setValue(`${s.money}g`);
    this.seedsChip.setValue(`${this.seedKind} ${s.seeds[this.seedKind]}`);
    this.energy.setValue(s.energy / N.maxEnergy);
  }
}
