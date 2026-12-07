// Guided debrief (v0.12): at the deadline a five-step dialog takes the team through its run, one
// discussion prompt per step (docs/08_WORKSHOP.md). Numbers come from debrief_model.ts, the same
// object the export carries; the phase sections are shared with the milestone recaps.
import { registerActions } from './actions.ts';
import { $, deadlineReached, dialog, end, esc, lab, money, pct, render, show } from './app.ts';
import { debriefModel } from './debrief_model.ts';
import type { DebriefModel, DebriefPhase, DecisionGroup, HumanHours } from './debrief_model.ts';
import { competencyModel, insightModel } from './insights_model.ts';
import { competencySummary, performanceNames, trendChart } from './performance.ts';

export const PHASE_NAMES = ['Human-led', 'AI-assisted', 'Agentic'];
// The discussion prompts follow docs/08_WORKSHOP.md; each shows above its step's data.
const STEPS = [
  {
    short: 'Outcome',
    title: 'What your unit delivered',
    prompt:
      'Compare delivered value, cost, escaped defects, rework and timeline. Which trade-offs did you make, and when?',
  },
  {
    short: 'Waiting work',
    title: 'Where work waited',
    prompt: 'Phase 1: where did work wait? Could better process have beaten more people?',
  },
  {
    short: 'AI by phase',
    title: 'What AI changed, phase by phase',
    prompt: 'Phase 2: which work benefited from AI, and what happened to reviews and defects?',
  },
  {
    short: 'Review & supervision',
    title: 'What review and supervision cost',
    prompt:
      'Phase 3: did more execution capacity shift the bottleneck to human context, supervision and authorization?',
  },
  { short: 'Reflect', title: 'What would you change?', prompt: '' },
];
const METHOD_NAMES: Record<string, string> = {
  human: 'Human only',
  assisted: 'AI-assisted',
  generated: 'AI-generated',
  agent: 'Autonomous agent',
};
const DECISION_NAMES: Record<DecisionGroup, string> = {
  workingStyle: 'Working-style changes',
  agents: 'Agent activations',
  process: 'Process & knowledge',
  team: 'Team changes',
};

const hours = (h: number) => h.toFixed(1) + 'h';
const share = (v: number | null) => (v === null ? '—' : pct(v));

/** A table with one column per phase; a phase that has not started shows dashes. */
export function phaseTable(
  rows: [string, (p: DebriefPhase) => string][],
  phases: DebriefPhase[],
): string {
  return `<table class="data-table"><thead><tr><th></th>${phases.map(p => `<th>${PHASE_NAMES[p.phase - 1]}</th>`).join('')}</tr></thead><tbody>${rows
    .map(
      ([name, f]) =>
        `<tr><th scope="row">${name}</th>${phases.map(p => `<td>${p.ticks ? f(p) : '—'}</td>`).join('')}</tr>`,
    )
    .join('')}</tbody></table>`;
}

/** One card per phase: a headline figure and a line under it. */
export function phaseCards(
  phases: DebriefPhase[],
  value: (p: DebriefPhase) => string,
  note: (p: DebriefPhase) => string,
): string {
  return `<div class="ins-phases debrief-cards">${phases
    .map(
      p =>
        `<div><small>${PHASE_NAMES[p.phase - 1]}</small><b>${p.ticks ? value(p) : '—'}</b><small>${p.ticks ? note(p) : 'Not started'}</small></div>`,
    )
    .join('')}</div>`;
}

/** Waiting work: the longest wait per phase, then every kind of wait by phase. */
export function waitsSection(d: DebriefModel, phases = d.phases): string {
  const kinds = [...new Set(phases.flatMap(p => p.waits.map(w => w.kind)))].sort(
    (a, b) => total(b) - total(a) || a.localeCompare(b),
  );
  function total(k: string) {
    return phases.reduce((n, p) => n + (p.waits.find(w => w.kind === k)?.hours ?? 0), 0);
  }
  const cards = phaseCards(
    phases,
    p => (p.waits[0] ? esc(performanceNames[p.waits[0].kind]) : 'No waits'),
    p => (p.waits[0] ? `${p.waits[0].hours} feature-hours, the longest wait` : 'Nothing waited'),
  );
  return `${cards}${phaseTable(
    [
      ...kinds.map(
        k =>
          [
            esc(performanceNames[k]),
            (p: DebriefPhase) => String(p.waits.find(w => w.kind === k)?.hours ?? 0),
          ] as [string, (p: DebriefPhase) => string],
      ),
      ['Human utilization', p => share(p.util)],
      ['Idle human hours', p => hours(p.hours.idle)],
    ],
    phases,
  )}<p class="small">Waits in feature-hours: every hour a feature waited counts once, by its reason. Scheduled handoffs are left out.</p>`;
}

