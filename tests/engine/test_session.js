// Lockstep session state machine and protocol envelope (src/net/session.ts, protocol.ts).
import assert from 'node:assert/strict';
import {
  control,
  createSession,
  issueTick,
  join,
  pendingAcks,
  report,
  stragglers,
  submitCommand,
} from '../../src/net/session.ts';
import { envelope, isJournalEntry, parseClient, parseServer } from '../../src/net/protocol.ts';
import c from '../../src/config/balance_config.json' with { type: 'json' };

const F = { role: 'facilitator' },
  unit = unitId => ({ role: 'unit', unitId });
const s = createSession('s1', c.time);
const hire = { op: 'hire', id: 'dev1', role: 'developer', allocations: { dev: 100 } };
const P = c.time.process_unlock_tick; // the process beat

// PREP: join, no ticks, commands at tick 0 (team setup), units can't start.
assert.equal(s.state, 'PREP');
assert(join(s, 'u1', 'Falcon').ok);
assert(join(s, 'u2', 'Heron').ok);
assert.equal(join(s, 'u3', 'Falcon').reason, 'duplicate_unit');
assert.equal(issueTick(s), null);
assert(submitCommand(s, 'u1', { tick: 0, commandId: 'a', command: hire }).accepted);
assert.equal(
  submitCommand(s, 'u1', { tick: 1, commandId: 'b', command: hire }).reason,
  'future_tick',
);
assert.equal(control(s, unit('u1'), 'start').reason, 'not_facilitator');
assert(control(s, F, 'start').ok);
assert.equal(s.state, 'RUNNING');
assert.equal(join(s, 'u4', 'Owl').reason, 'roster_locked');
assert.equal(control(s, F, 'start').reason, 'wrong_state');

// RUNNING: ticks until the week-2 process beat, then auto-pause.
const revision = s.revision;
for (let t = 1; t < c.time.process_unlock_tick; t++) assert.equal(issueTick(s), t);
assert.equal(s.state, 'RUNNING');
assert.equal(issueTick(s), c.time.process_unlock_tick);
assert.equal(s.state, 'PAUSED');
assert.deepEqual(s.pause, { reason: 'process_beat', tick: c.time.process_unlock_tick });
assert(s.revision > revision);
assert.equal(issueTick(s), null, 'no ticks while paused');
assert.equal(s.tick, c.time.process_unlock_tick);

// Acknowledgements: recorded per unit, only for the pause tick; they don't resume the clock.
assert.deepEqual(pendingAcks(s), ['u1', 'u2']);
assert.deepEqual(stragglers(s), ['u1', 'u2']);
assert.equal(report(s, 'u1', P - 3, { ack: true }).reason, 'stale_tick');
assert(report(s, 'u1', P, { ack: true, digest: 'abc' }).ok);
assert.equal(report(s, 'u1', P + 1).reason, 'future_tick');
assert.equal(report(s, 'nobody', P).reason, 'unknown_unit');
assert.deepEqual(pendingAcks(s), ['u2']);
assert.deepEqual(stragglers(s), ['u2']);
assert(report(s, 'u2', P - 2).ok);
assert.deepEqual(stragglers(s, 2), [], 'u2 is within slack');
assert(report(s, 'u2', P, { ack: true }).ok);
assert.deepEqual(pendingAcks(s), []);
assert.equal(s.state, 'PAUSED', 'all acknowledged, still paused');
assert.equal(s.units.u1.digest, 'abc');
// A report for an older tick doesn't move the unit back.
assert(report(s, 'u1', 3).ok);
assert.equal(s.units.u1.reportedTick, P);

// Only the facilitator resumes.
assert.equal(control(s, unit('u1'), 'resume').reason, 'not_facilitator');
assert.equal(control(s, unit('u2'), 'pause').reason, 'not_facilitator');
assert.equal(s.state, 'PAUSED');
assert(control(s, F, 'resume').ok);
assert.equal(s.state, 'RUNNING');
assert.equal(s.pause, null);
assert.equal(control(s, F, 'resume').reason, 'wrong_state');

