// Agent supervision: requests are cleared only by qualified humans holding the supervision
// responsibility; the diagnostics model must say why a request is waiting. Since v0.10.10 a free
// qualified person may take the task over (withdrawing the request), and deactivating an agent
// withdraws its requests.
import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.ts';
import { supervisionCoverage, supervisionRequests } from '../../src/supervision_model.ts';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import scenarios from '../../src/config/scenarios.json' with { type: 'json' };
const base = (scenarios.scenarios || scenarios).find(s => s.id === 'traditional_balanced');
const WAVE3 = ['search', 'approvals', 'reporting'];
// Nobody but the agent can execute Analysis (the BA only verifies), so requests cannot be
// bypassed by a human takeover.
const AGENT_ONLY = { p: { pm: 1 }, b: { ba_review: 1 } };

// Playtest setup: default team, Analysis execution agent with independent human review.
function playtest(seed, allocations = {}) {
  const l = new Lab(c, { ...base, commands: [] }, seed);
  l.run(c.time.agents_unlock_tick);
  assert(
    l.command({
      op: 'activate_agent',
      id: 'A1',
      stage: 'ba',
      function: 'execution',
      review_owner: 'peer',
      review_method: 'human',
    }),
  );
  for (const [id, a] of Object.entries(allocations))
    assert(l.command({ op: 'set_allocations', worker: id, allocations: a }), id);
  return l;
}
const feature = (l, id) => l.features.find(f => f.id === id);
const steps = (l, n, until = () => false) => {
  for (let i = 0; i < n && !until(); i++) l.step();
};

// Coverage mirrors config, not profession labels.
{
  const l = playtest(1);
  const roles = s => supervisionCoverage(l, s).qualifiedRoles.map(r => r.role);
  assert.deepEqual(roles('ba'), ['ba', 'pm', 'qa']);
  assert.deepEqual(roles('qa'), ['qa', 'tech_lead', 'dev']);
  assert.equal(supervisionCoverage(l, 'pm').needed, false);
  const cov = supervisionCoverage(l, 'ba');
  assert.equal(cov.supervisors.length, 0);
  assert.deepEqual(cov.candidates.map(w => w.id).sort(), ['b', 'p', 'q']);
}

for (let seed = 1; seed <= 5; seed++) {
  // 1. Default team, no supervisor: a free qualified person takes the work over and the
  //    agent's request is withdrawn; nobody supervises implicitly.
  {
    const l = playtest(seed);
    steps(l, 120, () => WAVE3.every(id => feature(l, id).stage > 0));
    for (const id of WAVE3) assert(feature(l, id).stage > 0, `seed ${seed} ${id} stuck`);
    assert(
      l.events.some(e => e.type === 'handover' && /agent request withdrawn/.test(e.message)),
      `seed ${seed}: no takeover logged`,
    );
    assert(!l.workers.some(w => w.supervising), 'supervision happened without a supervisor');
  }

  // 1b. No supervisor and no person who can take over: requests stay open.
  {
    const l = playtest(seed, AGENT_ONLY);
    steps(l, 40);
    const r = supervisionRequests(l);
    assert.deepEqual(r.map(x => x.id).sort(), WAVE3.slice().sort(), `seed ${seed}`);
    for (const x of r) {
      assert.equal(x.state, 'none');
      assert.equal(x.agent, 'A1');
      assert.equal(x.kind, 'clarification');
      assert.equal(x.remaining, c.agents.clarification_work);
      assert.equal(feature(l, x.id).stage, 0);
    }
  }

  // 2. Supervision held only by unrelated or below-threshold competency.
  {
    const l = playtest(seed, {
      ...AGENT_ONLY,
      t: { arch: 1, deploy: 1, supervision: 1 }, // Technical Lead: no Analysis competency
      d: { dev: 1, supervision: 1 },
    });
    steps(l, 40);
    const r = supervisionRequests(l);
    assert.equal(r.length, 3);
    for (const x of r) {
      assert.equal(x.state, 'none');
      assert.deepEqual(x.coverage.unqualified.map(w => w.id).sort(), ['d', 't']);
      assert.equal(x.remaining, c.agents.clarification_work);
    }
    // Nonzero but below threshold: a BA (QA rate 0.4) cannot supervise QA work.
    const qa = supervisionCoverage(l, 'qa');
    assert(!qa.qualifiedRoles.some(r => r.role === 'ba'));
    assert.equal(c.workforce.roles.ba.productivity.qa, 0.4);
  }

  // 3. An assigned qualified supervisor clears requests and real progress resumes.
  {
    const l = playtest(seed, { ...AGENT_ONLY, b: { ba_review: 1, supervision: 1 } });
    let seen = new Set();
    steps(l, 80, () => {
      for (const x of supervisionRequests(l))
        if (x.state === 'resolving') seen.add(x.id + ':' + x.resolver);
      return WAVE3.every(id => feature(l, id).stage > 0);
    });
    assert(seen.size > 0, `seed ${seed}: no resolution observed`);
    assert([...seen].every(s => s.endsWith(':b')));
    for (const id of WAVE3) assert(feature(l, id).stage > 0, `seed ${seed} ${id} stuck`);
  }
}

