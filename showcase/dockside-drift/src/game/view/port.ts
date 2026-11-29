/**
 * The main play scene: the walkable port, ships on pads with launch/dock
 * animations, neighbours on their schedules, HUD, windows and event cards.
 */
import Phaser from 'phaser';
import { SimScene } from '../../kit/view/simscene';
import { saveGame } from '../../kit/view/save';
import { Simulation, type GameEvent } from '../../kit/sim';
import { game } from '../sim';
import type { State, Ship } from '../sim/state';
import { BUILDINGS, LOCS, CARGO, RESEARCH_BY_ID, giftName, type BuildingId } from '../sim/data';
import { NPCS, NPC_IDS, npcVisible, spotAt, type NpcId } from '../sim/npcs';
import { makeAllArt } from './art';
import { ensureShipTexture, SHIP_SIZE } from './art/ships';
import { audio } from './audio';
import { C, hex } from './paint';
import { CHARTER_POS, LOTS, NEON_SIGN, PAD_H, PAD_W, SHOPS, SPOTS, VENTS, WALL_H, WORLD_H, WORLD_W, padPos, type ShopId } from './layout';
import { COL, T, fmt, hideTip, pinUi } from './ui';
import { Hud } from './hud';
import { Feed } from './feed';
import { EventCard } from './windows/eventcard';
import { DialogBox } from './windows/dialog';
import { makeWindows, type Windows } from './windows';

interface ShipView {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  flames: Phaser.GameObjects.Image[];
  key: string;
  state: 'docked' | 'launching' | 'away' | 'landing';
  t: number;
  label: ReturnType<typeof T>;
}
interface Interactable { id: string; x: number; y: number; r: number; label: string; act: () => void; visible?: () => boolean }

export class PortScene extends SimScene<State> {
  player!: Phaser.GameObjects.Sprite;
  playerDir: 'down' | 'up' | 'side' = 'down';
  keys!: Record<string, Phaser.Input.Keyboard.Key>;
  moveTarget: { x: number; y: number; then?: () => void } | null = null;
  solids: Phaser.Geom.Rectangle[] = [];
  interactables: Interactable[] = [];
  near: Interactable | null = null;
  prompt!: Phaser.GameObjects.Container;
  promptText!: ReturnType<typeof T>;
  npcSprites: Partial<Record<NpcId, Phaser.GameObjects.Sprite>> = {};
  shipViews = new Map<number, ShipView>();
  pads: Phaser.GameObjects.Image[] = [];
  padTape: Phaser.GameObjects.Image[] = [];
  padLights: Phaser.GameObjects.Sprite[][] = [];
  buildingSprites: Partial<Record<string, Phaser.GameObjects.Image>> = {};
  charterSprites: Record<string, Phaser.GameObjects.GameObject[]> = {};
  stars!: Phaser.GameObjects.TileSprite;
  starsFar!: Phaser.GameObjects.TileSprite;
  giant!: Phaser.GameObjects.Image;
  hook!: Phaser.GameObjects.Image;
  hud!: Hud;
  feed!: Feed;
  card!: EventCard;
  dialog!: DialogBox;
  win!: Windows;
  arrow!: Phaser.GameObjects.Image;
  elapsed = 0;
  lastDay = 1;
  festival!: Phaser.GameObjects.Image;

  constructor() {
    super('Port');
    this.dayAmbient = 0xf2ece2;
    this.duskAmbient = 0xe0965a;
    this.nightAmbient = 0x2c2a52;
    this.vignette = 0.45;
  }

  makeSim() {
    const seed = Math.floor(Date.now() % 1_000_000);
    return new Simulation(game, seed);
  }

  /** Send a command; show the refusal reason as a toast. */
  send(cmd: { type: string; [k: string]: unknown }) {
    const r = this.sim.send(cmd);
    if (!r.ok) {
      this.feed.push(capitalize(r.error), 'bad');
      audio.play('error');
    }
    this.refreshUi();
    return r.ok;
  }

  get s() { return this.sim.state; }
  get textSpeed() { return audio.settings.textSpeed; }

