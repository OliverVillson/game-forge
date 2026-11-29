/**
 * Test hook. With ?test in the URL the game exposes window.__game so
 * Playwright tests and the playtester can drive the game without clicking pixels:
 *   __game.getState()      deep copy of sim state
 *   __game.clock()         clock info (day, hour, label...)
 *   __game.send(cmd)       apply a command, returns {ok, error?}
 *   __game.step(n)         advance n ticks immediately
 *   __game.setManual(on)   stop real-time ticking (only step() advances)
 *   __game.ready           true once the play scene is built
 *   __game.scene           the active scene key
 */
import type Phaser from 'phaser';
import type { Command, Simulation } from '../sim/engine';

export interface TestHook {
  ready: boolean;
  manual: boolean;
  scene: string;
  getState(): unknown;
  clock(): unknown;
  send(cmd: Command): unknown;
  step(n: number): unknown;
  setManual(on: boolean): void;
  events: { type: string }[];
}

export function isTestMode() {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('test');
}

export function installTestHook<S>(scene: Phaser.Scene & { sim: Simulation<S> }) {
  if (!isTestMode()) return;
  const events: { type: string }[] = [];
  scene.sim.on((e) => {
    events.push(e);
    if (events.length > 200) events.shift();
  });
  const hook: TestHook = {
    ready: false,
    manual: false,
    scene: scene.scene.key,
    getState: () => structuredClone(scene.sim.state),
    clock: () => scene.sim.clock,
    send: (cmd) => scene.sim.send(cmd),
    step: (n) => { scene.sim.step(n); return scene.sim.clock; },
    setManual: (on) => { hook.manual = on; },
    events,
  };
  (window as any).__game = hook;
  scene.events.once('update', () => { hook.ready = true; });
}
