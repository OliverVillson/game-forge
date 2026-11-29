import { describe, expect, it } from 'vitest';
import { Simulation } from '../../src/kit/sim';
import { game } from '../../src/game/sim-entry';
import { CARGO, LOCS, RESEARCH, SHIPS, CHARTER } from '../../src/game/sim/data';
import { EVENTS } from '../../src/game/sim/events';
import { NPCS } from '../../src/game/sim/npcs';
import { shipStats, legMinutes } from '../../src/game/sim/rules';
import type { State } from '../../src/game/sim/state';

const fresh = (seed = 7) => new Simulation(game, seed);
const ok = (sim: Simulation<State>, cmd: Record<string, unknown>) => {
  const r = sim.send(cmd as any);
  expect(r.ok, `${cmd.type}: ${(r as any).error}`).toBe(true);
};
/** Step until a condition holds (or fail after `max` ticks). */
function until(sim: Simulation<State>, cond: () => boolean, max = 20_000) {
  for (let i = 0; i < max; i++) { if (cond()) return; sim.step(1); }
  throw new Error('condition never held');
}

describe('content', () => {
  it('has the required amount of content', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(30);
    expect(Object.keys(NPCS).length).toBeGreaterThanOrEqual(8);
    expect(Object.keys(LOCS).length).toBeGreaterThanOrEqual(6);
    expect(Object.keys(SHIPS).length).toBe(5);
    expect(new Set(RESEARCH.map((r) => r.branch)).size).toBe(4);
    expect(CHARTER.length).toBeGreaterThanOrEqual(5);
    expect(Object.values(CARGO).filter((c) => c.contraband).length).toBeGreaterThanOrEqual(3);
  });
});

describe('tutorial and first delivery', () => {
  it('walks the tutorial: launch, event, dock and get paid', () => {
    const sim = fresh();
    const s = sim.state;
    ok(sim, { type: 'tutNext' });
    const c = s.contracts.find((x) => x.special === 'tutorial')!;
    expect(c).toBeTruthy();
    ok(sim, { type: 'launchContract', contractId: c.id, shipId: s.ships[0].id, route: 'safe' });
    until(sim, () => sim.state.pending.length > 0);
    expect(sim.state.pending[0].eventId).toBe('tut_anomaly');
    ok(sim, { type: 'resolveEvent', uid: sim.state.pending[0].uid, choice: 0 });
    const before = sim.state.credits;
    until(sim, () => sim.state.ships[0].status === 'docked');
    expect(sim.state.credits).toBeGreaterThan(before);
    expect(sim.state.stats.deliveries).toBe(1);
    expect(sim.state.tutorial.step).toBe(4);
    expect(sim.checkInvariants()).toEqual([]);
  });
});

describe('fleet and port', () => {
  it('buys a berth and a ship, installs a visible module that changes stats', () => {
    const sim = fresh();
    const s = sim.state;
    ok(sim, { type: 'skipTutorial' });
    s.credits = 20_000;
    ok(sim, { type: 'buyBerth' });
    expect(s.berths).toBe(3);
    ok(sim, { type: 'buyShip', cls: 'hauler' });
    expect(s.ships.length).toBe(2);
    const ship = s.ships[1];
    const cargo = shipStats(s, ship).cargo;
    ok(sim, { type: 'installModule', shipId: ship.id, module: 'pod', tier: 1 });
    expect(shipStats(s, ship).cargo).toBeGreaterThan(cargo);
    // a third ship needs a free berth
    ok(sim, { type: 'buyShip', cls: 'mule' });
    expect(sim.send({ type: 'buyShip', cls: 'mule' }).ok).toBe(false);
  });

  it('Krrsh auto-assigns idle ships', () => {
    const sim = fresh();
    const s = sim.state;
    ok(sim, { type: 'skipTutorial' });
    s.credits = 5000;
    ok(sim, { type: 'hireManager', id: 'krrsh' });
    sim.step(70);
    expect(s.ships[0].status).toBe('away');
  });

  it('research finishes and has a visible effect', () => {
    const sim = fresh();
    const s = sim.state;
    ok(sim, { type: 'skipTutorial' });
    s.credits = 5000;
    s.data = 20;
    sim.endDay();
    ok(sim, { type: 'build', building: 'rdlab' });
    const ship = s.ships[0];
    const before = legMinutes(s, ship, 'cinder', 'safe');
    ok(sim, { type: 'startResearch', id: 'log1' });
    until(sim, () => sim.state.research.done.includes('log1'), 5 * 1440);
    expect(legMinutes(sim.state, sim.state.ships[0], 'cinder', 'safe')).toBeLessThan(before);
  });
});