  build() {
    if (new URLSearchParams(location.search).has('test')) (window as any).__phaser = this.game;
    makeAllArt(this);
    audio.unlock();
    audio.setMood('day');
    this.input.on('pointerdown', () => audio.unlock());
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);
    this.buildWorld();
    this.buildPlayer();
    this.buildNpcs();
    this.hud = new Hud(this);
    this.feed = new Feed(this);
    this.card = new EventCard(this);
    this.dialog = new DialogBox(this);
    this.win = makeWindows(this);
    this.buildPrompt();
    this.arrow = this.add.image(0, 0, 'arrow').setDepth(3990).setVisible(false);
    this.setupInput();
    this.lastDay = this.sim.clock.day;
    this.events.on('winchange', () => this.updateModal());
    window.addEventListener('beforeunload', this.onUnload);
    this.events.once('shutdown', () => window.removeEventListener('beforeunload', this.onUnload));
    if (!this.s.tutorial.done && this.s.tutorial.step === 0) this.time.delayedCall(600, () => this.tutorialIntro());
    else this.feed.push(`Welcome back to ${this.s.portName}. Day ${this.sim.clock.day}.`, 'info');
  }

  onUnload = () => {
    if (!new URLSearchParams(location.search).has('test')) saveGame(this.sim);
  };

  // ------------------------------------------------------------------ world
  buildWorld() {
    this.add.image(0, 0, 'floor').setOrigin(0).setDepth(0);
    this.starsFar = this.add.tileSprite(22, 12, WORLD_W - 44, 46, 'stars_far').setOrigin(0).setDepth(1);
    this.stars = this.add.tileSprite(22, 12, WORLD_W - 44, 46, 'stars').setOrigin(0).setDepth(1.1);
    this.giant = this.add.image(560, 40, 'giant').setDepth(1.2);
    this.add.image(0, 0, 'wall').setOrigin(0).setDepth(3);
    this.lighting.addLight({ x: 384, y: 30, radius: 260, color: 0x6070b0, intensity: 0.35 });

    // shopfronts
    for (const [id, sh] of Object.entries(SHOPS) as [ShopId, (typeof SHOPS)[ShopId]][]) {
      const key = id === 'lab' ? 'shop_lab_lot' : `shop_${id}`;
      const img = this.add.image(sh.x, sh.base, key).setOrigin(0, 1).setDepth(100 + sh.base);
      this.buildingSprites[id] = img;
      this.solids.push(new Phaser.Geom.Rectangle(sh.x, sh.base - 14, sh.w, 14));
      const doorX = sh.x + sh.w / 2;
      this.interactables.push({ id: `shop_${id}`, x: doorX, y: sh.base + 8, r: 26, label: sh.label, act: () => this.openShop(id) });
      if (id !== 'board') {
        this.lighting.addLight({ x: doorX, y: sh.base - 20, radius: 46, color: id === 'lab' ? 0x4ff0ff : id === 'cantina' ? 0xff8a5a : 0xffb347, intensity: 0.55, flicker: 0.04 });
      }
    }
    this.solids.push(new Phaser.Geom.Rectangle(0, 0, WORLD_W, WALL_H + 8));
    // neon sign (port upgrade) above the board
    const ns = this.add.sprite(NEON_SIGN.x, NEON_SIGN.y, 'neonsign', 0).setOrigin(0).setDepth(3.5);
    this.buildingSprites.neonsign = ns as any;

    // lots
    for (const [id, l] of Object.entries(LOTS) as [keyof typeof LOTS, (typeof LOTS)[keyof typeof LOTS]][]) {
      const img = this.add.image(l.x, l.y + l.h, 'lot_empty').setOrigin(0, 1).setDepth(100 + l.y + l.h);
      this.buildingSprites[id] = img;
      this.solids.push(new Phaser.Geom.Rectangle(l.x + 2, l.y + l.h - 16, l.w - 4, 14));
      this.interactables.push({ id: `lot_${id}`, x: l.x + l.w / 2, y: l.y + l.h + 6, r: 24, label: BUILDINGS[id].name, act: () => this.openLot(id) });
    }

    // pads
    for (let i = 0; i < 8; i++) {
      const p = padPos(i);
      this.pads.push(this.add.image(p.x, p.y, 'pad').setDepth(5));
      this.padTape.push(this.add.image(p.x, p.y, 'pad_tape').setDepth(6).setVisible(false));
      const lights: Phaser.GameObjects.Sprite[] = [];
      for (const [dx, dy] of [[-PAD_W / 2 + 3, -PAD_H / 2 + 3], [PAD_W / 2 - 4, -PAD_H / 2 + 3], [-PAD_W / 2 + 3, PAD_H / 2 - 4], [PAD_W / 2 - 4, PAD_H / 2 - 4]]) {
        lights.push(this.add.sprite(p.x + dx, p.y + dy, 'edgelight', 0).setDepth(6));
      }
      this.padLights.push(lights);
      this.lighting.addLight({ x: p.x, y: p.y, radius: 40, color: 0xffb347, intensity: 0.35 });
      const idx = i;
      this.interactables.push({ id: `pad_${i}`, x: p.x, y: p.y + 10, r: 34, label: '', act: () => this.openPad(idx) });
    }
    // crane between pad rows (with moving hook)
    const crane = this.add.image(744, 380, 'crane').setOrigin(0.5, 1).setDepth(100 + 380);
    this.solids.push(new Phaser.Geom.Rectangle(722, 368, 10, 12), new Phaser.Geom.Rectangle(756, 368, 10, 12));
    void crane;
    this.hook = this.add.image(744, 290, 'hook').setOrigin(0.5, 0).setDepth(100 + 379);
    // container stacks
    const stacks: [number, number, string][] = [[214, 470, 'stack_a'], [268, 474, 'stack_b'], [330, 470, 'stack_c'], [600, 474, 'stack_a'], [650, 472, 'stack_b'], [702, 476, 'stack_c'], [196, 230, 'stack_c'], [754, 250, 'stack_c']];
    for (const [x, y, k] of stacks) {
      this.add.image(x, y, k).setOrigin(0.5, 1).setDepth(100 + y);
      const w = k === 'stack_c' ? 18 : 34;
      this.solids.push(new Phaser.Geom.Rectangle(x - w / 2, y - 10, w, 10));
    }
    for (const [x, y] of [[372, 468], [384, 470], [540, 472], [176, 130]]) { this.add.image(x, y, 'barrel').setOrigin(0.5, 1).setDepth(100 + y); }
    for (const [x, y] of [[396, 462], [520, 466], [560, 470]]) this.add.image(x, y, 'crate').setOrigin(0.5, 1).setDepth(100 + y);
    // lamp posts along the walkway with warm sodium light
    for (const x of [116, 286, 390, 502, 614, 760]) {
      this.add.image(x, 154, 'lamp').setOrigin(0.5, 1).setDepth(100 + 154);
      this.lighting.addLight({ x, y: 124, radius: 58, color: 0xffb347, intensity: 0.8, flicker: 0.05 });
      this.solids.push(new Phaser.Geom.Rectangle(x - 2, 150, 4, 4));
    }
    for (const [x, y] of [[166, 440], [24, 470]]) { this.add.image(x, y, 'lamp').setOrigin(0.5, 1).setDepth(100 + y); this.lighting.addLight({ x, y: y - 30, radius: 56, color: 0xffb347, intensity: 0.75, flicker: 0.05 }); }
    // customs kiosk and benches in the plaza
    this.add.image(96, 352, 'kiosk').setOrigin(0.5, 1).setDepth(100 + 352);
    this.solids.push(new Phaser.Geom.Rectangle(84, 340, 26, 12));
    this.lighting.addLight({ x: 96, y: 336, radius: 34, color: 0x4ff0ff, intensity: 0.5 });
    this.add.image(60, 444, 'bench').setOrigin(0.5, 1).setDepth(100 + 444);
    this.add.image(744, 132, 'bench').setOrigin(0.5, 1).setDepth(100 + 132);
    // steam vents
    for (const v of VENTS) {
      this.add.image(v.x, v.y, 'vent').setDepth(7);
      this.add.particles(v.x, v.y - 2, 'puff', {
        lifespan: 2200, speedY: { min: -14, max: -8 }, speedX: { min: -3, max: 4 }, scale: { start: 0.6, end: 2.2 },
        alpha: { start: 0.55, end: 0 }, frequency: 420, quantity: 1,
      }).setDepth(100 + v.y + 40);
    }
    // charter restorations: covered by tarps until restored
    for (const [id, pos] of Object.entries(CHARTER_POS)) {
      this.charterSprites[id] = [];
      const tarp = this.add.image(pos.x + 20, pos.y + 20, 'tarp').setOrigin(0.5, 1).setDepth(100 + pos.y + 20);
      if (id === 'arch' || id === 'dome' || id === 'lanterns') tarp.setVisible(false);
      this.charterSprites[id].push(tarp);
    }
    // festival bunting
    this.festival = this.add.image(400, 140, 'lanterns').setDepth(100 + 160).setScale(4, 1).setVisible(false);
  }

  buildPlayer() {
    this.player = this.add.sprite(260, 150, 'player', 0).setOrigin(0.5, 1);
    this.add.image(0, 0, 'shadow').setName('pshadow');
    this.cameras.main.startFollow(this.player, true, 0.15, 0.15);
    this.lighting.addLight({ follow: this.player, offsetY: -12, radius: 34, color: 0xfff0d0, intensity: 0.35 });
  }

  buildNpcs() {
    for (const id of NPC_IDS) {
      const spot = SPOTS[spotAt(id, this.sim.clock.hour24)];
      const off = npcOffset(id);
      const sp = this.add.sprite(spot.x + off.x, spot.y + off.y, `npc_${id}`, 0).setOrigin(0.5, 1);
      sp.play(`npc_${id}_idle`);
      sp.anims.setProgress(Math.random());
      this.npcSprites[id] = sp;
      this.interactables.push({ id: `npc_${id}`, x: 0, y: 0, r: 18, label: `Talk to ${NPCS[id].name}`, act: () => this.dialog.talk(id), visible: () => npcVisible(this.s, id) });
    }
  }

  buildPrompt() {
    const g = this.add.graphics();
    this.promptText = T(this, 4, 3, '');
    this.prompt = this.add.container(0, 0, [g, this.promptText]).setDepth(5900).setVisible(false);
    (this.prompt as any).g = g;
  }

  setupInput() {
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,ENTER') as any;
    kb.on('keydown-E', () => this.tryInteract());
    kb.on('keydown-ESC', () => this.onEsc());
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.anyModal() || over.length) return;
      const wx = p.worldX, wy = p.worldY;
      // clicked on an interactable?
      for (const it of this.interactables) {
        if (it.visible && !it.visible()) continue;
        const pos = this.itPos(it);
        if (Phaser.Math.Distance.Between(wx, wy, pos.x, pos.y - 6) < Math.max(14, it.r * 0.8)) {
          this.moveTarget = { x: pos.x, y: Math.max(pos.y, WALL_H + 20), then: () => it.act() };
          return;
        }
      }
      this.moveTarget = { x: wx, y: wy };
    });
  }

  itPos(it: Interactable) {
    if (it.id.startsWith('npc_')) {
      const sp = this.npcSprites[it.id.slice(4) as NpcId]!;
      return { x: sp.x, y: sp.y + 4 };
    }
    return { x: it.x, y: it.y };
  }

  anyModal() {
    return this.win.anyOpen() || this.card.isOpen || this.dialog.isOpen;
  }
  updateModal() {
    this.modalPause = this.win.anyPausing() || this.card.isOpen || this.dialog.isOpen;
    this.hud.refresh();
  }

  onEsc() {
    hideTip();
    if (this.dialog.isOpen) { this.dialog.close(); return; }
    if (this.card.isOpen) return;
    if (this.win.closeTop()) return;
    this.win.open('menu');
  }

  tryInteract() {
    if (this.dialog.isOpen) { this.dialog.advance(); return; }
    if (this.anyModal()) return;
    if (this.near) this.near.act();
  }

  openShop(id: ShopId) {
    switch (id) {
      case 'board': this.win.open('board'); break;
      case 'office': this.win.open('office'); break;
      case 'cantina': this.win.open('cantina'); break;
      case 'market': this.win.open('market'); break;
      case 'shipyard': this.win.open('shipyard'); break;
      case 'upgrade': this.win.open('upgrade'); break;
      case 'lab':
        if (this.s.buildings.rdlab) this.win.open('research');
        else this.win.open('office', 'build');
        break;
    }
  }
  openLot(id: BuildingId) {
    this.win.open('office', 'build');
    if (this.s.buildings[id]) this.feed.push(`${BUILDINGS[id].name}: ${BUILDINGS[id].desc}`, 'info');
  }
  openPad(i: number) {
    const ship = this.s.ships.find((x) => x.berth === i);
    if (i >= this.s.berths) { this.win.open('office', 'berths'); return; }
    if (ship) this.win.open('fleet', ship.id);
    else this.win.open('shipyard');
  }

  tutorialIntro() {
    this.dialog.show('krrsh', [
      'Krrsh: Welcome to Rustwater Port, new boss! I am Krrsh, dockmaster. Four arms, all of them at your service.',
      'Krrsh: You own two berths and one ship: Old Bessie. She is held together by rust and optimism.',
      'Krrsh: Let us make some credits. Walk to the Contract Board (or press C) and send Bessie on the marked job.',
      'Krrsh: (Walk with WASD or arrows, or click the deck. E to interact. Space pauses, 1/2/3 change speed. Esc closes things.)',
    ], () => { if (!this.s.tutorial.done) this.send({ type: 'tutNext' }); }, true);
  }

  // ------------------------------------------------------------------ events from the sim
  onSimEvent(e: GameEvent) {
    const s = this.s;
    switch (e.type) {
      case 'launch': {
        audio.play('whoosh');
        break;
      }
      case 'dock': {
        const ship = s.ships.find((x) => x.id === e.shipId);
        const payout = e.payout as number;
        this.feed.push(`${ship?.name ?? 'Ship'} back from ${LOCS[e.dest as keyof typeof LOCS].name}: +${fmt(payout)}${e.data ? `, +${e.data} Data` : ''}`, payout > 0 ? 'good' : 'bad');
        for (const n of (e.notes as string[]).slice(-2)) if (n.includes('-') || n.includes('Late') || n.includes('cracked') || n.includes('hidden hold')) this.feed.push(n, n.includes('hidden') ? 'good' : 'bad');
        break;
      }
      case 'travelEvent': audio.play('event'); break;
      case 'researchDone': {
        audio.play('research');
        const def = RESEARCH_BY_ID[e.id as string];
        this.feed.push(`Research complete: ${def.name}! ${def.effect}`, 'good');
        this.cameras.main.flash(200, 79, 240, 255, false);
        break;
      }
      case 'raid': audio.play('alarm'); this.feed.push(`Customs raid! Fined ${fmt(e.fine as number)}. Berth ${(e.berth as number) + 1} is locked down today.`, 'bad'); this.cameras.main.shake(300, 0.004); break;
      case 'loanOffer': this.feed.push('Funds are low. The Port Authority offers a loan at the Port Office.', 'info'); break;
      case 'festival': this.feed.push('Festival day! The Cargo Regatta is on: enter a ship at the Port Office.', 'good'); audio.play('fanfare'); break;
      case 'build': audio.play('build'); this.puffAt(this.buildingPos(e.building as BuildingId)); this.feed.push(`${BUILDINGS[e.building as BuildingId].name} built!`, 'good'); break;
      case 'buyShip': audio.play('coin'); this.feed.push('New ship on the pad!', 'good'); break;
      case 'buyBerth': audio.play('build'); { const p = padPos(e.berth as number); this.puffAt(p); } this.feed.push('A new berth is yours.', 'good'); break;
      case 'install': audio.play('clank'); break;
      case 'repair': audio.play('clank'); break;
      case 'paint': audio.play('steam'); break;
      case 'hire': audio.play('coin'); break;
      case 'charter': audio.play('fanfare'); this.feed.push('A section of the port has been restored!', 'good'); break;
      case 'captainLevel': audio.play('heart'); this.feed.push(`Captain ${e.name} reached level ${e.level}!`, 'good'); break;
      case 'autoAssign': { const sh = s.ships.find((x) => x.id === e.shipId); this.feed.push(`Krrsh sent ${sh?.name} on a safe run.`, 'info'); break; }
      case 'holdPass': this.feed.push('Customs scanned a ship, but the hidden hold fooled them!', 'good'); break;
      case 'relic': audio.play('heart'); this.feed.push('You found a Xeno-Relic!', 'good'); break;
      case 'deed': audio.play('fanfare'); this.win.open('ending'); break;
      case 'dayStart': {
        audio.play('day');
        this.feed.push(`Day ${e.day} begins. Saved.`, 'info');
        const news = s.news.map((n) => n.text).join('  •  ');
        if (news) this.hud.setNews(news);
        break;
      }
      case 'tutorial': this.hud.refresh(); if (e.step === -1 && this.dialog.isOpen) this.dialog.close(); break;
      case 'talk': case 'gift': this.dialog.onSimEvent(e); break;
      case 'regatta': this.win.onRegatta(e); break;
    }
    if (['dock', 'launch', 'buyShip', 'install', 'build', 'researchDone', 'charter', 'recall', 'dayStart', 'paint', 'eventResolved'].includes(e.type)) this.refreshUi();
  }

  refreshUi() {
    this.hud.refresh();
    this.win.refreshOpen();
  }

  buildingPos(b: BuildingId) {
    if (b === 'rdlab') return { x: SHOPS.lab.x + SHOPS.lab.w / 2, y: SHOPS.lab.base - 20 };
    if (b === 'neonsign') return { x: NEON_SIGN.x + 36, y: 30 };
    const l = LOTS[b];
    return { x: l.x + l.w / 2, y: l.y + l.h / 2 };
  }
  puffAt(p: { x: number; y: number }) {
    const em = this.add.particles(0, 0, 'puff', { lifespan: 900, speed: { min: 20, max: 60 }, scale: { start: 1, end: 2.5 }, alpha: { start: 0.8, end: 0 }, emitting: false }).setDepth(3000);
    em.explode(14, p.x, p.y);
    this.time.delayedCall(1200, () => em.destroy());
  }
  coinsAt(x: number, y: number, n: number) {
    const em = this.add.particles(0, 0, 'coin', { lifespan: 900, speedY: { min: -120, max: -60 }, speedX: { min: -50, max: 50 }, gravityY: 220, scale: 1, alpha: { start: 1, end: 0.2 }, emitting: false }).setDepth(3001);
    em.explode(n, x, y);
    this.time.delayedCall(1100, () => em.destroy());
  }
  floatText(x: number, y: number, s: string, color: string) {
    const t = T(this, x, y, s, color).setOrigin(0.5).setDepth(3002);
    this.tweens.add({ targets: t, y: y - 24, alpha: 0, duration: 1600, ease: 'Quad.out', onComplete: () => t.destroy() });
  }

  // ------------------------------------------------------------------ per-frame
  draw(dt: number) {
    this.elapsed += dt;
    pinUi(this.hud.root); pinUi(this.hud.objective);
    if (this.card.isOpen) pinUi(this.card.root);
    if (this.dialog.isOpen) pinUi(this.dialog.root);
    for (const w of Object.values(this.win.all)) if (w.isOpen) pinUi(w);
    const s = this.s;
    const clock = this.sim.clock;
    // morning is cool white, noon warm
    const morning = Math.max(0, Math.min(1, (clock.hour + clock.minute / 60 - 6) / 5));
    this.dayAmbient = Phaser.Display.Color.GetColor(lerp(0xd8, 0xf6, morning), lerp(0xe4, 0xee, morning), lerp(0xf4, 0xe2, morning));
    if (clock.day !== this.lastDay) { this.lastDay = clock.day; }
    const night = clock.dayProgress > 0.72;
    audio.setMood(this.card.isOpen ? 'tense' : night ? 'night' : 'day');

    // parallax space
    const cam = this.cameras.main;
    this.stars.tilePositionX = cam.scrollX * 0.35 + this.elapsed * 1.5;
    this.starsFar.tilePositionX = cam.scrollX * 0.15 + this.elapsed * 0.5;
    this.giant.x = 560 + cam.scrollX * 0.6 - this.elapsed * 0.2 % 400;
    this.giant.y = 40 + cam.scrollY * 0.3;
    this.hook.y = 286 + Math.sin(this.elapsed * 0.4) * 22;

    this.updatePlayer(dt);
    this.updateNpcs(dt);
    this.updatePads();
    this.updateShips(dt);
    this.updateBuildings();
    this.updateInteract();
    this.hud.update(dt);
    this.feed.update(dt);
    this.dialog.update(dt);
    this.win.update(dt);
    this.festival.setVisible(!!s.regatta && s.regatta.day === clock.day);
    // show pending travel events as cards
    this.card.sync();
    if (!this.card.isOpen && s.pending.length && !this.dialog.isOpen && !this.win.anyOpenModalForCard()) this.card.show(s.pending[0]);
    this.updateTutorialArrow();
  }

  updatePlayer(dt: number) {
    const k = this.keys;
    let vx = 0, vy = 0;
    if (!this.anyModal()) {
      if (k.A.isDown || k.LEFT.isDown) vx -= 1;
      if (k.D.isDown || k.RIGHT.isDown) vx += 1;
      if (k.W.isDown || k.UP.isDown) vy -= 1;
      if (k.S.isDown || k.DOWN.isDown) vy += 1;
    }
    if (vx || vy) this.moveTarget = null;
    else if (this.moveTarget) {
      const dx = this.moveTarget.x - this.player.x, dy = this.moveTarget.y - this.player.y;
      const d = Math.hypot(dx, dy);
      if (d < 3) {
        const then = this.moveTarget.then;
        this.moveTarget = null;
        then?.();
      } else { vx = dx / d; vy = dy / d; }
    }
    const speed = 78;
    const len = Math.hypot(vx, vy);
    if (len > 0) {
      vx = (vx / len) * speed * dt; vy = (vy / len) * speed * dt;
      const ox = this.player.x, oy = this.player.y;
      this.player.x = Phaser.Math.Clamp(ox + vx, 6, WORLD_W - 6);
      if (this.blocked(this.player.x, oy)) this.player.x = ox;
      this.player.y = Phaser.Math.Clamp(oy + vy, WALL_H + 10, WORLD_H - 2);
      if (this.blocked(this.player.x, this.player.y)) this.player.y = oy;
      if (this.moveTarget && this.player.x === ox && this.player.y === oy) {
        // stuck: give up but still interact if close
        const then = this.moveTarget.then;
        const near = Math.hypot(this.moveTarget.x - ox, this.moveTarget.y - oy) < 30;
        this.moveTarget = null;
        if (near) then?.();
      }
      if (Math.abs(vx) > Math.abs(vy)) { this.playerDir = 'side'; this.player.setFlipX(vx < 0); }
      else this.playerDir = vy < 0 ? 'up' : 'down';
      this.player.play(`player_walk_${this.playerDir}`, true);
    } else {
      this.player.anims.stop();
      this.player.setFrame(this.playerDir === 'down' ? 0 : this.playerDir === 'up' ? 4 : 8);
    }
    this.player.setDepth(100 + this.player.y);
    const sh = this.children.getByName('pshadow') as Phaser.GameObjects.Image;
    sh.setPosition(this.player.x, this.player.y - 1).setDepth(100 + this.player.y - 1);
  }

  blocked(x: number, y: number) {
    const r = new Phaser.Geom.Rectangle(x - 4, y - 3, 8, 3);
    return this.solids.some((s) => Phaser.Geom.Intersects.RectangleToRectangle(r, s));
  }

  updateNpcs(dt: number) {
    const hour = this.sim.clock.hour24;
    for (const id of NPC_IDS) {
      const sp = this.npcSprites[id]!;
      const vis = npcVisible(this.s, id);
      sp.setVisible(vis);
      if (!vis) continue;
      const spot = SPOTS[spotAt(id, hour)];
      const off = npcOffset(id);
      const tx = spot.x + off.x, ty = spot.y + off.y;
      const dx = tx - sp.x, dy = ty - sp.y;
      const d = Math.hypot(dx, dy);
      const talking = this.dialog.isOpen && this.dialog.npc === id;
      if (d > 1.5 && !talking && !this.modalPause) {
        const sp2 = Math.min(d, 34 * dt * Math.max(1, this.speed));
        sp.x += (dx / d) * sp2; sp.y += (dy / d) * sp2;
        if (Math.abs(dx) > 1) sp.setFlipX(dx < 0);
        if (sp.anims.currentAnim?.key !== `npc_${id}_move`) sp.play(`npc_${id}_move`);
      } else if (sp.anims.currentAnim?.key !== `npc_${id}_idle`) sp.play(`npc_${id}_idle`);
      const floatY = id === 'miravel' ? Math.sin(this.elapsed * 2) * 2 - 4 : 0;
      sp.setDepth(100 + sp.y);
      sp.setData('fy', floatY);
      sp.y += 0; // position stays; float is visual via displayOrigin
      sp.setDisplayOrigin(sp.width / 2, sp.height - floatY);
    }
  }

  updatePads() {
    const s = this.s;
    const blink = Math.floor(this.elapsed * 2) % 2;
    for (let i = 0; i < 8; i++) {
      const owned = i < s.berths;
      this.pads[i].setTexture(owned ? 'pad' : 'pad_lease');
      this.padTape[i].setVisible(s.lockedBerth === i && s.lockedUntilDay >= this.sim.clock.day);
      this.padLights[i].forEach((l, j) => l.setFrame(owned ? ((blink + j) % 2) : 0).setVisible(owned));
    }
  }

  updateBuildings() {
    const s = this.s;
    const lab = this.buildingSprites.lab!;
    lab.setTexture(s.buildings.rdlab ? 'shop_lab' : 'shop_lab_lot');
    for (const id of Object.keys(LOTS) as (keyof typeof LOTS)[]) this.buildingSprites[id]!.setTexture(s.buildings[id] ? `lot_${id}` : 'lot_empty');
    const ns = this.buildingSprites.neonsign as unknown as Phaser.GameObjects.Sprite;
    ns.setVisible(s.buildings.neonsign);
    ns.setFrame(Math.floor(this.elapsed * 1.5) % 3 === 0 ? 0 : 1);
    if (s.buildings.neonsign && !ns.getData('lit')) { ns.setData('lit', 1); this.lighting.addLight({ x: NEON_SIGN.x + 36, y: 20, radius: 50, color: 0xff4fa3, intensity: 0.6, flicker: 0.1 }); }
    // charter restorations
    for (const [id, pos] of Object.entries(CHARTER_POS)) {
      const done = s.charter.includes(CHARTER_AREA_TO_ID[id]);
      const list = this.charterSprites[id];
      if (done && list.length === 1) {
        list[0].destroy();
        list.length = 0;
        const add = (k: string, x: number, y: number, ox = 0.5, oy = 1) => { const im = this.add.image(x, y, k).setOrigin(ox, oy).setDepth(100 + y); list.push(im); return im; };
        switch (id) {
          case 'planters': add('planters', pos.x + 20, pos.y + 24); break;
          case 'arch': { const a = this.add.sprite(pos.x, pos.y, 'arch', 0).setDepth(100 + pos.y + 30); list.push(a); this.lighting.addLight({ x: pos.x, y: pos.y, radius: 60, color: 0xff4fa3, intensity: 0.6 }); break; }
          case 'plaza': add('bench', pos.x + 60, pos.y + 50); break;
          case 'crane': add('crane2', pos.x, pos.y + 40); break;
          case 'clinic': add('clinic', pos.x + 20, pos.y + 44); this.lighting.addLight({ x: pos.x + 20, y: pos.y + 20, radius: 36, color: 0x4ff0ff, intensity: 0.5 }); break;
          case 'dome': { const d = this.add.image(pos.x, pos.y, 'dome').setDepth(3.4); list.push(d); break; }
          case 'lanterns': { const l = this.add.sprite(pos.x, pos.y, 'lanterns', 0).setDepth(100 + pos.y + 40); list.push(l); this.lighting.addLight({ x: pos.x, y: pos.y + 6, radius: 60, color: 0xffb347, intensity: 0.7, flicker: 0.1 }); break; }
        }
        this.puffAt({ x: pos.x + 20, y: pos.y + 10 });
      }
      for (const o of list) if (o instanceof Phaser.GameObjects.Sprite) o.setFrame(Math.floor(this.elapsed * 2) % 2);
    }
  }

  updateShips(dt: number) {
    const s = this.s;
    const seen = new Set<number>();
    for (const ship of s.ships) {
      seen.add(ship.id);
      let v = this.shipViews.get(ship.id);
      const key = ensureShipTexture(this, ship);
      const p = padPos(ship.berth);
      if (!v) {
        const sprite = this.add.sprite(p.x, p.y, key, 0);
        const [W] = SHIP_SIZE[ship.cls];
        const shadow = this.add.image(p.x, p.y + 6, 'shadow').setScale(W / 14, 3).setDepth(7);
        const flames = [0, 1].map(() => this.add.image(p.x, p.y, 'flame').setVisible(false));
        const label = T(this, 0, 0, ship.name, COL.cream).setOrigin(0.5).setDepth(5800).setVisible(false);
        v = { sprite, shadow, flames, key, state: ship.status === 'docked' ? 'docked' : 'away', t: 0, label };
        this.shipViews.set(ship.id, v);
        sprite.setInteractive({ useHandCursor: true });
        sprite.on('pointerover', () => v!.label.setVisible(true));
        sprite.on('pointerout', () => v!.label.setVisible(false));
        sprite.on('pointerup', () => { if (!this.anyModal()) this.win.open('fleet', ship.id); });
      }
      if (v.key !== key) { v.key = key; v.sprite.setTexture(key, 0); }
      // state machine
      if (ship.status === 'away' && (v.state === 'docked' || v.state === 'landing')) { v.state = 'launching'; v.t = 0; this.puffAt({ x: p.x, y: p.y + 10 }); }
      if (ship.status === 'docked' && (v.state === 'away' || v.state === 'launching')) {
        v.state = 'landing'; v.t = 0;
        audio.play('whoosh');
      }
      v.t += dt;
      const [W, H] = SHIP_SIZE[ship.cls];
      let lift = 0, alpha = 1, scale = 1, flame = 0;
      if (v.state === 'launching') {
        // engine flare, lift, zoom off
        const t = v.t;
        flame = Math.min(1, t * 2);
        lift = t < 0.8 ? t * 10 : 8 + Math.pow(t - 0.8, 2) * 420;
        scale = 1 + Math.min(0.15, t * 0.08);
        alpha = t > 1.9 ? Math.max(0, 1 - (t - 1.9) * 2) : 1;
        if (t > 2.5) v.state = 'away';
      } else if (v.state === 'landing') {
        const t = v.t, dur = 2.2;
        const k = Math.max(0, 1 - t / dur);
        lift = Math.pow(k, 2) * 260;
        flame = k > 0.02 ? 1 : 0;
        scale = 1 + k * 0.15;
        if (t >= dur) {
          v.state = 'docked';
          audio.play('land');
          audio.play('steam');
          this.puffAt({ x: p.x - W / 3, y: p.y + H / 3 }); this.puffAt({ x: p.x + W / 3, y: p.y + H / 3 });
          const last = this.lastPayout(ship);
          if (last) { this.coinsAt(p.x, p.y - 10, 12); this.floatText(p.x, p.y - 30, `+${fmt(last)}`, COL.hazard); audio.play('coin'); }
        }
      }
      const visible = v.state !== 'away';
      v.sprite.setVisible(visible);
      v.shadow.setVisible(visible);
      v.sprite.setPosition(p.x, p.y - lift - 2).setAlpha(alpha).setScale(scale);
      v.sprite.setFrame(v.state === 'docked' || (v.state === 'landing' && v.t > 1.8) ? 0 : 1);
      v.sprite.setDepth(v.state === 'docked' ? 100 + p.y + H / 2 - 12 : 3500 + p.y);
      v.shadow.setPosition(p.x, p.y + H / 2 - 8).setAlpha(0.9 - Math.min(0.7, lift / 200)).setScale((W / 14) * (1 - Math.min(0.5, lift / 300)), 3);
      const eng = ship.modules.find((m) => m.type === 'engine')?.tier ?? 0;
      const fl = [-1, 1];
      v.flames.forEach((f, i) => {
        f.setVisible(visible && flame > 0);
        f.setTexture(eng >= 2 ? 'flame_blue' : 'flame');
        f.setPosition(p.x + fl[i] * (5 + eng), p.y - lift + H / 2 - 4 + Math.random() * 2);
        f.setScale(1 + eng * 0.3, (1.2 + eng * 0.4) * flame * (0.8 + Math.random() * 0.4));
        f.setDepth(v!.sprite.depth - 0.1);
      });
      v.label.setPosition(p.x, p.y - H / 2 - 10);
      v.sprite.setTint(ship.hull < shipStats50(ship) ? 0xffd0c0 : 0xffffff);
    }
    for (const [id, v] of this.shipViews) {
      if (!seen.has(id)) { v.sprite.destroy(); v.shadow.destroy(); v.flames.forEach((f) => f.destroy()); v.label.destroy(); this.shipViews.delete(id); }
    }
  }

  lastPayout(ship: Ship) {
    const log = [...this.s.log].reverse().find((l) => l.text.startsWith(`${ship.name} docked`));
    const m = log?.text.match(/₡(\d+)/);
    return m ? Number(m[1]) : 0;
  }

  updateInteract() {
    if (this.anyModal()) { this.prompt.setVisible(false); return; }
    let best: Interactable | null = null;
    let bd = 1e9;
    for (const it of this.interactables) {
      if (it.visible && !it.visible()) continue;
      const pos = this.itPos(it);
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, pos.x, pos.y);
      if (d < it.r && d < bd) { bd = d; best = it; }
    }
    this.near = best;
    if (!best) { this.prompt.setVisible(false); return; }
    let label = best.label;
    if (best.id.startsWith('pad_')) {
      const i = Number(best.id.slice(4));
      const ship = this.s.ships.find((x) => x.berth === i);
      label = i >= this.s.berths ? 'Berth for lease' : ship ? `${ship.name} (${ship.status === 'docked' ? 'docked' : 'away'})` : 'Empty berth: buy a ship';
    }
    if (best.id === 'shop_lab' && !this.s.buildings.rdlab) label = 'Empty lot: R&D Lab';
    if (best.id.startsWith('lot_') && !this.s.buildings[best.id.slice(4) as BuildingId]) label = `Lot: ${label}`;
    this.promptText.setText(`E  ${label}`);
    const g = (this.prompt as any).g as Phaser.GameObjects.Graphics;
    const w = Math.ceil(this.promptText.width) + 8;
    g.clear().fillStyle(hex(C.ink), 0.85).fillRect(0, 0, w, 13).fillStyle(hex(C.hazard), 1).fillRect(0, 12, w, 1);
    const pos = this.itPos(best);
    this.prompt.setPosition(Math.round(pos.x - w / 2), Math.round(pos.y - (best.id.startsWith('npc_') ? 44 : best.id.startsWith('pad_') ? 50 : 40))).setVisible(true);
  }

  /** Arrow pointing at the next tutorial target. */
  updateTutorialArrow() {
    const t = this.s.tutorial;
    let target: { x: number; y: number } | null = null;
    if (!t.done && !this.anyModal()) {
      if (t.step === 1) target = { x: SHOPS.board.x + SHOPS.board.w / 2, y: SHOPS.board.base - 58 };
      if (t.step === 4) target = { x: SHOPS.upgrade.x + SHOPS.upgrade.w / 2, y: SHOPS.upgrade.base - 86 };
      if (t.step === 5) target = { x: SHOPS.office.x + SHOPS.office.w / 2, y: SHOPS.office.base - 84 };
    }
    this.arrow.setVisible(!!target);
    if (target) this.arrow.setPosition(target.x, target.y + Math.sin(this.elapsed * 6) * 3);
  }
}

const CHARTER_AREA_TO_ID: Record<string, string> = { planters: 'food', arch: 'fleet', plaza: 'clean', crane: 'ore', clinic: 'medical', dome: 'science', lanterns: 'friends' };

function npcOffset(id: NpcId) {
  const i = NPC_IDS.indexOf(id);
  return { x: ((i * 37) % 30) - 15, y: ((i * 23) % 14) - 4 };
}
function lerp(a: number, b: number, t: number) { return Math.round(a + (b - a) * t); }
function capitalize(s: string) { return s.charAt(0).toUpperCase() + s.slice(1); }
function shipStats50(ship: Ship) { return 15; }

export { CARGO, giftName };
