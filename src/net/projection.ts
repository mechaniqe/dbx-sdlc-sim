/* The shared display's view of a lockstep session (docs/07_MULTIPLAYER.md, "Projections and
   security"; docs/08_WORKSHOP.md, "Projector and facilitator tools"). Pure, browser-free: the
   session server replays each unit's journal (`advance()`, incremental) to a common tick and
   builds a `Projection` from those Labs; `src/projector.ts` renders it.

   Hidden-state filter: a projection is built field by field from observable state only. Before
   the final reveal it carries no latent defects or anything derived from them (the engine's
   `metrics().quality`, `escaped` and `critical` count undetected defects), no seed, no journals
   and no team policies. `HiddenMetrics` is added per team only once the facilitator reveals,
   which needs a finished session. */
import { Lab } from '../engine.ts';
import type { BalanceConfig, Metrics } from '../types.ts';
import { STRAGGLER_SLACK, phaseName } from './console_view.ts';
import { applyAt, EMPTY_SCENARIO, type JournalEntry } from './journal.ts';
import { PROTOCOL_VERSION, type ProjectorView, type SessionStateName } from './protocol.ts';
import type { Result, Session } from './session.ts';
import { stragglers } from './session.ts';

export const PROJECTOR_VIEWS: readonly ProjectorView[] = [
  'ecosystem',
  'live',
  'landscape',
  'reveal',
];

/** What the projector shows, set by the facilitator. */
export interface Display {
  view: ProjectorView;
  /** The final reveal happened: hidden metrics are projected from now on. Never reset. */
  revealed: boolean;
}

export const initialDisplay = (): Display => ({ view: 'ecosystem', revealed: false });

/** Switches the projector's view. 'reveal' is the final reveal: only once the session finished
 *  (hidden state must not reach the room while teams can still act on it), and it sticks. */
export function setView(d: Display, view: unknown, state: SessionStateName): Result {
  if (!PROJECTOR_VIEWS.includes(view as ProjectorView))
    return { ok: false, reason: 'bad_envelope' };
  if (view === 'reveal') {
    if (state !== 'FINISHED') return { ok: false, reason: 'wrong_state' };
    d.revealed = true;
  }
  d.view = view as ProjectorView;
  return { ok: true };
}

// ---- Incremental replay ---------------------------------------------------------------------

export interface Replayed {
  lab: Lab;
  /** Journal entries applied so far. */
  applied: number;
}

/**
 * Brings a unit's replayed Lab to `target`, reusing `prev` when the journal only grew at or after
 * the Lab's tick (the session's journals only grow, in tick order: `submitCommand` refuses older
 * ticks). Otherwise, or if `target` is behind the Lab, it replays from tick 0. Same result as
 * `journal.replay(config, seed, journal, target)`; `journal` must be in apply order.
 */
export function advance(
  prev: Replayed | null,
  config: BalanceConfig,
  seed: number,
  journal: readonly JournalEntry[],
  target: number,
): Replayed {
  let r = prev;
  if (
    !r ||
    r.lab.tick > target ||
    r.applied > journal.length ||
    (r.applied < journal.length && journal[r.applied].tick < r.lab.tick)
  )
    r = { lab: new Lab(config, EMPTY_SCENARIO, seed), applied: 0 };
  const lab = r.lab;
  let applied = r.applied;
  for (;;) {
    applied = applyAt(lab, journal, applied);
    if (lab.tick >= target || !lab.step()) break;
  }
  return { lab, applied };
}

/**
 * The tick the projection compares every team at: the lowest tick reached by the teams keeping
 * up with the clock (stragglers, as on the console, don't hold it back; they show as catching
 * up). Never below `prev`, never above the committed tick.
 */
