// Session server integration test: `node server/test_integration.ts` (npm run test:server).
// A real server (in-process, fast tick) with fake units from sim_client.ts: start → ticks flow,
// auto-pause at the beats, units can't control the clock, a crashed unit recovers and catches up,
// a restart restores PAUSED at the same tick, and journals verify at the finish. The projector:
// a read-only credential that can't control the clock, a filtered projection (no hidden state
// before the final reveal), the facilitator's view switch and reveal, the results export, and a
// reissued projector token.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import type { ConsoleView } from '../src/net/console_view.ts';
import type { Projection } from '../src/net/projection.ts';
import type { ResultsExport } from '../src/net/results.ts';
import {
  CONFIG,
  FacilitatorClient,
  ProjectorClient,
  SimUnit,
  SUITE,
  waitFor,
} from './sim_client.ts';
import { AUTH_PREFIX, startServer, SUBPROTOCOL, type ServerOptions } from './server.ts';

const T = CONFIG.time;
const dir = mkdtempSync(join(tmpdir(), 'sdlc-server-'));
const stateFile = join(dir, 'session.json');
const opts: ServerOptions = {
  config: CONFIG,
  build: 'test+0',
  stateFile,
  port: 0,
  host: '127.0.0.1',
  tickMs: 5,
  projectionMs: 20,
  log: () => {},
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const get = (url: string, tok: string) =>
  fetch(url, { headers: { authorization: 'Bearer ' + tok } });
/** Hidden state the shared display must not carry before the final reveal. */
const HIDDEN_KEYS = ['quality', 'escaped', 'critical', 'latent', 'seed', 'journal', 'digest'];
const keysOf = (x: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(x)) x.forEach(v => keysOf(v, out));
  else if (x && typeof x === 'object')
    for (const [k, v] of Object.entries(x)) {
      out.add(k);
      keysOf(v, out);
    }
  return out;
};
const assertFiltered = (p: Projection, where: string) => {
  assert(!p.revealed && p.teams.every(t => t.hidden === null), where + ': not revealed');
  const keys = keysOf(p);
  for (const k of HIDDEN_KEYS) assert(!keys.has(k), `${where}: "${k}" in the projection`);
};

