// Agent supervision presentation (v0.10.9, takeover v0.10.10). Reads supervisionCoverage/supervisionRequests;
// never changes simulation state except through validated commands (act).
import { BASE } from './config/typed.ts';
import { registerActions } from './actions.ts';
import {
  $,
  act,
  bar,
  competencyBadge,
  configureWorker,
  dialog,
  end,
  err,
  esc,
  inspect,
  label,
  lab,
  money,
  name,
  onDismiss,
  returnToWorker,
  reviewNote,
  roles,
  selectedWorker,
  show,
  slots,
  worker,
} from './app.ts';
import { supervisionCoverage, supervisionRequests } from './supervision_model.ts';
import type { SupervisionRequest, SupervisorInfo } from './supervision_model.ts';
import type { Feature, ReviewPolicy } from './types.ts';

const requestKindNames = { clarification: 'Clarification request', exception: 'Exception' };
const stageAgents: Record<string, string> = {
  ba: 'BA',
  arch: 'AR',
  dev: 'DEV',
  qa: 'QA',
  deploy: 'RL',
  pm: 'PM',
};

// "Business Analyst · desk 2" (desk numbers disambiguate repeated roles).
function who(id: string | null) {
  const w = worker(id);
  if (!w) return 'Former team member';
  const desk = slots.indexOf(id);
  return name(w) + (w.type === 'human' && desk >= 0 ? ' · desk ' + (desk + 1) : '');
}
function roleList(list: { role: string }[]) {
  const names = list.map(r => roles[r.role]);
  return names.length > 1 ? names.slice(0, -1).join(', ') + ' or ' + names.at(-1) : names[0];
}
function requestFor(f: Feature) {
  return supervisionRequests(lab).find(r => r.id === f.id) || null;
}

// Who may take the task over instead of waiting (a person start withdraws the request).
function takeoverText(r: SupervisionRequest) {
  return r.executors.length
    ? ` ${r.executors.map(who).join(' or ')} can take the task over when free.`
    : '';
}
// One-sentence explanation of why a request is (not) being cleared. Plain text.
export function supervisionExplain(f: Feature): string {
  const r = requestFor(f);
  if (!r) return 'Awaiting agent supervision.';
  return supervisionReason(r) + (r.state === 'resolving' ? '' : takeoverText(r));
}
function supervisionReason(r: SupervisionRequest) {
  const cov = r.coverage,
    stage = label(r.stage),
    kind = requestKindNames[r.kind];
  switch (r.state) {
    case 'resolving': {
      const s = cov.supervisors.find(s => s.id === r.resolver)!;
      return `${kind} being resolved by ${who(r.resolver)} · about ${Math.max(1, Math.ceil(r.remaining / s.rate))} h left.`;
    }
    case 'queued':
      return `${kind} queued: qualified supervisors are resolving other agent requests.`;
    case 'budget':
      return `${kind} waiting: qualified supervisors cannot be funded.`;
    case 'next': {
      // Supervision interrupts own work, so name the task a busy supervisor will pause.
      const s = cov.supervisors.find(s => !s.blocked && !s.supervising)!,
        task = s.busyWith && lab.features.find(f => f.id === s.busyWith)?.name;
      return `${kind} waiting: ${who(s.id)} starts on it next hour${task ? `, pausing ${task}` : ''}.`;
    }
  }
  let text = `${kind} waiting: no qualified supervisor. ${stage} requests are cleared by a ${roleList(cov.qualifiedRoles)} with Agent supervision.`;
  if (cov.unqualified.length)
    text += ` Assigned supervisors are not qualified for ${stage}: ${cov.unqualified.map(s => who(s.id)).join(', ')}.`;
  text += cov.candidates.length
    ? ` Assign Agent supervision to ${cov.candidates.map(s => who(s.id)).join(' or ')}.`
    : ` Hire a ${roleList(cov.qualifiedRoles)}.`;
  return text;
}

const requestStateNames = {
  resolving: 'Being resolved',
  queued: 'Queued',
  budget: 'Budget blocked',
  next: 'Starting next hour',
  none: 'No qualified supervisor',
};

