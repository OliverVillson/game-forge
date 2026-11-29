import { describe, expect, it } from 'vitest';
import { Simulation, runSoak } from '../../../src/kit/sim';
import { game } from '../sim';

describe('tiny-plot sim', () => {
  it('till, plant, water, grow and harvest a turnip', () => {
    const sim = new Simulation(game, 1);
    expect(sim.send({ type: 'till', x: 0, y: 0 }).ok).toBe(true);
    expect(sim.send({ type: 'plant', x: 0, y: 0, kind: 'turnip' }).ok).toBe(true);
    for (let d = 0; d < 3; d++) {
      expect(sim.send({ type: 'water', x: 0, y: 0 }).ok).toBe(true);
      sim.send({ type: 'sleep' });
    }
    expect(sim.send({ type: 'harvest', x: 0, y: 0 }).ok).toBe(true);
    expect(sim.state.basket.turnip).toBe(1);
    expect(sim.send({ type: 'sell' }).ok).toBe(true);
    expect(sim.state.money).toBe(50 + 25);
  });

  it('refuses to plant on untilled soil', () => {
    const sim = new Simulation(game, 1);
    const r = sim.send({ type: 'plant', x: 1, y: 1, kind: 'turnip' });
    expect(r.ok).toBe(false);
  });

  it('save and load round-trips', () => {
    const a = new Simulation(game, 7);
    a.send({ type: 'till', x: 2, y: 2 });
    a.step(100);
    const b = new Simulation(game, 99);
    b.load(JSON.parse(JSON.stringify(a.serialize())));
    expect(b.state).toEqual(a.state);
    expect(b.clock).toEqual(a.clock);
  });

  it('a 30-day soak passes', () => {
    const r = runSoak(game, { days: 30, seed: 3 });
    expect(r.failures).toEqual([]);
    expect(r.firstProgressDay).not.toBeNull();
  });
});
