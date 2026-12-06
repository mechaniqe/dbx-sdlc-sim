import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.js';
import { insightModel } from '../../src/insights_model.js';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };
for (const s of suite.scenarios) {
  let l = new Lab(c, s, 42);
  let d = insightModel(l);
  assert.equal(d.projected, null);
  for (let i = 0; i < 480; i++) {
    l.step();
    if (i % 39 === 0 || i === 479) {
      d = insightModel(l);
      assert.equal(d.points.at(-1).tick, l.tick);
      assert.equal(d.points.at(-1).value, l.metrics().value);
      assert.equal(
        d.waiting,
        d.issues.reduce((n, g) => n + g.items.length, 0),
      );
      assert.ok(d.points.every((p, j) => !j || p.tick > d.points[j - 1].tick));
      if (l.tick >= 40) assert.ok(Number.isFinite(d.projected));
    }
  }
  assert.equal(d.elapsed, 100);
  assert.equal(d.projected, d.m.spent);
  assert.equal(
    d.phases.reduce((n, p) => n + p.firstReleases, 0),
    d.m.firstReleased,
  );
}
console.log('PASS insights history, projections, diagnostics, phase accounting');
