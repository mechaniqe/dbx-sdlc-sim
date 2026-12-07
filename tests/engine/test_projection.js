// Projector projection and results export (src/net/projection.ts, results.ts): incremental replay
// equals a full replay, the common tick, the display rules, and the hidden-state filter (no latent
// defects or anything derived from them before the final reveal).
import assert from 'node:assert/strict';
import { Lab } from '../../src/engine.ts';
import {
  EMPTY_SCENARIO,
  canonicalJson,
  digest,
  replay,
  restore,
  serialize,
} from '../../src/net/journal.ts';
import {
  advance,
  commonTick,
  initialDisplay,
  projection,
  projectionMessage,
  setView,
} from '../../src/net/projection.ts';
import { parseClient } from '../../src/net/protocol.ts';
import { resultsExport, resultsSummary } from '../../src/net/results.ts';
import { control, createSession, issueTick, join, report } from '../../src/net/session.ts';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };

const deadline = c.time.deadline_tick;
const F = { role: 'facilitator' };

/** A scenario played as a multiplayer unit: team hired at tick 0, scripted decisions made
 *  between steps, every decision journaled (as test_lockstep.js). */
function live(scenario, seed, stopAt = deadline) {
  const lab = new Lab(c, EMPTY_SCENARIO, seed),
    journal = [];
  let n = 0;
  const make = command => {
    const { tick: _t, ...cmd } = command;
    journal.push({ tick: lab.tick, commandId: `c${n++}`, command: cmd });
    return lab.command(cmd);
  };
  for (const w of scenario.initial_workers) make({ op: 'hire', ...w });
  for (;;) {
    for (const x of scenario.commands.filter(x => x.tick === lab.tick)) make(x);
    if (lab.tick >= stopAt || !lab.step()) break;
  }
  return { lab, journal };
}
const byId = id => suite.scenarios.find(s => s.id === id);
const picks = ['traditional_balanced', 'governed_agentic', 'aggressive_automation'];

// 1. advance(): the server's incremental replay equals a full replay at every target, as the
//    journal grows the way the server receives it (entries up to the committed tick).
for (const id of picks) {
  const seed = 11;
  const { journal } = live(byId(id), seed);
  let r = null;
  for (const target of [0, 1, 39, 40, 41, 119, 120, 200, 240, 241, 400, deadline]) {
    const known = journal.filter(e => e.tick <= target);
    r = advance(r, c, seed, known, target);
    assert.equal(r.lab.tick, target, `${id}: at ${target}`);
    assert.equal(digest(r.lab), digest(replay(c, seed, known, target)), `${id} @${target}`);
  }
  // Decisions arriving for the tick the Lab stands on are applied in place, no replay needed.
  const tickZero = journal.filter(e => e.tick === 0);
  let z = advance(null, c, seed, tickZero.slice(0, 1), 0);
  const lab0 = z.lab;
  z = advance(z, c, seed, tickZero, 0);
  assert.equal(z.lab, lab0, 'same Lab reused');
  assert.equal(digest(z.lab), digest(replay(c, seed, tickZero, 0)));
  // A late upload for an earlier tick (reconnect) forces a full replay; a lower target too.
  const mid = advance(null, c, seed, [], 60);
  const late = advance(
    mid,
    c,
    seed,
    journal.filter(e => e.tick <= 60),
    60,
  );
  assert.notEqual(late.lab, mid.lab);
  assert.equal(digest(late.lab), digest(replay(c, seed, journal, 60)));
  const back = advance(late, c, seed, journal, 30);
  assert.equal(digest(back.lab), digest(replay(c, seed, journal, 30)));
}

