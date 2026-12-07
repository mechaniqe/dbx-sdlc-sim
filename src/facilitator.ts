/* Facilitator console for the session server (server/README.md, docs/07_MULTIPLAYER.md
   "Facilitator view"). A separate page with its own build (vite.facilitator.config.js); it
   doesn't import the game. It creates the session, drives the clock (Start/Pause/Resume/Finish)
   and shows each team's tick, connection, acknowledgement and straggler status from the server's
   `console` messages. It also switches the projector's view, triggers the final reveal, hands
   out the projector link (a read-only token, in the link's fragment) and downloads the results
   before a new session discards them. The tokens stay in this browser's localStorage.

   Served by the session server at `/`. From another origin (e.g. the Vite dev server), pass the
   server as `?server=http://localhost:8080` and list this page's origin in ALLOWED_ORIGINS. */
import type { ConsoleMessage, ConsoleView, UnitView } from './net/console_view.ts';
import {
  envelope,
  type ControlAction,
  type ProjectorView,
  type ServerMessage,
} from './net/protocol.ts';

const SUBPROTOCOL = 'sdlc.1',
  AUTH_PREFIX = 'auth.',
  STORE_KEY = 'sdlc.facilitator';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const serverUrl = new URLSearchParams(location.search).get('server') ?? location.origin;

interface Saved {
  server: string;
  sessionId: string;
  token: string;
  /** The read-only projector token (only its hash is on the server). */
  projectorToken?: string;
}
function loadSaved(): Saved | null {
  try {
    const x = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null') as Saved | null;
    return x && x.server === serverUrl ? x : null;
  } catch {
    return null;
  }
}
function storeSaved(x: Saved | null): void {
  try {
    if (x) localStorage.setItem(STORE_KEY, JSON.stringify(x));
    else localStorage.removeItem(STORE_KEY);
  } catch {
    // Private mode: the console still works until the tab closes.
  }
}

let saved = loadSaved(),
  ws: WebSocket | null = null,
  view: ConsoleView | null = null,
  retry = 0,
  retryTimer: number | undefined,
  /** The session revision last exported (downloads warn-free replacement only up to it). */
  exported: { sessionId: string; revision: number } | null = null;

function showError(text: string): void {
  $('error').textContent = text;
}

// ---- Session creation ------------------------------------------------------------------------
$('create').addEventListener('submit', async e => {
  e.preventDefault();
  if (view) {
    const unsaved =
      !exported || exported.sessionId !== view.sessionId || exported.revision < view.revision;
    const text =
      `Start a new session? This discards session ${view.sessionId} and everything in it: ` +
      `teams, decisions and results. Nothing is kept` +
      (view.state !== 'FINISHED' ? ', and its teams are disconnected now.' : '.') +
      (unsaved ? '\n\nIts results have not been downloaded since the last change.' : '');
    if (!confirm(text)) return;
  }
  const seed = $<HTMLInputElement>('seed').value.trim(),
    key = $<HTMLInputElement>('key').value;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (saved) headers.authorization = 'Bearer ' + saved.token;
  try {
    const res = await fetch(serverUrl + '/api/session', {
      method: 'POST',
      headers,
      body: JSON.stringify({ seed: seed || undefined, key: key || undefined }),
    });
    const body = (await res.json()) as {
      sessionId?: string;
      facilitatorToken?: string;
      projectorToken?: string;
      error?: string;
    };
    if (!res.ok || !body.sessionId || !body.facilitatorToken)
      return showError(body.error ?? `HTTP ${res.status}`);
    saved = {
      server: serverUrl,
      sessionId: body.sessionId,
      token: body.facilitatorToken,
      projectorToken: body.projectorToken,
    };
    exported = null;
    storeSaved(saved);
    showError('');
    connect();
  } catch (err) {
    showError(`Cannot reach the server at ${serverUrl}: ${(err as Error).message}`);
  }
});

// ---- Clock controls --------------------------------------------------------------------------
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-control]'))
  b.addEventListener('click', () => {
    const action = b.dataset.control as ControlAction;
    if (!view || !ws || ws.readyState !== WebSocket.OPEN) return;
    if (action === 'finish' && !confirm('Finish the session now? Teams stop where they are.'))
      return;
    ws.send(
      JSON.stringify(envelope('control', view.sessionId, view.revision, view.tick, { action })),
    );
  });

