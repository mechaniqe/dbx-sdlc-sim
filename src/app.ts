// Game shell: state, controls, dialogs, the base render and the desktop layers.
// Side effects (event bindings, extra DOM, render layers) run in setupApp(), called by main.js.
import { BASE, SCENARIOS } from './config/typed.ts';
import { registerActions } from './actions.ts';
import { debriefModel } from './debrief_model.ts';
import { Lab, clamp, copy } from './engine.ts';
import { extensible } from './hooks.ts';
import { officeState } from './office.ts';
import { orgExec, orgPolicyPanel, orgReview, overrides } from './org_policy.ts';
import {
  activationCoverage,
  agentRequestsHtml,
  configureAgent,
  coverageHtml,
  supervisedByHtml,
  openRequestCount,
  supervisionExplain,
} from './supervision.ts';
import type {
  Allocations,
  AgentWorker,
  Command,
  Feature,
  HumanWorker,
  ReviewPolicy,
  RoleId,
  Worker,
} from './types.ts';

/** A team member as hired at launch; Restart hires the same team again. */
interface TeamMember {
  id: string;
  role: RoleId;
  allocations: Allocations;
  exec: HumanWorker['exec'];
  review: HumanWorker['review'];
  releaseApprover: boolean;
}

// Elements in app.html always exist, and the markup a dialog builds exists while it shows, so a
// lookup is typed as found. Name the element type where it matters: $<HTMLInputElement>('seed').
export const $ = <T extends Element | null = HTMLElement>(id: string): NoInfer<T> =>
    document.getElementById(id) as Element as T,
  esc = (s: unknown) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c =>
        (
          ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }) as Record<
            string,
            string
          >
        )[c],
    ),
  money = (x: number) => '$' + Math.round(x).toLocaleString(),
  pct = (x: number) => Math.round(x) + '%',
  roles: Record<RoleId, string> = {
    pm: 'Project Manager',
    ba: 'Business Analyst',
    tech_lead: 'Technical Lead',
    dev: 'Software Developer',
    qa: 'QA Engineer',
  },
  short: Record<RoleId, string> = { pm: 'PM', ba: 'BA', tech_lead: 'Lead', dev: 'Dev', qa: 'QA' },
  stages: Record<string, string> = {
    pm: 'Coordination',
    ba: 'Analysis',
    arch: 'Architecture',
    dev: 'Development',
    qa: 'QA',
    deploy: 'Deployment',
    knowledge: 'Knowledge maintenance',
    supervision: 'Agent supervision',
  },
  label = (k: string) =>
    k.endsWith('_execute')
      ? stages[k.replace('_execute', '')] + ' execution'
      : k.endsWith('_review')
        ? stages[k.replace('_review', '')] + ' review'
        : stages[k] || k,
  opts = (a: string[], n: Record<string, string> = {}) =>
    a.map(x => `<option value="${esc(x)}">${esc(n[x] || label(x))}</option>`).join('');
export let initialTeam: TeamMember[] = [],
  initialProcess: string[] = [],
  // Null only before the first session and after New session, when no game UI runs: code that
  // can run then checks it (`if (!lab)`); everything else may assume a session.
  lab: Lab = null!,
  alias = '',
  launched = false,
  timer: number | null = null,
  tab = 'office',
  /** Worker id per desk. */
  slots: (string | null)[] = Array(8).fill(null),
  serial = 0,
  gridMode = false;
/** Onboarding focus after an AI announcement (playtest item 5): only the Team tab is open until
 *  the players change how someone works with AI (`mark` is that state when the focus began),
 *  press Done, or resume the clock. */
let focus: { phase: number; mark: string } | null = null;
const aiMark = () =>
  JSON.stringify([humans().map(w => [w.exec, w.review]), agents().map(w => w.id)]);
const TAB_NAMES: Record<string, string> = {
  project: 'Project',
  process: 'Process',
  insights: 'Insights',
};
/** Why a tab is closed, or '' when it is open (playtest items 1, 2 and 5). The Team tab is
 *  always open; Project and Insights open at launch, Process at `time.process_unlock_tick` (week 2) with its own beat. */
export function tabLock(t: string): string {
  if (t === 'office' || !lab || end()) return '';
  if (t === 'process' && (!launched || lab.tick < BASE.time.process_unlock_tick))
    return `Process opens in week ${weekOf(BASE.time.process_unlock_tick)} of the project.`;
  if (!launched) return `${TAB_NAMES[t]} opens when the project launches.`;
  if (focus)
    return `${TAB_NAMES[t]} opens again once you finish the ${focus.phase === 2 ? 'AI assistance' : 'agent'} setup on the Team tab (or press Done).`;
  return '';
}
function endFocus() {
  if (!focus) return;
  focus = null;
  note('Project, Process and Insights are open again.');
}
// Assignment hooks for state other modules and the test surface change.
export function setSerial(v: number): void {
  serial = v;
}
export function setSelectedWorker(id: string | null): void {
  selectedWorker = id;
}
export const end = () => lab.tick >= BASE.time.deadline_tick,
  phase = () => lab.phase(),
  humans = () => lab.workers.filter((w): w is HumanWorker => w.type === 'human'),
  agents = () => lab.workers.filter((w): w is AgentWorker => w.type === 'agent'),
  worker = (id: string | null | undefined) => lab.workers.find(w => w.id === id),
  name = (w: Worker) =>
    w.type === 'human'
      ? roles[w.role]
      : label(w.stage) + ' ' + (w.fn === 'execution' ? 'execution' : 'review') + ' agent';
export const dialog = $<HTMLDialogElement>('modal');
// Calendar for players (playtest item 7): "Week 6 of 12 · Wed 11:00" rather than a running day
// count. The working day starts at 9:00.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const hoursPerWeek = () => BASE.time.hours_per_day * BASE.time.days_per_week;
export const weekOf = (tick: number): number => Math.floor(tick / hoursPerWeek()) + 1;
export const dayOf = (tick: number): string =>
  DAYS[Math.floor((tick % hoursPerWeek()) / BASE.time.hours_per_day)];
export const when = (tick: number): string =>
  `Week ${weekOf(tick)} · ${dayOf(tick)} ${9 + (tick % BASE.time.hours_per_day)}:00`;
function stop() {
  clearInterval(timer!); // null is ignored
  timer = null;
}
let noteTimer: number | undefined;
function note(s: string) {
  let e = $('message');
  clearTimeout(noteTimer);
  e.textContent = s;
  noteTimer = setTimeout(() => {
    e.textContent = '';
  }, 6000);
}
let captured: { html: string } | null = null;
// What × and Esc do while this dialog shows (forms: the same as their Cancel button).
let dismissAction: (() => void) | null = null;
export function onDismiss(fn: () => void): void {
  dismissAction = fn;
}
// × and Esc close every dialog but an announcement (it waits for its Continue button).
function dismiss() {
  if (dialog.classList.contains('locked')) return;
  if (dismissAction) dismissAction();
  else dialog.close();
}
// A click outside closes an information dialog, but never a form: a stray click on a shared
// laptop must not lose someone's choices.
function bindDismiss() {
  $('close').onclick = dismiss;
  dialog.addEventListener('cancel', e => {
    e.preventDefault();
    dismiss();
  });
  let downOutside = false;
  const outside = (e: MouseEvent) => {
    const r = dialog.getBoundingClientRect();
    return (
      e.target === dialog &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    );
  };
  dialog.addEventListener('pointerdown', e => (downOutside = outside(e)));
  dialog.addEventListener('click', e => {
    if (!downOutside || !outside(e)) return;
    if (!dialog.querySelector('input, select, textarea')) dismiss();
  });
}
export function show(html: string, opts: { locked?: boolean } = {}): void {
  if (captured) {
    captured.html = html;
    return;
  }
  dismissAction = null;
  dialog.classList.toggle('locked', !!opts.locked);
  $('employeeFooter')?.remove();
  dialog.classList.remove('employee-editor');
  let old = $('confirmHire');
  if (old) old.remove();
  $('content').innerHTML = html;
  $('error').textContent = '';
  if (!dialog.open) dialog.showModal();
}
export function err(s: string): void {
  $('error').textContent = s;
}
export function act(c: Command): boolean {
  return actAll([c]);
}
/** Applies a dialog's decisions in order, stopping at the first rejection, with one
 *  confirmation and one render (so a message raised by the render, such as the tabs reopening,
 *  is not overwritten by the next decision's confirmation). */
export function actAll(cmds: Command[]): boolean {
  if (end()) {
    err('This project has ended.');
    return false;
  }
  for (const c of cmds)
    if (!lab.command(c)) {
      err('Decision rejected. Check eligibility, available budget and technology phase.');
      if (c !== cmds[0]) render();
      return false;
    }
  if (!cmds.length) return true;
  note('Decision applied at tick ' + lab.tick + '; in-flight policies may remain unchanged.');
  render();
  return true;
}
function start() {
  if (!launched) {
    if (!humans().length) {
      note('Add at least one team member before launch.');
      return;
    }
    initialTeam = humans().map(w => ({
      id: w.id,
      role: w.role,
      allocations: copy(w.allocations),
      exec: copy(w.exec),
      review: copy(w.review),
      releaseApprover: w.releaseApprover,
    }));
    initialProcess = Object.keys(lab.process);
    launched = true;
  }
  if (end()) return;
  focus = null;
  stop();
  timer = setInterval(() => advance(1), Number($<HTMLSelectElement>('speed').value));
  render();
}
export function advance(n: number): void {
  if (!launched) {
    if (!humans().length) {
      note('Add at least one team member before launch.');
      return;
    }
    initialTeam = humans().map(w => ({
      id: w.id,
      role: w.role,
      allocations: copy(w.allocations),
      exec: copy(w.exec),
      review: copy(w.review),
      releaseApprover: w.releaseApprover,
    }));
    initialProcess = Object.keys(lab.process);
    launched = true;
  }
  focus = null;
  const ended = end();
  for (let i = 0; i < n && !end(); i++) {
    lab.step();
    const beat =
      lab.tick === BASE.time.process_unlock_tick
        ? processBeat
        : [BASE.time.assistance_unlock_tick, BASE.time.agents_unlock_tick].includes(lab.tick)
          ? phaseAnnouncement
          : null;
    if (beat) {
      stop();
      clearTimeout(noteTimer);
      $('message').textContent = '';
      render();
      beat();
      return;
    }
  }
  if (end()) {
    stop();
    switchTab('insights');
    note('Deadline reached. Final quality and escaped defects are now revealed.');
  }
  render();
  if (end() && !ended) deadlineReached();
}
/** Runs once, when a run reaches its deadline (after the final render). The guided debrief
 *  (debrief.ts) opens from here. */
