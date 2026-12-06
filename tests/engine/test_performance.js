import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.ts';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };
for (const s of suite.scenarios) {
  let l = new Lab(c, s, 42);
  l.run();
  let m = l.metrics(),
    p = l.telemetry.phases;
  assert.deepEqual(
    p.map(x => x.ticks),
    [120, 120, 240],
  );
  assert.ok(Math.abs(p.reduce((a, b) => a + b.spend, 0) - m.spent) < 0.001);
  assert.equal(
    p.reduce((a, b) => a + b.firstReleases, 0),
    m.firstReleased,
  );
  assert.equal(new Set(l.telemetry.firstReleases.map(x => x.id)).size, m.firstReleased);
  assert.equal(p[2].endValue, m.value);
  assert.ok(l.telemetry.firstReleases.every(x => x.leadTime > 0));
  assert.ok(l.telemetry.decisions.every(x => x.op));
}
let l = new Lab(c, { initial_workers: [], commands: [] }, 1);
l.step();
assert.ok(l.waitingWork(0).some(x => x.kind === 'missing competency'));
assert.equal(l.metrics().meanLeadTime, null);
assert.equal(l.metrics().valuePer10k, null);
console.log(
  'PASS: phase boundaries, spend reconciliation, first-release deduplication, lead time, decision recording, missing competency',
);
