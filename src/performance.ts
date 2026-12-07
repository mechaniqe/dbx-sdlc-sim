// Performance presentation; latent defects remain hidden before deadline.
import { registerActions } from './actions.ts';
import {
  $,
  bar,
  capacityDetails,
  dialog,
  end,
  esc,
  label,
  lab,
  launched,
  showDetails,
  money,
  pct,
  render,
  roles,
  show,
  switchTab,
} from './app.ts';
import { extensible } from './hooks.ts';
import { competencyModel, insightModel } from './insights_model.ts';
import type { CompetencyModel, InsightModel } from './insights_model.ts';
import type { WaitingItem, WorkerType } from './types.ts';

/** Keyed by WaitingKind. */
export const performanceNames: Record<string, string> = {
  dependency: 'Dependency bottleneck',
  context: 'Agent clarification backlog',
  handoff: 'Scheduled handoff',
  budget: 'Budget constraint',
  governance: 'Missing independent approval',
  'missing reviewer': 'Missing reviewer',
  'missing competency': 'Missing delivery competency',
  'approval capacity': 'Approval queue',
  'review capacity': 'Verification queue',
  'execution capacity': 'Execution queue',
};
const performanceAdvice: Record<string, string> = {
  dependency: 'Finish prerequisite activities.',
  context: 'Assign qualified supervision and maintain context.',
  handoff: 'Allow scheduled handoffs to complete.',
  budget: 'Review expenditure and staffing.',
  governance: 'Authorize an eligible independent human.',
  'missing reviewer': 'Assign qualified verification capacity.',
  'missing competency': 'Assign a qualified worker to the activity.',
  'approval capacity': 'Review authorized human capacity.',
  'review capacity': 'Balance execution and verification capacity.',
  'execution capacity': 'Review workload and available execution capacity.',
};
function performanceDiagnostics() {
  if (!launched) return '<p>Launch delivery to collect operational diagnostics.</p>';
  let counts: Record<string, WaitingItem[]> = {};
  for (const f of lab.waitingWork(Math.max(0, lab.tick - 1))) {
    let key = f.kind;
    (counts[key] ??= []).push(f);
  }
  let rows = Object.entries(counts)
    .filter(([k]) => k !== 'handoff')
    .sort((a, b) => b[1].length - a[1].length);
  return rows.length
    ? rows
        .map(
          ([k, items]) =>
            `<div class="item"><b>${esc(performanceNames[k])} · ${items.length}</b><small>${esc(items.map(x => lab.features.find(f => f.id === x.id)?.name + ' / ' + label(x.stage)).join(', '))}</small><small>${esc(performanceAdvice[k])}</small></div>`,
        )
        .join('')
    : '<p>No waiting-work bottlenecks in the latest observation.</p>';
}
// One column per phase, one row per measure (playtest item 13: this used to be a list of
// sentences per phase). A phase that has not started shows dashes.
function phaseReport() {
  const phases = lab.telemetry.phases,
    cell = (p: (typeof phases)[number], v: string) => (p.ticks ? v : '—');
  const rows: [string, (p: (typeof phases)[number]) => string][] = [
    ['Hours elapsed', p => String(p.ticks)],
    ['First releases', p => String(p.firstReleases)],
    ['Value points', p => String(p.firstValue)],
    ['Spent', p => money(p.spend)],
    ['Human work hours', p => p.human.toFixed(1)],
    ['Agent work hours', p => p.agent.toFixed(1)],
    ['Rework hours', p => p.rework.toFixed(1)],
    ['Available value at end', p => pct(p.endValue)],
    [
      'Longest waits',
      p =>
        Object.entries(p.blocked)
          .filter(([k]) => k !== 'handoff')
          .sort((a, b) => b[1] - a[1])
          .slice(0, 2)
          .map(([k, v]) => esc(performanceNames[k]) + ' ' + v + 'h')
          .join('<br>') || 'None',
    ],
  ];
  return `<h3>Performance by phase</h3><p class="small">First releases are counted once; available value may fall after incidents. Waits are in feature-hours, excluding handoffs.</p><table class="data-table"><thead><tr><th></th>${['Human-led', 'AI-assisted', 'Agentic'].map(t => `<th>${t}</th>`).join('')}</tr></thead><tbody>${rows
    .map(
      ([name, f]) =>
        `<tr><th scope="row">${name}</th>${phases.map(p => `<td>${cell(p, f(p))}</td>`).join('')}</tr>`,
    )
    .join('')}</tbody></table>`;
}
function renderPerformance(prev: () => void) {
  prev();
  if (!lab) return;
  let m = lab.metrics(),
    report = $('report');
  let chart = report.querySelector('.report-chart')?.outerHTML || '';
  let cells = [
    ['Delivered value', pct(m.value)],
    ['Released', m.released + '/10'],
    ['Spent', money(m.spent)],
    ['Value / $10k', m.valuePer10k == null ? '—' : m.valuePer10k.toFixed(1) + ' pp'],
    ['Mean lead time', m.meanLeadTime == null ? '—' : m.meanLeadTime.toFixed(0) + 'h'],
    ['Human utilization', pct(m.util)],
  ];
  report.innerHTML = `<h2>${end() ? 'Final evaluation' : 'Delivery performance'}</h2><div class="metrics">${cells.map(([k, v]) => `<div class="metric"><small>${k}</small><b>${v}</b></div>`).join('')}</div>${chart}<div class="performance-actions"><button data-action="showPerformance" data-mode="diagnostics">Delivery health</button><button data-action="showPerformance" data-mode="phase">Phase results</button><button data-action="showPerformance" data-mode="quality">Quality & costs</button>${end() ? '<button data-action="exportRun">Export report</button>' : ''}</div><div class="desktop-only performance-inline"><h3>Delivery health</h3>${performanceDiagnostics()}</div>`;
  let side = $('desktopInsights');
  side.innerHTML = `<div class="row"><h2>Delivery details</h2><button data-action="showPerformance" data-mode="phase">Phases</button><button data-action="showPerformance" data-mode="quality">Quality</button></div>${phaseReport()}<button class="full" data-action="showDetails" data-id="events" data-title="Recent events">Events / decisions</button>`;
}
const showPerformance = extensible(function (mode: string) {
  let m = lab.metrics();
  show(
    mode === 'diagnostics'
      ? '<h2>Delivery health</h2>' + performanceDiagnostics()
      : mode === 'phase'
        ? '<h2>Phase results</h2>' + phaseReport()
        : '<h2>Quality & costs</h2>' +
          [
            ['Detected defects', m.detected],
            ['Production incidents', m.incidents],
            ['Rework hours', m.rework.toFixed(1)],
            ['Value per $10k', m.valuePer10k == null ? '—' : m.valuePer10k.toFixed(1) + ' pp'],
            [
              'Cost per available feature',
              m.costPerReleased == null ? '—' : money(m.costPerReleased),
            ],
            ['Process cost', money(lab.processStats.spend / 100)],
            [
              'Setup & maintenance hours',
              (lab.processStats.setup + lab.processStats.maintenance).toFixed(1),
            ],
            ['Automated checks detected', lab.processStats.checksDetected],
            ['Independent approvals', m.approvals],
            ...(end()
              ? [
                  ['Final quality', m.quality == null ? '—' : pct(m.quality)],
                  ['Escaped defects', m.escaped],
                  ['Critical escapes', m.critical],
                ]
              : []),
          ]
            .map(([k, v]) => `<div class="item row"><span>${k}</span><b>${v}</b></div>`)
            .join('') +
          (end() ? '' : '<p>Undetected defects and final quality are revealed at deadline.</p>'),
  );
});
// v0.10.1: live decision feedback, compact charts and actionable inspection.
export function trendChart(d: InsightModel) {
  const W = 320,
    H = 108,
    X = 30,
    Y = 8,
    B = 86,
    R = 310;
  const x = (t: number) => X + ((R - X) * t) / d.deadline,
    y = (v: number) => B - ((B - Y) * Math.max(0, Math.min(100, v))) / 100;
  const line = (key: 'spent' | 'value', scale = 1) =>
    d.points
      .map((p, i) => `${i ? 'L' : 'M'}${x(p.tick).toFixed(1)} ${y(p[key] * scale).toFixed(1)}`)
      .join(' ');
  return `<div class="ins-trend"><div class="row"><b>Delivery trajectory</b><small>Weekly history + live</small></div><svg role="img" aria-label="Value delivered and budget spent over project time, with linear reference" viewBox="0 0 ${W} ${H}">${[0, 50, 100].map(v => `<path d="M${X} ${y(v)}H${R}" stroke="#405368" stroke-dasharray="3 4"/><text x="${X - 4}" y="${y(v) + 3}" text-anchor="end" fill="#aebfd0" font-size="9">${v}%</text>`).join('')}${[120, 240].map(t => `<path d="M${x(t)} ${Y}V${B}" stroke="#63728a" stroke-dasharray="2 4"/>`).join('')}<path d="M${X} ${B}L${R} ${Y}" stroke="#8392a4" stroke-dasharray="5 4" fill="none"/><path d="${line('spent', 100 / d.budget)}" stroke="#f4c17c" stroke-width="2" fill="none"/><path d="${line('value')}" stroke="#76d7b5" stroke-width="2.5" fill="none"/><circle cx="${x(d.t)}" cy="${y(d.m.value)}" r="3" fill="#76d7b5"/><circle cx="${x(d.t)}" cy="${y(d.spent)}" r="3" fill="#f4c17c"/>${[0, 120, 240, 480].map((t, i) => `<text x="${x(t)}" y="101" fill="#aebfd0" text-anchor="${i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}" font-size="9">${['Start', 'W4', 'W7', 'Deadline'][i]}</text>`).join('')}</svg><div class="ins-legend"><span style="color:#76d7b5">● Value</span><span style="color:#f4c17c">● Spend</span><span>┄ Linear reference</span></div></div>`;
}
function issueRows(d: InsightModel, limit = Infinity) {
  return (
    d.issues
      .slice(0, limit)
      .map(
        g =>
          `<button class="ins-issue" data-action="showIssue" data-kind="${esc(g.kind)}"><span><b>${esc(performanceNames[g.kind])}</b><small>${esc(performanceAdvice[g.kind])}</small></span><strong>${g.items.length} ›</strong></button>`,
      )
      .join('') || '<p class="small">No non-handoff waiting work in the latest observation.</p>'
  );
}
function showIssue(k: string) {
  let d = insightModel(lab),
    g = d.issues.find(x => x.kind === k);
  show(
    `<h2>${esc(performanceNames[k])}</h2><p>${esc(performanceAdvice[k])}</p>${g ? g.items.map(x => `<button class="full" data-action="featureDetails" data-id="${esc(x.id)}">${esc(lab.features.find(f => f.id === x.id)?.name)} · ${esc(label(x.stage))} ›</button>`).join('') : '<p>This issue has cleared in the latest observation.</p>'}<p class="small">Based on the latest completed tick; not a prediction.</p><button class="full" data-action="openProject">Open project</button>`,
  );
}
const feedbackSummary = extensible(function (d: InsightModel): string {
  if (!launched)
    return '<b>Ready to launch</b><small>Build your team and plan process investments to begin collecting feedback.</small>';
  if (end())
    return `<b>Final evaluation</b><small>${d.m.released}/${lab.features.length} features available · ${pct(d.m.value)} of total business value.</small>`;
  if (d.projected !== null && d.projected > d.budget)
    return `<b class="ins-warn">Budget pressure</b><small>At the average spend rate, projected cost is ${money(d.projected)}. Staffing and AI usage can change this.</small>`;
  if (d.issues.length)
    return `<b class="ins-warn">${esc(performanceNames[d.issues[0].kind])}</b><small>${d.waiting} feature${d.waiting === 1 ? '' : 's'} waiting (excluding handoffs). ${esc(performanceAdvice[d.issues[0].kind])}</small>`;
  return '<b>Delivery in progress</b><small>No waiting-work bottleneck observed. Monitor delivery and spending trends.</small>';
});
function compactPhase(d: InsightModel) {
  return `<h3>Phase comparison</h3><p class="small">First releases per 40h; phases have different durations.</p><div class="ins-phases">${d.phases.map((p, i) => `<div><small>${['Human-led', 'AI-assisted', 'Agentic'][i]}</small><b>${p.rate === null ? '—' : p.rate.toFixed(1)}</b><small>${p.ticks ? p.firstReleases + ' first releases · ' + money(p.spend) : 'Not started'}</small></div>`).join('')}</div>`;
}
const capacityDetail = extensible(function (d: InsightModel): string {
  let week = Math.max(0, Math.floor(Math.max(0, lab.tick - 1) / 40)),
    groups: Record<WorkerType, Record<string, number>> = { human: {}, agent: {} };
  for (let row of Object.values(lab.capacityHistory))
    for (let [k, v] of Object.entries(row.weeks[week] || {}))
      groups[row.type][k] = (groups[row.type][k] || 0) + v;
  let actual = Object.entries(groups)
    .map(([kind, items]) => {
      let total = Object.values(items).reduce((a, b) => a + b, 0);
      return (
        `<h3>${kind === 'human' ? 'Human' : 'Agent'} capacity · Week ${week + 1}</h3>` +
        (total
          ? Object.entries(items)
              .sort((a, b) => b[1] - a[1])
              .map(
                ([k, v]) =>
                  `<div class="item"><div class="row"><span>${esc(k)}</span><b>${v.toFixed(1)}h · ${Math.round((100 * v) / total)}%</b></div>${bar((100 * v) / total)}</div>`,
              )
              .join('')
          : '<p>No recorded capacity.</p>')
      );
    })
    .join('');
  return (
    '<h2>Capacity & spending</h2>' +
    actual +
    '<h3>Phase totals</h3>' +
    d.phases
      .map(
        (p, i) =>
          `<div class="item"><b>${['Human-led', 'AI-assisted', 'Agentic'][i]}</b><small>${p.ticks ? p.ticks + 'h observed · ' + money(p.spend) : 'Not started'}</small><small>Human work ${p.human.toFixed(1)}h / ${p.paid.toFixed(1)}h paid · utilization ${p.util === null ? '—' : pct(p.util)}</small><small>Agent work ${p.agent.toFixed(1)}h · Rework ${p.rework.toFixed(1)}h</small></div>`,
      )
      .join('') +
    '<p class="small">Human and agent hours are separate. Rework overlaps work hours and must not be added to them.</p>'
  );
});
function showPerformanceInsights(prev: (mode: string) => void, mode: string) {
  let d = insightModel(lab);
  if (mode === 'diagnostics')
    show(
      '<h2>Delivery health</h2><p class="small">Latest completed tick · select an issue to inspect affected features.</p>' +
        issueRows(d),
    );
  else if (mode === 'capacity') show(capacityDetail(d));
  else if (mode === 'phase') show('<h2>Phase results</h2>' + compactPhase(d) + phaseReport());
  else if (mode === 'trend')
    show(
      '<h2>Delivery trajectory</h2>' +
        trendChart(d) +
        `<p>Time elapsed ${pct(d.elapsed)} · Budget spent ${pct(d.spent)} · Available value ${pct(d.m.value)}.</p><p>Spend projection: ${d.projected === null ? 'Available after 40h' : money(d.projected) + ' at the average observed spending rate.'}</p><p class="small">The diagonal is a linear reference, not a delivery target or forecast. Scope arrives in waves and work is not linear.</p><button class="full" data-action="showDetails" data-id="history" data-title="Delivery history">Delivery history</button><button class="full" data-action="showDetails" data-id="events" data-title="Recent events">Recent events</button>`,
    );
  else prev(mode);
}
function renderInsights(prev: () => void) {
  prev();
  if (!lab) return;
  let d = insightModel(lab),
    m = d.m,
    report = $('report');
  let recent = d.recent;
  let metrics = [
    [
      'Delivered value',
      pct(m.value),
      recent
        ? `${recent.value >= 0 ? '+' : ''}${recent.value.toFixed(1)} pp / ${recent.hours}h`
        : 'All planned value',
    ],
    ['Released', m.released + '/' + lab.features.length, `${d.available}/${d.scope} introduced`],
    ['Budget spent', money(m.spent), `${pct(d.spent)} of ${money(d.budget)}`],
    ['Time elapsed', pct(d.elapsed), `${d.deadline - d.t}h remaining`],
    [
      'Mean lead time',
      m.meanLeadTime == null ? '—' : m.meanLeadTime.toFixed(0) + 'h',
      'First releases only',
    ],
    ['Human utilization', pct(m.util), 'Cumulative paid hours'],
  ];
  report.innerHTML = `<div class="ins-title"><h2>${end() ? 'Final evaluation' : 'Delivery performance'}</h2><small>${end() ? 'Deadline reached' : launched ? 'Live feedback' : 'Preparation'}</small></div><div class="ins-feedback">${feedbackSummary(d)}</div><div class="metrics ins-metrics">${metrics.map(([k, v, n]) => `<div class="metric"><small>${k}</small><b>${v}</b><small class="ins-sub">${n}</small></div>`).join('')}</div>${trendChart(d)}<div class="performance-actions"><button data-action="showPerformance" data-mode="diagnostics">Delivery health</button><button data-action="showPerformance" data-mode="phase">Phase results</button><button data-action="showPerformance" data-mode="quality">Quality & costs</button><button data-action="showPerformance" data-mode="capacity">Capacity</button><button data-action="showPerformance" data-mode="trend">Trend details</button>${end() ? '<button data-action="exportRun">Export report</button>' : ''}</div>`;
  $('desktopInsights').innerHTML =
    `<div class="ins-title"><h2>Delivery health</h2><small>${d.waiting} waiting</small></div><div class="ins-issues">${issueRows(d, 3)}</div><button class="full ins-more" data-action="showPerformance" data-mode="diagnostics">Inspect all issues</button>${compactPhase(d)}<div class="ins-side-note"><b>Budget outlook</b><small>${d.projected === null ? 'Estimate after 40h' : money(d.projected) + ' projected at average spend rate'} · ${money(lab.balance / 100)} remaining</small></div><button class="full ins-more" data-action="showDetails" data-id="events" data-title="Recent events">Recent events</button>`;
}