export const deadlineReached = extensible(function () {});
/** The AI phase announcement (at the assistance and agent unlock ticks). The milestone recap
 *  (recap.ts) shows first and calls it from its Continue button. */
export const phaseAnnouncement = extensible(announce);
function announce() {
  let a = phase() === 2;
  show(
    `<div class="eyebrow">ENTERPRISE ANNOUNCEMENT</div><h2>${a ? 'AI assistance is now authorized' : 'Autonomous agents are now authorized'}</h2><p>${a ? 'Configure how individual employees produce and verify work. AI use has resource costs and changes context and review effort.' : 'Activate independent execution or review agents. Allocate human supervision and maintain shared knowledge to support them.'}</p><h3>New requirements</h3>${lab.features
      .filter(f => f.release_tick === lab.tick)
      .map(f => `<div class="item">${esc(f.name)}</div>`)
      .join(
        '',
      )}<p>Operations are paused for configuration. Resume when ready.</p><button class="primary full" id="ack">Continue to team</button>`,
    { locked: true },
  );
  $('ack').onclick = () => {
    dialog.close();
    focus = { phase: phase(), mark: aiMark() };
    switchTab('office');
    $('insight').parentElement!.scrollTop = 0;
  };
}
// Week 2 (playtest item 2; day 2 until v0.11.1): the Process tab opens with its own beat, once
// the team is under way.
function processBeat() {
  show(
    `<div class="eyebrow">WEEK ${weekOf(BASE.time.process_unlock_tick)} · NEW CAPABILITY</div><h2>Process improvements are now available</h2><p>Your team can invest in how it works:</p>${Object.values(
      BASE.process,
    )
      .map(p => `<div class="item">${esc(p.name)}</div>`)
      .join(
        '',
      )}<p>Setting one up takes people's time away from feature work, then speeds up or protects the rest of the project. A shared knowledge base is there too. Check who has spare time: early on, not everyone is busy.</p><p>Operations are paused. Resume when ready.</p><button class="primary full" id="ack">Open Process</button>`,
    { locked: true },
  );
  $('ack').onclick = () => {
    dialog.close();
    switchTab('process');
  };
}
export function switchTab(t: string): void {
  tab = t;
  for (let k of ['office', 'project', 'process', 'insights'])
    $(k + 'View').classList.toggle('hidden', k !== t);
  document
    .querySelectorAll<HTMLElement>('[data-tab]')
    .forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  if (lab) render();
}
// Presentation-only randomness; never consumes simulation RNG or changes its seed. Browser tests
// set window.__sdlcTestMode before the page loads, which makes the names (and screenshots)
// repeatable.
const nameRandom = window.__sdlcTestMode ? seededRandom(1) : Math.random;
function seededRandom(seed: number) {
  // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const unitNames = [
  'Atlas',
  'Orion',
  'Nova',
  'Apex',
  'Horizon',
  'Nexus',
  'Vector',
  'Zenith',
  'Meridian',
  'Vanguard',
  'Aurora',
  'Polaris',
  'Helix',
  'Vertex',
  'Pulse',
  'Stratus',
  'Nimbus',
  'Cobalt',
  'Quartz',
  'Beacon',
  'Compass',
  'Summit',
  'Delta',
  'Echo',
  'Sierra',
  'Titan',
  'Cedar',
  'Falcon',
  'Pioneer',
  'Keystone',
  'Crest',
  'Aspen',
  'Flux',
  'Aether',
  'Solstice',
  'Equinox',
  'Prism',
  'Orbit',
  'Forge',
  'Frontier',
  'Relay',
  'Signal',
  'Catalyst',
  'Anchor',
  'Arc',
  'Bridge',
  'Northstar',
  'Onyx',
];
function randomUnitName() {
  const input = $<HTMLInputElement>('alias'),
    previous = input.value.trim().toLowerCase(),
    choices = unitNames.filter(n => n.toLowerCase() !== previous);
  input.value = choices[Math.floor(nameRandom() * choices.length)];
  return input.value;
}
function init() {
  stop();
  alias = $<HTMLInputElement>('alias').value.trim() || randomUnitName();
  $<HTMLInputElement>('alias').value = alias;
  lab = new Lab(
    copy(BASE),
    { id: 'solo', initial_workers: [], commands: [] },
    Number($<HTMLInputElement>('seed').value) || 1,
  );
  slots = Array(8).fill(null);
  serial = 0;
  launched = false;
  focus = null;
  initialTeam = [];
  initialProcess = [];
  $('intro').classList.add('hidden');
  $('game').classList.remove('hidden');
  $('nav').classList.remove('hidden');
  $('name').textContent = alias;
  switchTab('office');
  note('Add team members, then launch when ready.');
}
function status(w: Worker) {
  return launched ? w.status : 'Ready for launch';
}
export function fstatus(f: Feature): string {
  if (f.released) return 'Released';
  if (lab.tick < (f.release_tick || 0)) return 'Scheduled · week ' + weekOf(f.release_tick);
  if (!launched) return 'Ready for project launch';
  if (!lab.ready(f)) return 'Waiting for dependencies / handoff';
  return f.reason;
}
export function bar(v: number): string {
  return `<div class="bar"><i style="width:${clamp(v, 0, 100)}%"></i></div>`;
}
export function iso(x: number, y: number, z = 0): [number, number] {
  return [200 + (x - y) * 0.86, 72 + (x + y) * 0.48 - z];
}
/** Points are [x, y, z?] in office space. */
export function poly(points: [number, number, number?][], fill: string, stroke = 'none'): string {
  return `<polygon points="${points.map(p => iso(...p).join(',')).join(' ')}" fill="${fill}" stroke="${stroke}"/>`;
}
function cube(x: number, y: number, w: number, d: number, h: number, colors: string[], z = 0) {
  return (
    poly(
      [
        [x, y, z + h],
        [x + w, y, z + h],
        [x + w, y + d, z + h],
        [x, y + d, z + h],
      ],
      colors[0],
    ) +
    poly(
      [
        [x + w, y, z + h],
        [x + w, y + d, z + h],
        [x + w, y + d, z],
        [x + w, y, z],
      ],
      colors[1],
    ) +
    poly(
      [
        [x, y + d, z + h],
        [x + w, y + d, z + h],
        [x + w, y + d, z],
        [x, y + d, z],
      ],
      colors[2],
    )
  );
}
export const render = extensible(function () {
  if (!lab) return;
  let m = lab.metrics(),
    p = phase(),
    h = humans(),
    a = agents();
  $('occupancy').textContent = h.length + '/8 team members';
  $('phase').textContent = end()
    ? 'PROJECT EVALUATION'
    : !launched
      ? 'TEAM PREPARATION'
      : ['', 'TRADITIONAL', 'AI-ASSISTED', 'AGENTIC'][p];
  $('clock').textContent = end()
    ? 'Deadline reached'
    : `Week ${weekOf(lab.tick)} of ${weekOf(BASE.time.deadline_tick - 1)} · ${dayOf(lab.tick)} ${9 + (lab.tick % BASE.time.hours_per_day)}:00`;
  $<HTMLProgressElement>('timeProgress').value = lab.tick;
  $('timeProgress').title = `${lab.tick}/480 hours`;
  $('phases').innerHTML = ['Traditional', 'AI-assisted', 'Agentic']
    .map((s, i) => `<span class="${i + 1 === p ? 'active' : ''}">${s}</span>`)
    .join('');
  let playLabel = end() ? 'Finished' : !launched ? 'Launch project' : timer ? 'Pause' : 'Resume';
  $('play').setAttribute('aria-label', playLabel);
  $('play').title = playLabel;
  $('play').innerHTML =
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${end() ? 'M5 12l4 4 10-10' : timer ? 'M7 5h4v14H7zM14 5h4v14h-4z' : 'm8 5 12 7-12 7z'}" fill="currentColor"/></svg>`;
  for (let id of ['play', 'step', 'advance']) $<HTMLButtonElement>(id).disabled = end();
  if (focus && aiMark() !== focus.mark) endFocus();
  document.querySelectorAll<HTMLElement>('nav [data-tab]').forEach(b => {
    const why = tabLock(b.dataset.tab!);
    b.classList.toggle('locked', !!why);
    b.setAttribute('aria-disabled', String(!!why));
    b.title = why;
  });
  $('metrics').innerHTML = [
    ['Budget', money(lab.balance / 100)],
    ['Features', m.released + '/10'],
    ['Delivery', pct(m.value)],
  ]
    .map(([k, v]) => `<div class="metric"><small>${k}</small><b>${v}</b></div>`)
    .join('');
  $('deskGrid').innerHTML = slots
    .map((id, i) => {
      let w = worker(id);
      return `<button class="slot" data-action="editDesk" data-desk="${i}">${w ? esc(name(w)) : '＋ Vacant desk ' + (i + 1)}<small>${w ? esc(status(w)) : 'Add team member'}</small></button>`;
    })
    .join('');
  $('agentPanel').classList.toggle('hidden', p < 3);
  $('agentCount').textContent = a.length + '/' + BASE.agents.active_limit + ' active';
  $<HTMLButtonElement>('addAgent').disabled = a.length >= BASE.agents.active_limit || end();
  $('agentGrid').innerHTML =
    a
      .map(
        w =>
          `<button class="slot" data-action="inspect" data-id="${esc(w.id)}">▤ ${esc(name(w))}<small>${esc(status(w))}</small></button>`,
      )
      .join('') || '<p class="small">No agents active.</p>';
  $('starter').hidden = true;
  $<HTMLButtonElement>('preset').disabled = launched || h.length > 0;
  let ready = lab.features.filter(f => lab.ready(f)),
    blocked = lab.features.filter(
      f =>
        !f.released &&
        f.release_tick <= lab.tick &&
        (lab.missingDependencies(f).length ||
          (ready.includes(f) && /awaiting|no feasible/i.test(f.reason))),
    );
  // While only the Team tab is open the setup card leads the column, above the inspector, so
  // its Done button is in view at every laptop size; afterwards it returns below the desk cards.
  const card = $('insight');
  card.classList.toggle('focus-card', !!focus);
  if (focus && card.previousElementSibling) card.parentElement!.prepend(card);
  else if (!focus && card.previousElementSibling !== $('activityCards'))
    $('activityCards').after(card);
  $('insight').innerHTML = focus
    ? focus.phase === 2
      ? `<div class="eyebrow">AI-ASSISTED SETUP</div><h2>Decide how your people use AI</h2><p>Select a team member, then Configure employee › Working style. The other tabs open again once you change someone's working style, or when you press Done. To set a working style for everyone at once, press Done and open Process › Organization policy.</p><button class="primary" data-action="endFocus">Done</button>`
      : `<div class="eyebrow">AGENTIC SETUP</div><h2>Put autonomous agents to work</h2><p>Activate an agent on a free server rack, and give a qualified team member the supervision responsibility. The other tabs open again once you activate an agent or change someone's working style, or when you press Done.</p><button class="primary" data-action="endFocus">Done</button>`
    : `<h2>${!launched ? 'Prepare your team' : end() ? 'Project complete or deadline reached' : blocked.length ? 'Attention needed' : 'Live operations'}</h2><p>${!launched ? 'Tap a vacant workstation to add a team member. Launch when your team is ready.' : end() ? 'Open Insights to see final results.' : blocked.length ? esc(blocked[0].name + ': ' + explain(blocked[0])) : 'Tap a team member to inspect their current work.'}</p><small>${h.length}/8 humans · ${a.length}/${BASE.agents.active_limit} agents · ${pct(m.util)} human utilization</small>`;
  $('flow').innerHTML = BASE.project.stages
    .map((k, i) => {
      let fs = ready.filter(f => f.stage === i);
      return `<div class="item row"><span>${label(k)}</span><b>${fs.length} ready</b></div>`;
    })
    .join('');
  $('knowledgePanel').hidden = false;
  $('knowledgePanel').innerHTML = true
    ? `<h2>Shared knowledge</h2>${lab.knowledge.enabled ? `<p>Coverage ${pct(lab.knowledge.k * 100)} · Freshness ${pct(lab.knowledge.f * 100)}</p>${bar(lab.knowledge.k * 100)}<small>Allocate knowledge maintenance to keep context current.</small>` : `<p>Reusable context costs ${money(BASE.economy.knowledge_activation_cents / 100)} to activate. Assign maintenance capacity afterward. Activate after project launch.</p><button data-action="enableKnowledge" ${end() || !launched ? 'disabled' : ''}>Enable knowledge base</button>`}`
    : '';
  $('backlog').innerHTML = lab.features
    .map(
      f =>
        `<div class="item"><div class="row"><b>${esc(f.name)}</b><small>${esc(f.risk)} risk · ${f.value} value</small></div>${bar(f.released ? 100 : f.stage * 20 + (f.remaining !== null && f.initialWork ? clamp(1 - f.remaining / f.initialWork) * 10 : 0))}<small>${esc(f.released ? 'Released' : lab.tick < (f.release_tick || 0) ? fstatus(f) : label(BASE.project.stages[f.stage]) + ' · ' + f.fn + ' · ' + fstatus(f))}</small>${f.prerequisites.length ? `<p class="small">Depends on: ${f.prerequisites.map(id => esc(lab.features.find(x => x.id === id)!.name)).join(', ')}</p>` : ''}</div>`,
    )
    .join('');
  $('roster').innerHTML =
    lab.workers
      .map(
        w =>
          `<div class="item row"><div><b>${esc(name(w))}</b><div class="small">${esc(status(w))}</div><small>${
            w.type === 'human'
              ? Object.entries(w.allocations)
                  .map(([k, v]) => label(k))
                  .join(' · ')
              : 'Independent capacity'
          }</small></div><button data-action="inspect" data-id="${esc(w.id)}">Manage</button></div>`,
      )
      .join('') || '<p>No team members yet.</p>';
  $('report').innerHTML =
    `<h2>${end() ? 'Final evaluation' : 'Operational insights'}</h2><div class="metrics">${[
      ['Released', m.released + '/10'],
      ['Spent', money(m.spent)],
      ['Utilization', pct(m.util)],
      ['Detected defects', m.detected],
      ['Rework hours', m.rework.toFixed(1)],
      ['Approvals', m.approvals],
      ['Process spend', money(lab.processStats.spend / 100)],
      ['Process work hours', (lab.processStats.setup + lab.processStats.maintenance).toFixed(1)],
      ['Automated checks found', lab.processStats.checksDetected],
      ...(end()
        ? [
            ['Final quality', m.quality === null ? 'N/A' : pct(m.quality)],
            ['Escaped defects', m.escaped],
            ['Critical escapes', m.critical],
          ]
        : []),
    ]
      .map(([k, v]) => `<div class="metric"><small>${k}</small><b>${v}</b></div>`)
      .join(
        '',
      )}</div>${end() ? '<p>Reflect: What became your bottleneck? How did AI change work and verification? What would you change in a real delivery organization?</p><button data-action="exportRun">Export final report</button>' : '<p>Latent defects and final quality remain hidden until the deadline.</p>'}`;
  $('history').innerHTML = lab.history
    .map(
      x =>
        `<div class="item"><div class="row"><small>Tick ${x.tick}</small><b>${x.released}/10 · ${pct(x.value)}</b></div>${bar(x.value)}<small>Spent ${money(x.spent)}</small></div>`,
    )
    .join('');
  $('events').innerHTML =
    lab.events
      .slice(-35)
      .reverse()
      .map(
        e =>
          `<div class="item"><small>${when(e.tick)} · ${esc(e.type)}</small><div>${esc(e.message)}</div></div>`,
      )
      .join('') || '<p>No events yet.</p>';
});
let draftAlloc: Record<string, number> = {},
  draftKeys: string[] = [],
  draftPrimary = '';
