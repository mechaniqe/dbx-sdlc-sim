// Projections for test_projector.py: seven units playing suite scenarios (journals replayed the
// way the session server does), at hour 200 for the live views and at the deadline for the final
// reveal. Prints { ecosystem, live, landscape, reveal } as JSON. Run with Node (type stripping).
import { Lab } from '../../src/engine.ts';
import { EMPTY_SCENARIO } from '../../src/net/journal.ts';
import {
  advance,
  commonTick,
  initialDisplay,
  projection,
  setView,
} from '../../src/net/projection.ts';
import { control, createSession, issueTick, join, report } from '../../src/net/session.ts';
import c from '../../src/config/balance_config.json' with { type: 'json' };
import suite from '../../src/config/scenarios.json' with { type: 'json' };

const seed = 3,
  mid = 200;
const teams = [
  ['Northwind Delivery', 'traditional_balanced'],
  ['Blue Harbor', 'review_heavy'],
  ['Cedar Labs', 'governed_agentic'],
  ['Atlas Unit', 'aggressive_automation'],
  ['Kestrel', 'traditional_balanced'],
  ['Orion Platform Team', 'governed_agentic'],
  ['Juniper', 'review_heavy'],
];

/** A unit's journal: the scenario's team hired at tick 0, its scripted decisions between steps. */
function journalOf(scenario) {
  const lab = new Lab(c, EMPTY_SCENARIO, seed),
    journal = [];
  let n = 0;
  const make = command => {
    const { tick: _t, ...cmd } = command;
    journal.push({ tick: lab.tick, commandId: `c${n++}`, command: cmd });
    lab.command(cmd);
  };
  for (const w of scenario.initial_workers) make({ op: 'hire', ...w });
  for (;;) {
    for (const x of scenario.commands.filter(x => x.tick === lab.tick)) make(x);
    if (!lab.step()) break;
  }
  return journal;
}

const s = createSession('K7PQ2M', c.time),
  journals = {};
teams.forEach(([alias, id], i) => {
  join(s, 'u' + (i + 1), alias);
  journals['u' + (i + 1)] = journalOf(suite.scenarios.find(x => x.id === id));
});
control(s, { role: 'facilitator' }, 'start');
const runTo = t => {
  while (s.tick < t) {
    issueTick(s);
    if (s.state === 'PAUSED') control(s, { role: 'facilitator' }, 'resume');
  }
  for (const id of Object.keys(s.units)) {
    s.units[id].journal = journals[id].filter(e => e.tick <= t);
    // One team lags behind the clock, to show "catching up".
    report(s, id, id === 'u5' && t === mid ? t - 6 : t);
  }
};
const replays = {};
const snapshot = display => {
  const common = commonTick(s),
    labs = {};
  for (const id of Object.keys(s.units)) {
    replays[id] = advance(
      replays[id] ?? null,
      c,
      seed,
      s.units[id].journal,
      Math.min(common, s.units[id].reportedTick),
    );
    labs[id] = replays[id].lab;
  }
  return projection(s, c.time, display, common, labs);
};

const out = {};
runTo(0);
out.ecosystem = snapshot(initialDisplay());
runTo(mid);
for (const view of ['ecosystem', 'live', 'landscape'])
  out[view === 'ecosystem' ? 'ecosystem_mid' : view] = snapshot({ view, revealed: false });
runTo(c.time.deadline_tick);
const d = initialDisplay();
setView(d, 'reveal', s.state);
out.reveal = snapshot(d);
process.stdout.write(JSON.stringify(out));