// Supervision coverage for one stage, with links into the (validated) employee editor.
export function coverageHtml(stage: string, { links = true }: { links?: boolean } = {}): string {
  if (!BASE.project.stages.includes(stage))
    return '<p class="small">Coordination agents do not raise supervision requests.</p>';
  const cov = supervisionCoverage(lab, stage),
    open = supervisionRequests(lab).filter(r => r.stage === stage);
  const person = (s: SupervisorInfo, note: string, action: string) =>
    `<div class="item row supervisor" data-supervisor="${esc(s.id)}"><span>${esc(who(s.id))}<small>${competencyBadge(s.role, stage)}${note ? ' · ' + esc(note) : ''}</small></span>${
      action && links && !end()
        ? `<button class="small-action" data-action="openSupervisorConfig" data-id="${esc(s.id)}" data-mode="${action === 'Open' ? 'inspect' : 'configure'}">${action}</button>`
        : ''
    }</div>`;
  const activity = (s: SupervisorInfo) =>
    s.blocked
      ? 'Budget blocked'
      : s.supervising
        ? 'Resolving ' + lab.features.find(f => f.id === s.supervising)!.name
        : s.busyWith
          ? 'Working on ' + lab.features.find(f => f.id === s.busyWith)!.name + ' · requests first'
          : 'Available';
  const status = cov.supervisors.length
    ? cov.supervisors.some(s => !s.blocked)
      ? [
          'ok',
          `${cov.supervisors.length} qualified supervisor${cov.supervisors.length > 1 ? 's' : ''}`,
        ]
      : ['warn', 'Qualified supervisors cannot be funded']
    : ['warn', 'No qualified supervisor'];
  // Grouped so the assigned supervisors never blend in with people who could be assigned.
  const group = (title: string, rows: string[]) =>
    rows.length ? `<h4 class="coverage-group">${title}</h4>${rows.join('')}` : '';
  return `<div class="coverage" data-coverage="${status[0]}"><div class="row"><b>${esc(label(stage))} supervision</b><span class="coverage-state">${status[0] === 'ok' ? '✓' : '⚠︎'} ${esc(status[1])}</span></div><p class="small">Clarification requests and exceptions need a human with Agent supervision and at least ${esc(competencyLevelName(cov.min))} ${esc(label(stage))} competency: ${esc(roleList(cov.qualifiedRoles))}.${open.length ? ` ${open.length} open request${open.length > 1 ? 's' : ''} in ${esc(label(stage))}.` : ''}</p>${group(
    'Assigned supervisors',
    cov.supervisors.map(s => person(s, activity(s), 'Open')),
  )}${group(
    'Assigned, not qualified',
    cov.unqualified.map(s => person(s, 'Not qualified for ' + label(stage), 'Configure')),
  )}${group(
    'Could supervise',
    cov.candidates.map(s => person(s, 'Supervision not assigned', 'Assign')),
  )}${
    !cov.supervisors.length && !cov.candidates.length
      ? `<p class="small">No current team member qualifies. Hire a ${esc(roleList(cov.qualifiedRoles))}.</p>`
      : ''
  }</div>`;
}
// One line at the top of an agent's panel: who supervises it (playtest item 10).
export function supervisedByHtml(stage: string): string {
  if (!BASE.project.stages.includes(stage)) return '';
  const s = supervisionCoverage(lab, stage).supervisors;
  return `<div class="panel supervised-by" data-coverage="${s.length ? 'ok' : 'warn'}"><small>Supervised by</small><b>${
    s.length ? s.map(x => esc(who(x.id))).join(', ') : '⚠︎ Nobody: assign a qualified supervisor below'
  }</b></div>`;
}
function competencyLevelName(v: number) {
  return v >= 1
    ? 'Expert'
    : v >= 0.85
      ? 'Proficient'
      : v >= 0.7
        ? 'Competent'
        : v >= 0.5
          ? 'Basic'
          : 'Limited';
}
// Supervisors already assigned open their inspector; others open the responsibilities editor
// with Agent supervision highlighted. Saving still goes through set_allocations validation.
function openSupervisorConfig(id: string, mode = 'configure', back?: string) {
  if (!worker(id)) return;
  if (mode === 'inspect') inspect(id);
  else configureWorker(id, { focus: 'supervision', back });
}
registerActions({
  // From an agent's inspector or editor, the employee editor returns to that agent.
  openSupervisorConfig: (d, el) => {
    const agent = el.closest('#desktopWorker, #agentBody') ? worker(selectedWorker) : undefined;
    openSupervisorConfig(d.id, d.mode, agent?.type === 'agent' ? agent.id : undefined);
  },
});