const roleIcons: Record<RoleId, string> = {
    pm: 'PM',
    ba: 'BA',
    tech_lead: 'TL',
    dev: '</>',
    qa: 'QA',
  },
  roleDescriptions: Record<RoleId, string> = {
    pm: 'Plan and coordinate delivery',
    ba: 'Define business requirements',
    tech_lead: 'Design solutions and review work',
    dev: 'Implement software features',
    qa: 'Test functionality and find defects',
  };
export function editDesk(i: number): void {
  let w = worker(slots[i]);
  if (w) return inspect(w.id);
  if (end()) return;
  show(
    `<div class="eyebrow">WORKSTATION ${i + 1} OF 8</div><h2>Add team member</h2><p>Choose a primary specialization.</p>${Object.keys(
      roles,
    )
      .map(
        r =>
          `<button class="rolecard" data-action="hireRole" data-desk="${i}" data-role="${r}"><span class="roleicon">${esc(roleIcons[r])}</span><span><b>${esc(roles[r])}</b><small>${roleDescriptions[r]}</small><small>${Object.keys(
            BASE.workforce.roles[r].productivity,
          )
            .filter(k => BASE.workforce.roles[r].productivity[k] > 0)
            .map(k => label(k) + ' · ' + competencyBadge(r, k))
            .join(
              ' / ',
            )}</small><small>${money(BASE.workforce.roles[r].weekly_cost_cents / 100)} / week</small></span><span>›</span></button>`,
      )
      .join('')}`,
  );
}
function approvalField(role: RoleId, enabled = false) {
  return ['tech_lead', 'dev', 'qa'].includes(role)
    ? `<div class="panel"><h3>Governance authorization</h3><label><input type="checkbox" id="releaseApprover" ${enabled ? 'checked' : ''}> Authorized release approver</label><p class="small">Approve high-risk releases prepared by another worker. Uses working time, no Deployment responsibility required.</p></div>`
    : '';
}
export function hireRole(i: number, r: RoleId): void {
  show(
    `<button data-action="editDesk" data-desk="${i}" style="background:transparent;border:0;padding:0;min-height:26px;color:#9bcfff">‹ Choose profession</button><div class="roleheading"><span class="roleicon">${esc(roleIcons[r])}</span><div><h2>${esc(roles[r])}</h2><small>${money(BASE.workforce.roles[r].weekly_cost_cents / 100)} / week</small></div></div><div id="hireAlloc"></div>${approvalField(r)}<button id="confirmHire" class="primary full">Add team member</button>`,
  );
  allocationForm('hireAlloc', r, { [BASE.workforce.roles[r].primary]: 100 });
  dialog.insertBefore($('confirmHire'), $('error'));
  $('confirmHire').onclick = () => {
    let id = 'H' + ++serial,
      a = readAlloc();
    if (
      a &&
      act({
        op: 'hire',
        id,
        role: r,
        allocations: a,
        releaseApprover: !!$<HTMLInputElement>('releaseApprover')?.checked,
      })
    ) {
      slots[i] = id;
      dialog.close();
      render();
    }
  };
}
export function competencyBadge(r: RoleId, k: string): string {
  let role = BASE.workforce.roles[r],
    stage = k.replace(/_(review|execute)$/, '');
  if (['knowledge', 'supervision'].includes(stage)) return 'Service';
  let v = (k.endsWith('_review') ? role.review_competency : role.productivity)[stage] || 0;
  let level =
    v >= 1
      ? 'Expert'
      : v >= 0.85
        ? 'Proficient'
        : v >= 0.7
          ? 'Competent'
          : v >= 0.5
            ? 'Basic'
            : v > 0
              ? 'Limited'
              : 'Not qualified';
  return `<span class="competency" data-level="${level}" title="Manual work rate: ${Math.round(v * 100)}% of specialist reference; review competency ${Math.round((role.review_competency[stage] || 0) * 100)}%">${level}</span>`;
}
function allocationForm(target: string, r: RoleId, a: Allocations) {
  let role = BASE.workforce.roles[r];
  draftPrimary = role.primary;
  draftKeys = [
    ...Object.keys(role.productivity).filter(k => role.productivity[k] > 0),
    'knowledge',
    ...(phase() >= 3 ? ['supervision'] : []),
  ];
  draftAlloc = {};
  let modes: Record<string, string> = {};
  for (let k of draftKeys) {
    draftAlloc[k] = Number(!!(a[k] || a[k + '_review'] || a[k + '_execute']));
    modes[k] = a[k + '_review'] && !a[k] ? 'review' : a[k + '_execute'] ? 'execute' : 'both';
  }
  $(target).innerHTML =
    `<p class="small">Select responsibilities. Work is assigned dynamically by demand, flow and competency.</p>${draftKeys.map(k => `<div class="duty"><label><input type="checkbox" data-check="${k}" ${draftAlloc[k] ? 'checked' : ''}><span>${label(k)}${k === draftPrimary ? ' · Primary' : ''}</span>${competencyBadge(r, k)}</label>${BASE.project.stages.includes(k) ? `<details id="modebox-${k}"><summary>Execution / verification</summary><select id="mode-${k}"><option value="both">Execution & verification</option><option value="execute">Execution only</option>${role.review_competency[k] >= BASE.workforce.independent_review_min_competency ? '<option value="review">Verification only</option>' : ''}</select></details>` : ''}</div>`).join('')}<div class="alloc-summary"><span>Demand-driven capacity</span><b id="total"></b></div>`;
  function update() {
    for (let k of draftKeys) {
      let d = $<HTMLDetailsElement | null>('modebox-' + k);
      if (d) d.hidden = !draftAlloc[k];
    }
    $('total').textContent = Object.values(draftAlloc).filter(Boolean).length + ' responsibilities';
  }
  for (let k of draftKeys) {
    document.querySelector<HTMLInputElement>(`[data-check="${k}"]`)!.onchange = e => {
      draftAlloc[k] = Number((e.target as HTMLInputElement).checked);
      update();
    };
    let m = $<HTMLSelectElement | null>('mode-' + k);
    if (m) {
      m.value = modes[k];
      if (!m.value) m.value = 'both';
    }
  }
  update();
}
function readAlloc() {
  let a = Object.fromEntries(
    Object.entries(draftAlloc)
      .filter(([k, v]) => v > 0)
      .map(([k]) => {
        let m = $<HTMLSelectElement | null>('mode-' + k)?.value;
        return [m === 'review' ? k + '_review' : m === 'execute' ? k + '_execute' : k, 1];
      }),
  );
  if (!Object.keys(a).length) {
    note('Select at least one responsibility.');
    return null;
  }
  return a;
}
export const capacityDetails = extensible(function (id: string) {
  let w = worker(id)!,
    row = lab.capacityHistory[id],
    week = Math.max(0, Math.floor(Math.max(0, lab.tick - 1) / 40)),
    data: Record<string, number> = row?.weeks[week] || {},
    total = Object.values(data).reduce((a, b) => a + b, 0);
  show(
    `<h2>${esc(name(w))} · Capacity</h2><p class="small">Week ${week + 1} to date · actual hours, including idle and overhead</p>${
      total
        ? Object.entries(data)
            .sort((a, b) => b[1] - a[1])
            .map(
              ([k, v]) =>
                `<div class="item"><div class="row"><span>${esc(k)}</span><b>${v.toFixed(1)}h · ${Math.round((v / total) * 100)}%</b></div>${bar((v / total) * 100)}</div>`,
            )
            .join('')
        : '<p>No recorded capacity yet.</p>'
    }`,
  );
});
export const inspect = extensible(baseInspect);
function baseInspect(id: string) {
  let w = worker(id);
  if (!w) return;
  let f = lab.features.find(x => x.worker === id),
    human = w.type === 'human',
    o = officeState(w);
  show(
    `<div class="eyebrow">${human ? 'TEAM MEMBER' : 'AI INFRASTRUCTURE'}</div><div class="row"><h2>${esc(name(w))}</h2>${!end() ? `<details class="staff-menu"><summary aria-label="${human ? 'Employee' : 'Agent'} actions">⋯</summary><button data-action="releaseMember" data-id="${esc(id)}">${human ? 'Return to talent pool' : 'Deactivate agent'}</button></details>` : ''}</div><p>${esc(launched && !human && openRequestCount(id) && w.status === 'Idle' ? officeState(w).task : status(w))}</p><div class="panel"><small>Current task</small><h3>${f ? esc(f.name) : /Setting up|Maintaining/.test(w.status) ? esc(w.status) : 'No active task'}</h3>${o.progress != null ? bar(o.progress) + `<small>${o.progress}% of current activity</small>` : ''}${o.ai ? '<small>✦ AI active in this assignment</small>' : ''}</div>${
      human
        ? `<small>${money(BASE.workforce.roles[(w as HumanWorker).role].weekly_cost_cents / 100)} / week${(w as HumanWorker).releaseApprover ? ' · Authorized release approver' : ''}</small><div class="panel">${Object.entries(
            (w as HumanWorker).allocations,
          )
            .filter(([k, v]) => v > 0)
            .map(
              ([k, v]) =>
                `<div class="item row"><span>${label(k)}</span><b>${competencyBadge((w as HumanWorker).role, k)}</b></div>`,
            )
            .join('')}</div>`
        : `<small>${esc(label((w as AgentWorker).stage))} ${(w as AgentWorker).fn === 'execution' ? 'execution' : 'review'} · reviewed by ${esc(({ self: 'agent self-review', peer: 'independent human', agent: 'independent review agent' } as Record<string, string>)[w.review[(w as AgentWorker).stage]?.owner as string] || 'n/a')}${w.review[(w as AgentWorker).stage]?.method === 'skip' ? ' (skip where permitted)' : ''}</small>${
            launched && BASE.project.stages.includes((w as AgentWorker).stage)
              ? `${supervisedByHtml((w as AgentWorker).stage)}<div class="panel"><h3>Supervision requests</h3>${agentRequestsHtml(id)}</div>${coverageHtml((w as AgentWorker).stage)}`
              : ''
          }`
    }<button class="full" data-action="capacityDetails" data-id="${esc(id)}">Actual capacity</button><button class="primary full" data-action="configureWorker" data-id="${esc(id)}" ${end() ? 'disabled' : ''}>Configure ${human ? 'employee' : 'agent'}</button>`,
  );
}
// One-line trade-off under each working-style option (playtest item 4), derived from the config
// so it can't drift from the simulation: effort and risk relative to human-only work.
const change = (f: number, what: string) =>
  Math.abs(f - 1) < 0.005
    ? ''
    : `${f < 1 ? '−' : '+'}${Math.round(Math.abs(1 - f) * 100)}% ${what}`;
