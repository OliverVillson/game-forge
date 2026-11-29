import { describe, expect, it } from 'vitest';
import { createRng, defineGame, Simulation, runSoak } from '../../src/kit/sim';

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42), b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('int stays in range', () => {
    const r = createRng(1);
    for (let i = 0; i < 1000; i++) { const v = r.int(3, 5); expect(v).toBeGreaterThanOrEqual(3); expect(v).toBeLessThanOrEqual(5); }
  });
});

describe('clock and hooks', () => {
  const g = defineGame<{ days: number; hours: number }>({
    name: 't',
    clock: { minutesPerTick: 10, startHour: 6, endHour: 26 },
    createState: () => ({ days: 0, hours: 0 }),
    systems: [{ name: 'count', onDayStart: (c) => { c.state.days++; }, onHour: (c) => { c.state.hours++; } }],
    commands: {},
  });
  it('rolls over at endHour past midnight', () => {
    const s = new Simulation(g);
    s.runUntilDay(2);
    expect(s.state.days).toBe(1);
    expect(s.clock.hour).toBe(6);
    expect(s.state.hours).toBe(19); // 07..25
  });
  it('unknown commands are refused, not thrown', () => {
    const s = new Simulation(g);
    expect(s.send({ type: 'nope' }).ok).toBe(false);
  });
  it('soak reports a stuck game as failed', () => {
    const r = runSoak({ ...g, progress: () => 0, bot: () => [] }, { days: 3 });
    expect(r.passed).toBe(false);
  });
});
