import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.ts';
import { debriefModel } from '../../src/debrief_model.ts';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };

const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} != ${b}`);
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

for (const s of suite.scenarios) {
  for (const seed of [1, 42]) {
    const l = new Lab(c, s, seed);
    for (const stop of [60, c.time.assistance_unlock_tick, 300, c.time.deadline_tick]) {
      l.run(stop);
      const d = debriefModel(l),
        m = l.metrics(),
        where = `${s.id} seed ${seed} tick ${l.tick}`;
      assert.equal(d.phases.length, 3, where);
      assert.equal(sum(d.phases.map(p => p.ticks)), l.tick, where);
      near(sum(d.phases.map(p => p.spend)), m.spent, where + ' spend');
      assert.equal(sum(d.phases.map(p => p.firstReleases)), m.firstReleased, where);
      for (const p of d.phases) {
        const at = `${where} phase ${p.phase}`;
        // Capacity history, grouped by phase, matches the phase telemetry.
        near(
          sum(p.hours) - p.hours.idle - p.hours.coordination + coordinationWork(l, p.phase),
          p.humanWork,
          at + ' human work',
        );
        assert.equal(p.hours.other, 0, at + ' unknown capacity label');
        near(sum(p.agentHours), p.agentWork, at + ' agent work');
        if (!p.ticks) {
          assert.equal(p.rate, null, at);
          assert.equal(p.oversightShare, null, at);
        }
        assert.ok(
          p.waits.every((w, i) => w.kind !== 'handoff' && (!i || w.hours <= p.waits[i - 1].hours)),
          at,
        );
      }
      // Decisions after launch are all counted, each once.
      assert.equal(
        d.setupDecisions + sum(d.phases.map(p => sum(p.decisions))),
        l.telemetry.decisions.length,
        where,
      );
      if (!d.final)
        assert.equal(d.defects, null, where + ': latent defects hidden before the deadline');
    }
    const d = debriefModel(l),
      m = l.metrics();
    assert.ok(d.final);
    assert.equal(sum(d.defects.map(x => x.escaped)), m.escaped, `${s.id} escaped`);
    assert.equal(sum(d.defects.map(x => x.introduced)), l.defects.length, `${s.id} defects`);
    for (const x of d.defects) {
      assert.ok(x.introduced > 0 && x.unreleased >= 0, `${s.id} ${x.method}`);
      near(x.caught, (100 * x.resolved) / x.introduced, `${s.id} ${x.method} caught`);
    }
    assert.doesNotThrow(() => JSON.stringify(d));
  }
}

// Coordination (PM duty) is work; coordination overhead is not. The model groups both as
// coordination, so add the duty back to compare with the engine's work hours.
function coordinationWork(l, phase) {
  const u = [l.c.time.assistance_unlock_tick, l.c.time.agents_unlock_tick];
  let h = 0;
  for (const row of Object.values(l.capacityHistory)) {
    if (row.type !== 'human') continue;
    for (const [week, data] of Object.entries(row.weeks))
      if (1 + u.filter(t => Number(week) * 40 >= t).length === phase) h += data.Coordination || 0;
  }
  return h;
}
console.log('PASS debrief phase accounting, decisions, defects by method');
