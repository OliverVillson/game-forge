/**
 * Base scene for the main play screen. It owns the fixed-timestep loop:
 * the sim ticks at sim.ticksPerSecond * speed no matter the frame rate.
 * Subclasses implement build() once and draw() every frame, and handle
 * events in onSimEvent().
 *
 * Built-in keys: Space = pause/resume, 1/2/3 = 1x/2x/4x speed.
 * Built-in: lighting (ambient darkness, light sources, vignette, day/night),
 * autosave at each new day, test hook.
 */
import Phaser from 'phaser';
import type { GameEvent, Simulation } from '../sim/engine';
import { createManifestAnims, preloadManifest } from './assets';
import { autosave, loadGame } from './save';
import { installTestHook } from './testhook';
import { sfx } from './sfx';
import { Lighting } from './lighting';

export const SPEEDS = [0, 1, 2, 4] as const;

export abstract class SimScene<S> extends Phaser.Scene {
  sim!: Simulation<S>;
  /** 0 = paused, otherwise a multiplier. */
  speed = 1;
  private acc = 0;
  /** Darkness + light sources + vignette. Add lights in build(): this.lighting.addLight({...}). */
  lighting!: Lighting;
  /** Set false (in the constructor) to turn lighting off entirely. */
  useLighting = true;
  /** Set false to keep a fixed ambient (e.g. indoor scenes); then only dayAmbient is used. */
  dayNight = true;
  /** Ambient colour at midday, at golden hour (dusk) and at the darkest hour. */
  dayAmbient = 0xf6eee2;
  duskAmbient = 0xe8a878;
  nightAmbient = 0x2c2548;
  /** Vignette strength 0..1 (darkened screen edges). */
  vignette = 0.55;
  /** Set true while a menu/dialogue is open to stop time (e.g. desk sims between documents). */
  modalPause = false;

  /** Create the Simulation for this scene (called once in create()). */
  abstract makeSim(): Simulation<S>;
  /** Build game objects once. */
  abstract build(): void;
  /** Update visuals from this.sim.state every frame. */
  abstract draw(dt: number): void;
  /** React to sim events (sounds, popups). Optional. */
  onSimEvent(_e: GameEvent): void {}

  private loadRequested = false;

  /** Phaser passes the data given to scene.start(); { load: true } continues the saved game. */
  init(data: { load?: boolean } = {}) {
    this.loadRequested = !!data?.load;
    this.speed = 1;
    this.acc = 0;
  }

  preload() {
    preloadManifest(this);
  }

  create() {
    createManifestAnims(this);
    this.sim = this.makeSim();
    if (this.loadRequested) loadGame(this.sim);
    installTestHook(this);
    this.lighting = new Lighting(this, { vignette: this.useLighting ? this.vignette : 0 });
    if (!this.useLighting) this.lighting.setVisible(false);
    this.build();
    const kb = this.input.keyboard;
    kb?.on('keydown-SPACE', () => this.togglePause());
    kb?.on('keydown-ONE', () => this.setSpeed(1));
    kb?.on('keydown-TWO', () => this.setSpeed(2));
    kb?.on('keydown-THREE', () => this.setSpeed(4));
    this.sim.on((e) => {
      if (e.type === 'dayStart') autosave(this.sim);
    });
    // Browsers block audio until the first click/key.
    this.input.once('pointerdown', () => sfx.unlock());
    kb?.once('keydown', () => sfx.unlock());
  }

  togglePause() {
    this.setSpeed(this.speed === 0 ? 1 : 0);
  }

  setSpeed(s: number) {
    this.speed = s;
    this.events.emit('speed', s);
  }

  update(_time: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 250) / 1000;
    if (this.speed > 0 && !this.modalPause && !(window as any).__game?.manual) {
      this.acc += dt * this.sim.ticksPerSecond * this.speed;
      let n = Math.floor(this.acc);
      this.acc -= n;
      while (n-- > 0) this.sim.step1();
    }
    for (const e of this.sim.drainEvents()) this.onSimEvent(e);
    if (this.useLighting) {
      // Ambient follows the clock: warm day, golden dusk after 60% of the day, then deep night.
      const dark = this.dayNight ? Math.max(0, Math.min(1, (this.sim.clock.dayProgress - 0.6) / 0.35)) : 0;
      const C = Phaser.Display.Color;
      const [from, to, t] = dark < 0.5 ? [this.dayAmbient, this.duskAmbient, dark * 2] : [this.duskAmbient, this.nightAmbient, (dark - 0.5) * 2];
      const a = C.IntegerToColor(from), b = C.IntegerToColor(to);
      this.lighting.setAmbient(C.GetColor(a.red + (b.red - a.red) * t, a.green + (b.green - a.green) * t, a.blue + (b.blue - a.blue) * t));
      this.lighting.update(dt);
    }
    this.draw(dt);
  }
}