// Outstanding requests raised by one agent.
export function agentRequestsHtml(id: string): string {
  const rs = supervisionRequests(lab).filter(r => r.agent === id);
  if (!rs.length) return '<p class="small">No open supervision requests.</p>';
  return rs
    .map(
      r =>
        `<div class="item agent-request" data-request="${esc(r.id)}" data-state="${r.state}"><div class="row"><b>${esc(r.name)}</b><span class="request-state">${esc(requestStateNames[r.state])}</span></div><small>${esc(requestKindNames[r.kind])} · ${esc(label(r.stage))} ${r.fn === 'execution' ? 'execution' : 'review'} · ${r.remaining.toFixed(1)} of ${r.work.toFixed(1)} h remaining</small>${r.remaining < r.work ? bar(100 * (1 - r.remaining / Math.max(r.work, 1e-9))) : ''}${
          // "No qualified supervisor" is explained once, by the coverage panel below.
          r.state !== 'none'
            ? `<p class="small">${esc(supervisionExplain(lab.features.find(f => f.id === r.id)!))}</p>`
            : takeoverText(r)
              ? `<p class="small">${esc(takeoverText(r).trim())}</p>`
              : ''
        }</div>`,
    )
    .join('');
}
export function openRequestCount(id: string): number {
  return lab.features.filter(f => f.request! > 0 && !f.released && f.requestBy === id).length;
}