// 2. commonTick(): the slowest team keeping up; stragglers don't hold it back; monotonic.
{
  const s = createSession('p1', c.time);
  join(s, 'u1', 'Falcon');
  join(s, 'u2', 'Heron');
  join(s, 'u3', 'Owl');
  assert.equal(commonTick(s), 0);
  control(s, F, 'start');
  for (let i = 0; i < 10; i++) issueTick(s);
  report(s, 'u1', 10);
  report(s, 'u2', 9);
  report(s, 'u3', 2); // a straggler (more than 2 behind while running)
  assert.equal(commonTick(s), 9);
  assert.equal(commonTick(s, 9), 9);
  report(s, 'u3', 8); // catching up: within the slack, but the common tick never goes back
  assert.equal(commonTick(s, 9), 9);
  assert.equal(commonTick(s, 0), 8);
  control(s, F, 'pause'); // paused: no slack, only teams at the pause tick count
  assert.equal(commonTick(s), 10);
  report(s, 'u2', 10);
  report(s, 'u3', 10);
  assert.equal(commonTick(s), 10);
  assert(commonTick(s, 99) <= s.tick, 'never above the committed clock');
}

// 3. Display rules: views by name, the reveal only once finished, and it sticks.
{
  const d = initialDisplay();
  assert.deepEqual(d, { view: 'ecosystem', revealed: false });
  assert(setView(d, 'live', 'RUNNING').ok);
  assert.equal(setView(d, 'scoreboard', 'RUNNING').reason, 'bad_envelope');
  assert.equal(setView(d, 'reveal', 'RUNNING').reason, 'wrong_state');
  assert.equal(setView(d, 'reveal', 'PAUSED').reason, 'wrong_state');
  assert.deepEqual(d, { view: 'live', revealed: false });
  assert(setView(d, 'reveal', 'FINISHED').ok);
  assert(setView(d, 'landscape', 'FINISHED').ok);
  assert.deepEqual(d, { view: 'landscape', revealed: true });
  const msg = parseClient({
    v: 1,
    type: 'display',
    sessionId: 'x',
    revision: 0,
    tick: 0,
    payload: { view: 'live' },
  });
  assert(msg.ok && msg.message.type === 'display', 'display is a client message');
}