// 4. Supervision interrupts a busy supervisor's own task, which resumes afterwards (playtest:
//    agents used to sit idle until the supervisor finished).
{
  const l = playtest(1, AGENT_ONLY);
  steps(l, 100, () => l.features.some(f => f.worker === 'q' && f.remaining > 2));
  const task = l.features.find(f => f.worker === 'q');
  assert(task, 'QA engineer never picked up a task');
  assert(l.command({ op: 'set_allocations', worker: 'q', allocations: { qa: 1, supervision: 1 } }));
  let r = supervisionRequests(l);
  assert(r.length && r.every(x => x.state === 'next'), r.map(x => x.state).join());
  assert(r[0].coverage.supervisors.find(w => w.id === 'q').busyWith === task.id);
  const left = task.remaining;
  l.step();
  r = supervisionRequests(l);
  assert(
    r.some(x => x.state === 'resolving' && x.resolver === 'q'),
    'supervision did not start',
  );
  assert.equal(task.worker, 'q', 'supervisor dropped the task it was working on');
  steps(l, 40, () => !supervisionRequests(l).length);
  assert(!supervisionRequests(l).length, 'requests never cleared');
  steps(l, 40, () => task.worker !== 'q' || task.remaining < left - 1e-9);
  assert(task.worker !== 'q' || task.remaining < left - 1e-9, 'task never resumed');
}

// 5. Independent human review is separate: still pending after clarification.
{
  const l = playtest(2, {
    p: { pm: 1 }, // no Analysis reviewer left
    b: { ba_execute: 1, supervision: 1 },
  });
  steps(l, 80, () => l.features.some(f => f.producer === 'A1' && f.fn === 'verification'));
  const f = l.features.find(f => f.producer === 'A1' && f.fn === 'verification');
  assert(f, 'agent never completed clarified work');
  assert.equal(f.policy.owner, 'peer');
  assert.equal(f.request, 0);
  assert(!supervisionRequests(l).some(x => x.id === f.id));
  steps(l, 10);
  assert.equal(f.stage, 0);
  assert.equal(l.waitingWork().find(w => w.id === f.id)?.kind, 'missing reviewer');
  assert(l.command({ op: 'set_allocations', worker: 'p', allocations: { pm: 1, ba: 1 } }));
  steps(l, 40, () => f.stage > 0);
  assert(f.stage > 0, 'review never completed after a reviewer was assigned');
}

// 6. Deactivating the agent withdraws its requests; the work returns to normal scheduling.
{
  const l = playtest(1, AGENT_ONLY);
  steps(l, 40);
  assert.equal(supervisionRequests(l).length, 3);
  assert(l.command({ op: 'deactivate_agent', worker: 'A1' }));
  assert.equal(supervisionRequests(l).length, 0);
  for (const id of WAVE3) assert.equal(feature(l, id).request, 0);
  assert.equal(
    l.events.filter(e => /agent deactivated; supervision request withdrawn/.test(e.message)).length,
    3,
  );
  assert(l.command({ op: 'set_allocations', worker: 'p', allocations: { pm: 1, ba: 1 } }));
  steps(l, 120, () => WAVE3.every(id => feature(l, id).stage > 0));
  for (const id of WAVE3) assert(feature(l, id).stage > 0, `${id} stuck after deactivation`);
}

// 7. No fifth agent.
{
  const l = playtest(1);
  for (let i = 2; i <= 4; i++)
    assert(l.command({ op: 'activate_agent', id: 'A' + i, stage: 'dev', function: 'execution' }));
  assert(!l.command({ op: 'activate_agent', id: 'A5', stage: 'qa', function: 'execution' }));
  assert.equal(l.workers.filter(w => w.type === 'agent').length, c.agents.active_limit);
}

console.log(
  'PASS: supervision coverage, takeover, no/unqualified/busy/assigned supervisor, review after clarification, deactivation, agent cap',
);
