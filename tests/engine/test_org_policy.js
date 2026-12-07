// Organization-wide execution/review policy with per-person overrides (v0.11).
import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.ts';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };

const base = suite.scenarios.find(s => s.id === 'ai_development_only');
const able = stage =>
  base.initial_workers.filter(w => c.workforce.roles[w.role].productivity[stage] > 0);
const withCommands = (id, commands) => ({
  ...base,
  id,
  commands: [
    ...base.commands.filter(x => !['set_execution_method', 'set_review_policy'].includes(x.op)),
    ...commands,
  ],
});

// 1. An organization policy runs exactly like the same override on every person able to
//    execute that stage (execution method, then review policy).
const variants = [
  {
    stage: 'dev',
    org: { op: 'set_org_execution_method', tick: 120, stage: 'dev', method: 'generated' },
    each: w => ({
      op: 'set_execution_method',
      tick: 120,
      worker: w.id,
      stage: 'dev',
      method: 'generated',
    }),
  },
  {
    stage: 'ba',
    org: { op: 'set_org_review_policy', tick: 0, stage: 'ba', owner: 'self', method: 'skip' },
    each: w => ({
      op: 'set_review_policy',
      tick: 0,
      worker: w.id,
      stage: 'ba',
      owner: 'self',
      method: 'skip',
    }),
  },
  {
    stage: 'qa',
    org: { op: 'set_org_review_policy', tick: 130, stage: 'qa', owner: 'peer', method: 'assisted' },
    each: w => ({
      op: 'set_review_policy',
      tick: 130,
      worker: w.id,
      stage: 'qa',
      owner: 'peer',
      method: 'assisted',
    }),
  },
];
for (const v of variants) {
  assert(able(v.stage).length > 1, `${v.stage}: more than one person can do it`);
  for (const seed of suite.seeds.slice(0, 5)) {
    const org = new Lab(c, withCommands('org', [v.org]), seed);
    const each = new Lab(c, withCommands('each', able(v.stage).map(v.each)), seed);
    const a = org.run(),
      b = each.run();
    assert.deepEqual(a, b, `${v.stage} seed ${seed}: org policy = per-person overrides`);
    assert(
      org.telemetry.decisions.some(d => d.op === v.org.op),
      `${v.stage}: the org command was accepted`,
    );
  }
}

// 2. Rules: phase gates, overrides win, clearing an override returns to the org policy,
//    agents keep their own review policy, invalid input is rejected.
const lab = new Lab(c, withCommands('rules', []), 1);
const review = (w, stage) => {
  const { owner, method } = lab.reviewPolicy(w, stage);
  return { owner, method };
};
const dev = lab.workers.find(w => w.id === 'd');
assert(
  !lab.command({ op: 'set_org_execution_method', stage: 'dev', method: 'assisted' }),
  'phase 1',
);
assert(
  !lab.command({ op: 'set_org_review_policy', stage: 'dev', owner: 'peer', method: 'assisted' }),
  'AI review in phase 1',
);
assert(lab.command({ op: 'set_org_review_policy', stage: 'dev', owner: 'peer', method: 'human' }));
assert(
  !lab.command({ op: 'set_org_review_policy', stage: 'nope', owner: 'peer', method: 'human' }),
  'unknown stage',
);
assert(
  !lab.command({ op: 'set_org_review_policy', stage: 'dev', owner: 'boss', method: 'human' }),
  'unknown owner',
);
assert.deepEqual(review(dev, 'dev'), { owner: 'peer', method: 'human' });
assert.equal(lab.execMethod(dev, 'dev'), 'human', 'no org execution method yet');

lab.run(c.time.assistance_unlock_tick);
assert(lab.command({ op: 'set_org_execution_method', stage: 'dev', method: 'assisted' }));
assert(
  !lab.command({ op: 'set_org_execution_method', stage: 'pm', method: 'assisted' }),
  'pm is not a stage',
);
assert(
  !lab.command({ op: 'set_org_review_policy', stage: 'dev', owner: 'agent', method: 'ai_only' }),
  'review agent in phase 2',
);
assert.equal(lab.execMethod(dev, 'dev'), 'assisted', 'follows the org policy');
assert(lab.command({ op: 'set_execution_method', worker: 'd', stage: 'dev', method: 'generated' }));
assert(
  lab.command({
    op: 'set_review_policy',
    worker: 'd',
    stage: 'dev',
    owner: 'self',
    method: 'assisted',
  }),
);
assert.equal(lab.execMethod(dev, 'dev'), 'generated', 'own override wins');
assert.deepEqual(review(dev, 'dev'), { owner: 'self', method: 'assisted' });
assert(lab.command({ op: 'clear_worker_policy', worker: 'd', stage: 'dev' }));
assert.equal(lab.execMethod(dev, 'dev'), 'assisted', 'back to the org policy');
assert.deepEqual(review(dev, 'dev'), { owner: 'peer', method: 'human' });
assert(!lab.command({ op: 'clear_worker_policy', worker: 'nobody', stage: 'dev' }));

lab.run(c.time.agents_unlock_tick);
assert(
  lab.command({ op: 'set_org_review_policy', stage: 'dev', owner: 'agent', method: 'ai_only' }),
);
assert(lab.command({ op: 'activate_agent', id: 'A1', stage: 'dev', function: 'execution' }));
const agent = lab.workers.find(w => w.id === 'A1');
assert.notEqual(lab.reviewPolicy(agent, 'dev').owner, 'agent', 'agents ignore the org policy');
assert(!lab.command({ op: 'clear_worker_policy', worker: 'A1', stage: 'dev' }), 'not for agents');

console.log(
  `PASS: org policy = per-person overrides (${variants.length} policies × 5 seeds); gates, overrides, clearing, agents`,
);