let srv = await startServer(opts);
try {
  const tickNow = () => srv.session()!.tick;
  assert.equal((await fetch(srv.url + '/healthz')).status, 200);

  // ---- Create, join, refusals in PREP ------------------------------------------------------------
  const { client: fac, seed } = await FacilitatorClient.create(srv.url, 7);
  assert.equal(seed, 7);
  const again = await fetch(srv.url + '/api/session', { method: 'POST', body: '{}' });
  assert.equal(again.status, 409, 'a second create without the facilitator token is refused');
  await fac.open();
  await waitFor(() => fac.view !== null, 'console view');
  assert(fac.projectorToken, 'the projector token comes with the session');
  const projector = new ProjectorClient(srv.url, fac.sessionId, fac.projectorToken);
  await projector.open();
  await waitFor(() => projector.projection !== null, 'first projection');
  assert.equal(projector.projection!.view, 'ecosystem');
  await waitFor(() => fac.view!.projector.connections === 1, 'console sees the projector');
  // The projector credential reads the projection only.
  assert.equal((await get(srv.url + '/api/projection', fac.projectorToken)).status, 200);
  for (const path of ['/api/report', '/api/session', '/api/export'])
    assert.equal((await get(srv.url + path, fac.projectorToken)).status, 401, path);
  const rotateRefused = await fetch(srv.url + '/api/projector', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + fac.projectorToken },
  });
  assert.equal(rotateRefused.status, 401);

  const picks = [
    'traditional_balanced',
    'review_heavy',
    'governed_agentic',
    'aggressive_automation',
  ];
  const units = picks.map(
    (id, i) =>
      new SimUnit(srv.url, fac.sessionId, `Team ${i + 1}`, {
        scenario: SUITE.scenarios.find(s => s.id === id)!,
        lie: i === 3, // reports a wrong final digest: verification must catch it
      }),
  );
  for (const u of units) await u.join();
  const dup = new SimUnit(srv.url, fac.sessionId, 'team 1', { scenario: units[0].opts.scenario });
  await assert.rejects(dup.join(), /409/, 'aliases are unique (case-insensitive)');
  for (const u of units) await u.open();
  await waitFor(() => units.every(u => u.lab !== null), 'unit bootstraps');
  // A unit's credential doesn't make it the facilitator, and a foreign origin can't connect.
  assert.equal(
    (
      await fetch(srv.url + '/api/report', {
        headers: { authorization: 'Bearer ' + units[0].credential },
      })
    ).status,
    401,
  );
  const foreign = new WebSocket(
    srv.url.replace('http', 'ws') + '/ws',
    [SUBPROTOCOL, AUTH_PREFIX + units[0].credential],
    {
      headers: { origin: 'https://elsewhere.example' },
    },
  );
  const refused = await new Promise<number>(resolve =>
    foreign.on('unexpected-response', (_q, res) => resolve(res.statusCode ?? 0)),
  );
  assert.equal(refused, 403);

  units[0].send('control', 0, { action: 'start' });
  await waitFor(() => units[0].errors.includes('not_facilitator'), 'unit start refused');
  assert.equal(srv.session()!.state, 'PREP');
  assert.equal((await get(srv.url + '/api/projection', units[0].credential)).status, 401);
  units[0].send('display', 0, { view: 'live' });
  await waitFor(() => units[0].errors.filter(e => e === 'not_facilitator').length === 2, 'unit');
  projector.send('control', 0, { action: 'start' });
  projector.send('display', 0, { view: 'reveal' });
  projector.send('status', 0, {});
  await waitFor(() => projector.errors.length === 3, 'projector refused');
  assert(projector.errors.every(e => e === 'not_facilitator'));
  assert.equal(srv.session()!.state, 'PREP');
  // The ecosystem view already shows the teams hired at tick 0.
  await waitFor(
    () =>
      projector.projection!.teams.length === 4 &&
      projector.projection!.teams.every(t => t.roster.humans.length > 0),
    'teams in the ecosystem view',
  );
  assert.deepEqual(
    projector.projection!.teams.map(t => t.alias),
    units.map(u => u.alias),
    'join order',
  );

  // ---- Start: ticks flow, the process beat pauses ------------------------------------------------
  fac.control('start');
  await waitFor(() => fac.state === 'PAUSED', 'process beat pause');
  assert.deepEqual(srv.session()!.pause, { reason: 'process_beat', tick: T.process_unlock_tick });
  await waitFor(() => units.every(u => u.lab!.tick === T.process_unlock_tick), 'units at the beat');
  await waitFor(
    () => fac.view!.pendingAcks.length === 0 && fac.view!.units.every(u => u.acked),
    'acks',
  );
  fac.display('live');
  await waitFor(() => projector.projection!.view === 'live', 'view switch reaches the projector');
  await waitFor(() => fac.view!.projector.display.view === 'live', 'console shows the view');
  fac.display('reveal');
  await waitFor(() => fac.errors.includes('wrong_state'), 'no reveal before the finish');
  assert.equal(srv.session()!.state, 'PAUSED');
  assert.equal(projector.projection!.revealed, false);
  await waitFor(
    () => projector.projection!.commonTick === T.process_unlock_tick,
    'projection at the beat',
  );
  const late = await startServerJoinRefused();
  assert.equal(late, 409, 'the roster locks at start');

  // Units acknowledge but can't resume.
  units[1].send('control', T.process_unlock_tick, { action: 'resume' });
  await waitFor(() => units[1].errors.includes('not_facilitator'), 'unit resume refused');
  await sleep(50);
  assert.equal(srv.session()!.state, 'PAUSED');
  assert.equal(tickNow(), T.process_unlock_tick);

  // ---- A unit crashes (loses its Lab), misses ticks, recovers from bootstrap ---------------------
  fac.control('resume');
  await waitFor(() => tickNow() >= 30, 'tick 30');
  const crashed = units[2];
  crashed.crash();
  const crashTick = tickNow();
  await waitFor(() => tickNow() >= crashTick + 20, 'ticks while the unit is away');
  await waitFor(() => {
    const v = fac.view!.units.find(u => u.unitId === crashed.unitId)!;
    return !v.connected && v.straggler;
  }, 'console shows the straggler');
  await crashed.open();
  await waitFor(
    () => fac.state === 'PAUSED' && fac.pause?.tick === T.assistance_unlock_tick,
    'milestone pause',
  );
  assert.equal(srv.session()!.pause!.reason, 'milestone');
  await waitFor(
    () => units.every(u => u.lab!.tick === T.assistance_unlock_tick),
    'all at the milestone',
  );
  assert.equal(crashed.bootstraps, 2);
  await waitFor(
    () => projector.projection!.commonTick === T.assistance_unlock_tick,
    'projection at the milestone',
  );
  {
    const p = projector.projection!;
    assert(p.teams.every(t => !t.behind && t.observed.tick === T.assistance_unlock_tick));
    p.teams.forEach((t, i) =>
      assert.equal(t.observed.value, units[i].lab!.metrics().value, t.alias),
    );
  }
  await waitFor(
    () => fac.view!.stragglers.length === 0 && fac.view!.pendingAcks.length === 0,
    'caught up',
  );

  // ---- Restart mid-run: back PAUSED at the same tick, no catch-up --------------------------------
  fac.control('resume');
  await waitFor(() => tickNow() >= T.assistance_unlock_tick + 30, 'running after the milestone');
  await srv.close();
  const stopped = srv.session()!.tick;
  assert.equal(
    JSON.parse(readFileSync(stateFile, 'utf8')).session.tick,
    stopped,
    'persisted at the tick boundary',
  );
  await waitFor(() => !fac.connected && units.every(u => !u.connected), 'clients dropped');

  srv = await startServer(opts);
  const s = srv.session()!;
  assert.equal(s.state, 'PAUSED');
  assert.equal(s.tick, stopped);
  assert.deepEqual(s.pause, { reason: 'facilitator', tick: stopped });
  await sleep(50);
  assert.equal(tickNow(), stopped, 'no ticks while paused after a restart');
  for (const c of [fac, projector, ...units]) {
    c.url = srv.url;
    await c.open(); // same tokens: stored hashed in the state file
  }
  await waitFor(() => projector.projection!.view === 'live', 'view survives the restart');
  await waitFor(
    () => units.every(u => u.lab!.tick === stopped && u.bootstraps >= 2),
    'units rejoin',
  );
  units[0].send('control', stopped, { action: 'resume' });
  await waitFor(
    () => units[0].errors.filter(e => e === 'not_facilitator').length === 2,
    'refused again',
  );

  // ---- Through the agents milestone to the deadline ----------------------------------------------
  fac.control('resume');
  await waitFor(
    () => fac.state === 'PAUSED' && fac.pause?.tick === T.agents_unlock_tick,
    'agents milestone',
    30000,
  );
  fac.control('resume');
  await waitFor(() => fac.state === 'FINISHED', 'deadline', 30000);
  assert.equal(tickNow(), T.deadline_tick);
  await waitFor(
    () => fac.view!.units.every(u => u.verification !== null),
    'verification of every unit',
    30000,
  );

  // ---- Verification -----------------------------------------------------------------------------
  const res = await fetch(srv.url + '/api/report', {
    headers: { authorization: 'Bearer ' + fac.facilitatorToken },
  });
  assert.equal(res.status, 200);
  const rep = (await res.json()) as {
    incomplete: boolean;
    units: { alias: string; verification: { status: string }; metrics: unknown }[];
  };
  assert.equal(rep.incomplete, false);
  assert.deepEqual(
    rep.units.map(u => u.verification.status),
    ['match', 'match', 'match', 'mismatch'],
  );
  rep.units.forEach((u, i) => assert.deepEqual(u.metrics, units[i].lab!.metrics(), u.alias));
  for (const u of units.slice(0, 3))
    assert.deepEqual(u.rejected, {}, `${u.alias}: no server rejections`);
  // The recovered unit's run differs from the others (it missed decisions while away) but its
  // journal still replays to its own state.
  const view: ConsoleView = fac.view!;
  assert(view.units.every(u => u.reportedTick === T.deadline_tick));

  // ---- Projector: nothing hidden leaked during the run; export; the final reveal ---------------
  await waitFor(
    () => projector.projection!.commonTick === T.deadline_tick,
    'projection at the deadline',
  );
  assert(projector.received.length > 10, 'projections streamed during the run');
  projector.received.forEach((p, i) => assertFiltered(p, `projection ${i}`));
  assertFiltered(
    (
      (await (await get(srv.url + '/api/projection', fac.facilitatorToken)).json()) as {
        payload: Projection;
      }
    ).payload,
    'GET /api/projection',
  );

  const exp = await get(srv.url + '/api/export', fac.facilitatorToken);
  assert.equal(exp.status, 200);
  assert.match(exp.headers.get('content-disposition') ?? '', /results\.json/);
  const x = (await exp.json()) as ResultsExport;
  assert.equal(x.sessionId, fac.sessionId);
  assert.equal(x.incomplete, false);
  assert.equal(x.revealed, false);
  assert.deepEqual(
    x.teams.map(t => t.verification!.status),
    ['match', 'match', 'match', 'mismatch'],
  );
  x.teams.forEach((t, i) => {
    assert.deepEqual(t.metrics, units[i].lab!.metrics(), t.alias);
    assert.equal(t.journal.length, units[i].journal.length);
  });
  const md = await get(srv.url + '/api/export?format=md', fac.facilitatorToken);
  assert.equal(md.status, 200);
  assert.match(md.headers.get('content-type') ?? '', /text\/markdown/);
  const summary = await md.text();
  for (const u of units) assert(summary.includes(u.alias), u.alias);
  assert.match(summary, /finished at the deadline/);

  fac.display('reveal');
  await waitFor(() => projector.projection!.revealed, 'the final reveal');
  assert.equal(projector.projection!.view, 'reveal');
  projector.projection!.teams.forEach((t, i) => {
    const m = units[i].lab!.metrics();
    assert.deepEqual(
      [t.hidden!.quality, t.hidden!.escaped, t.hidden!.critical],
      [m.quality, m.escaped, m.critical],
      t.alias,
    );
  });
  fac.display('landscape'); // the reveal sticks when the view changes
  await waitFor(() => projector.projection!.view === 'landscape', 'back to the landscape');
  assert(projector.projection!.revealed);
  assert.equal(
    ((await (await get(srv.url + '/api/export', fac.facilitatorToken)).json()) as ResultsExport)
      .revealed,
    true,
  );

  // A reissued projector token replaces the old one.
  const oldToken = fac.projectorToken;
  const rot = await fetch(srv.url + '/api/projector', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + fac.facilitatorToken },
  });
  assert.equal(rot.status, 201);
  const { projectorToken } = (await rot.json()) as { projectorToken: string };
  assert.notEqual(projectorToken, oldToken);
  await waitFor(() => !projector.connected, 'old projector disconnected');
  assert.equal((await get(srv.url + '/api/projection', oldToken)).status, 401);
  assert.equal((await get(srv.url + '/api/projection', projectorToken)).status, 200);

  // A new session discards everything: the old tokens stop working.
  const next = await fetch(srv.url + '/api/session', { method: 'POST', body: '{}' });
  assert.equal(next.status, 201, 'a finished session can be replaced');
  for (const tok of [fac.facilitatorToken, projectorToken])
    assert.equal((await get(srv.url + '/api/projection', tok)).status, 401);
  assert.equal((await get(srv.url + '/api/export', fac.facilitatorToken)).status, 401);

  for (const c of [fac, ...units]) c.close();
  console.log('server integration: ok');

  /** A join after start is refused (roster locked). */
  async function startServerJoinRefused(): Promise<number> {
    const r = await fetch(srv.url + '/api/join', {
      method: 'POST',
      body: JSON.stringify({
        v: 1,
        type: 'join',
        sessionId: fac.sessionId,
        revision: 0,
        tick: 0,
        payload: { alias: 'Late' },
      }),
    });
    return r.status;
  }
} finally {
  await srv.close();
  rmSync(dir, { recursive: true, force: true });
}
