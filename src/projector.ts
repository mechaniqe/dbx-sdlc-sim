/* Projector page for the session server (docs/08_WORKSHOP.md, "Projector and facilitator tools";
   server/README.md). Read-only: it holds the projector token, which can't control the clock,
   and renders the server's `projection` messages (src/net/projection.ts), already filtered of
   hidden state until the final reveal. The facilitator picks the view from the console.

   Opened from the console's projector link, `/projector#token=…`. The token is moved from the
   URL fragment (never sent to the server or shown in the address bar afterwards) into this
   tab's sessionStorage. From another origin pass `?server=http://localhost:8080`. Built by
   `vite.facilitator.config.js --mode projector`; it doesn't import the game.

   Teams always appear in join order with their own colour: no ranking, no winner. */
import type { Projection, TeamProjection } from './net/projection.ts';
import type { ServerMessage } from './net/protocol.ts';

declare global {
  interface Window {
    /** Browser tests render fixed projections without a server. */
    __projectorTestMode?: boolean;
    __projector?: { render(p: Projection): void };
  }
}

const SUBPROTOCOL = 'sdlc.1',
  AUTH_PREFIX = 'auth.',
  TOKEN_KEY = 'sdlc.projector';
const SERIES = 8;
const $ = (id: string) => document.getElementById(id)!;
const serverUrl = new URLSearchParams(location.search).get('server') ?? location.origin;

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const pct = (x: number | null) => (x === null ? '—' : Math.round(x) + '%');
const money = (x: number) =>
  x >= 1000 ? '$' + (x / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : '$' + Math.round(x);
const num = (x: number | null, d = 0) => (x === null ? '—' : x.toFixed(d));
/** A team's colour by join position (fixed, never by rank); past 8 teams, grey + labels. */
const color = (i: number) => `var(--series-${i < SERIES ? i + 1 : 'other'})`;
const swatch = (i: number) => `<span class="swatch" style="background:${color(i)}"></span>`;

const VIEW_TITLES: Record<Projection['view'], string> = {
  ecosystem: 'Delivery ecosystem',
  live: 'Live performance',
  landscape: 'Competitive landscape',
  reveal: 'Final reveal',
};

// ---- Token ---------------------------------------------------------------------------------
function takeToken(): string | null {
  const hash = new URLSearchParams(location.hash.slice(1)),
    fromUrl = hash.get('token');
  if (fromUrl) {
    try {
      sessionStorage.setItem(TOKEN_KEY, fromUrl);
    } catch {
      // Private mode: keep it in memory only.
    }
    history.replaceState(null, '', location.pathname + location.search);
    return fromUrl;
  }
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

// ---- Rendering -----------------------------------------------------------------------------
let current: Projection | null = null;

function message(text: string): void {
  current = null;
  $('clock').textContent = '';
  $('title').textContent = 'The AI-powered SDLC';
  $('main').innerHTML = `<p class="message">${esc(text)}</p>`;
  $('footer-note').textContent = '';
}

function render(p: Projection): void {
  current = p;
  $('title').textContent = VIEW_TITLES[p.view];
  const state =
    p.state === 'PREP'
      ? 'Preparing'
      : p.state === 'PAUSED'
        ? 'Paused'
        : p.state === 'FINISHED'
          ? 'Finished'
          : 'Running';
  $('clock').innerHTML =
    p.state === 'PREP'
      ? `Session <b>${esc(p.sessionId)}</b> · ${state}`
      : `Day <b>${p.day}</b> · ${esc(p.phase)} · hour <b>${p.commonTick}</b>/${p.deadline} · ${state}`;
  $('footer-note').textContent =
    p.view === 'reveal'
      ? 'Simulated results. Hidden defects are shown because the session has ended.'
      : 'Teams in join order. Compared at the same hour; numbers are observed, not hidden.';
  const main = $('main');
  if (!p.teams.length) {
    main.innerHTML = `<p class="message">No teams yet. Teams join with session code <b>${esc(p.sessionId)}</b>.</p>`;
    return;
  }
  const html =
    p.view === 'ecosystem'
      ? ecosystem(p)
      : p.view === 'live'
        ? live(p)
        : p.view === 'landscape'
          ? landscape(p)
          : reveal(p);
  main.innerHTML = html;
  // The charts are drawn at the size the layout gives them, in screen pixels, so text in them
  // stays the same size whatever the window.
  const chart = main.querySelector<HTMLElement>('.chart');
  if (chart) {
    const { width, height } = chart.getBoundingClientRect();
    chart.innerHTML =
      p.view === 'live' ? lineChart(p, width, height) : scatterChart(p, width, height);
  }
}

const behindNote = (t: TeamProjection) =>
  t.behind ? `<small class="behind">catching up · hour ${t.observed.tick}</small>` : '';

function ecosystem(p: Projection): string {
  const n = p.teams.length,
    cols = n <= 4 ? n : n <= 6 ? 3 : 4;
  return `<p class="subtitle">Each delivery unit's people, AI agents and process automation.</p><div class="cards${n > 8 ? ' compact' : ''}" style="--cols:${cols}">${p.teams
    .map((t, i) => {
      const r = t.roster,
        people = r.humans.reduce((s, x) => s + x.count, 0),
        agents = r.agents.reduce((s, x) => s + x.count, 0);
      const list = (xs: { label: string; count: number }[], none: string) =>
        xs.length
          ? `<ul>${xs.map(x => `<li><b>${x.count}</b> ${esc(x.label)}</li>`).join('')}</ul>`
          : `<ul><li class="none">${none}</li></ul>`;
      return `<div class="card" style="--team:${color(i)}"><h2>${esc(t.alias)}</h2><div class="totals">${people} ${people === 1 ? 'person' : 'people'} · ${agents} ${agents === 1 ? 'agent' : 'agents'}</div><h3>People</h3>${list(r.humans, 'None yet')}<h3>AI agents</h3>${list(r.agents, 'None')}<h3>Process automation</h3>${
        r.processes.length
          ? `<ul>${r.processes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`
          : '<ul><li class="none">None</li></ul>'
      }</div>`;
    })
    .join('')}</div>`;
}

function live(p: Projection): string {
  const rows = p.teams
    .map((t, i) => {
      const o = t.observed;
      return `<tr><td>${swatch(i)}${esc(t.alias)}${behindNote(t)}</td><td>${pct(o.value)}</td><td>${o.released}</td><td>${o.releasesLastWeek}</td><td>${money(o.spent)}</td><td>${num(o.valuePer10k, 1)}</td><td>${o.incidents}</td><td>${pct(o.reliability)}</td></tr>`;
    })
    .join('');
  return `<div class="live"><div class="chart" aria-label="Delivered value over time"></div><table class="${p.teams.length > 7 ? 'dense' : ''}"><thead><tr><th>Team</th><th>Delivered value</th><th>Features released</th><th>Releases last week</th><th>Spent</th><th>Value per $10k (pp)</th><th>Production incidents</th><th>Observed reliability</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function landscape(p: Projection): string {
  return `<p class="subtitle">Delivered value against spending. Labels show observed reliability: releases without a production incident.</p><div class="chart" aria-label="Value against cost"></div><p class="note">Observed quality only. Defects nobody has found yet stay hidden until the final reveal.</p>`;
}

function reveal(p: Projection): string {
  const rows = p.teams
    .map((t, i) => {
      const o = t.observed,
        h = t.hidden;
      const bar = (name: string, v: number | null, cls: string) =>
        `<span class="bar"><em>${name}</em><span class="track"><span class="fill ${cls}" style="width:${v === null ? 0 : Math.max(0, Math.min(100, v))}%"></span></span><b>${pct(v)}</b></span>`;
      return `<tr><td>${swatch(i)}${esc(t.alias)}</td><td>${pct(o.value)}</td><td>${money(o.spent)}</td><td class="wide"><span class="bars">${bar('Observed', o.reliability, 'observed')}${bar('Simulated', h ? h.quality : null, 'true')}</span></td><td>${h ? h.escaped : '—'}</td><td>${h ? h.critical : '—'}</td><td>${h ? h.latent : '—'}</td><td>${o.detected}</td></tr>`;
    })
    .join('');
  return `<p class="subtitle reveal-title"><b>Simulated hidden defects, revealed.</b> Observed reliability counts what showed up in production; final quality weighs every defect left in released work, found or not.</p><table class="${p.teams.length > 7 ? 'dense' : ''}"><thead><tr><th>Team</th><th>Delivered value</th><th>Spent</th><th>Observed reliability vs. final quality (simulated)</th><th>Escaped defects</th><th>Critical escapes</th><th>Never detected</th><th>Defects found</th></tr></thead><tbody>${rows}</tbody></table><p class="note">Different strategies trade value, cost and quality differently: discuss what drove each result rather than who won.</p>`;
}

/** Spreads label positions (centre y) so none is closer than `gap`, keeping their order. */
function spread(ys: number[], gap: number, lo: number, hi: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < order.length; k++) order[k].y = Math.max(order[k].y, order[k - 1].y + gap);
  const over = order.length ? order[order.length - 1].y - hi : 0;
  if (over > 0) for (const o of order) o.y -= over;
  for (let k = order.length - 2; k >= 0; k--)
    order[k].y = Math.min(order[k].y, order[k + 1].y - gap);
  if (order.length && order[0].y < lo) {
    const d = lo - order[0].y;
    for (const o of order) o.y += d;
  }
  const out: number[] = [];
  for (const o of order) out[o.i] = o.y;
  return out;
}

/** Delivered value (% of the total) per team over the session, with direct end labels. */
/** Chart spacing scales with the root font (28px at 1920×1080). */
const unit = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 28;

function lineChart(p: Projection, W: number, H: number): string {
  const k = unit(),
    left = 80 * k,
    right = 280 * k,
    top = 16 * k,
    bottom = 44 * k,
    w = Math.max(100, W - left - right),
    h = Math.max(80, H - top - bottom);
  const x = (t: number) => left + (w * t) / p.deadline,
    y = (v: number) => top + h - (h * v) / 100;
  let g = '';
  for (const v of [0, 25, 50, 75, 100])
    g += `<line class="grid" x1="${left}" x2="${left + w}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${left - 12 * k}" y="${y(v) + 7 * k}" text-anchor="end">${v}%</text>`;
  for (const t of p.phaseTicks)
    g += `<line class="phase" x1="${x(t)}" x2="${x(t)}" y1="${top}" y2="${top + h}"/>`;
  const names = ['Human-led', 'AI-assisted', 'Agentic'],
    bounds = [0, ...p.phaseTicks, p.deadline];
  names.forEach((n, i) => {
    g += `<text class="axis" x="${(x(bounds[i]) + x(bounds[i + 1])) / 2}" y="${top + h + 34 * k}" text-anchor="middle">${n}</text>`;
  });
  g += `<line x1="${x(p.commonTick)}" x2="${x(p.commonTick)}" y1="${top}" y2="${top + h}" stroke="var(--ink)" stroke-width="2"/>`;
  const ends: number[] = [];
  const lines = p.teams
    .map((t, i) => {
      const pts = t.series.map(s => `${x(s.tick).toFixed(1)},${y(s.value).toFixed(1)}`);
      const last = t.series[t.series.length - 1];
      ends.push(y(last.value));
      return `<polyline points="${pts.join(' ')}" fill="none" stroke="${color(i)}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${x(last.tick)}" cy="${y(last.value)}" r="7" fill="${color(i)}" stroke="var(--bg)" stroke-width="2"/>`;
    })
    .join('');
  const labelY = spread(ends, 26 * k, top + 10 * k, top + h);
  const labelX = x(p.commonTick) + 18 * k;
  const labels = p.teams
    .map((t, i) => {
      const last = t.series[t.series.length - 1];
      return `<line x1="${x(last.tick) + 8}" x2="${labelX - 4}" y1="${y(last.value)}" y2="${labelY[i]}" stroke="var(--line)" stroke-width="1.5"/><text class="label" x="${labelX}" y="${labelY[i] + 8 * k}">${esc(t.alias)} ${pct(last.value)}</text>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Delivered value, percent of total, per team over the session">${g}${lines}${labels}</svg>`;
}

/** Delivered value against spending, one labelled point per team. */
function scatterChart(p: Projection, W: number, H: number): string {
  const k = unit(),
    left = 100 * k,
    right = 60 * k,
    top = 20 * k,
    bottom = 70 * k,
    w = Math.max(100, W - left - right),
    h = Math.max(80, H - top - bottom);
  // Spending axis from a round number below the lowest spend: teams spend similar amounts, and
  // a zero baseline would squeeze them into one corner.
  const spent = p.teams.map(t => t.observed.spent),
    lo = Math.min(...spent),
    hi = Math.max(1, ...spent),
    step = niceStep(Math.max(hi - lo, hi * 0.2) / 5),
    xMin = Math.max(0, Math.floor((lo - step * 0.5) / step) * step),
    xMax = Math.ceil((hi + step * 0.5) / step) * step;
  const x = (v: number) => left + (w * (v - xMin)) / (xMax - xMin),
    y = (v: number) => top + h - (h * v) / 100;
  let g = '';
  for (const v of [0, 25, 50, 75, 100])
    g += `<line class="grid" x1="${left}" x2="${left + w}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${left - 14 * k}" y="${y(v) + 7 * k}" text-anchor="end">${v}%</text>`;
  for (let v = xMin; v <= xMax + 1e-9; v += step)
    g += `<line class="grid" x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${top + h}" opacity="0.6"/><text class="axis" x="${x(v)}" y="${top + h + 30 * k}" text-anchor="middle">${money(v)}</text>`;
  g += `<text class="axis" x="${left + w / 2}" y="${top + h + 62 * k}" text-anchor="middle">Spent →</text><text class="axis" transform="translate(${left - 76 * k} ${top + h / 2}) rotate(-90)" text-anchor="middle">Delivered value →</text>`;
  const pts = p.teams.map(t => ({ px: x(t.observed.spent), py: y(t.observed.value) }));
  const ly = spread(
    pts.map(q => q.py),
    58 * k,
    top + 20 * k,
    top + h - 20 * k,
  );
  const marks = p.teams
    .map((t, i) => {
      const { px, py } = pts[i],
        flip = px > left + w * 0.72,
        lx = flip ? px - 22 * k : px + 22 * k,
        anchor = flip ? 'end' : 'start',
        rel =
          t.observed.reliability === null
            ? 'no releases yet'
            : `${pct(t.observed.reliability)} reliable`;
      return `<circle cx="${px}" cy="${py}" r="${13 * k}" fill="${color(i)}" stroke="var(--bg)" stroke-width="3"/><line x1="${px}" y1="${py}" x2="${lx}" y2="${ly[i]}" stroke="var(--line)" stroke-width="1.5"/><text class="label" x="${lx}" y="${ly[i] - 2}" text-anchor="${anchor}">${esc(t.alias)}${t.behind ? ' (catching up)' : ''}</text><text class="axis" x="${lx}" y="${ly[i] + 22 * k}" text-anchor="${anchor}">${pct(t.observed.value)} · ${money(t.observed.spent)} · ${rel}</text>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Delivered value against spending per team">${g}${marks}</svg>`;
}

function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw)),
    f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

let resizeTimer: number | undefined;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => current && render(current), 150);
});

