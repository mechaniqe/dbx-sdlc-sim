// Guided debrief (v0.12): what happened in a run, per phase, from data the engine already records
// (phase telemetry, capacity history, decisions, defects). Pure presentation analytics: no DOM, no
// simulation state of its own. The same numbers are shown in the debrief and written to the export.
import type { Lab } from './engine.ts';
import type { Metrics, WaitingKind } from './types.ts';

/** Human hours by what they were spent on (capacity history labels, grouped). */
export interface HumanHours {
  execution: number;
  verification: number;
  approval: number;
  supervision: number;
  coordination: number;
  knowledge: number;
  process: number;
  idle: number;
  other: number;
}

export type DecisionGroup = 'team' | 'workingStyle' | 'agents' | 'process';

export interface DebriefPhase {
  phase: number;
  /** Hours observed; 0 when the phase never started. */
  ticks: number;
  /** Currency units. */
  spend: number;
  firstReleases: number;
  /** First releases per 40 hours. */
  rate: number | null;
  /** Value points first released in the phase. */
  firstValue: number;
  /** Available value at the end of the phase, %. */
  endValue: number;
  /** Paid human hours. */
  paid: number;
  humanWork: number;
  agentWork: number;
  rework: number;
  hours: HumanHours;
  /** Agent hours: delivery execution and verification, and coordination (an agent can take the
   *  PM duty). Together they are the phase's agent work. */
  agentHours: { execution: number; verification: number; coordination: number };
  /** Human utilization, %. */
  util: number | null;
  /** Verification, release approval and supervision, % of paid human hours. */
  oversightShare: number | null;
  /** Feature-hours waiting, by kind, largest first; handoffs excluded. */
  waits: { kind: WaitingKind; hours: number }[];
  /** Decisions after launch, by group. */
  decisions: Record<DecisionGroup, number>;
}

/** Defects grouped by how the work that introduced them was produced. */
export interface DefectsByMethod {
  /** 'human', 'assisted', 'generated' or 'agent'. */
  method: string;
  introduced: number;
  /** Found and repaired. */
  resolved: number;
  /** Unresolved in released features (the final evaluation's escaped defects). */
  escaped: number;
  /** Unresolved in work that was never released. */
  unreleased: number;
  /** Resolved, % of introduced. */
  caught: number | null;
}

export interface DebriefModel {
  tick: number;
  deadline: number;
  final: boolean;
  metrics: Metrics;
  /** Currency units. */
  budget: number;
  phases: DebriefPhase[];
  /** Decisions before launch (initial team setup). */
  setupDecisions: number;
  process: { spend: number; setupHours: number; maintenanceHours: number; checksFound: number };
  /** Only after the deadline: latent defects stay hidden until then. */
  defects: DefectsByMethod[] | null;
}

const DECISIONS: Record<string, DecisionGroup> = {
  hire: 'team',
  release_worker: 'team',
  set_allocations: 'team',
  set_release_approver: 'team',
  set_execution_method: 'workingStyle',
  set_review_policy: 'workingStyle',
  set_org_execution_method: 'workingStyle',
  set_org_review_policy: 'workingStyle',
  clear_worker_policy: 'workingStyle',
  activate_agent: 'agents',
  deactivate_agent: 'agents',
  queue_process: 'process',
  cancel_process: 'process',
  enable_knowledge: 'process',
};
const METHODS = ['human', 'assisted', 'generated', 'agent'];
// Capacity history is kept per 40-hour week (Lab.capacityRecord).
const WEEK = 40;

function humanGroup(label: string): keyof HumanHours {
  if (label.endsWith(' execution')) return 'execution';
  if (label.endsWith(' verification')) return 'verification';
  switch (label) {
    case 'Release approval':
      return 'approval';
    case 'Supervision':
      return 'supervision';
    case 'Coordination':
    case 'Coordination overhead':
      return 'coordination';
    case 'Knowledge':
      return 'knowledge';
    case 'Process setup':
    case 'Process maintenance':
      return 'process';
    case 'Idle':
      return 'idle';
    default:
      return 'other';
  }
}

