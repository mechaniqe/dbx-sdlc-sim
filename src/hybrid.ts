// Integrated office: four agent devices share the existing room.
import { BASE } from './config/typed.ts';
import {
  $,
  agents,
  esc,
  humans,
  inspect,
  lab,
  name,
  phase,
  render,
  selectedWorker,
  setSelectedWorker,
  slots,
  syncMobileTeam,
  worker,
} from './app.ts';
import { officeState, officeStates, refreshOffice, selectRack } from './office.ts';
import type { Lab } from './engine.ts';
import type { Feature, Worker } from './types.ts';

/** Work one worker hands to a worker of the other type (person ↔ agent), shown as a link. */
interface Relation {
  f: Feature;
  from: Worker;
  to: Worker;
}

let wrap: HTMLElement,
  workspace: HTMLDivElement,
  linkLayer: SVGSVGElement,
  relation: HTMLDivElement;
function buildWorkspace() {
  wrap = document.querySelector<HTMLElement>('.officewrap')!;
  workspace = document.createElement('div');
  workspace.id = 'hybridWorkspace';
  const humanZone = document.createElement('div');
  humanZone.id = 'humanZone';
  $('office').before(workspace);
  workspace.append(humanZone);
  humanZone.append($('office'), $('deskGrid'));
  workspace.after($('officeStatus'));
  linkLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  linkLayer.id = 'hybridLinks';
  linkLayer.setAttribute('aria-hidden', 'true');
  workspace.append(linkLayer);
  relation = document.createElement('div');
  relation.id = 'hybridRelation';
  relation.hidden = true;
  workspace.after(relation);
  const actions = $('teamActions');
  while (actions.children.length > 1) actions.firstChild!.remove();
  const activity = actions.firstElementChild as HTMLElement;
  activity.title = 'Activity';
  activity.setAttribute('aria-label', 'Activity');
  activity.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg>';
  wrap.append(actions);
}
let hybridLab: Lab | null = null;
function syncHybridTeam() {
  if (!lab) return;
  if (hybridLab !== lab) {
    hybridLab = lab;
    setSelectedWorker(null);
  }
  wrap.classList.remove('mobile-agents', 'hybrid-unlocked');
  wrap.dataset.hybrid = 'overview';
  $('agentPanel').classList.add('hidden');
  $('quickLayout').hidden = false;
}
function activeRelations(): Relation[] {
  return lab.features
    .filter(
      f =>
        !f.released &&
        ['verification', 'approval'].includes(f.fn) &&
        f.worker &&
        f.producer &&
        f.worker !== f.producer &&
        f.remaining !== null,
    )
    .map(f => ({ f, from: worker(f.producer), to: worker(f.worker) }))
    .filter(
      r =>
        r.from &&
        r.to &&
        r.from.type !== r.to.type &&
        officeState(r.to).key === (r.f.fn === 'approval' ? 'approval' : 'review') &&
        r.to.status.endsWith(' · ' + r.f.name),
    ) as Relation[];
}
function nodeFor(w: Worker) {
  return $('office').classList.contains('hidden')
    ? $('deskGrid').children[w.type === 'human' ? slots.indexOf(w.id) : 8 + agents().indexOf(w)]
    : w.type === 'human'
      ? $('scene').querySelectorAll('.office-desk')[slots.indexOf(w.id)]
      : $('scene').querySelectorAll('.server-slot')[agents().indexOf(w)];
}
export function refreshHybrid() {
  if (!lab) return;
  syncMobileTeam();
  if (phase() >= 3) {
    let grid = $('deskGrid');
    grid.querySelectorAll('.integrated-agent').forEach(b => b.remove());
    for (let i = 0; i < BASE.agents.active_limit; i++) {
      let w = agents()[i],
        o = officeState(w),
        [t, c, symbol] = officeStates[o.key],
        b = document.createElement('button');
      b.className = 'slot status-slot integrated-agent';
      b.style.setProperty('--state', c);
      b.innerHTML = `<b>${esc(w ? name(w) : '＋ Agent ' + (i + 1))}</b><small>${esc(w ? t : 'Activate agent')}</small>`;
      b.onclick = () => selectRack(i);
      grid.append(b);
    }
    let caption = $('officeStatus').querySelector('.office-status-caption');
    if (caption)
      caption.textContent =
        caption.textContent.split(' · agents:')[0] +
        ' · agents: ' +
        agents().length +
        '/' +
        BASE.agents.active_limit;
    let chips = $('officeStatus').querySelector('.office-status-chips');
    if (chips) {
      let counts: Record<string, number> = {};
      for (let w of [...humans(), ...agents()]) {
        let k = officeState(w).key;
        counts[k] = (counts[k] || 0) + 1;
      }
      counts.vacant = 8 + BASE.agents.active_limit - humans().length - agents().length;
      chips.innerHTML = Object.entries(counts)
        .filter(([k, v]) => v)
        .map(
          ([k, v]) =>
            `<span style="--state:${officeStates[k][1]}">${officeStates[k][2]} ${v} ${officeStates[k][0]}</span>`,
        )
        .join('');
    }
  }
  linkLayer.innerHTML = '';
  relation.hidden = true;
  workspace.querySelectorAll('.collab-peer').forEach(e => e.classList.remove('collab-peer'));
  if (phase() < 3 || !selectedWorker) return;
  let rs = activeRelations().filter(
    r => r.from.id === selectedWorker || r.to.id === selectedWorker,
  );
  if (!rs.length) return;
  relation.hidden = false;
  relation.textContent = rs
    .map(
      r =>
        `${name(r.from)} → ${name(r.to)} · ${r.f.name} · ${r.f.fn === 'approval' ? 'Approval' : 'Verification'}`,
    )
    .join(' | ');
  let bounds = workspace.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  linkLayer.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
  for (let r of rs) {
    let a = nodeFor(r.from),
      b = nodeFor(r.to);
    if (!a || !b || !a.getBoundingClientRect().width || !b.getBoundingClientRect().width) continue;
    let A = a.getBoundingClientRect(),
      B = b.getBoundingClientRect(),
      x = A.x + A.width / 2 - bounds.x,
      y = A.y + A.height / 2 - bounds.y,
      X = B.x + B.width / 2 - bounds.x,
      Y = B.y + B.height / 2 - bounds.y;
    a.classList.add('collab-peer');
    b.classList.add('collab-peer');
    linkLayer.innerHTML += `<path d="M${x} ${y} Q${(x + X) / 2} ${Math.min(y, Y) - 12} ${X} ${Y}" fill="none" stroke="#c4a5ff" stroke-width="2" stroke-dasharray="5 4"/><circle cx="${X}" cy="${Y}" r="4" fill="#c4a5ff"/>`;
  }
}
export function setupHybrid() {
  buildWorkspace();
  syncMobileTeam.extend(syncHybridTeam);
  render.extend(prev => {
    prev();
    refreshHybrid();
  });
  inspect.extend((prev, id) => {
    setSelectedWorker(id);
    prev(id);
    refreshOffice();
    refreshHybrid();
  });
  const prevLayout = $('layoutToggle').onclick as () => void; // set by app.ts
  $('layoutToggle').onclick = () => {
    prevLayout();
    refreshHybrid();
  };
  window.addEventListener('resize', () => {
    if (lab) refreshHybrid();
  });
}