export function commonTick(s: Session, prev = 0): number {
  const late = new Set(stragglers(s, s.state === 'RUNNING' ? STRAGGLER_SLACK : 0));
  const ticks = Object.keys(s.units)
    .filter(id => !late.has(id))
    .map(id => s.units[id].reportedTick);
  const t = ticks.length ? Math.min(...ticks) : prev;
  return Math.min(s.tick, Math.max(prev, t));
}

// ---- Projection -----------------------------------------------------------------------------

/** Observable outcomes only: nothing here reads a latent defect. */
export interface ObservedMetrics {
  tick: number;
  /** Released value, % of the total. */
  value: number;
  released: number;
  /** Features released for the first time (counted once). */
  firstReleased: number;
  /** First releases in the last working week (5 days). */
  releasesLastWeek: number;
  /** Currency units. */
  spent: number;
  valuePer10k: number | null;
  meanLeadTime: number | null;
  /** Production incidents so far (defects found in production: observed). */
  incidents: number;
  /** Defects found by reviews, checks and incidents. */
  detected: number;
  /** Found defects not yet repaired. */
  openDefects: number;
  rework: number;
  /** Observed reliability: releases without a production incident, %
   *  (100 × (1 − incidents ÷ released), floored at 0); null before the first release. */
  reliability: number | null;
}

/** Revealed at the end only: the simulated hidden defects. */
export interface HiddenMetrics {
  /** The engine's final quality (`metrics().quality`): released value weighed against the
   *  unresolved defects in it, detected or not. */
  quality: number | null;
  /** Unresolved defects in released features (detected or not). */
  escaped: number;
  critical: number;
  /** Defects never detected, anywhere. */
  latent: number;
}

export interface RosterEntry {
  label: string;
  count: number;
}

/** A team's workforce and infrastructure, as counts (no allocations or policies). */
export interface Roster {
  humans: RosterEntry[];
  agents: RosterEntry[];
  /** Process automations set up and running. */
  processes: string[];
}

export interface SeriesPoint {
  tick: number;
  value: number;
  spent: number;
}

export interface TeamProjection {
  unitId: string;
  alias: string;
  /** The team's Lab hasn't reached the common tick yet (it is catching up); its numbers are
   *  from `observed.tick`. */
  behind: boolean;
  observed: ObservedMetrics;
  roster: Roster;
  /** Delivered value and spending at each weekly snapshot, then now. */
  series: SeriesPoint[];
  /** Null until the final reveal. */
  hidden: HiddenMetrics | null;
}

export interface Projection {
  sessionId: string;
  state: SessionStateName;
  /** The committed clock. */
  tick: number;
  /** The tick teams are compared at (see `commonTick`). */
  commonTick: number;
  deadline: number;
  day: number;
  phase: string;
  /** Ticks where phases 2 and 3 start (chart markers). */
  phaseTicks: number[];
  view: ProjectorView;
  revealed: boolean;
  /** Teams in join order: no ranking. */
  teams: TeamProjection[];
}

/** Server → projector (and the HTTP `/api/projection`). */
export interface ProjectionMessage {
  v: typeof PROTOCOL_VERSION;
  type: 'projection';
  sessionId: string;
  revision: number;
  tick: number;
  payload: Projection;
}

/** The game's short role names (app.ts `short`). */
const ROLE_NAMES: Record<string, string> = {
  pm: 'PM',
  ba: 'BA',
  tech_lead: 'Lead',
  dev: 'Dev',
  qa: 'QA',
};
const STAGE_NAMES: Record<string, string> = {
  pm: 'Coordination',
  ba: 'Analysis',
  arch: 'Architecture',
  dev: 'Development',
  qa: 'QA',
  deploy: 'Deployment',
};