// ---- Projector -------------------------------------------------------------------------------
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]'))
  b.addEventListener('click', () => {
    const v = b.dataset.view as ProjectorView;
    if (!view || !ws || ws.readyState !== WebSocket.OPEN) return;
    if (
      v === 'reveal' &&
      !view.projector.display.revealed &&
      !confirm(
        'Show the final reveal? The projector then shows the simulated hidden defects and final ' +
          'quality of every team. This cannot be taken back.',
      )
    )
      return;
    ws.send(
      JSON.stringify(envelope('display', view.sessionId, view.revision, view.tick, { view: v })),
    );
  });

/** The projector page: `/projector` on the server, `projector.html` next to a dev console. */
function projectorUrl(token: string): string {
  const u = new URL(
    location.pathname.endsWith('.html') ? 'projector.html' : '/projector',
    location.href,
  );
  u.search = location.search;
  u.hash = 'token=' + encodeURIComponent(token);
  return u.href;
}

$('projector-new').addEventListener('click', async () => {
  if (!saved) return;
  if (
    saved.projectorToken &&
    !confirm('Make a new projector link? A projector open with the old link stops updating.')
  )
    return;
  try {
    const res = await fetch(serverUrl + '/api/projector', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + saved.token },
    });
    const body = (await res.json()) as { projectorToken?: string; error?: string };
    if (!res.ok || !body.projectorToken) return showError(body.error ?? `HTTP ${res.status}`);
    saved = { ...saved, projectorToken: body.projectorToken };
    storeSaved(saved);
    render();
  } catch (err) {
    showError(`Cannot reach the server: ${(err as Error).message}`);
  }
});