function competencyWeek() {
  return Math.floor(Math.max(0, lab.tick - 1) / 40);
}
function competencyShare(n: number, total: number) {
  return total ? `${Math.round((100 * n) / total)}%` : '—';
}
export function competencySummary(c: CompetencyModel) {
  if (!c.totals.hours)
    return '<p class="small">No human delivery execution or verification recorded in this period.</p>';
  return `<div class="item"><div class="row"><b>Competency use</b><small>${c.totals.hours.toFixed(1)}h assessed</small></div><div style="display:flex;height:12px;border-radius:5px;overflow:hidden;background:#304052;margin:8px 0">${(
    [
      [c.bands.primary, '#76d7b5'],
      [c.bands.secondary, '#79b5ed'],
      [c.bands.low, '#f4c17c'],
    ] as [number, string][]
  )
    .filter(([n]) => n > 0)
    .map(
      ([n, color]) =>
        `<span style="width:${(100 * n) / c.totals.hours}%;background:${color}"></span>`,
    )
    .join(
      '',
    )}</div><div class="row"><small style="color:#76d7b5">Primary ${competencyShare(c.bands.primary, c.totals.hours)}</small><small style="color:#79b5ed">Other ≥70% ${competencyShare(c.bands.secondary, c.totals.hours)}</small><small style="color:#f4c17c">Below 70% ${competencyShare(c.bands.low, c.totals.hours)}</small></div><small>Weighted reference competency: ${Math.round(c.reference!)}% · not actual productivity</small></div>`;
}
function competencyNote(c: CompetencyModel) {
  return c.warning
    ? `<div class="item"><b class="ins-warn">Review lower-competency assignments</b><p>${Math.round(c.lowShare!)}% of assessed human delivery hours used competencies below 70% of the specialist reference. Compare value, rework and waiting work before changing duties.</p></div>`
    : '';
}
function showCompetency(period = 'week', id: string | null = null) {
  const week = period === 'all' ? null : competencyWeek(),
    c = competencyModel(lab, week, id);
  const idAttr = id === null ? '' : ` data-id="${esc(id)}"`;
  show(
    `<h2>${id === null ? 'Team' : 'Employee'} competency use</h2><div class="row"><button data-action="showCompetency" data-period="week"${idAttr} ${period === 'week' ? 'disabled' : ''}>Current week</button><button data-action="showCompetency" data-period="all"${idAttr} ${period === 'all' ? 'disabled' : ''}>Project to date</button></div><p class="small">${week === null ? 'Project to date' : 'Week ' + (week + 1) + ' to date'} · human execution and verification hours only</p>${competencySummary(c)}${competencyNote(c)}${
      c.totals.hours
        ? `<h3>By activity</h3><table class="data-table"><thead><tr><th></th><th>Hours</th><th>Execution</th><th>Verification</th><th>Primary</th><th>Below 70%</th><th>Reference</th></tr></thead><tbody>${Object.entries(
            c.stages,
          )
            .map(
              ([k, v]) =>
                `<tr><th scope="row">${esc(label(k))}</th><td>${v.hours.toFixed(1)}h</td><td>${v.execution.toFixed(1)}h</td><td>${v.verification.toFixed(1)}h</td><td>${competencyShare(v.primary, v.hours)}</td><td>${competencyShare(v.low, v.hours)}</td><td>${competencyShare(v.reference, v.hours)}</td></tr>`,
            )
            .join('')}</tbody></table><h3>By employee</h3><table class="data-table"><thead><tr><th></th><th>Hours</th><th>Primary</th><th>Below 70%</th><th>Reference</th>${id === null ? '<th></th>' : ''}</tr></thead><tbody>${c.workers
            .sort((a, b) => b.low - a.low || b.hours - a.hours)
            .map(
              w =>
                `<tr><th scope="row">${esc(roles[w.role] || w.role)} · ${esc(w.id)}</th><td>${w.hours.toFixed(1)}h</td><td>${competencyShare(w.primary, w.hours)}</td><td>${competencyShare(w.low, w.hours)}</td><td>${competencyShare(w.reference, w.hours)}</td>${id === null ? `<td><button class="small-action" aria-label="Inspect employee" data-action="showCompetency" data-period="${period}" data-id="${esc(w.id)}">Inspect</button></td>` : ''}</tr>`,
            )
            .join('')}</tbody></table>`
        : ''
    }<details class="method-note"><summary>How this is measured</summary><p class="small">The reference is the existing manual productivity or review coefficient, weighted by recorded hours. AI, process, context and accuracy effects are not included. Secondary work can be valuable; a low rating alone is not a diagnosis of poor performance. Coordination, approval, process setup, maintenance, idle, agent hours and other services are excluded. Rework overlaps delivery hours. Review prompt threshold: at least 8h assessed and at least 25% below 70% (provisional).</p></details>`,
  );
}
function capacityDetailCompetency(prev: (d: InsightModel) => string, d: InsightModel) {
  let c = competencyModel(lab, competencyWeek());
  return prev(d).replace(
    '<h2>Capacity & spending</h2>',
    '<h2>Capacity & spending</h2>' +
      competencySummary(c) +
      competencyNote(c) +
      '<button class="full" data-action="showCompetency">Inspect competency use</button>',
  );
}
function feedbackSummaryCompetency(prev: (d: InsightModel) => string, d: InsightModel) {
  let previous = prev(d);
  if (!launched || end() || d.issues.length || (d.projected !== null && d.projected > d.budget))
    return previous;
  let c = competencyModel(lab, competencyWeek());
  return c.warning
    ? `<b class="ins-warn">Review competency use</b><small>${Math.round(c.lowShare!)}% of assessed delivery hours below 70% reference competency. See Capacity.</small>`
    : previous;
}
function showPerformanceCompetency(prev: (mode: string) => void, mode: string) {
  if (mode === 'diagnostics') {
    let d = insightModel(lab),
      c = competencyModel(lab, competencyWeek());
    show(
      '<h2>Delivery health</h2><p class="small">Latest completed tick · select an issue to inspect affected features.</p>' +
        issueRows(d) +
        competencyNote(c) +
        '<button class="full" data-action="showCompetency">Inspect competency use</button>',
    );
  } else prev(mode);
}
function capacityDetailsCompetency(prev: (id: string) => void, id: string) {
  prev(id);
  const button = document.createElement('button');
  button.className = 'full';
  button.textContent = 'Inspect competency use';
  button.onclick = () => showCompetency('week', id);
  const c = competencyModel(lab, competencyWeek(), id);
  let wrapper = document.createElement('div');
  wrapper.innerHTML = competencySummary(c) + competencyNote(c);
  wrapper.append(button);
  $('content').prepend(wrapper);
}

registerActions({
  showPerformance: d => showPerformance(d.mode),
  showIssue: d => showIssue(d.kind),
  showCompetency: d => showCompetency(d.period, d.id ?? null),
  showDetails: d => showDetails(d.id, d.title),
  openProject: () => {
    dialog.close();
    switchTab('project');
  },
});

export function setupPerformance() {
  render.extend(renderPerformance);
  showPerformance.extend(showPerformanceInsights);
  render.extend(renderInsights);
  capacityDetail.extend(capacityDetailCompetency);
  feedbackSummary.extend(feedbackSummaryCompetency);
  showPerformance.extend(showPerformanceCompetency);
  capacityDetails.extend(capacityDetailsCompetency);
}