// 4. The hidden-state filter.
const FORBIDDEN = [
  'quality',
  'escaped',
  'critical',
  'latent',
  'defects',
  'seed',
  'journal',
  'digest',
  'org',
  'policy',
  'review',
  'exec',
  'allocations',
  'releaseApprover',
];
/** Every object key anywhere in `x`. */
const keysOf = (x, out = new Set()) => {
  if (Array.isArray(x)) x.forEach(v => keysOf(v, out));
  else if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) {
      out.add(k);
      keysOf(v, out);
    }
  return out;
};
{
  const seed = 5,
    stop = 300;
  const s = createSession('p2', c.time);
  const runs = {};
  picks.forEach((id, i) => {
    join(s, 'u' + (i + 1), ['Falcon', 'Heron', 'Owl'][i]);
    runs['u' + (i + 1)] = live(byId(id), seed, stop);
  });
  control(s, F, 'start');
  while (s.tick < stop) {
    issueTick(s);
    if (s.state === 'PAUSED') control(s, F, 'resume');
  }
  for (const id of Object.keys(s.units)) {
    s.units[id].journal = runs[id].journal;
    report(s, id, stop);
  }
  const labs = Object.fromEntries(Object.entries(runs).map(([id, r]) => [id, r.lab]));
  const d = initialDisplay();
  const p = projection(s, c.time, d, commonTick(s), labs);
  assert.equal(p.commonTick, stop);
  assert.equal(p.view, 'ecosystem');
  assert.deepEqual(
    p.teams.map(t => t.alias),
    ['Falcon', 'Heron', 'Owl'],
    'join order, no ranking',
  );
  const keys = keysOf(projectionMessage(p, s.revision));
  for (const k of FORBIDDEN) assert(!keys.has(k), `no "${k}" before the reveal`);
  assert(p.teams.every(t => t.hidden === null));
  assert(p.teams.every(t => t.observed.tick === stop && !t.behind));
  // The observed numbers are the engine's own where they overlap.
  for (const t of p.teams) {
    const m = labs[t.unitId].metrics();
    for (const k of ['value', 'released', 'spent', 'incidents', 'detected', 'rework'])
      assert.equal(t.observed[k], m[k], `${t.alias} ${k}`);
    assert.equal(t.series.at(-1).tick, stop);
    assert(t.roster.humans.length > 0, `${t.alias} has people`);
  }
  // Invariance: changing only undetected defects changes the true quality, not the projection.
  const total = Object.values(labs).reduce(
    (n, l) => n + l.defects.filter(x => x.status === 'latent').length,
    0,
  );
  assert(total > 0, 'the fixture has latent defects');
  const twisted = {};
  for (const [id, lab] of Object.entries(labs)) {
    const t = restore(c, serialize(lab));
    for (const x of t.defects) if (x.status === 'latent') x.severity = 2;
    const f = t.features.find(f => f.released);
    if (f)
      t.defects.push({
        feature: f.id,
        origin: 2,
        attempt: 9,
        severity: 2,
        status: 'latent',
        method: 'manual',
      });
    assert.notEqual(canonicalJson(t.metrics()), canonicalJson(lab.metrics()));
    twisted[id] = t;
  }
  assert.equal(
    canonicalJson(projection(s, c.time, d, commonTick(s), twisted)),
    canonicalJson(p),
    'the projection does not read latent defects',
  );
  // A reveal request before the finish changes nothing, even if the flag were set.
  const forced = { view: 'reveal', revealed: true };
  const early = projection(s, c.time, forced, commonTick(s), labs);
  assert(!early.revealed && early.view === 'landscape' && early.teams.every(t => !t.hidden));
  // A team behind the common tick is flagged, not dropped.
  const behindLab = replay(c, seed, runs.u2.journal, stop - 20);
  const pb = projection(s, c.time, d, stop, { ...labs, u2: behindLab });
  assert.deepEqual(
    pb.teams.map(t => t.behind),
    [false, true, false],
  );

  // After the finish, the reveal adds the hidden metrics (the engine's own numbers).
  control(s, F, 'finish');
  assert(setView(d, 'reveal', s.state).ok);
  const r = projection(s, c.time, d, commonTick(s, stop), labs);
  assert(r.revealed && r.view === 'reveal');
  for (const t of r.teams) {
    const m = labs[t.unitId].metrics();
    assert.equal(t.hidden.quality, m.quality);
    assert.equal(t.hidden.escaped, m.escaped);
    assert.equal(t.hidden.critical, m.critical);
  }

  // 5. Results export: full metrics per team in join order, and a readable summary.
  const x = resultsExport({
    session: s,
    build: 'test+0',
    seed,
    createdAt: '2026-12-07T10:00:00.000Z',
    revealed: true,
    verification: {},
    labs,
    now: new Date('2026-12-07T11:00:00.000Z'),
  });
  assert.equal(x.format, 'sdlc-session-results');
  assert.equal(x.incomplete, true, 'finished before the deadline');
  assert.deepEqual(
    x.teams.map(t => t.alias),
    ['Falcon', 'Heron', 'Owl'],
  );
  x.teams.forEach(t => {
    assert.deepEqual(t.metrics, labs[t.unitId].metrics());
    assert.equal(t.journal.length, runs[t.unitId].journal.length);
    assert.equal(t.phases.length, 3);
  });
  assert.deepEqual(JSON.parse(JSON.stringify(x)), x, 'plain JSON');
  const md = resultsSummary(x);
  assert.match(md, /^# Session p2: results/);
  assert.match(md, /finished early at tick 300 of 480/);
  for (const a of ['Falcon', 'Heron', 'Owl']) assert(md.includes(a));
  assert.match(md, /Final quality \(simulated\)/);
  assert(!/winner|rank|1st|first place/i.test(md.replace(/compare trade-offs, not winners/, '')));
  assert.match(resultsSummary({ ...x, teams: [], state: 'PREP', tick: 0 }), /No teams joined/);
}

console.log('projection tests passed');