// Agent editor: same modal shell as the employee editor, agent-specific options only.
export function configureAgent(id: string, tab = 'style'): void {
  const w = worker(id);
  if (!w || w.type !== 'agent' || end()) return;
  const stage = w.stage,
    producer = w.fn === 'execution' && BASE.project.stages.includes(stage),
    saved = w.review[stage] || { owner: 'self', method: 'ai_only' },
    d = { tab, review: { ...saved } };
  const ownerNames: Record<string, string> = {
      self: 'Agent self-review',
      peer: 'Independent qualified human',
      agent: 'Independent review agent',
      skip: 'Skip internal review',
    },
    methodNames: Record<string, string> = {
      human: 'Human review',
      assisted: 'AI-assisted human review',
      ai_only: 'AI-only review',
    };
  const owner = () => (d.review.method === 'skip' ? 'skip' : d.review.owner);
  const methods = (o: string) => (o === 'peer' ? ['human', 'assisted', 'ai_only'] : ['ai_only']);
  const dirty = () => d.review.owner !== saved.owner || d.review.method !== saved.method;
  const choices = (
    field: string,
    values: string[],
    names: Record<string, string>,
    value: string,
    note: (v: string) => string = () => '',
  ) =>
    `<div class="editor-options">${values.map(v => `<label><input type="radio" name="${field}" value="${v}" ${v === value ? 'checked' : ''}><span>${esc(names[v])}${note(v) ? `<small class="option-note">${esc(note(v))}</small>` : ''}</span></label>`).join('')}</div>`;
  show(
    `<div class="eyebrow">AGENT CONFIGURATION</div><h2>Configure agent</h2><div class="roleheading"><span class="roleicon">${esc(stageAgents[stage] || 'AI')}</span><div><b>${esc(name(w))}</b><small>${money(BASE.economy.agent_active_tick_cents / 100)} per active hour + ${money(BASE.economy.agent_compute_cents_per_hour / 100)} per compute hour</small></div></div><div id="agentTabs" class="editor-tabs"><button data-agent-tab="style">Working style</button><button data-agent-tab="supervision">Supervision${openRequestCount(id) ? ' · ' + openRequestCount(id) : ''}</button></div><div id="agentBody"></div>`,
  );
  dialog.classList.add('employee-editor');
  const footer = document.createElement('div');
  footer.id = 'employeeFooter';
  footer.innerHTML =
    '<button id="cancelAgent">Cancel</button><button class="primary" id="saveAgent">Save changes</button>';
  dialog.append(footer);
  onDismiss(() => returnToWorker(id));
  const body = $('agentBody');
  function draw() {
    document.querySelectorAll<HTMLElement>('[data-agent-tab]').forEach(b => {
      b.classList.toggle('active', b.dataset.agentTab === d.tab);
      b.setAttribute('aria-pressed', String(b.dataset.agentTab === d.tab));
    });
    $<HTMLButtonElement>('saveAgent').disabled = !producer || !dirty();
    if (d.tab === 'supervision') {
      body.innerHTML = `<h4>Open requests</h4>${agentRequestsHtml(id)}${coverageHtml(stage, { links: !dirty() })}${dirty() ? '<p class="small">Save or cancel working-style changes before opening a team member.</p>' : ''}<p class="small">Supervision clears clarification requests and exceptions so the agent can start. It is not artifact review or QA: independent review still follows the working style.</p>`;
      return;
    }
    if (!producer) {
      body.innerHTML = `<p class="small">${
        stage === 'pm'
          ? 'Coordination agents provide continuous coordination capacity. They have no review policy.'
          : `This agent reviews ${esc(label(stage))} work whose producer selected an independent review agent. Producers choose review policy in their own working style.`
      }</p>`;
      return;
    }
    const o = owner();
    body.innerHTML = `<p class="small">Choose how this agent's ${esc(label(stage))} output is reviewed.</p><div class="editor-policy expanded"><div class="editor-card-head"><span><b>${esc(label(stage))}</b><small>Autonomous agent · ${esc(ownerNames[o])}${o !== 'skip' ? ' · ' + esc(methodNames[d.review.method] || '') : ''}</small></span></div><div class="editor-card-body"><h4>Execution</h4><p class="small">Autonomous agent (fixed). Context below ${Math.round(BASE.agents.context_threshold * 100)}% raises a clarification request for a human supervisor.</p><h4>Who reviews the work?</h4>${choices('owner', Object.keys(ownerNames), ownerNames, o)}${
      o !== 'skip'
        ? `<h4>How is it reviewed?</h4>${choices('method', methods(o), methodNames, d.review.method, reviewNote)}`
        : ''
    }<div class="editor-flow">Autonomous agent → ${esc(o === 'skip' ? 'Next stage' : ownerNames[o])}</div>${
      o === 'skip'
        ? '<p class="small">Only skipped where permitted by risk policy. Otherwise review is required.</p>'
        : o === 'peer'
          ? `<p class="small">Needs a human with ${esc(label(stage))} as a Verify or Both responsibility and sufficient review competency.</p>`
          : ''
    }</div></div><details class="editor-help"><summary>How agent review works</summary><p>Agent execution → internal artifact review → next project stage. QA is a separate stage; mandatory release authorization is a separate governance control. Policy changes apply to newly started work.</p></details>`;
  }
  $('agentTabs').onclick = e => {
    const b = (e.target as Element).closest<HTMLElement>('[data-agent-tab]');
    if (b) {
      d.tab = b.dataset.agentTab!;
      draw();
    }
  };
  body.onchange = e => {
    // Radio buttons.
    const t = e.target as HTMLInputElement;
    if (t.name === 'owner')
      d.review =
        t.value === 'skip'
          ? { owner: d.review.owner, method: 'skip' }
          : {
              owner: t.value as ReviewPolicy['owner'],
              // Keep the method only when staying with the same reviewer type.
              method:
                t.value === d.review.owner && methods(t.value).includes(d.review.method)
                  ? d.review.method
                  : methods(t.value)[0],
            };
    else if (t.name === 'method') d.review = { ...d.review, method: t.value };
    draw();
  };
  $('cancelAgent').onclick = () => returnToWorker(id);
  $('saveAgent').onclick = () => {
    if (!worker(id) || end()) {
      err('Agent no longer available for configuration.');
      return;
    }
    if (
      act({
        op: 'set_review_policy',
        worker: id,
        stage,
        owner: d.review.owner,
        method: d.review.method,
      })
    )
      returnToWorker(id);
  };
  draw();
}

// Live coverage preview in the activation dialog.
export function activationCoverage() {
  const box = $('agentCoverage');
  if (!box) return;
  const stage = $<HTMLSelectElement>('agentStage').value,
    fn = $<HTMLSelectElement>('agentFn').value;
  box.innerHTML =
    stage === 'pm' && fn === 'verification'
      ? '<p class="small">Coordination agents use continuous execution.</p>'
      : coverageHtml(stage);
}
