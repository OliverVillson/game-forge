/** Window manager: opens one window at a time, hotkeys, and the small windows (menu, end day, ending, text prompt). */
import Phaser from 'phaser';
import type { GameEvent } from '../../../kit/sim';
import { saveGame } from '../../../kit/view/save';
import { upkeep } from '../../sim/rules';
import { audio } from '../audio';
import type { PortScene } from '../port';
import { Btn, COL, Win, fmt } from '../ui';
import { BoardWin } from './board';
import { FleetWin } from './fleet';
import { ShipyardWin, UpgradeWin } from './shipyard';
import { CantinaWin } from './cantina';
import { MarketWin } from './market';
import { ResearchWin } from './research';
import { LedgerWin } from './ledger';
import { OfficeWin } from './office';
import { MapWin } from './starmap';

export type WinName = 'board' | 'fleet' | 'shipyard' | 'upgrade' | 'cantina' | 'market' | 'research' | 'ledger' | 'office' | 'map' | 'menu' | 'endday' | 'ending' | 'prompt';

export class MenuWin extends Win {
  scene: PortScene;
  constructor(scene: PortScene) { super(scene, 'Menu', 220, 190); this.scene = scene; }
  render() {
    const s = audio.settings;
    this.t(10, 4, 'Paused. The port waits for you.', COL.dim);
    this.btn(10, 18, 'Resume', () => this.close(), { w: 200, hazard: true });
    this.t(10, 40, `Music volume: ${Math.round(s.music * 100)}%`);
    this.btn(150, 37, '-', () => { audio.setSettings({ music: Math.max(0, +(s.music - 0.1).toFixed(1)) }); this.refresh(); }, { w: 26 });
    this.btn(182, 37, '+', () => { audio.setSettings({ music: Math.min(1, +(s.music + 0.1).toFixed(1)) }); this.refresh(); }, { w: 26 });
    this.t(10, 58, `Sound volume: ${Math.round(s.sfx * 100)}%`);
    this.btn(150, 55, '-', () => { audio.setSettings({ sfx: Math.max(0, +(s.sfx - 0.1).toFixed(1)) }); this.refresh(); audio.play('coin'); }, { w: 26 });
    this.btn(182, 55, '+', () => { audio.setSettings({ sfx: Math.min(1, +(s.sfx + 0.1).toFixed(1)) }); this.refresh(); audio.play('coin'); }, { w: 26 });
    this.t(10, 76, 'Text speed:');
    ['Slow', 'Normal', 'Fast', 'Instant'].forEach((n, i) => this.btn(10 + i * 50, 88, n, () => { audio.setSettings({ textSpeed: i }); this.refresh(); }, { w: 48, active: s.textSpeed === i }));
    this.btn(10, 108, 'Save now', () => { saveGame(this.scene.sim); this.scene.feed.push('Game saved.', 'good'); }, { w: 98 });
    this.btn(112, 108, 'Quit to title', () => { saveGame(this.scene.sim); this.close(); this.scene.scene.start('Menu'); }, { w: 98 });
    this.t(10, 128, 'WASD/arrows or click: walk.  E: interact\nSpace: pause  1/2/3: speed  Esc: close\nC board  F fleet  M map  R research\nL ledger  O office', COL.dim);
  }
}

export class EndDayWin extends Win {
  scene: PortScene;
  constructor(scene: PortScene) { super(scene, 'End of shift', 240, 150); this.scene = scene; }
  render() {
    const s = this.scene.s;
    const u = upkeep(s);
    const away = s.ships.filter((x) => x.status === 'away').length;
    this.t(10, 4, `Day ${this.scene.sim.clock.day} so far:`);
    this.t(10, 18, `Income    ${fmt(s.today.income)}`, COL.good);
    this.t(10, 30, `Expenses  ${fmt(s.today.expense)}`, COL.bad);
    this.t(10, 42, `Upkeep tonight  ${fmt(u.total)}`, COL.amber);
    this.t(10, 58, away ? `${away} ship${away > 1 ? 's' : ''} will keep flying overnight.\nResearch continues while you sleep.` : 'All ships are home. Research continues while you sleep.', COL.dim, { wrap: 220 });
    const early = this.scene.sim.clock.hour < 8;
    this.btn(10, 92, early ? 'Too early to sleep' : 'Sleep until morning (saves)', () => { this.close(); this.scene.send({ type: 'endDay' }); }, { w: 220, hazard: !early, disabled: early });
    this.btn(10, 110, 'Keep working', () => this.close(), { w: 220 });
  }
}

export class EndingWin extends Win {
  scene: PortScene;
  constructor(scene: PortScene) { super(scene, 'The Station Deed', 300, 170); this.scene = scene; }
  render() {
    const s = this.scene.s;
    this.t(10, 6, `${s.portName.toUpperCase()}`, COL.hazard);
    this.t(10, 22, `The Port Authority hands you a heavy brass key. The station is yours.\n\nKrrsh cries into all four sleeves. Nonna throws a party. Silk pretends not to be impressed. Somewhere, an owl hoots three times.\n\nIn ${this.scene.sim.clock.day} days you went from one rusty berth to ${s.berths} berths, ${s.ships.length} ships and ${s.stats.deliveries} deliveries.`, COL.cream, { wrap: 280 });
    this.btn(10, 132, 'Keep playing', () => this.close(), { w: 280, hazard: true });
  }
}