/** Delivery by phase: pace, work hours by humans and agents, rework, spend, decisions. */
export function deliverySection(d: DebriefModel, phases = d.phases): string {
  return `${phaseCards(
    phases,
    p => (p.rate === null ? '—' : p.rate.toFixed(1)),
    p => `first releases per 40h · ${p.firstReleases} in ${p.ticks}h`,
  )}${phaseTable(
    [
      ['Value points first released', p => String(p.firstValue)],
      ['Human delivery hours', p => hours(p.hours.execution + p.hours.verification)],
      ['Agent work hours', p => hours(p.agentWork)],
      ['Rework hours', p => hours(p.rework)],
      ['Spent', p => money(p.spend)],
      ...(Object.keys(DECISION_NAMES) as DecisionGroup[]).map(
        g =>
          [DECISION_NAMES[g], (p: DebriefPhase) => String(p.decisions[g])] as [
            string,
            (p: DebriefPhase) => string,
          ],
      ),
    ],
    phases,
  )}<p class="small">Phases differ in length and scope arrives in waves, so compare rates, not totals. Rework overlaps delivery hours. Decisions count changes after launch.</p>`;
}

/** Human hours by what they went to, per phase. */
export function oversightSection(d: DebriefModel, phases = d.phases): string {
  const row = (name: string, k: keyof HumanHours): [string, (p: DebriefPhase) => string] => [
    name,
    p => hours(p.hours[k]),
  ];
  return `${phaseCards(
    phases,
    p => share(p.oversightShare),
    p => `of ${hours(p.paid)} paid went to review, approval and supervision`,
  )}${phaseTable(
    [
      ['Paid human hours', p => hours(p.paid)],
      row('Delivery execution', 'execution'),
      row('Verification', 'verification'),
      row('Release approval', 'approval'),
      row('Agent supervision', 'supervision'),
      row('Coordination', 'coordination'),
      row('Process setup & maintenance', 'process'),
      row('Knowledge maintenance', 'knowledge'),
      row('Idle', 'idle'),
    ],
    phases,
  )}<p class="small">Coordination includes the overhead every person carries in a larger team. Agent supervision is human time spent resolving agents' clarification and exception requests.</p>`;
}

function defectsSection(d: DebriefModel): string {
  if (!d.defects)
    return '<p class="small">Defects by production method are revealed at the deadline.</p>';
  if (!d.defects.length)
    return '<h3>Defects by production method</h3><p>No defects were introduced in this run.</p>';
  return `<h3>Defects by production method</h3><table class="data-table"><thead><tr><th></th><th>Introduced</th><th>Fixed before release</th><th>Escaped</th><th>In unreleased work</th><th>Fixed</th></tr></thead><tbody>${d.defects
    .map(
      x =>
        `<tr><th scope="row">${esc(METHOD_NAMES[x.method] || x.method)}</th><td>${x.introduced}</td><td>${x.resolved}</td><td>${x.escaped}</td><td>${x.unreleased}</td><td>${share(x.caught)}</td></tr>`,
    )
    .join(
      '',
    )}</tbody></table><p class="small debrief-caveat">A simulated outcome of this run's choices, not evidence about AI in general. Counts are small, and each method did a different amount of the work.</p>`;
}

export function prompt(text: string): string {
  return `<div class="debrief-prompt"><small>Discuss</small><p>${text}</p></div>`;
}

export function metricGrid(cells: [string, string, string?][]): string {
  return `<div class="metrics debrief-metrics">${cells.map(([k, v, n]) => `<div class="metric"><small>${k}</small><b>${v}</b>${n ? `<small class="ins-sub">${n}</small>` : ''}</div>`).join('')}</div>`;
}

