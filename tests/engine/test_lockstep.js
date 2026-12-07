// Lockstep groundwork (src/net): journal replay, clock follower, JSON round-trip of the Lab.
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
import { follow } from '../../src/net/follower.ts';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };

const deadline = c.time.deadline_tick;
const BEATS = [
  c.time.process_unlock_tick,
  c.time.assistance_unlock_tick,
  c.time.agents_unlock_tick,
];
/** Top-level Lab fields whose state differs (ignoring `skip`). */
const differing = (a, b, skip = ['c']) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    k => !skip.includes(k) && canonicalJson(a[k]) !== canonicalJson(b[k]),
  );

/** Plays a scenario the way the multiplayer client would: an empty unit Lab, the team hired by
 *  commands at tick 0, scripted decisions made through `lab.command()` between steps, and every
 *  decision journaled. Adds one command the engine rejects (agents are phase 3), since a
 *  rejection is logged and must replay too. Returns the live Lab, its journal and digests. */
function live(scenario, seed, stopAt = deadline) {
  const lab = new Lab(c, EMPTY_SCENARIO, seed),
    journal = [],
    digests = {};
  let n = 0;
  const make = command => {
    const { tick: _t, ...cmd } = command;
    journal.push({ tick: lab.tick, commandId: `c${n++}`, command: cmd });
    return lab.command(cmd);
  };
  for (const w of scenario.initial_workers) assert(make({ op: 'hire', ...w }));
  for (;;) {
    for (const x of scenario.commands.filter(x => x.tick === lab.tick)) make(x);
    if (lab.tick === 5)
      assert(!make({ op: 'activate_agent', id: 'early', stage: 'dev', function: 'execution' }));
    if (BEATS.includes(lab.tick)) digests[lab.tick] = digest(lab);
    if (lab.tick >= stopAt || !lab.step()) break;
  }
  digests.end = digest(lab);
  return { lab, journal, digests };
}

// 1. Replaying the journal rebuilds the live Lab (digest), at the deadline and mid-run.
const picks = suite.scenarios.filter(s =>
  [
    'traditional_balanced',
    'review_heavy',
    'governed_agentic',
    'aggressive_automation',
    'stale_knowledge',
  ].includes(s.id),
);
const seeds = [1, 7, 23];
for (const s of picks)
  for (const seed of seeds) {
    const run = live(s, seed);
    assert.equal(run.lab.tick, deadline);
    const r = replay(c, seed, run.journal);
    assert.equal(digest(r), run.digests.end, `replay ${s.id} seed ${seed}`);
    assert.deepEqual(r.metrics(), run.lab.metrics());
    for (const t of BEATS)
      assert.equal(
        digest(replay(c, seed, run.journal, t)),
        run.digests[t],
        `${s.id} ${seed} @${t}`,
      );
    // Shuffled delivery order (a reconnect upload) replays the same: entries sort by tick and
    // keep their order within a tick.
    const latestFirst = [...run.journal].sort((a, b) => b.tick - a.tick); // stable sort
    assert.equal(digest(replay(c, seed, latestFirst)), run.digests.end);
  }

// The journal could also be replayed through `scenario.commands` (Lab.step applies them at the
// start of the step). It reaches the same state: commands made between steps and commands
// applied first thing in the next step are equivalent, because `step()` measures phase spend
// from the telemetry rather than the live balance. One cosmetic difference: `hire()` copies
// every command field into the worker record, so a scripted hire leaves `tick` on the worker
// (and both paths leave `op: 'hire'`); see "Engine gaps" in docs/07_MULTIPLAYER.md.
{
  const s = picks.find(s => s.id === 'governed_agentic'),
    run = live(s, 3);
  const scripted = new Lab(
    c,
    {
      id: 'unit',
      initial_workers: [],
      commands: run.journal.map(e => ({ ...e.command, tick: e.tick })),
    },
    3,
  );
  scripted.run();
  assert.deepEqual(differing(scripted, run.lab, ['c', 'scenario']), ['workers']);
  assert(scripted.workers.some(w => w.tick === 0) && run.lab.workers.every(w => !('tick' in w)));
  for (const w of scripted.workers) delete w.tick;
  assert.deepEqual(differing(scripted, run.lab, ['c', 'scenario']), [], 'scenario.commands replay');
}

// 2. Following the server clock in bursts equals stepping one tick at a time, and the follower
// reports the beats it passes without stopping at them.
{
  const s = picks[0],
    seed = 11;
  const one = new Lab(c, EMPTY_SCENARIO, seed),
    burst = new Lab(c, EMPTY_SCENARIO, seed);
  for (const lab of [one, burst])
    for (const w of s.initial_workers) lab.command({ op: 'hire', ...w });
  const seen = [];
  for (let t = 1; t <= deadline; t++) {
    const r = follow(one, t);
    assert.equal(r.tick, t);
    seen.push(...r.beats);
  }
  assert.deepEqual(seen, BEATS);
  // Server ticks as a sleeping laptop sees them: big jumps across beats, in capped bursts.
  const passed = [];
  let server = 0;
  for (const jump of [3, 200, 1, 60, 216]) {
    server += jump;
    let r;
    do {
      r = follow(burst, server, 37);
      passed.push(...r.beats);
    } while (r.behind);
    assert.equal(burst.tick, server);
    assert.equal(
      digest(burst),
      digest(
        replay(
          c,
          seed,
          s.initial_workers.map((w, i) => ({
            tick: 0,
            commandId: `h${i}`,
            command: { op: 'hire', ...w },
          })),
          server,
        ),
      ),
    );
  }
  assert.deepEqual(passed, BEATS);
  assert.equal(digest(burst), digest(one));
  const end = follow(burst, deadline + 10);
  assert(end.done && !end.behind && end.tick === deadline);
  // A Lab ahead of the server is left alone.
  assert.equal(follow(burst, 5).tick, deadline);
  // Standing on a beat.
  const b = new Lab(c, EMPTY_SCENARIO, 1);
  assert(follow(b, BEATS[0]).atBeat);
  assert(!follow(b, BEATS[0] + 1).atBeat);
}

// 3. JSON round-trip: a Lab serialized at any tick, restored, and run on reaches the same
// digest as the uninterrupted run.
const broken = [];
for (const s of picks.slice(0, 3))
  for (const seed of [2, 19]) {
    const full = live(s, seed);
    for (const at of [0, 8, 41, 130, 300]) {
      const part = live(s, seed, at);
      const json = serialize(part.lab);
      const restored = restore(c, json);
      assert.equal(digest(restored), digest(part.lab), 'round-trip keeps the digest');
      assert(restored instanceof Lab);
      // Continue both: the remaining journal applies to the restored Lab.
      const rest = full.journal.filter(e => e.tick > at);
      const cont = lab => {
        let i = 0;
        while (lab.tick < deadline) {
          lab.step();
          while (i < rest.length && rest[i].tick === lab.tick) lab.command(rest[i++].command);
        }
        return lab;
      };
      cont(restored);
      cont(part.lab);
      if (digest(restored) !== digest(part.lab)) {
        const keys = differing(restored, part.lab);
        broken.push(`${s.id} seed ${seed} restored at ${at}: differs in ${keys.join(', ')}`);
      } else assert.equal(digest(restored), full.digests.end);
    }
  }
assert.deepEqual(broken, [], 'JSON round-trip diverges:\n' + broken.join('\n'));

console.log('lockstep journal/follower/round-trip ok');
