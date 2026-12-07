// Presentation-only: statuses are sampled from the last simulated hour.
import { BASE } from './config/typed.ts';
import { registerActions } from './actions.ts';
import {
  $,
  addAgent,
  agents,
  dialog,
  editDesk,
  end,
  esc,
  humans,
  inspect,
  iso,
  label,
  lab,
  launched,
  name,
  phase,
  poly,
  render,
  selectedWorker,
  slots,
  timer,
  worker,
} from './app.ts';
import { OFFICE_ASSETS } from './assets.js';
import { clamp } from './engine.ts';
import { refreshHybrid } from './hybrid.ts';
import { openRequestCount } from './supervision.ts';
import type { Worker } from './types.ts';

/** What the office shows for a worker (or a vacant desk): a key into officeStates. */
export interface OfficeState {
  key: string;
  task: string;
  /** Percent of the current activity, when it has one. */
  progress?: number | null;
  ai?: boolean;
  stage?: string;
}

/** State key → [label, colour, symbol]. */
export const officeStates: Record<string, [string, string, string]> = {
  vacant: ['Vacant', '#93a7b7', '+'],
  ready: ['Ready', '#a9c0d3', '○'],
  idle: ['Idle', '#a9b8c6', 'Ⅱ'],
  execute: ['Executing', '#65baff', '▶︎'],
  review: ['Verifying', '#c4a5ff', '✓'],
  rework: ['Reworking', '#ffad66', '↻'],
  blocked: ['Blocked', '#ff8288', '!'],
  coord: ['Coordination', '#64dfc1', '≋'],
  setup: ['Process setup', '#f3cc78', '⚙︎'],
  maintain: ['Maintenance', '#f3cc78', '⚙︎'],
  approval: ['Approving', '#d5b4ff', '◆'],
  context: ['Context work', '#64dfc1', '?'],
};
export function officeState(w: Worker | undefined): OfficeState {
  if (!w) return { key: 'vacant', task: 'Hire employee' };
  if (!launched) return { key: 'ready', task: 'Ready for launch' };
  const s = w.status || 'Idle',
    f = lab.features.find(
      f => f.worker === w.id && s.endsWith(' · ' + f.name) && f.remaining !== null,
    );
  let key = /blocked/i.test(s)
    ? 'blocked'
    : /^Approving/.test(s)
      ? 'approval'
      : /^Reviewing/.test(s)
        ? 'review'
        : /^Executing/.test(s)
          ? f?.repair
            ? 'rework'
            : 'execute'
          : /^Coordinating/.test(s)
            ? 'coord'
            : /^Setting up/.test(s)
              ? 'setup'
              : /^Maintaining ·/.test(s)
                ? 'maintain'
                : /context|exception/i.test(s)
                  ? 'context'
                  : 'idle';
  // An idle agent whose requests await a human supervisor is waiting, not free.
  const requests = w.type === 'agent' && key === 'idle' ? openRequestCount(w.id) : 0;
  if (requests) key = 'context';
  let progress = f
    ? Math.round(clamp(1 - f.remaining! / Math.max(f.initialWork!, 1e-9), 0, 1) * 100)
    : null;
  let j = Object.values(lab.process).find(j => j.owner === w.id && key === 'setup');
  if (j) progress = Math.round(clamp(1 - j.remaining / BASE.process[j.id].setup, 0, 1) * 100);
  let ai = !!(
    f &&
    w.type === 'human' &&
    (((key === 'execute' || key === 'rework') && f.method !== 'human') ||
      (key === 'review' && ['assisted', 'ai_only'].includes(f.policy?.method!)))
  );
  return {
    key,
    task: requests
      ? `Awaiting supervision · ${requests} request${requests > 1 ? 's' : ''}`
      : key === 'idle'
        ? 'No eligible work'
        : s.includes(' · ')
          ? s.split(' · ').slice(1).join(' · ')
          : s,
    progress,
    ai,
    stage: f ? label(BASE.project.stages[f.stage]) : '',
  };
}
const officeRole: Record<string, string> = {
  pm: 'PM',
  ba: 'BA',
  tech_lead: 'TL',
  dev: 'DEV',
  qa: 'QA',
};
function officeRoom() {
  return (
    `<image href="${phase() >= 3 ? OFFICE_ASSETS.room_integrated : OFFICE_ASSETS.room}" x="-15" y="-5" width="${phase() >= 3 ? 525 : 480}" height="350" pointer-events="none"/>` +
    `<defs><radialGradient id="deskGlow"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`
  );
}
export function officeActive(o: OfficeState): boolean {
  return [
    'execute',
    'review',
    'rework',
    'setup',
    'maintain',
    'coord',
    'approval',
    'context',
  ].includes(o.key);
}
// Match a release only to the worker whose last-hour status uniquely names that feature.
function officeReleased(w: Worker | undefined) {
  return (
    !!w &&
    !!timer &&
    lab.features.some(
      f =>
        f.released &&
        f.releaseTick === lab.tick &&
        /^(Executing|Reviewing|Approving) · /.test(w.status || '') &&
        w.status.endsWith(' · ' + f.name) &&
        lab.workers.filter(
          v =>
            /^(Executing|Reviewing|Approving) · /.test(v.status || '') &&
            v.status.endsWith(' · ' + f.name),
        ).length === 1,
    )
  );
}
function releasePulse(x: number, y: number) {
  return `<g class="release-pulse" pointer-events="none"><circle cx="${x}" cy="${y}" r="11" fill="#143d32" stroke="#8af2bc" stroke-width="1.5"/><path d="M${x - 4} ${y} l3 3 6 -7" stroke="#b9ffda" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></g>`;
}