/** Observable metrics, picked field by field from `metrics()` plus the found-defect count. */
export function observedMetrics(lab: Lab): ObservedMetrics {
  const m: Metrics = lab.metrics(),
    week = lab.c.time.hours_per_day * 5;
  return {
    tick: m.tick,
    value: m.value,
    released: m.released,
    firstReleased: m.firstReleased,
    releasesLastWeek: lab.telemetry.firstReleases.filter(f => f.tick > lab.tick - week).length,
    spent: m.spent,
    valuePer10k: m.valuePer10k,
    meanLeadTime: m.meanLeadTime,
    incidents: m.incidents,
    detected: m.detected,
    openDefects: lab.defects.filter(d => d.status === 'known').length,
    rework: m.rework,
    reliability: m.released ? 100 * Math.max(0, 1 - m.incidents / m.released) : null,
  };
}

export function hiddenMetrics(lab: Lab): HiddenMetrics {
  const m = lab.metrics();
  return {
    quality: m.quality,
    escaped: m.escaped,
    critical: m.critical,
    latent: lab.defects.filter(d => d.status === 'latent').length,
  };
}

export function roster(lab: Lab): Roster {
  const humans: Record<string, number> = {},
    agents: Record<string, number> = {};
  for (const w of lab.workers) {
    if (w.type === 'human') humans[w.role] = (humans[w.role] ?? 0) + 1;
    else {
      const k =
        (STAGE_NAMES[w.stage] ?? w.stage) +
        (w.fn === 'execution' ? ' execution' : ' review');
      agents[k] = (agents[k] ?? 0) + 1;
    }
  }
  const order = Object.keys(lab.c.workforce.roles);
  return {
    humans: Object.entries(humans)
      .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
      .map(([role, count]) => ({ label: ROLE_NAMES[role] ?? role, count })),
    agents: Object.entries(agents).map(([label, count]) => ({ label, count })),
    processes: Object.values(lab.process)
      .filter(p => p.active)
      .map(p => lab.c.process[p.id]?.name ?? p.id),
  };
}

/** Weekly snapshots (`lab.history`) and the current state: value and spending only. */
export function series(lab: Lab): SeriesPoint[] {
  const pts = lab.history.map(h => ({ tick: h.tick, value: h.value, spent: h.spent }));
  if (!pts.length || pts[pts.length - 1].tick !== lab.tick) {
    const m = lab.metrics();
    pts.push({ tick: m.tick, value: m.value, spent: m.spent });
  }
  return [{ tick: 0, value: 0, spent: 0 }, ...pts.filter(p => p.tick > 0)];
}

/** One team's part of the projection, from its replayed Lab. */
export function teamProjection(
  unitId: string,
  alias: string,
  lab: Lab,
  common: number,
  revealed: boolean,
): TeamProjection {
  return {
    unitId,
    alias,
    behind: lab.tick < common,
    observed: observedMetrics(lab),
    roster: roster(lab),
    series: series(lab),
    hidden: revealed ? hiddenMetrics(lab) : null,
  };
}

/** The projection: `labs` are the units' replayed Labs (at the common tick, or behind it). */
export function projection(
  s: Session,
  time: BalanceConfig['time'],
  display: Display,
  common: number,
  labs: Record<string, Lab>,
): Projection {
  const revealed = display.revealed && s.state === 'FINISHED';
  return {
    sessionId: s.id,
    state: s.state,
    tick: s.tick,
    commonTick: common,
    deadline: s.deadline,
    day: Math.floor(Math.min(common, s.deadline - 1) / time.hours_per_day) + 1,
    phase: phaseName(time, common),
    phaseTicks: [time.assistance_unlock_tick, time.agents_unlock_tick],
    view: revealed ? display.view : display.view === 'reveal' ? 'landscape' : display.view,
    revealed,
    teams: Object.keys(s.units)
      .filter(id => labs[id])
      .map(id => teamProjection(id, s.units[id].alias, labs[id], common, revealed)),
  };
}

export function projectionMessage(p: Projection, revision: number): ProjectionMessage {
  return {
    v: PROTOCOL_VERSION,
    type: 'projection',
    sessionId: p.sessionId,
    revision,
    tick: p.tick,
    payload: p,
  };
}