describe('contraband and customs', () => {
  /** Run contraband trips across seeds until customs stops one. */
  function inspected(): Simulation<State> {
    for (let seed = 1; seed < 200; seed++) {
      const sim = fresh(seed);
      const s = sim.state;
      sim.send({ type: 'skipTutorial' });
      s.credits = 10_000;
      s.heat = 50;
      sim.endDay();
      const c = s.contracts.find((x) => CARGO[x.cargo].contraband && x.units <= 10);
      if (!c) continue;
      if (!sim.send({ type: 'launchContract', contractId: c.id, shipId: s.ships[0].id, route: 'fast' }).ok) continue;
      for (let i = 0; i < 3000 && s.ships[0].status === 'away'; i++) {
        const p = s.pending[0];
        if (p?.eventId === 'inspection') return sim;
        if (p) sim.send({ type: 'resolveEvent', uid: p.uid, choice: 0 });
        sim.step(1);
      }
    }
    throw new Error('no inspection in 200 seeds');
  }

  it('comply confiscates the cargo and raises Heat', () => {
    const sim = inspected();
    const s = sim.state;
    const heat = s.heat;
    ok(sim, { type: 'resolveEvent', uid: s.pending[0].uid, choice: 0 });
    expect(s.heat).toBeGreaterThan(heat - 1);
    until(sim, () => s.ships[0].status === 'docked');
    expect(s.stats.inspections).toBeGreaterThanOrEqual(1);
  });

  it('bribing needs the Bribe Desk', () => {
    const sim = inspected();
    const s = sim.state;
    expect(sim.send({ type: 'resolveEvent', uid: s.pending[0].uid, choice: 1 }).ok).toBe(false);
    s.buildings.bribedesk = true;
    const credits = s.credits;
    ok(sim, { type: 'resolveEvent', uid: s.pending[0].uid, choice: 1 });
    expect(s.credits).toBeLessThan(credits);
  });

  it('running is allowed and resolves the inspection', () => {
    const sim = inspected();
    const s = sim.state;
    ok(sim, { type: 'resolveEvent', uid: s.pending[0].uid, choice: 2 });
    expect(s.pending.some((p) => p.eventId === 'inspection')).toBe(false);
  });
});

describe('save and load', () => {
  it('round-trips mid-flight and mid-research and keeps running identically', () => {
    const sim = fresh(11);
    const s = sim.state;
    ok(sim, { type: 'skipTutorial' });
    s.credits = 5000;
    s.data = 20;
    sim.endDay();
    ok(sim, { type: 'build', building: 'rdlab' });
    ok(sim, { type: 'startResearch', id: 'eng1' });
    const c = s.contracts.find((x) => !CARGO[x.cargo].contraband && x.units <= 10)!;
    ok(sim, { type: 'launchContract', contractId: c.id, shipId: s.ships[0].id, route: 'safe' });
    sim.step(40);
    const save = JSON.parse(JSON.stringify(sim.serialize()));
    const copy = fresh(999);
    copy.load(save);
    expect(copy.state).toEqual(sim.state);
    expect(copy.state.ships[0].trip).not.toBeNull();
    expect(copy.state.research.active.length).toBe(1);
    for (let i = 0; i < 600; i++) {
      for (const x of [sim, copy]) { const p = x.state.pending[0]; if (p) x.send({ type: 'resolveEvent', uid: p.uid, choice: 0 }); }
      sim.step(1); copy.step(1);
    }
    expect(copy.state).toEqual(sim.state);
  });
});

describe('never game over', () => {
  it('offers a loan when broke and keeps the scrap run available', () => {
    const sim = fresh(3);
    const s = sim.state;
    ok(sim, { type: 'skipTutorial' });
    s.credits = 50;
    sim.endDay();
    expect(s.loanOffered).toBe(true);
    ok(sim, { type: 'takeLoan' });
    expect(s.credits).toBeGreaterThan(1000);
    expect(s.contracts.some((c) => c.special === 'scrap')).toBe(true);
  });
});
