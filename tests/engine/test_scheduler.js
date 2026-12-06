import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { Lab } from '../../src/engine.js';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };
const rows = [];
for (const s of suite.scenarios) {
  let v = 0,
    n = 0,
    complete = 0,
    spent = 0;
  for (const seed of suite.seeds) {
    let l = new Lab(c, s, seed);
    assert.equal(l.workers.length, s.initial_workers.length);
    while (l.step()) {
      let ids = l.features.map(f => f.worker).filter(Boolean);
      assert.equal(ids.length, new Set(ids).size, `one active task ${s.id} ${l.tick}`);
      assert.ok(l.workers.every(w => w.type !== 'human' || w.used <= 1.000001));
    }
    assert.equal(l.events.filter(e => e.type === 'rejected').length, 0);
    let m = l.metrics();
    v += m.value;
    n += m.released;
    spent += m.spent;
    complete += m.released === 10;
  }
  rows.push({
    strategy: s.id,
    features: n / suite.seeds.length,
    value: v / suite.seeds.length,
    complete,
    mean_spend: spent / suite.seeds.length,
  });
}
writeFileSync(
  new URL('../../test-output/batch_results.json', import.meta.url),
  JSON.stringify(rows, null, 2),
);
// Reproduce a single cross-functional developer with simultaneous eligible work.
const l = new Lab(
  c,
  { initial_workers: [{ id: 'd', role: 'dev', allocations: { arch: 40, dev: 60 } }], commands: [] },
  1,
);
for (const [i, f] of l.features.slice(0, 2).entries()) {
  f.stage = i === 0 ? 2 : 1;
  f.first = 0;
  f.ready = 0;
  f.prerequisites = [];
}
for (let i = 0; i < 18; i++) {
  l.step();
  assert.ok(l.features.filter(f => f.worker === 'd').length <= 1);
  if (i === 0) assert.equal(l.features.slice(0, 2).filter(f => f.remaining !== null).length, 1);
}
console.log(
  'PASS: 300 scenario runs, exclusive worker assignments, human capacity and solo developer regression',
);
console.table(rows);
// Mixed PM/BA must not starve Analysis when coordination uses a fraction of a tick.
const mixed = new Lab(
  c,
  {
    initial_workers: [
      { id: 'p', role: 'pm', allocations: { pm: 80, ba: 20 } },
      { id: 'd', role: 'dev', allocations: { dev: 100 } },
    ],
    commands: [],
  },
  1,
);
let analysisStarted = null,
  analysisFinished = null;
for (let i = 0; i < 100; i++) {
  mixed.step();
  if (analysisStarted === null && mixed.features[0].first !== null) analysisStarted = mixed.tick;
  if (analysisFinished === null && mixed.features[0].stage > 0) analysisFinished = mixed.tick;
}
assert.ok(analysisStarted !== null && analysisStarted <= 5);
assert.ok(analysisFinished !== null);
console.log('Mixed PM/BA regression:', { analysisStarted, analysisFinished });
