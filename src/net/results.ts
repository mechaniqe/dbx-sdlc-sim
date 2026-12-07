/* A session's results for export (docs/08_WORKSHOP.md, "Projector and facilitator tools").
   Nothing is retained between sessions, so the facilitator downloads this before starting the
   next one: `/api/export` returns `ResultsExport` as JSON, and `resultsSummary()` turns it into
   a readable Markdown summary (the console offers both). Pure, browser-free.

   This is the facilitator's record, not the shared display: it carries the full metrics,
   hidden quality included, and each team's journal, so a run can be replayed later with the
   same build and seed. Teams stay in join order; nothing is ranked. */
import type { Lab } from '../engine.ts';
import type { Metrics, PhaseTelemetry } from '../types.ts';
import type { Verification } from './console_view.ts';
import type { JournalEntry } from './journal.ts';
import type { Roster } from './projection.ts';
import { roster } from './projection.ts';
import type { SessionStateName } from './protocol.ts';
import type { Session } from './session.ts';

export const RESULTS_FORMAT = 'sdlc-session-results';

export interface TeamResult {
  unitId: string;
  alias: string;
  /** The tick the team's Lab reached (its results are at this tick). */
  reportedTick: number;
  verification: Verification | null;
  /** The engine's metrics from the server's replay of the journal (hidden quality included). */
  metrics: Metrics;
  phases: PhaseTelemetry[];
  roster: Roster;
  journal: JournalEntry[];
}

export interface ResultsExport {
  format: typeof RESULTS_FORMAT;
  version: 1;
  exportedAt: string;
  sessionId: string;
  build: string;
  seed: number;
  createdAt: string;
  state: SessionStateName;
  tick: number;
  deadline: number;
  /** Finished before the deadline, or not finished at all. */
  incomplete: boolean;
  /** The final reveal was shown on the projector. */
  revealed: boolean;
  teams: TeamResult[];
}

export interface ExportInput {
  session: Session;
  build: string;
  seed: number;
  createdAt: string;
  revealed: boolean;
  verification: Record<string, Verification>;
  /** Each unit's Lab replayed to its reported tick. */
  labs: Record<string, Lab>;
  now: Date;
}

export function resultsExport(x: ExportInput): ResultsExport {
  const s = x.session;
  return {
    format: RESULTS_FORMAT,
    version: 1,
    exportedAt: x.now.toISOString(),
    sessionId: s.id,
    build: x.build,
    seed: x.seed,
    createdAt: x.createdAt,
    state: s.state,
    tick: s.tick,
    deadline: s.deadline,
    incomplete: s.state !== 'FINISHED' || s.tick < s.deadline,
    revealed: x.revealed,
    teams: Object.keys(s.units).map((unitId): TeamResult => {
      const u = s.units[unitId],
        lab = x.labs[unitId];
      return {
        unitId,
        alias: u.alias,
        reportedTick: u.reportedTick,
        verification: x.verification[unitId] ?? null,
        metrics: lab.metrics(),
        phases: lab.telemetry.phases.map(p => ({ ...p, blocked: { ...p.blocked } })),
        roster: roster(lab),
        journal: u.journal.map(e => ({ ...e })),
      };
    }),
  };
}

const money = (x: number) => '$' + Math.round(x).toLocaleString('en-US');
const pct = (x: number | null) => (x === null ? '—' : Math.round(x) + '%');
const num = (x: number | null, digits = 0) => (x === null ? '—' : x.toFixed(digits));
const VERIFIED: Record<string, string> = {
  match: 'verified',
  mismatch: 'replay differs',
  no_digest: 'no digest',
};
/** Escapes a value for a Markdown table cell. */
const cellText = (s: string) => s.replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');

/** A readable Markdown summary of an export. */
export function resultsSummary(x: ResultsExport): string {
  const status =
    x.state === 'FINISHED'
      ? x.incomplete
        ? `finished early at tick ${x.tick} of ${x.deadline}`
        : `finished at the deadline (tick ${x.deadline})`
      : `${x.state.toLowerCase()} at tick ${x.tick} of ${x.deadline} (not finished)`;
  const rows: [string, (t: TeamResult) => string][] = [
    ['Tick reached', t => String(t.reportedTick)],
    ['Delivered value', t => pct(t.metrics.value)],
    ['Features released', t => String(t.metrics.released)],
    ['Spent', t => money(t.metrics.spent)],
    ['Value per $10k (pp)', t => num(t.metrics.valuePer10k, 1)],
    ['Mean lead time (h)', t => num(t.metrics.meanLeadTime)],
    ['Production incidents', t => String(t.metrics.incidents)],
    ['Defects detected', t => String(t.metrics.detected)],
    ['Rework hours', t => num(t.metrics.rework, 1)],
    ['Human utilization', t => pct(t.metrics.util)],
    ['Final quality (simulated)', t => pct(t.metrics.quality)],
    ['Escaped defects (simulated)', t => String(t.metrics.escaped)],
    ['Critical escapes (simulated)', t => String(t.metrics.critical)],
    ['People', t => String(t.roster.humans.reduce((n, r) => n + r.count, 0))],
    ['Agents', t => String(t.roster.agents.reduce((n, r) => n + r.count, 0))],
    ['Process automation', t => t.roster.processes.join(', ') || 'none'],
    ['Decisions', t => String(t.journal.length)],
    ['Replay check', t => (t.verification ? VERIFIED[t.verification.status] : 'not checked')],
  ];
  const head = ['', ...x.teams.map(t => cellText(t.alias))];
  const lines = [
    `# Session ${x.sessionId}: results`,
    '',
    `- Exported ${x.exportedAt}; session created ${x.createdAt}.`,
    `- Status: ${status}.`,
    `- Build ${x.build}, seed ${x.seed}.`,
    '- Teams in join order. This is a simulation: compare trade-offs, not winners.',
    '- "Simulated" rows include defects hidden from the teams during play.',
    '',
  ];
  if (!x.teams.length) lines.push('No teams joined.');
  else {
    lines.push(
      '| ' + head.join(' | ') + ' |',
      '|' + head.map((_, i) => (i ? ' ---: |' : ' --- |')).join(''),
    );
    for (const [name, f] of rows)
      lines.push('| ' + [name, ...x.teams.map(t => cellText(f(t)))].join(' | ') + ' |');
    lines.push('', '## By phase', '');
    const phases = ['Human-led', 'AI-assisted', 'Agentic'];
    for (const t of x.teams) {
      lines.push(`### ${t.alias}`, '', '| Phase | Hours | First releases | Spent | Rework h |');
      lines.push('| --- | ---: | ---: | ---: | ---: |');
      t.phases.forEach((p, i) =>
        lines.push(
          `| ${phases[i] ?? 'Phase ' + p.phase} | ${p.ticks} | ${p.firstReleases} | ${money(p.spend)} | ${p.rework.toFixed(1)} |`,
        ),
      );
      lines.push('');
    }
  }
  return lines.join('\n').trimEnd() + '\n';
}