function desk(i: number) {
  let x = 27 + (i % 4) * 65,
    y = 33 + Math.floor(i / 4) * 115,
    w = worker(slots[i]),
    o = officeState(w),
    [title, c, symbol] = officeStates[o.key],
    selected = w && selectedWorker === w.id;
  let s = `<g class="desk office-desk ${o.ai ? 'ai-working' : ''}" data-state="${o.key}" tabindex="0" role="button" aria-label="${esc(w ? name(w) + ', ' + title + ', ' + o.task + (o.stage ? ', ' + o.stage : '') : 'Vacant desk ' + (i + 1) + ', hire employee')}" data-action="desk" data-desk="${i}">`;
  s += poly(
    [
      [x - 8, y - 8, 0],
      [x + 53, y - 8, 0],
      [x + 53, y + 71, 0],
      [x - 8, y + 71, 0],
    ],
    '#172635',
    selected ? '#fff2b8' : c,
  ).replace('<polygon', `<polygon class="hit${selected ? ' selected' : ''}"`);
  s += poly(
    [
      [x - 5, y - 5, 0],
      [x + 50, y - 5, 0],
      [x + 50, y + 68, 0],
      [x - 5, y + 68, 0],
    ],
    c,
  ).replace('<polygon', '<polygon opacity=".13"');
  let [sx, sy] = iso(x, y, 0),
    asset = w
      ? `desk_${w.role}_${i % 4}${o.key === 'blocked' ? '_blocked' : ['ready', 'idle'].includes(o.key) ? '_idle' : ''}`
      : 'desk_vacant_0';
  s += `<image class="desk-sprite" href="${OFFICE_ASSETS[asset] || OFFICE_ASSETS.desk_vacant_0}" x="${sx - 63}" y="${sy - 55}" width="111" height="133" pointer-events="none"/>`;
  if (w) {
    let active = officeActive(o);
    let [gx, gy] = iso(x + 20, y + 15, 22);
    if (active || o.key === 'blocked')
      s += `<ellipse class="desk-light ${o.ai ? 'ai-light' : ''}" cx="${gx}" cy="${gy}" rx="24" ry="13" fill="${o.ai ? '#73dfff' : c}" opacity="${o.key === 'blocked' ? 0.12 : 0.18}" pointer-events="none"/>`;
    s += `<g class="monitor-state ${active ? 'monitor-active' : ''}" pointer-events="none">`;
    s += poly(
      [
        [x + 7, y + 7.43, 27.4],
        [x + 25.5, y + 7.43, 27.4],
        [x + 25.5, y + 7.43, 36.4],
        [x + 7, y + 7.43, 36.4],
      ],
      c,
    ).replace('<polygon', '<polygon opacity=".22"');
    for (let j = 0; j < 3; j++)
      s += poly(
        [
          [x + 8, y + 7.45, 34.5 - j * 2],
          [x + 8 + (j % 2 ? 11 : 15), y + 7.45, 34.5 - j * 2],
          [x + 8 + (j % 2 ? 11 : 15), y + 7.45, 33.9 - j * 2],
          [x + 8, y + 7.45, 33.9 - j * 2],
        ],
        c,
      ).replace('<polygon', `<polygon class="monitor-line line-${j}"`);
    s += '</g>';
    if (o.ai) {
      let [cx, cy] = iso(x + 23, y + 44, 25);
      s += `<circle class="ai-glow" cx="${cx + 19}" cy="${cy - 16}" r="8" fill="#153c57" stroke="#87e4ff"/><text x="${cx + 19}" y="${cy - 13}" fill="#a8efff" font-size="9" text-anchor="middle">✦</text>`;
    }
  }
  if (officeReleased(w)) {
    let [px, py] = iso(x + 30, y + 25, 45);
    s += releasePulse(px, py);
  }
  // Above the person's head in both rows (playtest item 6: the front row's tag used to sit on the
  // floor in front of the desk).
  let [lx, ly] = iso(x + 23, y + 4, 57);
  let detail = w
    ? name(w) +
      ' · ' +
      title +
      ' · ' +
      o.task +
      (o.stage ? ' · ' + o.stage : '') +
      (o.progress != null ? ' · ' + o.progress + '%' : '')
    : 'Vacant desk ' + (i + 1) + ' · Hire employee';
  let width = w ? 47 : 24;
  s += `<title>${esc(detail)}</title>`;
  s += `<g class="desk-tag"><title>${esc(detail)}</title><rect x="${lx - width / 2}" y="${ly - 1}" width="${width}" height="${w ? 22 : 20}" rx="5" fill="#101b27" fill-opacity=".94" stroke="${selected ? '#fff2b8' : c}" stroke-width="${selected ? 1.6 : 0.7}"/><text x="${lx}" y="${ly + 13}" text-anchor="middle" font-size="${w ? 12 : 17}" font-weight="750" fill="${c}">${esc(w ? officeRole[w.role!] + ' ' + symbol : symbol)}</text>${o.progress != null ? `<rect x="${lx - 18}" y="${ly + 17}" width="36" height="3" rx="1" fill="#3a4d60"/><rect x="${lx - 18}" y="${ly + 17}" width="${(36 * o.progress) / 100}" height="3" rx="1" fill="${c}"/>` : ''}</g></g>`;
  return s;
}
function openDesk(i: number) {
  editDesk(i);
  refreshOffice();
  refreshHybrid();
}
export function refreshOffice() {
  if (!lab) return;
  let scene = $<SVGSVGElement>('scene');
  let rackFocus = scene.contains(document.activeElement)
    ? document.activeElement!.getAttribute('data-rack')
    : null;
  let focused = scene.contains(document.activeElement)
    ? Array.from(scene.querySelectorAll('.office-desk')).indexOf(document.activeElement!)
    : -1;
  scene.setAttribute('viewBox', phase() >= 3 ? '-15 -5 525 350' : '-15 -5 480 350');
  scene.classList.toggle('office-running', !!timer);
  $('officeStatus').classList.toggle('office-running', !!timer);
  scene.innerHTML =
    officeRoom() +
    (phase() >= 3 ? integratedRacks() : '') +
    Array.from({ length: 8 }, (_, i) => desk(i)).join('');
  let all = humans().map(officeState),
    counts: Record<string, number> = {};
  for (let o of all) counts[o.key] = (counts[o.key] || 0) + 1;
  counts.vacant = 8 - all.length;
  for (const g of scene.querySelectorAll<SVGGElement>('.desk-tag')) {
    const parent = g.parentNode as Element;
    const i = Array.from(scene.querySelectorAll('.office-desk')).indexOf(parent);
    g.setAttribute('data-desk', i as unknown as string); // converted to a string
    g.style.pointerEvents = 'auto';
    g.style.cursor = 'pointer';
    g.addEventListener('click', () => openDesk(i));
    scene.append(g);
  }
  if (focused >= 0)
    scene.querySelectorAll<SVGGElement>('.office-desk')[focused]?.focus({ preventScroll: true });
  if (rackFocus !== null)
    scene.querySelector<SVGGElement>(`[data-rack="${rackFocus}"]`)?.focus({ preventScroll: true });
  let summary = $('officeStatus');
  summary.innerHTML = `<div class="office-status-caption">${!launched ? 'Workforce readiness' : end() ? 'Final simulated hour' : 'Last simulated hour'} · ${all.filter(o => o.ai).length} confirmed AI assignments</div><div class="office-status-chips">${Object.entries(
    counts,
  )
    .filter(([k, v]) => v)
    .map(
      ([k, v]) =>
        `<span style="--state:${officeStates[k][1]}">${officeStates[k][2]} ${v} ${officeStates[k][0]}</span>`,
    )
    .join('')}</div><div class="office-infra">${['ci', 'tests', 'cd']
    .filter(k => BASE.process[k])
    .map(
      k =>
        `<span class="infra-module ${lab.processOn(k) ? 'on' : ''}" title="${esc(BASE.process[k].name)} · ${lab.processOn(k) ? 'Operational' : 'Not operational'}"><i aria-hidden="true"></i>${esc({ ci: 'CI', tests: 'Tests', cd: 'CD' }[k])}<span class="infra-status">${lab.processOn(k) ? 'On' : 'Off'}</span></span>`,
    )
    .join('')}</div>`;
  $('deskGrid')
    .querySelectorAll('button')
    .forEach((b, i) => {
      let w = worker(slots[i]),
        o = officeState(w),
        [t, c, s] = officeStates[o.key];
      b.style.setProperty('--state', c);
      b.classList.add('status-slot');
      b.title = w
        ? name(w) +
          ' · ' +
          t +
          ' · ' +
          o.task +
          (o.progress != null ? ' · ' + o.progress + '%' : '')
        : 'Hire employee at desk ' + (i + 1);
      b.setAttribute('aria-label', b.title);
      b.innerHTML = `<b>${esc(w ? officeRole[w.role!] : '＋ Desk ' + (i + 1))}</b><small class="slot-state">${s}${o.ai ? ' · ✦' : ''}</small>${o.progress != null ? `<span class="slot-progress"><span style="width:${o.progress}%"></span></span>` : ''}`;
    });
  $('agentGrid')
    .querySelectorAll('button')
    .forEach((b, i) => {
      let w = agents()[i],
        o = officeState(w),
        [t, c, s] = officeStates[o.key];
      b.classList.add('status-slot', 'agent-rack');
      b.style.setProperty('--state', c);
      b.innerHTML = `<svg class="rack-art" viewBox="0 0 88 78" aria-hidden="true"><image href="${OFFICE_ASSETS.rack}" width="88" height="78"/>${[
        0, 1, 2, 3, 4, 5, 6,
      ]
        .map(j => {
          let x = 40 + 0.86 * (9 - 17.5),
            y = 52 + 0.48 * (9 + 17.5) - (6.6 + j * 5);
          return `<circle cx="${x}" cy="${y}" r="1.25" fill="${c}"/>`;
        })
        .join(
          '',
        )}</svg><b>${esc(name(w!))}</b><small class="slot-state">${s} ${t}</small><small>${esc(o.task)}${o.progress != null ? ' · ' + o.progress + '%' : ''}</small>`;
    });
}
let agentListMode = false;
export function selectRack(i: number): void {
  let w = agents()[i];
  if (w) {
    inspect(w.id);
    if (!dialog.open) {
      refreshServerRoom();
      refreshHybrid();
    }
  } else if (phase() >= 3 && !$<HTMLButtonElement>('addAgent').disabled) addAgent();
}
function integratedRacks() {
  let s = '';
  for (let i = 0; i < BASE.agents.active_limit; i++) {
    let x = 50 + i * 65,
      y = -17,
      w = agents()[i],
      o = officeState(w),
      [t, c, symbol] = officeStates[o.key],
      selected = w && selectedWorker === w.id,
      detail = w
        ? name(w) + ' · ' + t + ' · ' + o.task
        : 'Vacant agent slot ' + (i + 1) + ' · Activate agent';
    let [sx, sy] = iso(x, y),
      [lx, ly] = iso(x, y, 49);
    let short = w
      ? ((
          { ba: 'BA', arch: 'AR', dev: 'DEV', qa: 'QA', deploy: 'RL', pm: 'PM' } as Record<
            string,
            string
          >
        )[w.stage] || 'AI') +
        ' ' +
        symbol
      : '+';
    s += `<g class="server-slot ${officeActive(o) ? 'rack-active' : ''}" data-state="${o.key}" data-rack="${i}" tabindex="0" role="button" aria-label="${esc(detail)}" data-action="selectRack"><title>${esc(detail)}</title>`;
    s += poly(
      [
        [x - 20, y - 18, 0],
        [x + 20, y - 18, 0],
        [x + 20, y + 20, 0],
        [x - 20, y + 20, 0],
      ],
      '#12232f',
      selected ? '#fff2b8' : c,
    ).replace('<polygon', '<polygon class="rack-hit"');
    s += `<image href="${OFFICE_ASSETS.rack}" x="${sx - 40}" y="${sy - 52}" width="88" height="78" opacity="${w ? 1 : 0.42}" pointer-events="visiblePainted"/>`;
    if (w)
      for (let j = 0; j < 7; j++) {
        let [cx, cy] = iso(x + 9, y + 17.5, 6.6 + j * 5);
        s += `<circle cx="${cx}" cy="${cy}" r="1.25" class="rack-led" style="--led-delay:${j * -0.19}s" fill="${c}" pointer-events="none"/>`;
      }
    if (w && officeReleased(w)) s += releasePulse(sx + 12, sy - 40);
    s += `<g class="rack-tag"><rect x="${lx - (w ? 24 : 11)}" y="${ly - 1}" width="${w ? 48 : 22}" height="22" rx="5" fill="#101b27" stroke="${selected ? '#fff2b8' : c}" stroke-width=".8"/><text x="${lx}" y="${ly + 13}" font-size="12" font-weight="750" fill="${c}" text-anchor="middle">${esc(short)}</text>${o.progress != null ? `<rect x="${lx - 18}" y="${ly + 17}" width="36" height="3" rx="1" fill="#3a4d60"/><rect x="${lx - 18}" y="${ly + 17}" width="${(36 * o.progress) / 100}" height="3" rx="1" fill="${c}"/>` : ''}</g></g>`;
  }
  return s;
}
function refreshServerRoom() {} // no separate server room

registerActions({
  desk: d => openDesk(Number(d.desk)),
  selectRack: d => selectRack(Number(d.rack)),
});

export function setupOffice() {
  const officeSummary = document.createElement('div');
  officeSummary.id = 'officeStatus';
  $('office').after(officeSummary);
  render.extend(prev => {
    prev();
    refreshOffice();
    refreshServerRoom();
  });
}
