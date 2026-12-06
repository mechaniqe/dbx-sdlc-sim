import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.js';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };
const make = workers => new Lab(c, { initial_workers: workers, commands: [] }, 1);
let l = make([
  { id: 'lead', role: 'tech_lead', allocations: { qa: 1, arch: 1 } },
  { id: 'qa', role: 'qa', allocations: { qa: 1 } },
]);
for (const f of l.features) f.release_tick = 999;
let f = l.features[0];
Object.assign(f, { release_tick: 0, stage: 3, prerequisites: [] });
l.step();
assert.equal(f.worker, 'qa');
assert.equal(l.workers[0].used, 0);
assert(!l.command({ op: 'set_allocations', worker: 'qa', allocations: { dev: 1 } }));
assert(l.command({ op: 'set_allocations', worker: 'qa', allocations: { qa: 1, ba: 1 } }));
l.run(40);
for (const row of Object.values(l.capacityHistory))
  assert(Math.abs(Object.values(row.weeks[0]).reduce((a, b) => a + b, 0) - 40) < 1e-6);
let m = make([{ id: 'p', role: 'pm', allocations: { pm: 1, ba: 1 } }]);
m.run(100);
let totals = Object.values(m.capacityHistory.p.weeks).reduce((a, w) => {
  for (const [k, v] of Object.entries(w)) a[k] = (a[k] || 0) + v;
  return a;
}, {});
assert(totals.Coordination > 0 && totals['BA execution'] > 0);
assert(Math.abs(Object.values(totals).reduce((a, b) => a + b, 0) - 100) < 1e-6);
let s = {
  ...suite.scenarios[0],
  commands: [
    ...suite.scenarios[0].commands,
    ...['ci', 'tests', 'cd'].map(id => ({ tick: 0, op: 'queue_process', id })),
  ],
};
let results = suite.seeds.map(seed => new Lab(c, s, seed).run());
console.log(
  'PASS specialist preference, eligibility, dynamic service and capacity reconciliation; automated human benchmark',
  results.reduce((a, b) => a + b.released, 0) / results.length,
  results.reduce((a, b) => a + b.value, 0) / results.length,
);