export function debriefModel(l: Lab): DebriefModel {
  const c = l.c,
    m = l.metrics(),
    final = l.tick >= c.time.deadline_tick,
    unlocks = [c.time.assistance_unlock_tick, c.time.agents_unlock_tick],
    phaseOf = (tick: number) => 1 + unlocks.filter(u => tick >= u).length;
  const phases: DebriefPhase[] = l.telemetry.phases.map(p => ({
    phase: p.phase,
    ticks: p.ticks,
    spend: p.spend,
    firstReleases: p.firstReleases,
    rate: p.ticks ? (WEEK * p.firstReleases) / p.ticks : null,
    firstValue: p.firstValue,
    endValue: p.endValue,
    paid: p.paid,
    humanWork: p.human,
    agentWork: p.agent,
    rework: p.rework,
    hours: {
      execution: 0,
      verification: 0,
      approval: 0,
      supervision: 0,
      coordination: 0,
      knowledge: 0,
      process: 0,
      idle: 0,
      other: 0,
    },
    agentHours: { execution: 0, verification: 0, coordination: 0 },
    util: p.paid ? (100 * p.human) / p.paid : null,
    oversightShare: null,
    waits: (Object.entries(p.blocked) as [WaitingKind, number][])
      .filter(([k, v]) => k !== 'handoff' && v > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([kind, hours]) => ({ kind, hours })),
    decisions: { team: 0, workingStyle: 0, agents: 0, process: 0 },
  }));
  for (const row of Object.values(l.capacityHistory))
    for (const [week, data] of Object.entries(row.weeks)) {
      const p = phases[phaseOf(Number(week) * WEEK) - 1];
      if (!p) continue;
      for (const [label, h] of Object.entries(data)) {
        if (row.type === 'human') p.hours[humanGroup(label)] += h;
        else if (label.endsWith(' execution')) p.agentHours.execution += h;
        else if (label.endsWith(' verification')) p.agentHours.verification += h;
        else if (label === 'Coordination') p.agentHours.coordination += h;
      }
    }
  for (const p of phases)
    p.oversightShare = p.paid
      ? (100 * (p.hours.verification + p.hours.approval + p.hours.supervision)) / p.paid
      : null;
  let setupDecisions = 0;
  for (const d of l.telemetry.decisions) {
    if (d.tick === 0) {
      setupDecisions++;
      continue;
    }
    const group = DECISIONS[d.op],
      p = phases[phaseOf(d.tick) - 1];
    if (group && p) p.decisions[group]++;
  }
  let defects: DefectsByMethod[] | null = null;
  if (final) {
    const released = new Set(l.features.filter(f => f.released).map(f => f.id));
    defects = [...METHODS, ...new Set(l.defects.map(d => d.method))]
      .filter((x, i, all) => all.indexOf(x) === i)
      .map(method => {
        const own = l.defects.filter(d => d.method === method),
          resolved = own.filter(d => d.status === 'resolved').length,
          escaped = own.filter(d => d.status !== 'resolved' && released.has(d.feature)).length;
        return {
          method,
          introduced: own.length,
          resolved,
          escaped,
          unreleased: own.length - resolved - escaped,
          caught: own.length ? (100 * resolved) / own.length : null,
        };
      })
      .filter(x => x.introduced);
  }
  return {
    tick: l.tick,
    deadline: c.time.deadline_tick,
    final,
    metrics: m,
    budget: c.economy.starting_budget_cents / 100,
    phases,
    setupDecisions,
    process: {
      spend: l.processStats.spend / 100,
      setupHours: l.processStats.setup,
      maintenanceHours: l.processStats.maintenance,
      checksFound: l.processStats.checksDetected,
    },
    defects,
  };
}
