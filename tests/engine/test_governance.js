import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.ts';
import c from '../../src/config/balance_config.json' with { type: 'json' };
for (let seed = 1; seed <= 30; seed++) {
  const l = new Lab(
    c,
    {
      initial_workers: [
        { id: 'p', role: 'pm', allocations: { pm: 100 } },
        { id: 'b', role: 'ba', allocations: { ba: 100 } },
        { id: 'd', role: 'dev', allocations: { arch: 30, dev: 70 } },
        { id: 'lead', role: 'tech_lead', allocations: { arch: 50, dev: 20, deploy: 30 } },
      ],
      commands: [],
    },
    seed,
  );
  const a = l.features.find(f => f.id === 'auth') || l.features[0];
  a.stage = 4;
  a.ready = 0;
  a.prerequisites = [];
  l.features.filter(f => f !== a).forEach(f => (f.release_tick = 999));
  for (let i = 0; i < 100 && a.fn !== 'approval'; i++) l.step();
  assert.equal(a.fn, 'approval');
  assert.equal(a.released, false);
  assert.equal(a.producer, 'lead');
  assert.equal(
    l.eligible(
      l.workers.find(w => w.id === 'lead'),
      a,
    ),
    false,
  );
  for (let i = 0; i < 5; i++) l.step();
  assert.equal(a.released, false);
  assert(l.command({ op: 'set_release_approver', worker: 'd', enabled: true }));
  assert.equal(l.workers.find(w => w.id === 'd').allocations.deploy, undefined);
  assert(!l.command({ op: 'set_release_approver', worker: 'p', enabled: true }));
  assert(
    l.eligible(
      l.workers.find(w => w.id === 'd'),
      a,
    ),
  );
  for (let i = 0; i < 100 && !a.released; i++) l.step();
  assert(a.released, `seed ${seed}`);
  assert(l.stats.approvals > 0);
}
console.log(
  'PASS: 30 seeds, release preparation, independent gate, reviewer assignment and release',
);
const l = new Lab(
  c,
  {
    initial_workers: [
      { id: 'lead', role: 'tech_lead', allocations: { deploy: 100 }, releaseApprover: true },
      { id: 'qa', role: 'qa', allocations: { qa: 100 }, releaseApprover: true },
    ],
    commands: [],
  },
  1,
);
const f = l.features[0];
f.stage = 4;
f.fn = 'approval';
f.producer = 'lead';
f.ready = 0;
f.prerequisites = [];
f.policy = { owner: 'self', method: 'human' };
l.features.slice(1).forEach(x => (x.release_tick = 999));
assert(!l.eligible(l.workers[0], f));
assert(l.eligible(l.workers[1], f));
assert(!l.eligible({ id: 'agent', type: 'agent', releaseApprover: true }, f));
for (let i = 0; i < 10 && !f.released; i++) l.step();
assert(f.released);
assert(l.stats.human >= 1);
console.log('PASS: QA approval without deployment, no self or agent approval, capacity consumed');