// ---- Results export ----------------------------------------------------------------------------
async function download(format: 'json' | 'md'): Promise<void> {
  if (!saved || !view) return;
  const revision = view.revision,
    sessionId = view.sessionId;
  try {
    const res = await fetch(serverUrl + '/api/export' + (format === 'md' ? '?format=md' : ''), {
      headers: { authorization: 'Bearer ' + saved.token },
    });
    if (!res.ok) return showError(`Export failed: HTTP ${res.status}`);
    const blob = await res.blob(),
      a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sdlc-session-${sessionId}-results.${format}`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    exported = { sessionId, revision };
    $('export-status').textContent =
      `Downloaded at ${new Date().toLocaleTimeString()}` +
      (view.state === 'FINISHED' ? '.' : ' (session not finished yet).');
  } catch (err) {
    showError(`Cannot reach the server: ${(err as Error).message}`);
  }
}
$('export-json').addEventListener('click', () => void download('json'));
$('export-md').addEventListener('click', () => void download('md'));

// ---- Connection ------------------------------------------------------------------------------
function connect(): void {
  if (!saved) return;
  clearTimeout(retryTimer);
  ws?.close();
  const url = serverUrl.replace(/^http/, 'ws') + '/ws';
  const sock = new WebSocket(url, [SUBPROTOCOL, AUTH_PREFIX + saved.token]);
  ws = sock;
  setConn('connecting…', 'muted');
  sock.addEventListener('open', () => {
    retry = 0;
    setConn('● connected', 'ok');
  });
  sock.addEventListener('message', e => onMessage(String(e.data)));
  sock.addEventListener('close', e => {
    if (ws !== sock) return;
    ws = null;
    if (e.code === 4001) {
      // Another console replaced the session.
      saved = null;
      storeSaved(null);
      view = null;
      render();
      return showError('This session was replaced.');
    }
    setConn('● disconnected, retrying…', 'bad');
    retryTimer = window.setTimeout(connect, Math.min(10000, 500 * 2 ** retry++));
  });
}

function setConn(text: string, cls: string): void {
  const el = $('conn');
  el.textContent = text;
  el.className = cls;
}

const ERRORS: Record<string, string> = {
  wrong_state: 'Not possible in the current state.',
  not_facilitator: 'Only the facilitator can do that.',
  unknown_session: 'The server has a different session.',
};

function onMessage(raw: string): void {
  const m = JSON.parse(raw) as ConsoleMessage | ServerMessage;
  if (m.type === 'console') {
    view = m.payload;
    showError('');
    return render();
  }
  if (m.type === 'error') showError(ERRORS[m.payload.reason] ?? `Refused: ${m.payload.reason}`);
  // `tick` messages are followed by a console update; nothing else to do.
}

// ---- Rendering -------------------------------------------------------------------------------
const PAUSE_TEXT = {
  process_beat: 'Day-2 process beat',
  milestone: 'Milestone',
  facilitator: 'Paused by facilitator',
};

function render(): void {
  $('live').hidden = !view;
  $('units-panel').hidden = !view;
  $('projector-panel').hidden = !view;
  $('results-panel').hidden = !view;
  $('create-btn').textContent = view ? 'New session' : 'Create session';
  $('footer').textContent = view
    ? `Server ${serverUrl} · build ${view.build}`
    : `Server ${serverUrl}`;
  if (!view) return;
  const v = view;
  $('session-id').textContent = v.sessionId;
  $('tick').textContent = String(v.tick);
  $('deadline').textContent = ` / ${v.deadline}`;
  $('day').textContent = String(v.day);
  $('phase').textContent = v.phase;
  const state = $('state');
  state.textContent = v.state;
  state.className = 'state ' + v.state;
  $('pause').textContent = v.pause ? `${PAUSE_TEXT[v.pause.reason]} at tick ${v.pause.tick}` : '';

  const enabled: Record<ControlAction, boolean> = {
    start: v.state === 'PREP' && v.units.length > 0,
    pause: v.state === 'RUNNING',
    resume: v.state === 'PAUSED',
    finish: v.state !== 'FINISHED' && v.state !== 'PREP',
  };
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-control]'))
    b.disabled = !enabled[b.dataset.control as ControlAction];

  const acks = $('acks');
  if (v.state === 'PAUSED' && v.units.length) {
    acks.textContent = v.pendingAcks.length
      ? `Waiting for acknowledgement: ${v.pendingAcks.join(', ')}`
      : 'All teams have acknowledged.';
    acks.className = 'notice ' + (v.pendingAcks.length ? 'warn' : 'ok');
  } else acks.textContent = '';
  const late = $('stragglers');
  late.textContent = v.stragglers.length ? `Behind the clock: ${v.stragglers.join(', ')}` : '';
  late.className = 'notice warn';

  const body = $('units');
  body.replaceChildren(...v.units.map(unitRow));
  $('no-units').hidden = v.units.length > 0;
  renderProjector(v);
}

const VIEW_NAMES: Record<ProjectorView, string> = {
  ecosystem: 'Ecosystem',
  live: 'Live performance',
  landscape: 'Landscape',
  reveal: 'Final reveal',
};

function renderProjector(v: ConsoleView): void {
  const d = v.projector.display,
    n = v.projector.connections;
  $('projector-conn').textContent = n
    ? `· ● showing ${VIEW_NAMES[d.view]}${n > 1 ? ` on ${n} screens` : ''}`
    : '· not connected';
  $('projector-conn').className = n ? 'ok' : 'muted';
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) {
    const name = b.dataset.view as ProjectorView;
    b.classList.toggle('current', name === d.view);
    b.setAttribute('aria-pressed', String(name === d.view));
    if (name === 'reveal') b.disabled = v.state !== 'FINISHED';
  }
  const link = $<HTMLAnchorElement>('projector-link');
  link.hidden = !saved?.projectorToken;
  if (saved?.projectorToken) link.href = projectorUrl(saved.projectorToken);
  $('projector-note').textContent = !saved?.projectorToken
    ? 'This browser has no projector link for this session: make a new one.'
    : d.revealed
      ? 'The final reveal is shown: hidden defects are visible on the projector.'
      : v.state === 'FINISHED'
        ? 'The session has finished: the final reveal is available.'
        : 'The projector shows observed numbers only; the final reveal opens once the session finishes.';
}

function cell(text: string, cls = ''): HTMLTableCellElement {
  const td = document.createElement('td');
  td.textContent = text;
  if (cls) td.className = cls;
  return td;
}

function unitRow(u: UnitView): HTMLTableRowElement {
  const tr = document.createElement('tr');
  const idle =
    u.idleSeconds === null ? 'never seen' : u.idleSeconds < 5 ? '' : ` (${u.idleSeconds}s ago)`;
  const ack =
    u.acked === null ? cell('–', 'muted') : u.acked ? cell('✓ yes', 'ok') : cell('waiting', 'warn');
  const ver = u.verification;
  const result = !ver
    ? cell(view?.state === 'FINISHED' ? 'waiting for final report' : '–', 'muted')
    : ver.status === 'match'
      ? cell('✓ verified', 'ok')
      : ver.status === 'mismatch'
        ? cell('✗ replay differs', 'bad')
        : cell('no digest', 'warn');
  tr.append(
    cell(u.alias),
    cell(String(u.reportedTick), 'num'),
    cell(u.behind ? String(u.behind) : '–', 'num' + (u.straggler ? ' warn' : '')),
    u.connected
      ? cell('● online' + idle, 'ok')
      : cell('● offline' + (idle && ` ${idle.trim()}`), 'bad'),
    ack,
    cell(String(u.commands), 'num'),
    result,
  );
  return tr;
}

render();
connect();