const computeUse = (h: number) => (h === 0 ? '' : h <= 0.25 ? 'light compute' : 'heavy compute');
export function executionNote(k: string): string {
  const ai = BASE.ai,
    m = ai.execution_methods[k];
  if (!m) return '';
  const effort =
    ai.preparation_fraction * m.preparation_factor + ai.production_fraction * m.production_factor;
  const parts = [
    change(effort, 'effort'),
    change(m.risk_factor, 'defect risk'),
    computeUse(m.compute_hours_per_base_unit),
    k === 'generated'
      ? change(ai.human_review_of_ai_generated_effort_multiplier, 'human review time')
      : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Baseline effort and defect risk';
}
export function reviewNote(k: string): string {
  const m = BASE.ai.review_methods[k];
  if (!m) return '';
  if (k === 'skip') return 'No review time; nothing is caught';
  const parts = [
    change(m.effort_factor, 'review time'),
    change(m.detection_factor, 'defects caught'),
    computeUse(m.compute_hours_per_base_unit),
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Baseline review time and detection';
}
export function releaseMember(id: string): void {
  let w = worker(id);
  if (!w) return;
  // Applied at once, also while paused: commands always run between simulation hours.
  function release() {
    if (act({ op: 'release_worker', worker: id })) {
      slots = slots.map(x => (x === id ? null : x));
      dialog.close();
      render();
    }
  }
  if (end()) return;
  show(
    w.type === 'agent'
      ? `<h2>Deactivate ${esc(name(w))}?</h2><p>Unfinished work returns to the queue. Future costs stop; past costs remain.</p>${openRequestCount(id) ? `<p class="small">Its ${openRequestCount(id)} open supervision request${openRequestCount(id) > 1 ? 's are' : ' is'} withdrawn; that work returns to the queue for qualified people or agents.</p>` : ''}<button class="primary full" id="confirmRelease">Confirm deactivation</button><button class="full" data-action="returnToWorker" data-id="${esc(id)}">Cancel</button>`
      : `<h2>Return ${esc(name(w))}?</h2><p>${launched ? 'Unfinished work returns to the queue. Future costs stop; past costs remain.' : 'This employee will be removed from your team immediately.'}</p><button class="primary full" id="confirmRelease">Confirm removal</button><button class="full" data-action="returnToWorker" data-id="${esc(id)}">Cancel</button>`,
  );
  $('confirmRelease').onclick = release;
}
export function returnToWorker(id: string): void {
  dialog.close();
  inspect(id);
}
/** back: whose inspector Cancel and Save return to (an agent's, when its coverage panel opened
 *  the editor to assign a supervisor). */
export function configureWorker(
  id: string,
  { focus = null, back = id }: { focus?: string | null; back?: string } = {},
): void {
  const w = worker(id);
  if (!w || end()) return;
  if (w.type !== 'human') return configureAgent(id);
  const role = BASE.workforce.roles[w.role],
    keys = [
      ...Object.keys(role.productivity).filter(k => role.productivity[k] > 0),
      'knowledge',
      ...(phase() >= 3 ? ['supervision'] : []),
    ];
  const d = {
    enabled: {} as Record<string, boolean>,
    modes: {} as Record<string, string>,
    exec: copy(w.exec),
    review: copy(w.review),
    /** Stages that follow the organization policy (no own execution method or review). */
    follow: Object.fromEntries(
      BASE.project.stages.map(k => [k, w.exec[k] === undefined && w.review[k] === undefined]),
    ),
    approval: w.releaseApprover,
    tab: 'duties',
    expanded: null as string | null,
  };
  for (const k of keys) {
    d.enabled[k] = !!(
      w.allocations[k] ||
      w.allocations[k + '_execute'] ||
      w.allocations[k + '_review']
    );
    d.modes[k] = w.allocations[k + '_execute']
      ? 'execute'
      : w.allocations[k + '_review']
        ? 'review'
        : 'both';
  }
  const executionNames: Record<string, string> = {
      human: 'Human only',
      assisted: 'AI-assisted',
      generated: 'AI-generated',
    },
    ownerNames: Record<string, string> = {
      self: 'Original worker (self-review)',
      peer: 'Another eligible human',
      agent: 'Independent review agent',
      skip: 'Skip internal review',
    },
    methodNames: Record<string, string> = {
      human: 'Human review',
      assisted: 'AI-assisted human review',
      ai_only: 'AI-only review',
    };
  // The working style in effect for a stage: the organization policy where the person follows
  // it, else their own setting (a missing half falls back to the organization policy).
  const policy = (k: string): ReviewPolicy => (!d.follow[k] && d.review[k]) || orgReview(k);
  const execFor = (k: string) => (!d.follow[k] && d.exec[k]) || orgExec(k);
  const ownerFor = (k: string) =>
    policy(k).method === 'skip'
      ? 'skip'
      : d.modes[k] === 'execute' && policy(k).owner === 'self'
        ? 'peer'
        : policy(k).owner;
  const choices = (
    field: string,
    values: string[],
    names: Record<string, string>,
    value: string,
    note: (v: string) => string = () => '',
  ) =>
    `<div class="editor-options">${values.map(v => `<label><input type="radio" name="${field}" value="${v}" ${v === value ? 'checked' : ''}><span>${esc(names[v])}${note(v) ? `<small class="option-note">${esc(note(v))}</small>` : ''}</span></label>`).join('')}</div>`;
  show(
    `<div class="eyebrow">EMPLOYEE CONFIGURATION</div><h2>Configure employee</h2><div class="roleheading"><span class="roleicon">${esc(roleIcons[w.role])}</span><div><b>${esc(name(w))}</b><small>${money(role.weekly_cost_cents / 100)} / week</small></div></div><div id="employeeTabs" class="editor-tabs"><button data-editor-tab="duties">Responsibilities</button><button data-editor-tab="style">Working style</button></div><div id="employeeBody"></div>`,
  );
  dialog.classList.add('employee-editor');
  const footer = document.createElement('div');
  footer.id = 'employeeFooter';
  footer.innerHTML =
    '<button id="cancelEmployee">Cancel</button><button class="primary" id="saveEmployee">Save changes</button>';
  dialog.append(footer);
  onDismiss(() => returnToWorker(back));
  const body = $('employeeBody');
  function draw() {
    document.querySelectorAll<HTMLElement>('[data-editor-tab]').forEach(b => {
      b.classList.toggle('active', b.dataset.editorTab === d.tab);
      b.setAttribute('aria-pressed', String(b.dataset.editorTab === d.tab));
    });
    if (d.tab === 'duties') {
      body.innerHTML = `<p class="small">Choose what this employee can do. Work is assigned dynamically.</p>${keys
        .map(
          k =>
            `<div class="editor-duty ${k === focus ? 'editor-focus' : ''}" data-duty-row="${k}"><label class="editor-duty-head"><input type="checkbox" data-duty="${k}" ${d.enabled[k] ? 'checked' : ''}><span>${label(k)}${k === role.primary ? ' · Primary' : ''}</span>${competencyBadge((w as HumanWorker).role, k)}</label>${
              d.enabled[k] && BASE.project.stages.includes(k)
                ? `<div class="editor-modes">${['execute', 'review', 'both']
                    .filter(
                      m =>
                        m !== 'review' ||
                        role.review_competency[k] >=
                          BASE.workforce.independent_review_min_competency,
                    )
                    .map(
                      m =>
                        `<button data-mode-key="${k}" data-mode="${m}" class="${d.modes[k] === m ? 'active' : ''}" aria-pressed="${d.modes[k] === m}">${{ execute: 'Execute', review: 'Verify', both: 'Both' }[m]}</button>`,
                    )
                    .join('')}</div>`
                : ''
            }</div>`,
        )
        .join('')}${approvalField((w as HumanWorker).role, d.approval)}`;
      return;
    }
    const stages = BASE.project.stages.filter(k => d.enabled[k] && d.modes[k] !== 'review');
    body.innerHTML = `<p class="small">Choose how each assigned activity is produced and reviewed.</p>${
      stages
        .map(k => {
          const r = policy(k),
            o = ownerFor(k),
            ex = execFor(k),
            follow = d.follow[k],
            open = d.expanded === k;
          const owners = [
            ...(d.modes[k] === 'execute' ? [] : ['self']),
            'peer',
            ...(phase() >= 3 ? ['agent'] : []),
            'skip',
          ];
          return `<div class="editor-policy ${open ? 'expanded' : ''}"><button class="editor-card-head" data-expand="${k}" aria-expanded="${open}"><span><b>${label(k)}</b><small>${follow ? 'Organization policy · ' : ''}${executionNames[ex]} · ${ownerNames[o]}${o !== 'skip' ? ' · ' + (methodNames[r.method] || 'Human review') : ''}</small></span><span>${open ? '−' : '+'}</span></button>${open ? `<div class="editor-card-body"><label class="editor-follow"><input type="checkbox" data-follow="${k}" ${follow ? 'checked' : ''}><span>Follow organization policy</span></label>${follow ? `<p class="small">Set in Process → Organization policy. Untick to give this employee their own working style for this activity.</p>` : `<div class="editor-groups"><div class="editor-group"><h4>Execution</h4>${choices('exec-' + k, phase() >= 2 ? Object.keys(executionNames) : ['human'], executionNames, ex, phase() >= 2 ? executionNote : undefined)}</div><div class="editor-group"><h4>Who reviews the work?</h4>${choices('owner-' + k, owners, ownerNames, o)}</div>${o !== 'skip' ? `<div class="editor-group"><h4>How is it reviewed?</h4>${choices('method-' + k, o === 'agent' ? ['ai_only'] : phase() >= 2 ? Object.keys(methodNames) : ['human'], methodNames, r.method, phase() >= 2 ? reviewNote : undefined)}</div>` : ''}</div>`}<div class="editor-flow">${esc(executionNames[ex])} → ${esc(o === 'skip' ? 'Next stage' : ownerNames[o])}</div>${o === 'skip' ? '<p class="small">Only skipped where permitted by risk policy. Otherwise review is required.</p>' : ''}</div>` : ''}</div>`;
        })
        .join('') || '<p>No execution responsibilities selected.</p>'
    }<details class="editor-help"><summary>How internal review works</summary><p>Activity execution → internal artifact review → next project stage. QA is a separate stage; mandatory release authorization is a separate governance control.</p><p>Policy changes apply to newly started work.</p></details>`;
  }
  $('employeeTabs').onclick = e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-editor-tab]');
    if (b) {
      d.tab = b.dataset.editorTab!;
      draw();
    }
  };
  body.onchange = e => {
    // Checkboxes and radio buttons.
    const t = e.target as HTMLInputElement;
    if (t.id === 'releaseApprover') {
      d.approval = t.checked;
      return;
    }
    if (t.dataset.duty) {
      d.enabled[t.dataset.duty] = t.checked;
      draw();
      return;
    }
    if (t.dataset.follow) {
      // Own settings start from the organization policy.
      const k = t.dataset.follow;
      if (!t.checked) {
        d.exec[k] = execFor(k);
        d.review[k] = { ...policy(k) };
      }
      d.follow[k] = t.checked;
      draw();
      return;
    }
    const [field, k] = t.name.split('-');
    if (!k) return;
    if (field === 'exec') d.exec[k] = t.value;
    else if (field === 'owner') {
      const old = policy(k);
      d.review[k] = {
        ...old,
        owner: t.value === 'skip' ? old.owner || 'self' : (t.value as ReviewPolicy['owner']),
        method:
          t.value === 'skip'
            ? 'skip'
            : t.value === 'agent'
              ? 'ai_only'
              : old.method === 'skip'
                ? 'human'
                : old.method,
      };
    } else if (field === 'method')
      d.review[k] = { ...policy(k), owner: ownerFor(k) as ReviewPolicy['owner'], method: t.value };
    draw();
  };
  body.onclick = e => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    if (b.dataset.modeKey) {
      d.modes[b.dataset.modeKey] = b.dataset.mode!;
      draw();
    } else if (b.dataset.expand) {
      d.expanded = d.expanded === b.dataset.expand ? null : b.dataset.expand;
      draw();
    }
  };
  $('cancelEmployee').onclick = () => returnToWorker(back);
  $('saveEmployee').onclick = () => {
    // The same person as w, looked up again in case they left meanwhile.
    const current = worker(id) as HumanWorker | undefined;
    if (!current || end()) {
      err('Employee no longer available for configuration.');
      return;
    }
    const a = Object.fromEntries(
      keys
        .filter(k => d.enabled[k])
        .map(k => [k + (d.modes[k] === 'both' ? '' : '_' + d.modes[k]), 1]),
    );
    if (!lab.validAlloc(w.role, a)) {
      err('Select at least one valid responsibility.');
      return;
    }
    const cmds: Command[] = [];
    if (JSON.stringify(lab.normalizeAlloc(a)) !== JSON.stringify(current.allocations))
      cmds.push({ op: 'set_allocations', worker: id, allocations: a });
    if (lab.canAuthorize(current) && d.approval !== current.releaseApprover)
      cmds.push({ op: 'set_release_approver', worker: id, enabled: d.approval });
    for (const k of BASE.project.stages.filter(k => d.enabled[k] && d.modes[k] !== 'review')) {
      const followed = current.exec[k] === undefined && current.review[k] === undefined;
      if (d.follow[k]) {
        if (!followed) cmds.push({ op: 'clear_worker_policy', worker: id, stage: k });
        continue;
      }
      const ex = execFor(k),
        r = policy(k),
        o = ownerFor(k);
      if (phase() >= 2 && ex !== current.exec[k])
        cmds.push({ op: 'set_execution_method', worker: id, stage: k, method: ex });
      const old = current.review[k];
      const owner = o === 'skip' ? r.owner : o;
      if (!old || owner !== old.owner || r.method !== old.method)
        cmds.push({
          op: 'set_review_policy',
          worker: id,
          stage: k,
          owner,
          method: r.method,
          risk_scope: r.risk_scope,
        });
    }
    if (!actAll(cmds)) return;
    returnToWorker(back);
  };
  draw();
  if (focus) body.querySelector('.editor-focus')?.scrollIntoView({ block: 'center' });
}