// ---- Connection ----------------------------------------------------------------------------
let ws: WebSocket | null = null,
  retry = 0,
  opened = false;

function setConn(text: string): void {
  $('conn').textContent = text;
}

function connect(token: string): void {
  const sock = new WebSocket(serverUrl.replace(/^http/, 'ws') + '/ws', [
    SUBPROTOCOL,
    AUTH_PREFIX + token,
  ]);
  ws = sock;
  opened = false;
  sock.addEventListener('open', () => {
    opened = true;
    retry = 0;
    setConn('');
  });
  sock.addEventListener('message', e => {
    const m = JSON.parse(String(e.data)) as { type: string; payload: unknown };
    if (m.type === 'projection') render(m.payload as Projection);
    else if (m.type === 'error')
      setConn('Refused: ' + (m as ServerMessage & { type: 'error' }).payload.reason);
  });
  sock.addEventListener('close', async e => {
    if (ws !== sock) return;
    ws = null;
    if (e.code === 4001)
      return message(
        'This session has ended. Open the new projector link from the facilitator console.',
      );
    if (e.code === 4003)
      return message(
        'This projector link was replaced. Open the new link from the facilitator console.',
      );
    if (!opened) {
      // Refused at the upgrade: tell a bad token from a network problem.
      try {
        const r = await fetch(serverUrl + '/api/projection', {
          headers: { authorization: 'Bearer ' + token },
        });
        if (r.status === 401 || r.status === 404)
          return message(
            'This projector link is no longer valid. Open the projector link from the facilitator console.',
          );
      } catch {
        // Unreachable: retry below.
      }
    }
    setConn('● reconnecting…');
    window.setTimeout(() => connect(token), Math.min(10000, 500 * 2 ** retry++));
  });
}

window.__projector = { render };
if (!window.__projectorTestMode) {
  const token = takeToken();
  if (token) connect(token);
  else message('Open this page from the projector link in the facilitator console.');
  // A new link opened in this tab (same page, new fragment) switches to its token.
  addEventListener('hashchange', () => {
    if (!new URLSearchParams(location.hash.slice(1)).get('token')) return;
    const next = takeToken()!,
      old = ws;
    ws = null;
    old?.close();
    message('Connecting…');
    connect(next);
  });
}
