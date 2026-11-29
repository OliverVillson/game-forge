import { Simulation } from '../../src/kit/sim';
import { game } from '../../src/game/sim-entry';
import { canCarry, locLocked, legMinutes, upkeep } from '../../src/game/sim/rules';
import { CARGO } from '../../src/game/sim/data';
const sim = new Simulation(game, 7);
sim.send({ type: 'skipTutorial' });
let bought = 0;
for (let h = 0; h < 20 * 12; h++) {
  const s = sim.state;
  for (const p of [...s.pending]) sim.send({ type: 'resolveEvent', uid: p.uid, choice: 0 });
  for (const sh of s.ships) if (sh.status === 'docked') {
    const c = s.contracts.filter(k => !CARGO[k.cargo].contraband && !canCarry(s, sh, k.cargo, k.units) && !locLocked(s, k.dest, sh)).sort((a, b) => b.payout / legMinutes(s, sh, b.dest, 'safe') - a.payout / legMinutes(s, sh, a.dest, 'safe'))[0];
    if (c) sim.send({ type: 'launchContract', contractId: c.id, shipId: sh.id, route: 'safe' });
  }
  if (sim.clock.day >= 2 && !s.buildings.rdlab && s.credits > 1100) sim.send({ type: "build", building: "rdlab" });
  if (s.buildings.rdlab && s.credits > 2100 && s.ships.length < 2) { sim.send({ type: 'buyShip', cls: 'mule' }); bought = sim.clock.day; }
  sim.step(60);
}
console.log(sim.state.ledger.map(d => `d${d.day}: +${d.income} -${d.expense} = ${d.income - d.expense}`).join('\n'));
console.log('credits', sim.state.credits, 'bought 2nd ship day', bought, 'upkeep', upkeep(sim.state));