export function addAgent() {
  if (phase() < 3 || end() || agents().length >= BASE.agents.active_limit) return;
  show(
    `<h2>Activate autonomous agent</h2><label>Specialization<select id="agentStage">${opts([...BASE.project.stages, 'pm'])}</select></label><label>Function<select id="agentFn">${opts(['execution', 'verification'])}</select></label><p class="small">${money(BASE.economy.agent_active_tick_cents / 100)} per active hour plus ${money(BASE.economy.agent_compute_cents_per_hour / 100)} per compute hour. Review and supervision may require humans.</p><div id="agentCoverage"></div><button id="activate" class="primary full">Activate</button>`,
  );
  $('agentStage').onchange = $('agentFn').onchange = activationCoverage;
  activationCoverage();
  $('activate').onclick = () => {
    let stage = $<HTMLSelectElement>('agentStage').value,
      fn = $<HTMLSelectElement>('agentFn').value as 'execution' | 'verification';
    if (stage === 'pm' && fn === 'verification') {
      err('Coordination agents use continuous execution.');
      return;
    }
    if (
      act({
        op: 'activate_agent',
        id: 'A' + ++serial,
        stage,
        function: fn,
        review_owner: 'self',
        review_method: 'ai_only',
      })
    )
      dialog.close();
  };
}
export function exportRun() {
  if (!end()) return;
  let data = {
    alias,
    seed: lab.seed,
    metrics: lab.metrics(),
    history: lab.history,
    events: lab.events,
    features: lab.features,
    workers: lab.workers,
    defects: lab.defects,
    process: lab.process,
    processStats: lab.processStats,
    telemetry: lab.telemetry,
    initialTeam,
    initialProcess,
    // The numbers the guided debrief shows (debrief_model.ts).
    debrief: debriefModel(lab),
  };
  let url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    ),
    a = document.createElement('a');
  a.href = url;
  a.download = 'sdlc-final-report.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function bindControls() {
  $('join').onclick = init;
  bindDismiss();
  $('settings').onclick = () => $('tools').classList.toggle('hidden');
  $('new').onclick = () => restartDialog(false);
  $('restart').onclick = () => restartDialog(true);
  $('play').onclick = () => {
    if (timer) {
      stop();
      render();
    } else start();
  };
  $('step').onclick = () => {
    stop();
    advance(1);
  };
  $('advance').onclick = () => {
    stop();
    advance((lab.tick < 120 ? 120 : lab.tick < 240 ? 240 : 480) - lab.tick);
  };
  $('speed').onchange = () => {
    if (timer) start();
  };
  $('layoutToggle').onclick = () => {
    gridMode = !gridMode;
    $('office').classList.toggle('hidden', gridMode);
    $('deskGrid').classList.toggle('hidden', !gridMode);
    $('layoutToggle').textContent = gridMode ? 'Isometric office' : 'Desk grid';
    $('quickLayout').textContent = $('layoutToggle').textContent;
    $('quickLayout').setAttribute('aria-pressed', String(gridMode));
    $('quickLayout').title = gridMode ? 'Switch to isometric office' : 'Switch to desk grid';
    $('quickLayout').setAttribute('aria-label', $('quickLayout').title);
  };
  $('preset').onclick = () => {
    if (humans().length || launched) return;
    for (let w of SCENARIOS.scenarios.find(s => s.id === 'traditional_balanced')!.initial_workers) {
      let id = 'H' + ++serial;
      let allocations: Allocations = {};
      for (let [k, v] of Object.entries(w.allocations)) {
        let base = k.replace('_review', '');
        let key = w.allocations[base] ? base : k;
        allocations[key] = (allocations[key] || 0) + v;
      }
      if (lab.command({ op: 'hire', ...w, id, allocations })) slots[slots.indexOf(null)] = id;
    }
    render();
  };
  $('addAgent').onclick = addAgent;
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach(
    b =>
      (b.onclick = () => {
        const why = tabLock(b.dataset.tab!);
        if (why) note(why);
        else switchTab(b.dataset.tab!);
      }),
  );
}
export function restartDialog(keep: boolean): void {
  stop();
  show(
    `<h2>${keep ? 'Restart project?' : 'New session?'}</h2><p>${keep ? 'Restore the team at launch and reset all progress.' : 'Discard this run and return to onboarding.'}</p><button id="confirmRestart" class="primary full">Confirm</button>`,
  );
  $('confirmRestart').onclick = () => {
    let team = copy(
      launched
        ? initialTeam
        : humans().map(w => ({
            id: w.id,
            role: w.role,
            allocations: copy(w.allocations),
            exec: copy(w.exec),
            review: copy(w.review),
            releaseApprover: w.releaseApprover,
          })),
    );
    let plans = copy(launched ? initialProcess : Object.keys(lab.process));
    dialog.close();
    if (keep) {
      init();
      for (let w of team) {
        if (lab.command({ op: 'hire', ...w })) {
          slots[slots.indexOf(null)] = w.id;
          (worker(w.id) as HumanWorker).exec = copy(w.exec || {});
          worker(w.id)!.review = copy(w.review || {});
        }
        serial = Math.max(serial, Number(w.id.slice(1)) || 0);
      }
      for (const id of plans) lab.command({ op: 'queue_process', id });
      render();
    } else {
      lab = null!;
      $('game').classList.add('hidden');
      $('nav').classList.add('hidden');
      $('intro').classList.remove('hidden');
      randomUnitName();
    }
  };
}

