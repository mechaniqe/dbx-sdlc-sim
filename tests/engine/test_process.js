import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.js';
import c from '../../src/config/balance_config.json' with { type: 'json' };
const make = (workers, seed = 1) => new Lab(c, { initial_workers: workers, commands: [] }, seed);
const lead = { id: 'lead', role: 'tech_lead', allocations: { deploy: 100 } },
  qa = { id: 'qa', role: 'qa', allocations: { qa: 100 }, releaseApprover: true };
let l = make([lead, qa]);
l.features.forEach(f => (f.release_tick = 999));
let balance = l.balance;
assert(l.command({ op: 'queue_process', id: 'cd' }));
assert(l.command({ op: 'queue_process', id: 'ci' }));
assert.equal(l.balance, balance);
assert(!l.command({ op: 'queue_process', id: 'ci' }));
l.step();
assert.equal(l.process.cd.state, 'Waiting for Continuous integration');
assert(l.process.ci.remaining < c.process.ci.setup);
assert(l.processStats.spend === c.process.ci.cost);
for (let i = 0; i < 100 && !l.processOn('cd'); i++) {
  l.step();
  assert(l.workers.every(w => w.used <= 1.00001));
}
assert(l.processOn('ci') && l.processOn('cd'));
assert(l.processStats.setup > 32);
l.run(l.tick + 45);
assert(l.processStats.maintenance > 0);
assert(l.processFactor('deploy') === 0.4);
let f = l.features[0];
f.release_tick = 0;
f.stage = 4;
f.prerequisites = [];
l.start(l.workers[0], f);
let manual = make([lead, qa]);
let mf = manual.features[0];
mf.stage = 4;
manual.start(manual.workers[0], mf);
assert(Math.abs(f.remaining / mf.remaining - 0.4) < 1e-8);
for (let i = 0; i < 50 && !f.released; i++) l.step();
assert(f.released);
assert(l.stats.approvals > 0);
assert(l.processStats.savedWork > 0);
let m = make([lead]);
m.features.forEach(f => (f.release_tick = 999));
m.command({ op: 'queue_process', id: 'ci' });
m.run(40);
assert(m.processOn('ci'));
m.command({ op: 'release_worker', worker: 'lead' });
m.run(150);
assert(!m.processOn('ci'));
assert.equal(m.process.ci.state, 'Maintenance overdue');
let n = make([]);
n.command({ op: 'queue_process', id: 'tests' });
n.step();
assert.equal(n.process.tests.state, 'Missing qualified worker');
assert.equal(n.processStats.spend, 0);
assert(n.command({ op: 'cancel_process', id: 'tests' }));
assert(!n.process.tests);
let k = make([qa]);
assert(k.command({ op: 'enable_knowledge' }));
assert(k.knowledge.enabled);
for (const id of ['requirements', 'tests', 'workflow']) {
  let role =
    id === 'requirements'
      ? { id: 'b', role: 'ba', allocations: { ba: 100 } }
      : id === 'tests'
        ? qa
        : { id: 'p', role: 'pm', allocations: { pm: 100 } };
  let t = make([role]);
  t.features.forEach(f => (f.release_tick = 999));
  t.command({ op: 'queue_process', id });
  t.run(120);
  assert(t.processOn(id), id);
  assert(t.processStats.maintenance > 0);
}
// CI check detects at least one modeled supported defect across deterministic samples.
let detected = 0;
for (let seed = 1; seed <= 30; seed++) {
  let t = make([lead], seed);
  let f = t.features[0];
  f.stage = 2;
  t.process.ci = { id: 'ci', active: true, state: 'Operational', remaining: 0 };
  t.defects.push({
    feature: f.id,
    origin: 2,
    attempt: 0,
    severity: 1,
    status: 'latent',
    method: 'human',
  });
  if (t.automatedCheck(f, 'dev')) {
    assert.equal(f.repair.through, 2);
    detected++;
  }
}
assert(detected > 0 && detected < 30);
console.log(
  'PASS: queue, setup cost, dependency, capacity, maintenance, suspension, automation effort, approval, all five investments, early knowledge and deterministic checks',
  { detected },
);