function outcome(d: DebriefModel): string {
  const m = d.metrics;
  return `${metricGrid([
    ['Delivered value', pct(m.value)],
    ['Released', `${m.released}/${lab.features.length}`],
    ['Spent', money(m.spent), `${pct((100 * m.spent) / d.budget)} of ${money(d.budget)}`],
    ['Value / $10k', m.valuePer10k === null ? '—' : m.valuePer10k.toFixed(1) + ' pp'],
    ['Mean lead time', m.meanLeadTime === null ? '—' : m.meanLeadTime.toFixed(0) + 'h'],
    ['Final quality', m.quality === null ? '—' : pct(m.quality)],
    ['Escaped defects', String(m.escaped), `${m.critical} critical`],
    ['Rework hours', m.rework.toFixed(1)],
  ])}${trendChart(insightModel(lab))}<p class="small">There is no single winner: scope arrived in waves, and each unit made different trade-offs.</p>`;
}

function reflect(d: DebriefModel): string {
  const decided = d.phases.reduce(
    (n, p) => n + Object.values(p.decisions).reduce((a, b) => a + b, 0),
    0,
  );
  return `<p>Your unit made ${decided} decision${decided === 1 ? '' : 's'} after launch. Looking back over the run:</p><ul class="debrief-questions"><li>What became your bottleneck, and when did it move?</li><li>How did AI change the work, and the verification of it?</li><li>What would you change in a real delivery organization?</li></ul><p class="small">Export the report to keep these results: the file holds the numbers shown here and the full run.</p><div class="debrief-nav"><button data-action="debriefStep" data-step="3">Back</button><button data-action="exportRun">Export report</button><button class="primary" data-action="closeDebrief">Close debrief</button></div>`;
}

const BODIES: ((d: DebriefModel) => string)[] = [
  outcome,
  d => waitsSection(d),
  d => deliverySection(d) + defectsSection(d),
  d =>
    oversightSection(d) +
    `<h3>Project to date</h3>${metricGrid([
      ['Detected defects', String(d.metrics.detected)],
      ['Found by automated checks', String(d.process.checksFound)],
      ['Independent approvals', String(d.metrics.approvals)],
      ['Process spend', money(d.process.spend)],
    ])}${competencySummary(competencyModel(lab, null))}`,
  reflect,
];

function openDebrief(step: number): void {
  if (!lab || !end()) return;
  const i = Math.max(0, Math.min(STEPS.length - 1, step)),
    d = debriefModel(lab);
  const tabs = `<div class="debrief-steps" role="group" aria-label="Debrief steps">${STEPS.map(
    (s, j) =>
      `<button data-action="debriefStep" data-step="${j}"${j === i ? ' class="active" aria-current="step"' : ''}>${j + 1} ${s.short}</button>`,
  ).join('')}</div>`;
  const nav =
    i === STEPS.length - 1
      ? ''
      : `<div class="debrief-nav">${i ? `<button data-action="debriefStep" data-step="${i - 1}">Back</button>` : ''}<button class="primary" data-action="debriefStep" data-step="${i + 1}">Next: ${STEPS[i + 1].short}</button></div>`;
  show(
    `<div class="eyebrow">GUIDED DEBRIEF · STEP ${i + 1} OF ${STEPS.length}</div><h2>${STEPS[i].title}</h2>${tabs}<div class="debrief" data-step="${i}">${STEPS[i].prompt ? prompt(STEPS[i].prompt) : ''}${BODIES[i](d)}</div>${nav}`,
  );
  $('content').scrollTop = 0;
}

// The Insights tab offers the debrief again once the run has ended.
function renderDebriefButton(prev: () => void) {
  prev();
  if (!lab || !end()) return;
  $('report')
    .querySelector('.performance-actions')
    ?.insertAdjacentHTML(
      'afterbegin',
      '<button class="primary" data-action="openDebrief">Guided debrief</button>',
    );
}

registerActions({
  openDebrief: () => openDebrief(0),
  debriefStep: d => openDebrief(Number(d.step)),
  closeDebrief: () => dialog.close(),
});

export function setupDebrief() {
  render.extend(renderDebriefButton);
  deadlineReached.extend(prev => {
    prev();
    openDebrief(0);
  });
}