// Project tab: live pipeline; team activity cards and recent milestones.
function renderPipeline(prev: () => void) {
  prev();
  if (!lab) return;
  let active = lab.features.filter(f => lab.tick >= (f.release_tick || 0)),
    future = lab.features.filter(f => lab.tick < (f.release_tick || 0));
  $('backlog').innerHTML =
    `<h2>Live delivery pipeline</h2><div class="pipeline"><div class="pipehead"><span>Feature</span>${['BA', 'Arch', 'Dev', 'QA', 'Release'].map(x => `<span>${x}</span>`).join('')}</div>${active
      .map(
        f =>
          `<button class="piperow" data-action="featureDetails" data-id="${esc(f.id)}"><span>${esc(f.name)}<small class="risk ${esc(f.risk)}">${esc(f.risk)} risk${BASE.governance.mandatory_human_approval_risk.includes(f.risk) ? ' · approval' : ''}</small></span>${BASE.project.stages
            .map((k, i) => {
              return pipelineCell(f, i);
            })
            .join('')}</button>`,
      )
      .join(
        '',
      )}</div><p class="small">✓ Completed · Blue: execution · Purple: review · Orange: rework · ◷ Waiting · 🔒 Dependency blocked · ◆ Governance · ! Missing worker · ? Context · $ Budget · – Pending</p><h3>Waiting work</h3>${
      active
        .filter(f => !f.released && launched && !f.worker)
        .map(f => `<div class="item"><b>${esc(f.name)}</b><small>${esc(explain(f))}</small></div>`)
        .join('') || '<p class="small">No queued work.</p>'
    }<details><summary>Upcoming scope (${future.length})</summary>${future.map(f => `<div class="item">${esc(f.name)}<small>Week ${weekOf(f.release_tick)}</small></div>`).join('')}</details>`;
  $('activityCards').innerHTML = humans()
    .map(
      w =>
        `<button class="activitycard" data-action="inspect" data-id="${esc(w.id)}"><b>${esc(name(w))}</b><small>${esc(workerActivity(w))}</small></button>`,
    )
    .join('');
  $('recent').innerHTML =
    lab.events
      .filter(e => !['decision', 'rejected'].includes(e.type))
      .slice(-4)
      .reverse()
      .map(
        e =>
          `<div class="item"><small>Week ${weekOf(e.tick)} · ${dayOf(e.tick)}</small>${esc(e.message)}</div>`,
      )
      .join('') || '<p class="small">No milestones or exceptions yet.</p>';
}
function waitingKind(f: Feature) {
  if (lab.missingDependencies(f).length) return 'blocked';
  if (f.request) return 'context';
  if (f.ready > lab.tick) return 'waiting';
  let eligible = lab.workers.filter(w => lab.eligible(w, f));
  if (!eligible.length) {
    if (lab.workers.some(w => w.blocked && lab.eligible({ ...w, blocked: false }, f)))
      return 'budget';
    return f.fn === 'approval' ? 'governance' : 'missing';
  }
  return 'waiting';
}
export function explain(f: Feature): string {
  let missing = lab.missingDependencies(f);
  if (missing.length)
    return (
      'Dependency blocked: waiting for ' +
      missing
        .map(x => x!.name + ' · ' + label(BASE.project.stages[f.stage]) + ' completion')
        .join(', ')
    );
  if (f.request) return supervisionExplain(f);
  if (f.ready > lab.tick) return 'Handoff scheduled';
  let eligible = lab.workers.filter(w => lab.eligible(w, f));
  if (!eligible.length) {
    if (lab.workers.some(w => w.blocked && lab.eligible({ ...w, blocked: false }, f)))
      return 'Budget blocked: eligible workers cannot be funded.';
    if (f.fn === 'approval')
      return 'Governance blocked: independent human release approval required. Authorize a Technical Lead, Developer or QA Engineer other than the deployment producer in their responsibilities panel.';
    return f.fn === 'verification'
      ? 'Missing reviewer: assign a qualified ' +
          label(BASE.project.stages[f.stage]) +
          ' reviewer under the selected review policy.'
      : 'Missing competency or assignment: allocate ' +
          label(BASE.project.stages[f.stage]) +
          ' to a qualified worker.';
  }
  let busy = eligible.filter(w => lab.features.some(x => x.worker === w.id && x.id !== f.id));
  if (eligible.length === 1 && busy.length === 1) {
    let task = lab.features.find(x => x.worker === busy[0].id);
    return 'Waiting for ' + name(busy[0]) + ' · working on ' + task!.name;
  }
  return f.fn === 'verification'
    ? 'Waiting for ' +
        (f.policy?.owner === 'self' ? 'original worker to review' : 'eligible reviewer')
    : f.fn === 'approval'
      ? 'Waiting for independent release approval'
      : 'Waiting for available ' + label(BASE.project.stages[f.stage]) + ' capacity';
}
function workerActivity(w: Worker) {
  if (!launched) return 'Ready for launch';
  if (w.status === 'Idle') return 'Waiting · no eligible work available';
  return w.status;
}
export const featureDetails = extensible(baseFeatureDetails);
function baseFeatureDetails(id: string) {
  let f = lab.features.find(x => x.id === id)!;
  show(
    `<h2>${esc(f.name)}</h2><p>${esc(f.released ? 'Released' : label(BASE.project.stages[f.stage]) + ' · ' + f.fn)}</p><p>${esc(f.released ? 'All required stages completed' : lab.missingDependencies(f).length ? explain(f) : f.worker && worker(f.worker) ? name(worker(f.worker)!) : explain(f))}</p>${f.remaining !== null ? bar(100 * clamp(1 - f.remaining / Math.max(f.initialWork!, 1e-9))) : ''}<p class="small">${esc(f.risk)} risk · ${f.value} business value${BASE.governance.mandatory_human_approval_risk.includes(f.risk) ? ' · Independent human release approval required' : ''}</p>`,
  );
}