// Commands while running and paused; retries are deduplicated by commandId.
issueTick(s); // P + 1
const cmd = { tick: P + 1, commandId: 'q1', command: { op: 'queue_process', id: 'ci' } };
const first = submitCommand(s, 'u1', cmd);
assert(first.accepted && first.at === P + 1);
const before = { journal: s.units.u1.journal.length, revision: s.revision };
assert.deepEqual(submitCommand(s, 'u1', cmd), first);
assert.deepEqual(submitCommand(s, 'u1', { ...cmd, tick: 3 }), first, 'retry returns first outcome');
assert.equal(s.units.u1.journal.length, before.journal);
assert.equal(s.revision, before.revision, 'a retry changes nothing');
// The same id from another unit is a different command.
assert(submitCommand(s, 'u2', cmd).accepted);
// A rejection is remembered too.
const late = submitCommand(s, 'u1', {
  tick: 4,
  commandId: 'q2',
  command: { op: 'enable_knowledge' },
});
assert.equal(late.reason, 'stale_tick');
issueTick(s);
assert.deepEqual(
  submitCommand(s, 'u1', { tick: P + 2, commandId: 'q2', command: { op: 'enable_knowledge' } }),
  late,
);
assert.equal(submitCommand(s, 'ghost', cmd).reason, 'unknown_unit');
assert(!('ghost/q1' in s.outcomes));

// Facilitator pause and the milestones.
assert(control(s, F, 'pause').ok);
assert.deepEqual(s.pause, { reason: 'facilitator', tick: P + 2 });
assert(
  submitCommand(s, 'u1', { tick: P + 2, commandId: 'q3', command: { op: 'enable_knowledge' } })
    .accepted,
);
assert(control(s, F, 'resume').ok);
const pauses = [];
while (s.state !== 'FINISHED') {
  const t = issueTick(s);
  if (t === null) {
    assert.equal(s.state, 'PAUSED');
    pauses.push(s.pause);
    assert.equal(control(s, unit('u2'), 'resume').reason, 'not_facilitator');
    assert(control(s, F, 'resume').ok);
  }
}
// The pause shows on the tick that reaches it; the null comes from the next attempt.
assert.deepEqual(pauses, [
  { reason: 'milestone', tick: c.time.assistance_unlock_tick },
  { reason: 'milestone', tick: c.time.agents_unlock_tick },
]);
assert.equal(s.tick, c.time.deadline_tick);
assert.equal(issueTick(s), null);
assert.equal(
  submitCommand(s, 'u1', { tick: 480, commandId: 'z', command: hire }).reason,
  'wrong_state',
);
assert.equal(control(s, F, 'finish').reason, 'wrong_state');
assert.deepEqual(stragglers(s, 0), ['u1', 'u2']);

// Early finish from PREP or PAUSED; the session is plain JSON.
const e = createSession('s2', c.time);
assert(control(e, F, 'finish').ok);
assert.equal(e.state, 'FINISHED');
assert.deepEqual(JSON.parse(JSON.stringify(s)), s);

// Envelopes.
const env = envelope('status', 's1', 3, 8, { ack: true, digest: 'abc' });
assert.deepEqual(parseClient(JSON.stringify(env)), { ok: true, message: env });
assert.equal(parseServer(env).ok, false, 'a client type is not a server message');
assert.equal(parseClient({ ...env, v: 2 }).reason, 'wrong_version');
assert.equal(parseClient('{nope').reason, 'bad_envelope');
assert.equal(parseClient({ ...env, tick: -1 }).reason, 'bad_envelope');
assert.equal(parseClient({ ...env, payload: [] }).reason, 'bad_envelope');
assert(parseServer(envelope('tick', 's1', 4, 9, { state: 'RUNNING', pause: null })).ok);
assert(isJournalEntry(cmd));
assert(!isJournalEntry({ ...cmd, commandId: '' }));
assert(!isJournalEntry({ ...cmd, command: {} }));

console.log('lockstep session ok');
