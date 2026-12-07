// Organization-wide working style (v0.11): one execution method and review policy per stage that
// every person follows unless their own editor overrides the stage. Shown and edited in the
// Process tab; changes go through validated commands (act) like every other decision.
import { BASE } from './config/typed.ts';
import { registerActions } from './actions.ts';
import {
  $,
  actAll,
  dialog,
  end,
  esc,
  executionNote,
  humans,
  label,
  lab,
  phase,
  reviewNote,
  show,
} from './app.ts';
import type { Command, HumanWorker, ReviewOwner, ReviewPolicy } from './types.ts';

export const executionNames: Record<string, string> = {
  human: 'Human only',
  assisted: 'AI-assisted',
  generated: 'AI-generated',
};
export const reviewMethodNames: Record<string, string> = {
  human: 'Human review',
  assisted: 'AI-assisted human review',
  ai_only: 'AI-only review',
};
const ownerNames: Record<string, string> = {
  self: 'Self-review',
  peer: 'Another human',
  agent: 'Review agent',
  skip: 'Skip review',
};
const DEFAULT_REVIEW: ReviewPolicy = { owner: 'self', method: 'human' };

/** The organization policy for a stage, with the built-in defaults filled in. */
export function orgExec(stage: string): string {
  return lab.org.exec[stage] || 'human';
}
export function orgReview(stage: string): ReviewPolicy {
  return lab.org.review[stage] || DEFAULT_REVIEW;
}
/** Short description of a review policy: "Another eligible human · AI-assisted human review". */
export function reviewText(r: ReviewPolicy, names: Record<string, string> = ownerNames): string {
  return r.method === 'skip'
    ? names.skip
    : `${names[r.owner]} · ${reviewMethodNames[r.method] || r.method}`;
}
/** People who could execute the stage and set their own execution method or review for it. */
export function overrides(stage: string): HumanWorker[] {
  return humans().filter(
    w =>
      BASE.workforce.roles[w.role].productivity[stage] > 0 &&
      (w.exec[stage] !== undefined || w.review[stage] !== undefined),
  );
}

/** Process tab summary: the policy per stage and who overrides it. */
export function orgPolicyPanel(): string {
  const rows = BASE.project.stages
    .map(k => {
      const own = overrides(k);
      return `<tr><th>${esc(label(k))}</th><td>${esc(executionNames[orgExec(k)])}</td><td>${esc(reviewText(orgReview(k)))}</td><td>${own.length ? `${own.length} own setting${own.length > 1 ? 's' : ''}` : '—'}</td></tr>`;
    })
    .join('');
  return `<h2>Organization policy</h2><p class="small">How each activity is produced and reviewed, for everyone who has not set their own working style for it. Agents keep their own review settings.</p><table class="data-table org-policy-table"><thead><tr><th>Activity</th><th>Execution</th><th>Review</th><th>Overrides</th></tr></thead><tbody>${rows}</tbody></table>${phase() < 2 ? '<p class="small">AI methods open with the AI assistance phase.</p>' : ''}<button class="full" data-action="editOrgPolicy" ${end() ? 'disabled' : ''}>Edit organization policy</button>`;
}

const owners = () => ['self', 'peer', ...(phase() >= 3 ? ['agent'] : []), 'skip'];
const methods = (owner: string) =>
  owner === 'agent' ? ['ai_only'] : phase() >= 2 ? Object.keys(reviewMethodNames) : ['human'];
const select = (
  field: string,
  stage: string,
  values: string[],
  names: Record<string, string>,
  value: string,
  note: string,
) =>
  `<select data-org="${field}" data-stage="${esc(stage)}" aria-label="${esc(label(stage))} ${field}">${values.map(v => `<option value="${v}" ${v === value ? 'selected' : ''}>${esc(names[v])}</option>`).join('')}</select>${note ? `<small class="option-note">${esc(note)}</small>` : ''}`;

export function editOrgPolicy(): void {
  if (end()) return;
  const d = {
    exec: Object.fromEntries(BASE.project.stages.map(k => [k, orgExec(k)])),
    review: Object.fromEntries(BASE.project.stages.map(k => [k, { ...orgReview(k) }])),
  };
  show(
    `<div class="eyebrow">ORGANIZATION POLICY</div><h2>Working style policy</h2><p class="small">Everyone follows this policy for an activity unless they have their own setting for it (Team → Configure → Working style). Changes apply to newly started work.</p><div id="orgPolicyBody"></div><button id="saveOrgPolicy" class="primary full">Save policy</button>`,
  );
  const body = $('orgPolicyBody');
  function draw() {
    body.innerHTML = `<table class="data-table org-policy-editor"><thead><tr><th>Activity</th><th>Execution</th><th>Who reviews</th><th>How</th></tr></thead><tbody>${BASE.project.stages
      .map(k => {
        const r = d.review[k],
          o = r.method === 'skip' ? 'skip' : r.owner,
          own = overrides(k).length;
        return `<tr><th>${esc(label(k))}${own ? `<small>${own} own setting${own > 1 ? 's' : ''}</small>` : ''}</th><td>${select('exec', k, phase() >= 2 ? Object.keys(executionNames) : ['human'], executionNames, d.exec[k], phase() >= 2 ? executionNote(d.exec[k]) : '')}</td><td>${select('owner', k, owners(), ownerNames, o, o === 'skip' ? 'Only where risk policy permits' : '')}</td><td>${o === 'skip' ? '—' : select('method', k, methods(o), reviewMethodNames, r.method, phase() >= 2 ? reviewNote(r.method) : '')}</td></tr>`;
      })
      .join('')}</tbody></table>`;
  }
  body.onchange = e => {
    const t = e.target as HTMLSelectElement,
      k = t.dataset.stage;
    if (!k) return;
    const old = d.review[k];
    if (t.dataset.org === 'exec') d.exec[k] = t.value;
    else if (t.dataset.org === 'owner')
      d.review[k] =
        t.value === 'skip'
          ? { owner: old.owner, method: 'skip' }
          : {
              owner: t.value as ReviewOwner,
              method: methods(t.value).includes(old.method) ? old.method : methods(t.value)[0],
            };
    else if (t.dataset.org === 'method') d.review[k] = { ...old, method: t.value };
    draw();
  };
  $('saveOrgPolicy').onclick = () => {
    const cmds: Command[] = [];
    for (const k of BASE.project.stages) {
      if (phase() >= 2 && d.exec[k] !== orgExec(k))
        cmds.push({ op: 'set_org_execution_method', stage: k, method: d.exec[k] });
      const r = d.review[k],
        old = orgReview(k);
      if (r.owner !== old.owner || r.method !== old.method)
        cmds.push({ op: 'set_org_review_policy', stage: k, owner: r.owner, method: r.method });
    }
    if (!actAll(cmds)) return;
    dialog.close();
  };
  draw();
}

export function setupOrgPolicy(): void {
  registerActions({ editOrgPolicy: () => editOrgPolicy() });
}