function pipelineCell(f: Feature, i: number) {
  let state = 'pending',
    pct = 0,
    txt = '–',
    detail = 'Pending';
  if (f.released || i < f.stage) {
    state = 'done';
    pct = 100;
    txt = '✓';
    detail = 'Completed';
  } else if (i === f.stage && launched) {
    let stage = BASE.project.stages[i],
      ex = f.stageExecutionWork || f.execution_work[stage] * (f.repair ? f.repair.fraction : 1),
      rv =
        (f.fn !== 'execution' || f.remaining !== null) && f.policy?.method === 'skip'
          ? 0
          : f.stageReviewWork ||
            Math.max(
              BASE.project.minimum_review_work,
              f.execution_work[stage] * BASE.project.review_fraction,
            ),
      approval =
        i === 4 && BASE.governance.mandatory_human_approval_risk.includes(f.risk)
          ? BASE.governance.approval_work
          : 0;
    let total = ex + rv + approval,
      completed =
        f.fn === 'execution'
          ? f.remaining === null
            ? 0
            : Math.max(0, ex - f.remaining)
          : f.fn === 'verification'
            ? ex + (f.remaining === null ? 0 : Math.max(0, rv - f.remaining))
            : ex + rv + (f.remaining === null ? 0 : Math.max(0, approval - f.remaining));
    pct = Math.min(99, Math.max(0, Math.floor((100 * completed) / Math.max(total, 1e-9))));
    let active = f.worker && f.lastWorkedTick === lab.tick - 1 && lab.ready(f) && !f.request;
    state = active
      ? f.repair
        ? 'rework'
        : f.fn === 'execution'
          ? 'working'
          : 'verifying'
      : f.remaining !== null && pct > 0
        ? 'interrupted'
        : 'waiting';
    if (!active) {
      let kind = waitingKind(f);
      if (kind !== 'waiting') state = kind;
    }
    txt =
      state === 'budget'
        ? '$ ' + pct + '%'
        : state === 'governance'
          ? '◆ ' + pct + '%'
          : state === 'missing'
            ? '!' + (pct ? ' ' + pct + '%' : '')
            : state === 'context'
              ? '?' + (pct ? ' ' + pct + '%' : '')
              : state === 'blocked'
                ? '🔒' + (pct ? ' ' + pct + '%' : '')
                : state === 'pending'
                  ? '–'
                  : state === 'waiting'
                    ? pct > 0
                      ? '◷ ' + pct + '%'
                      : '◷'
                    : state === 'interrupted'
                      ? 'Ⅱ ' + pct + '%'
                      : (f.repair ? '↻ ' : '') + pct + '%';
    detail = [
      'blocked',
      'governance',
      'missing',
      'context',
      'budget',
      'waiting',
      'interrupted',
    ].includes(state)
      ? explain(f)
      : (state === 'working'
          ? 'Executing'
          : state === 'verifying'
            ? 'Verifying'
            : state === 'rework'
              ? 'Reworking'
              : state === 'interrupted'
                ? 'Waiting to resume'
                : state === 'pending'
                  ? 'Pending'
                  : f.fn === 'verification'
                    ? 'Awaiting verification'
                    : f.fn === 'approval'
                      ? 'Awaiting approval'
                      : 'Waiting') +
        ' · ' +
        pct +
        '%';
  }
  return `<span class="cell ${state}" title="${esc(detail)}" aria-label="${esc(detail)}"><span class="cellfill" style="width:${pct}%"></span><span class="celltext">${txt}</span></span>`;
}

function renderProcessLayer(prev: () => void) {
  prev();
  if (!lab) return;
  renderProcess();
}
function renderProcess() {
  let stats = lab.processStats;
  let active = Object.keys(BASE.process).filter(id => lab.processOn(id)).length;
  $('processSummary').innerHTML =
    `<div class="metrics"><div class="metric"><small>Operational</small><b>${active}/5</b></div><div class="metric"><small>Setup hours</small><b>${stats.setup.toFixed(1)}</b></div><div class="metric"><small>Process cost</small><b>${money(stats.spend / 100)}</b></div></div>`;
  $('processCards').innerHTML = Object.entries(BASE.process)
    .map(([id, d]) => {
      let j = lab.process[id],
        state = j?.state || 'Manual',
        isActive = lab.processOn(id),
        progress = j ? 100 * (1 - j.remaining / d.setup) : 0,
        eligible = lab.workers.filter(w => lab.processEligible({ ...w, blocked: false }, d));
      let who = j?.owner ? worker(j.owner) : null;
      return `<div class="panel process-card"><div class="row"><div><small>${esc(label(d.stage))}</small><h3>${esc(d.name)}</h3></div><span class="process-status ${isActive ? 'active' : j ? 'attention' : ''}">${esc(state)}</span></div><p>${esc(d.description)}</p><small>${Math.round(d.reduction * 100)}% less ${d.stage === 'pm' ? 'coordination demand' : 'modeled execution effort'} when operational${d.requires ? ' · Requires ' + esc(BASE.process[d.requires].name) : ''}</small>${j ? `<div style="margin-top:10px">${bar(progress)}<small>Setup ${Math.floor(progress)}%${who ? ' · ' + esc(name(who)) : ''}${j.active ? ' · Maintenance outstanding ' + j.maintenance.toFixed(1) + ' work units' : ''}</small></div>` : ''}<div class="process-costs"><div><small>Setup effort / cost</small><b>${d.setup} units · ${money(d.cost / 100)}</b></div><div><small>Weekly maintenance / cost</small><b>${d.maintenance} units · ${money(d.weekly / 100)}</b></div></div><small>${eligible.length ? 'Eligible: ' + eligible.map(w => esc(name(w))).join(', ') : 'Requires assigned ' + esc(label(d.stage === 'dev' ? 'deploy' : d.stage)) + ' execution capacity.'}</small>${!j ? `<button class="full" data-action="processDecision" data-id="${esc(id)}" ${end() ? 'disabled' : ''}>Plan improvement</button>` : !j.active ? `<button class="full" data-action="cancelProcess" data-id="${esc(id)}" ${end() ? 'disabled' : ''}>Cancel setup</button>` : ''}</div>`;
    })
    .join('');
}
function processDecision(id: string) {
  let d = BASE.process[id];
  show(
    `<h2>${esc(d.name)}</h2><p>${esc(d.description)}</p><p>Setup requires ${d.setup} reference work units and ${money(d.cost / 100)}. Eligible employees finish their current task first, then prioritize setup. Costs are charged when work begins. Maintenance and operating costs continue after activation.</p><p class="small">No existing work is retroactively accelerated. Cancelling setup does not refund expenditure.</p><button id="confirmProcess" class="primary full">Queue improvement</button>`,
  );
  $('confirmProcess').onclick = () => {
    if (act({ op: 'queue_process', id })) dialog.close();
  };
}

