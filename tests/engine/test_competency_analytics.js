import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.js';
import { competencyModel } from '../../src/insights_model.js';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };
const synthetic = {
  c,
  capacityHistory: {
    d: {
      type: 'human',
      role: 'dev',
      weeks: {
        0: {
          'DEV execution': 6,
          'QA verification': 4,
          Idle: 10,
          'Coordination overhead': 1,
          'Release approval': 2,
        },
        1: { 'ARCH execution': 2 },
      },
    },
    q: { type: 'human', role: 'qa', weeks: { 0: { 'QA execution': 2 } } },
    a: { type: 'agent', role: 'dev', weeks: { 0: { 'DEV execution': 100 } } },
  },
};
let m = competencyModel(synthetic, 0);
assert.equal(m.totals.hours, 12);
assert.equal(m.bands.primary, 8);
assert.equal(m.bands.low, 4);
assert.equal(m.bands.secondary, 0);
assert.ok(m.warning);
assert.equal(m.totals.reference, 10);
assert.equal(m.totals.verification, 4);
assert.equal(competencyModel(synthetic, null).totals.hours, 14);
assert.equal(competencyModel(synthetic, 1, 'd').bands.secondary, 2);
assert.equal(competencyModel(synthetic, 1, 'd').warning, false);
assert.equal(competencyModel(synthetic, 5).reference, null);
for (const s of suite.scenarios) {
  let l = new Lab(c, s, 211);
  l.run();
  let a = competencyModel(l);
  let expected = Object.values(l.capacityHistory)
    .filter(w => w.type === 'human')
    .flatMap(w => Object.values(w.weeks))
    .flatMap(w => Object.entries(w))
    .filter(([k]) => /^(BA|ARCH|DEV|QA|DEPLOY) (execution|verification)$/.test(k))
    .reduce((n, [k, v]) => n + v, 0);
  assert.ok(Math.abs(a.totals.hours - expected) < 1e-6);
  assert.ok(Math.abs(Object.values(a.bands).reduce((n, v) => n + v, 0) - expected) < 1e-6);
  assert.ok(Math.abs(a.totals.execution + a.totals.verification - expected) < 1e-6);
  assert.ok(Math.abs(a.workers.reduce((n, v) => n + v.hours, 0) - expected) < 1e-6);
  assert.ok(Math.abs(Object.values(a.stages).reduce((n, v) => n + v.hours, 0) - expected) < 1e-6);
  assert.ok(
    Math.abs(
      Array.from({ length: 12 }, (_, i) => competencyModel(l, i).totals.hours).reduce(
        (a, b) => a + b,
        0,
      ) - expected,
    ) < 1e-6,
  );
}
console.log(
  'PASS competency analytics: synthetic coefficients, review distinction, excluded categories, empty periods, worker/stage/week reconciliation across all ' +
    suite.scenarios.length +
    ' scenarios',
);