/** Minimal text entry (renaming ships, naming the port). */
export class PromptWin extends Win {
  scene: PortScene;
  value = '';
  label = '';
  onOk: (v: string) => void = () => {};
  handler = (e: KeyboardEvent) => {
    if (!this.isOpen) return;
    if (e.key === 'Enter') { const v = this.value.trim(); if (v) { this.close(); this.onOk(v); } return; }
    if (e.key === 'Backspace') this.value = this.value.slice(0, -1);
    else if (e.key.length === 1 && this.value.length < 18 && /[\w '.!?-]/.test(e.key)) this.value += e.key;
    else return;
    audio.play('blip');
    this.refresh();
  };
  constructor(scene: PortScene) {
    super(scene, 'Name', 240, 90);
    this.scene = scene;
    window.addEventListener('keydown', this.handler);
    scene.events.once('shutdown', () => window.removeEventListener('keydown', this.handler));
  }
  ask(label: string, initial: string, onOk: (v: string) => void) {
    this.label = label;
    this.value = initial;
    this.onOk = onOk;
    this.open();
  }
  render() {
    this.t(10, 4, this.label, COL.dim);
    const g = this.gfx();
    g.fillStyle(0x0e1224, 1).fillRect(10, 18, 220, 14);
    g.lineStyle(1, 0xf2c14e, 1).strokeRect(10.5, 18.5, 219, 13);
    const cursor = Math.floor(this.scene.time.now / 400) % 2 ? '_' : ' ';
    this.t(14, 21, this.value + cursor, COL.hazard);
    this.btn(10, 40, 'OK (Enter)', () => { const v = this.value.trim(); if (v) { this.close(); this.onOk(v); } }, { w: 106, hazard: true });
    this.btn(124, 40, 'Cancel', () => this.close(), { w: 106 });
  }
}

export class Windows {
  scene: PortScene;
  fleetT = 0;
  all: Record<WinName, Win>;
  constructor(scene: PortScene) {
    this.scene = scene;
    this.all = {
      board: new BoardWin(scene), fleet: new FleetWin(scene), shipyard: new ShipyardWin(scene), upgrade: new UpgradeWin(scene),
      cantina: new CantinaWin(scene), market: new MarketWin(scene), research: new ResearchWin(scene), ledger: new LedgerWin(scene),
      office: new OfficeWin(scene), map: new MapWin(scene), menu: new MenuWin(scene), endday: new EndDayWin(scene), ending: new EndingWin(scene), prompt: new PromptWin(scene),
    };
    const keys: [string, WinName][] = [['C', 'board'], ['F', 'fleet'], ['M', 'map'], ['R', 'research'], ['L', 'ledger'], ['O', 'office'], ['U', 'upgrade'], ['Y', 'shipyard'], ['H', 'cantina'], ['K', 'market']];
    for (const [k, w] of keys) {
      scene.input.keyboard!.on(`keydown-${k}`, () => {
        if ((this.all.prompt as PromptWin).isOpen || scene.card.isOpen) return;
        if (this.all[w].isOpen) this.all[w].close();
        else this.open(w);
      });
    }
  }
  get prompt() { return this.all.prompt as PromptWin; }
  open(name: WinName, arg?: unknown) {
    if (name !== 'prompt') for (const [n, w] of Object.entries(this.all)) if (n !== name && w.isOpen) w.close();
    if (this.scene.dialog.isOpen) this.scene.dialog.close();
    const w = this.all[name] as Win & { setArg?: (a: unknown) => void };
    if (arg !== undefined && w.setArg) w.setArg(arg);
    w.open();
  }
  closeTop() {
    if (this.all.prompt.isOpen) { this.all.prompt.close(); return true; }
    for (const w of Object.values(this.all)) if (w.isOpen) { w.close(); return true; }
    return false;
  }
  anyOpen() { return Object.values(this.all).some((w) => w.isOpen); }
  anyPausing() { return Object.values(this.all).some((w) => w.isOpen && w.pauses); }
  anyOpenModalForCard() { return this.all.menu.isOpen || this.all.prompt.isOpen || this.all.ending.isOpen; }
  refreshOpen() {
    for (const [n, w] of Object.entries(this.all)) if (w.isOpen && n !== 'prompt' && n !== 'menu') w.refresh();
  }
  onRegatta(e: GameEvent) { (this.all.office as OfficeWin).onRegatta(e); }
  update(dt: number) {
    if (this.all.map.isOpen) (this.all.map as MapWin).tick(dt);
    if (this.all.research.isOpen) (this.all.research as ResearchWin).tick(dt);
    if (this.all.fleet.isOpen) { this.fleetT = (this.fleetT ?? 0) + dt; if (this.fleetT > 1) { this.fleetT = 0; this.all.fleet.refresh(); } }
    if (this.all.office.isOpen) (this.all.office as OfficeWin).tick(dt);
    if (this.all.prompt.isOpen && Math.floor(this.scene.time.now / 400) !== (this as any)._blink) { (this as any)._blink = Math.floor(this.scene.time.now / 400); this.all.prompt.refresh(); }
  }
}

export function makeWindows(scene: PortScene) { return new Windows(scene); }
export { Btn, Phaser };