function bindQuickLayout() {
  $('quickLayout').onclick = () => {
    $('layoutToggle').click();
    $('quickLayout').textContent = gridMode ? 'Isometric office' : 'Desk grid';
  };
}
// Details dialog: copies a panel's current markup (events, history, knowledge base, ...).
export function showDetails(id: string, title: string): void {
  show(`<h2>${esc(title)}</h2>${$(id).innerHTML}`);
}
function actionButton(text: string, action: () => void) {
  let b = document.createElement('button');
  b.textContent = text;
  b.onclick = action;
  return b;
}
// Office toolbar; the integrated office (hybrid.ts) restyles the Activity button.
function buildTeamActions() {
  let e = document.createElement('div');
  e.id = 'teamActions';
  e.append(
    actionButton('Activity', () =>
      show(
        '<h2>Team activity</h2>' +
          $('insight').innerHTML +
          $('activityCards').innerHTML +
          '<h3>Recent activity</h3>' +
          $('recent').innerHTML,
      ),
    ),
  );
  $('officeView').prepend(e);
}
// Extended by the integrated office (hybrid.ts).
export const syncTeamView = extensible(function () {});
// Process tab selector rows (renderDesktop wires them up) and the cumulative release chart.
function renderProcessRows(prev: () => void) {
  prev();
  if (!lab) return;
  syncTeamView();
  let rows = document.createElement('div');
  rows.id = 'processRows';
  const row = (select: string, html: string) => {
    let b = actionButton('', () => {});
    b.className = 'process-row';
    b.dataset.select = select;
    b.innerHTML = html;
    rows.append(b);
  };
  const own = BASE.project.stages.reduce((n, k) => n + overrides(k).length, 0);
  row(
    'policy',
    `<b>Organization policy</b><small>${own ? own + ' own setting' + (own > 1 ? 's' : '') : 'Applies to everyone'} ›</small>`,
  );
  for (let [id, d] of Object.entries(BASE.process)) {
    let j = lab.process[id];
    row(
      id,
      `<b>${esc(d.name)}</b><small>${esc(j?.state || 'Manual')}${j && !j.active ? ' · ' + Math.floor(100 * (1 - j.remaining / d.setup)) + '%' : ''} ›</small>`,
    );
  }
  row(
    'knowledge',
    `<b>Shared knowledge</b><small>${lab.knowledge.enabled ? 'Operational' : 'Available'} ›</small>`,
  );
  row('summary', 'Process investment summary');
  $('processCards').append(rows);
  let chart = document.createElement('div');
  chart.className = 'report-chart';
  let pts = lab.history
    .map(x => `${8 + (264 * x.tick) / 480},${58 - (50 * x.released) / 10}`)
    .join(' ');
  chart.innerHTML = `<small>Cumulative releases</small><svg viewBox="0 0 280 65" aria-label="Cumulative released features"><path d="M8 8 V58 H272" fill="none" stroke="#64748b"/><polyline points="8,58 ${pts}" fill="none" stroke="#76d7b5" stroke-width="2"/></svg>`;
  $('report').append(chart);
}
// Desktop contextual panels reuse the existing detail builders and commands.
export let selectedWorker: string | null = null;
let selectedFeature: string | null = null,
  selectedProcess = 'ci',
  selectedLog = 'events';
function desktopPanel(id: string, parent: Element) {
  const el = document.createElement('div');
  el.id = id;
  el.className = 'desktop-only desktop-side';
  parent.append(el);
  return el;
}
/** _markup: the inspector markup last written, to skip identical rewrites. */
let workerSide: HTMLDivElement & { _markup?: string },
  featureSide: HTMLDivElement,
  processSide: HTMLDivElement,
  insightSide: HTMLDivElement;
function buildDesktopPanels() {
  workerSide = desktopPanel(
    'desktopWorker',
    document.querySelector('#officeView .layout>div:nth-child(2)')!,
  );
  workerSide.parentNode!.prepend(workerSide);
  featureSide = desktopPanel('desktopFeature', $('projectView'));
  processSide = desktopPanel('desktopProcess', $('processView'));
  insightSide = desktopPanel('desktopInsights', $('insightsView'));
}
// Runs a dialog builder and returns the markup it would show.
function captureDetails(fn: (id: string) => void, id: string) {
  const outer = captured;
  captured = { html: '' };
  try {
    fn(id);
    return captured.html;
  } finally {
    captured = outer;
  }
}
function inspectDesktop(prev: (id: string) => void, id: string) {
  if (dialog.open) return prev(id);
  selectedWorker = id;
  renderDesktop();
}
function featureDetailsDesktop(prev: (id: string) => void, id: string) {
  if (dialog.open) return prev(id);
  selectedFeature = id;
  renderDesktop();
}
function renderDesktop() {
  if (!lab) return;
  const w = (selectedWorker && worker(selectedWorker)) as Worker | null | undefined;
  const right = workerSide.parentNode as Element;
  const scroll = right.scrollTop;
  const changed = workerSide.dataset.worker !== (w?.id || '');
  const menuOpen = workerSide.querySelector<HTMLDetailsElement>('.staff-menu')?.open;
  const markup = w
    ? captureDetails(baseInspect, w.id)
    : '<h2>Team management</h2><p>Select a workstation or team member to inspect and configure responsibilities.</p>';
  if (workerSide._markup !== markup) {
    workerSide.innerHTML = markup;
    workerSide._markup = markup;
    if (menuOpen && !changed && workerSide.querySelector('.staff-menu'))
      workerSide.querySelector<HTMLDetailsElement>('.staff-menu')!.open = true;
    right.scrollTop = changed ? 0 : scroll;
  }
  workerSide.dataset.worker = w?.id || '';
  let f = lab.features.find(x => x.id === selectedFeature);
  if (!f) f = lab.features.find(x => !x.released && x.release_tick <= lab.tick) || lab.features[0];
  featureSide.innerHTML =
    (f ? captureDetails(baseFeatureDetails, f.id) : '') +
    '<h3>Waiting work</h3>' +
    (lab.features
      .filter(x => !x.released && x.release_tick <= lab.tick && !x.worker)
      .map(
        x =>
          `<button class="full" data-action="featureDetails" data-id="${esc(x.id)}"><b>${esc(x.name)}</b><br><small>${esc(explain(x))}</small></button>`,
      )
      .join('') || '<p>No waiting work.</p>') +
    '<h3>Upcoming scope</h3>' +
    (lab.features
      .filter(x => x.release_tick > lab.tick)
      .map(x => `<div class="item">${esc(x.name)} · Week ${weekOf(x.release_tick)}</div>`)
      .join('') || '<p>All features available.</p>');
  let ids = Object.keys(BASE.process);
  if (
    !ids.includes(selectedProcess) &&
    !['policy', 'knowledge', 'summary'].includes(selectedProcess)
  )
    selectedProcess = ids[0];
  const rows = $<HTMLElement | null>('processRows');
  if (rows)
    [...(rows.children as HTMLCollectionOf<HTMLButtonElement>)].forEach(b => {
      let id = b.dataset.select!;
      b.onclick = () => {
        selectedProcess = id;
        renderDesktop();
      };
      b.setAttribute('aria-pressed', String(id === selectedProcess));
      b.style.borderColor = id === selectedProcess ? '#81baff' : '';
    });
  processSide.innerHTML =
    selectedProcess === 'policy'
      ? orgPolicyPanel()
      : selectedProcess === 'knowledge'
        ? $('knowledgePanel').innerHTML
        : selectedProcess === 'summary'
          ? '<h2>Process investment</h2>' + $('processSummary').innerHTML
          : $('processCards').querySelectorAll('.process-card')[ids.indexOf(selectedProcess)]
              ?.outerHTML || '';
  insightSide.innerHTML =
    '<div class="row"><h2>Delivery details</h2><div><button data-action="desktopLog" data-log="history">History</button> <button data-action="desktopLog" data-log="events">Events</button></div></div><div id="desktopLog">' +
    $(selectedLog).innerHTML +
    '</div>';
}
function renderDesktopLayer(prev: () => void) {
  prev();
  renderDesktop();
}

// Replaces the inline onclick code of generated markup (see actions.js).
registerActions({
  editDesk: d => editDesk(Number(d.desk)),
  hireRole: d => hireRole(Number(d.desk), d.role),
  inspect: d => inspect(d.id),
  releaseMember: d => releaseMember(d.id),
  returnToWorker: d => returnToWorker(d.id),
  capacityDetails: d => capacityDetails(d.id),
  configureWorker: d => configureWorker(d.id),
  featureDetails: d => featureDetails(d.id),
  processDecision: d => processDecision(d.id),
  enableKnowledge: () => act({ op: 'enable_knowledge' }),
  cancelProcess: d => act({ op: 'cancel_process', id: d.id }),
  exportRun: () => exportRun(),
  endFocus: () => {
    endFocus();
    render();
  },
  desktopLog: d => {
    selectedLog = d.log;
    renderDesktop();
  },
});

// Startup, in the order the pre-module script ran it.
export function setupApp() {
  $('randomName').onclick = randomUnitName;
  randomUnitName();
  bindControls();
  render.extend(renderPipeline);
  render.extend(renderProcessLayer);
  bindQuickLayout();
  buildTeamActions();
  render.extend(renderProcessRows);
  buildDesktopPanels();
  inspect.extend(inspectDesktop);
  featureDetails.extend(featureDetailsDesktop);
  render.extend(renderDesktopLayer);
}
