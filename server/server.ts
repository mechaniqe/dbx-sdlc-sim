/* Session server for the lockstep clock (docs/07_MULTIPLAYER.md, "First stage: facilitator
   clock"; run and deploy: server/README.md). HTTP + WebSocket around the pure session in
   src/net/session.ts, speaking src/net/protocol.ts. One in-memory session, persisted to a JSON
   file. The server owns the tick and never simulates: each unit's laptop runs its own Lab; at the
   finish the server replays every uploaded journal and compares digests.

   HTTP
     GET  /healthz          liveness (no session data)
     GET  /                 the facilitator console (dist/facilitator/facilitator.html)
     POST /api/session      create the session → { sessionId, facilitatorToken, seed }
     GET  /api/session      console view            (Authorization: Bearer <facilitator token>)
     GET  /api/report       verification + metrics  (Authorization: Bearer <facilitator token>)
     POST /api/join         a `join` envelope → { credential, bootstrap }   (PREP only)
   WebSocket /ws, credential in the subprotocol list: ['sdlc.1', 'auth.<token>']
     unit:        ← bootstrap (on connect), tick, command_result, error
                  → command, journal_upload, status (ack), control (always refused)
     facilitator: ← console (ConsoleMessage), tick, error
                  → control */
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocket, WebSocketServer } from 'ws';
import type { Metrics, BalanceConfig } from '../src/types.ts';
import {
  consoleMessage,
  consoleView,
  type ConsoleView,
  type UnitLink,
  type Verification,
} from '../src/net/console_view.ts';
import { canonicalJson, digest, hash64, ordered, replay } from '../src/net/journal.ts';
import {
  envelope,
  isJournalEntry,
  parseClient,
  type ClientMessage,
  type Envelope,
  type ControlAction,
  type RejectReason,
  type ServerPayloads,
  type ServerType,
} from '../src/net/protocol.ts';
import {
  control,
  createSession,
  issueTick,
  join,
  report,
  submitCommand,
  type Session,
} from '../src/net/session.ts';
import { discard, load, save, STORE_FORMAT, type Stored } from './store.ts';

export const SUBPROTOCOL = 'sdlc.1';
export const AUTH_PREFIX = 'auth.';

/** Limits on what clients may send. */
export const LIMITS = {
  httpBody: 16 * 1024,
  wsMessage: 256 * 1024,
  journalUpload: 2000,
  alias: 32,
  units: 16,
  /** Messages per socket per second before the socket is closed, besides a few per tick (a
   *  unit reports once per tick it steps). */
  messagesPerSecond: 40,
};

export interface ServerOptions {
  config: BalanceConfig;
  /** Engine + config identity (see `buildId`). */
  build: string;
  /** JSON state file; absent = memory only. */
  stateFile?: string;
  port?: number;
  host?: string;
  /** Tick interval (the config's `seconds_per_tick` × 1000 in production). */
  tickMs: number;
  /** Browser origins allowed besides the server's own ('null' for file:// pages, '*' for any). */
  allowedOrigins?: string[];
  /** If set, creating a session needs it (`key` in the body). */
  adminKey?: string;
  /** The built facilitator page; GET / serves it. */
  consoleFile?: string;
  log?: (line: string) => void;
}

export interface RunningServer {
  port: number;
  url: string;
  /** The live session (tests only; treat as read-only). */
  session(): Session | null;
  close(): Promise<void>;
}

/** `VERSION` plus a hash of the config: a unit must run the same pair. */
export function buildId(version: string, config: BalanceConfig): string {
  return `${version}+${hash64(canonicalJson(config))}`;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const token = () => randomBytes(24).toString('base64url');
/** Session ids are short enough to read out: no 0/O or 1/I. */
function sessionCode(): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += abc[randomInt(abc.length)];
  return s;
}

type Actor = { role: 'facilitator' } | { role: 'unit'; unitId: string };
interface Conn {
  ws: WebSocket;
  actor: Actor;
  window: number;
  count: number;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const log = opts.log ?? ((line: string) => console.log(line));
  const time = opts.config.time;
  const tickMs = opts.tickMs;
  const allowed = new Set(opts.allowedOrigins ?? []);
  const rateLimit = LIMITS.messagesPerSecond + Math.ceil(3000 / tickMs);

  // ---- State ---------------------------------------------------------------------------------
  let st: Stored | null = null;
  if (opts.stateFile) {
    const old = load(opts.stateFile);
    if (old && old.build !== opts.build) {
      if (old.session.state !== 'FINISHED')
        throw new Error(
          `${opts.stateFile} holds an unfinished session from build ${old.build}, this is ` +
            `${opts.build}. Run that build to finish it, or move the file away.`,
        );
      // Nothing is kept between sessions: a finished one from another build is discarded.
      discard(opts.stateFile);
      log(`discarded finished session ${old.session.id} from build ${old.build}`);
    } else if (old) {
      st = old;
      const s = st.session;
      // No catch-up on wall time: a session that was running resumes only when the facilitator
      // says so, from the tick it had committed.
      if (s.state === 'RUNNING') {
        s.state = 'PAUSED';
        s.pause = { reason: 'facilitator', tick: s.tick };
        s.revision++;
      }
      log(
        `restored session ${s.id}: ${s.state} at tick ${s.tick}, ${Object.keys(s.units).length} units`,
      );
    }
  }
  const unitByHash = new Map<string, string>();
  const index = () => {
    unitByHash.clear();
    if (st) for (const [id, h] of Object.entries(st.unitHashes)) unitByHash.set(h, id);
  };
  index();

  let dirty = false,
    flushTimer: NodeJS.Timeout | null = null;
  const persist = () => {
    dirty = false;
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = null;
    if (st && opts.stateFile) save(opts.stateFile, st);
  };
  /** Status reports are recoverable (units report again), so they are written lazily. */
  const persistSoon = () => {
    dirty = true;
    flushTimer ??= setTimeout(persist, 500);
  };
  if (st) persist();

  // ---- Connections ---------------------------------------------------------------------------
  const conns = new Set<Conn>();
  const lastSeen: Record<string, number> = {};
  const send = (ws: WebSocket, msg: unknown) => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  };
  const server = <T extends ServerType>(type: T, payload: ServerPayloads[T]) => {
    const s = st!.session; // only called with a session
    return envelope(type, s.id, s.revision, s.tick, payload as Envelope<T>['payload']);
  };
  const reject = (ws: WebSocket, reason: RejectReason, message?: string) =>
    send(ws, server('error', message ? { reason, message } : { reason }));

  const view = (): ConsoleView => {
    const s = st!.session,
      links: Record<string, UnitLink> = {};
    for (const id of Object.keys(s.units))
      links[id] = { connections: 0, lastSeen: lastSeen[id] ?? null };
    for (const c of conns) if (c.actor.role === 'unit') links[c.actor.unitId].connections++;
    return consoleView(s, time, tickMs / 1000, st!.build, links, st!.verification, Date.now());
  };
  let consolePending = false;
  /** Coalesces console updates: many changes in one turn send one view. */
  const consoleSoon = () => {
    if (consolePending) return;
    consolePending = true;
    setImmediate(() => {
      consolePending = false;
      if (!st) return;
      const msg = consoleMessage(view());
      for (const c of conns) if (c.actor.role === 'facilitator') send(c.ws, msg);
    });
  };
  const broadcastTick = () => {
    const s = st!.session,
      msg = server('tick', { state: s.state, pause: s.pause });
    for (const c of conns) send(c.ws, msg);
    consoleSoon();
  };

  // ---- Clock ---------------------------------------------------------------------------------
  let timer: NodeJS.Timeout | null = null;
  const stopClock = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const runClock = () => {
    if (timer || st?.session.state !== 'RUNNING') return;
    timer = setTimeout(() => {
      timer = null;
      if (!st || issueTick(st.session) === null) return;
      persist(); // the tick boundary
      if (st.session.state === 'FINISHED') verifyAll();
      broadcastTick();
      runClock();
    }, tickMs);
  };
  const consoleRefresh = setInterval(() => st && consoleSoon(), 2000);

  // ---- Verification --------------------------------------------------------------------------
  const replayed = new Map<string, { at: number; expected: string; metrics: Metrics }>();
  /** Replays a unit's journal to the tick it reported and compares digests; only once the
   *  session finished and the unit reached the final tick. */
  const verify = (unitId: string) => {
    const s = st!.session,
      u = s.units[unitId];
    if (s.state !== 'FINISHED' || u.reportedTick !== s.tick) return;
    const lab = replay(opts.config, st!.seed, u.journal, u.reportedTick);
    const expected = digest(lab);
    replayed.set(unitId, { at: u.reportedTick, expected, metrics: lab.metrics() });
    const v: Verification = {
      status: u.digest === null ? 'no_digest' : u.digest === expected ? 'match' : 'mismatch',
      tick: u.reportedTick,
      expected,
      reported: u.digest,
    };
    st!.verification[unitId] = v;
    if (v.status !== 'match') log(`verify ${u.alias}: ${v.status} at tick ${v.tick}`);
  };
  const verifyAll = () => {
    for (const id of Object.keys(st!.session.units)) verify(id);
  };

  // ---- Messages ------------------------------------------------------------------------------
  const onControl = (ws: WebSocket, actor: Actor, action: unknown) => {
    const s = st!.session;
    if (!['start', 'pause', 'resume', 'finish'].includes(action as string))
      return reject(ws, 'bad_envelope', 'unknown control action');
    const r = control(s, actor, action as ControlAction);
    if (!r.ok) return reject(ws, r.reason);
    log(`control ${action}: ${s.state} at tick ${s.tick}`);
    if (s.state === 'RUNNING') runClock();
    else stopClock();
    if (s.state === 'FINISHED') verifyAll();
    persist();
    broadcastTick();
  };

  const onMessage = (conn: Conn, raw: string) => {
    const { ws, actor } = conn;
    const parsed = parseClient(raw);
    if (!parsed.ok) return reject(ws, parsed.reason);
    const m: ClientMessage = parsed.message,
      s = st!.session;
    if (m.sessionId !== s.id) return reject(ws, 'unknown_session');
    if (actor.role === 'unit') lastSeen[actor.unitId] = Date.now();
    switch (m.type) {
      case 'control':
        return onControl(ws, actor, m.payload.action);
      case 'join':
        return reject(ws, 'wrong_state', 'join over HTTP: POST /api/join');
    }
    if (actor.role !== 'unit') return reject(ws, 'unknown_unit', 'facilitator has no unit');
    const unitId = actor.unitId;
    switch (m.type) {
      case 'command': {
        const { tick, commandId, command } = m.payload;
        const entry = { tick, commandId, command };
        if (!isJournalEntry(entry)) return reject(ws, 'bad_envelope', 'bad journal entry');
        const out = submitCommand(s, unitId, entry);
        persist();
        send(
          ws,
          server('command_result', {
            commandId,
            accepted: out.accepted,
            reason: out.reason,
            at: out.at,
          }),
        );
        return consoleSoon();
      }
      case 'journal_upload': {
        const entries = m.payload.entries;
        if (
          !Array.isArray(entries) ||
          entries.length > LIMITS.journalUpload ||
          !entries.every(isJournalEntry)
        )
          return reject(ws, 'bad_envelope', 'bad journal upload');
        const results = ordered(entries).map(e => {
          const out = submitCommand(s, unitId, {
            tick: e.tick,
            commandId: e.commandId,
            command: e.command,
          });
          return server('command_result', {
            commandId: e.commandId,
            accepted: out.accepted,
            reason: out.reason,
            at: out.at,
          });
        });
        persist();
        for (const r of results) send(ws, r);
        return consoleSoon();
      }
      case 'status': {
        const { digest: d, ack } = m.payload;
        if (
          (d !== undefined && (typeof d !== 'string' || d.length > 64)) ||
          (ack !== undefined && typeof ack !== 'boolean')
        )
          return reject(ws, 'bad_envelope', 'bad status');
        const r = report(s, unitId, m.tick, { digest: d, ack });
        if (!r.ok) return reject(ws, r.reason);
        if (s.state === 'FINISHED') {
          verify(unitId);
          persist();
        } else persistSoon();
        return consoleSoon();
      }
    }
  };

  // ---- HTTP ----------------------------------------------------------------------------------
  const originOk = (req: IncomingMessage): boolean => {
    const origin = req.headers.origin;
    if (!origin) return true; // not a browser (scripts, health checks)
    if (allowed.has('*') || allowed.has(origin)) return true;
    try {
      return new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  };
  const bearer = (req: IncomingMessage): string | null => {
    const h = req.headers.authorization;
    return h?.startsWith('Bearer ') ? h.slice(7).trim() : null;
  };
  const isFacilitator = (tok: string | null) => !!tok && !!st && sha256(tok) === st.facilitatorHash;

  const readBody = (req: IncomingMessage): Promise<unknown> =>
    new Promise((resolve, reject) => {
      let size = 0;
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => {
        size += c.length;
        if (size > LIMITS.httpBody) {
          reject(new HttpError(413, 'payload too large'));
          req.destroy();
        } else chunks.push(c);
      });
      req.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        try {
          resolve(text ? JSON.parse(text) : {});
        } catch {
          reject(new HttpError(400, 'bad json'));
        }
      });
      req.on('error', reject);
    });

  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(JSON.stringify(body));
  };

  const createSessionHttp = async (req: IncomingMessage) => {
    const body = (await readBody(req)) as { seed?: unknown; key?: unknown };
    if (opts.adminKey && body.key !== opts.adminKey) throw new HttpError(403, 'admin key required');
    if (st && st.session.state !== 'FINISHED' && !isFacilitator(bearer(req)))
      throw new HttpError(409, 'a session is in progress; only its facilitator can replace it');
    const seed =
      body.seed === undefined || body.seed === null || body.seed === ''
        ? randomInt(1, 1_000_000)
        : Number(body.seed);
    if (!Number.isInteger(seed) || seed < 1 || seed > 2 ** 31 - 1)
      throw new HttpError(400, 'seed must be a positive integer');
    stopClock();
    const facilitatorToken = token();
    st = {
      format: STORE_FORMAT,
      build: opts.build,
      seed,
      createdAt: new Date().toISOString(),
      session: createSession(sessionCode(), time),
      facilitatorHash: sha256(facilitatorToken),
      unitHashes: {},
      verification: {},
    };
    replayed.clear();
    for (const k of Object.keys(lastSeen)) delete lastSeen[k];
    index();
    // Sockets of the old session are no longer valid.
    for (const c of conns) c.ws.close(4001, 'session replaced');
    persist();
    log(`created session ${st.session.id} (seed ${seed})`);
    return { sessionId: st.session.id, facilitatorToken, seed };
  };

  const joinHttp = async (req: IncomingMessage) => {
    const parsed = parseClient(await readBody(req));
    if (!parsed.ok) throw new HttpError(400, parsed.reason);
    const m = parsed.message;
    if (m.type !== 'join') throw new HttpError(400, 'bad_envelope');
    if (!st || m.sessionId !== st.session.id) throw new HttpError(404, 'unknown_session');
    const s = st.session;
    const alias =
      typeof m.payload.alias === 'string' ? m.payload.alias.trim().replace(/\s+/g, ' ') : '';
    if (!alias || alias.length > LIMITS.alias || /[\u0000-\u001f<>]/.test(alias))
      throw new HttpError(400, 'alias: 1–32 characters, no < or >');
    if (s.state !== 'PREP') throw new HttpError(409, 'roster_locked');
    if (Object.values(s.units).some(u => u.alias.toLowerCase() === alias.toLowerCase()))
      throw new HttpError(409, 'duplicate_unit');
    if (Object.keys(s.units).length >= LIMITS.units) throw new HttpError(409, 'roster_locked');
    let n = Object.keys(s.units).length + 1;
    while (s.units['u' + n]) n++;
    const unitId = 'u' + n;
    const r = join(s, unitId, alias);
    if (!r.ok) throw new HttpError(409, r.reason);
    const credential = token();
    st.unitHashes[unitId] = sha256(credential);
    unitByHash.set(st.unitHashes[unitId], unitId);
    persist();
    consoleSoon();
    log(`join ${alias} as ${unitId}`);
    return { credential, bootstrap: bootstrapFor(unitId) };
  };

  const bootstrapFor = (unitId: string) => {
    const s = st!.session,
      u = s.units[unitId];
    return server('bootstrap', {
      unitId,
      alias: u.alias,
      seed: st!.seed,
      build: st!.build,
      state: s.state,
      pause: s.pause,
      journal: u.journal,
    });
  };

  const reportHttp = () => {
    const s = st!.session;
    // After a restart the replays are gone; redo them for the metrics.
    for (const id of Object.keys(st!.verification)) if (!replayed.has(id)) verify(id);
    return {
      sessionId: s.id,
      state: s.state,
      tick: s.tick,
      seed: st!.seed,
      build: st!.build,
      incomplete: s.tick < s.deadline,
      units: Object.entries(s.units).map(([unitId, u]) => ({
        unitId,
        alias: u.alias,
        reportedTick: u.reportedTick,
        commands: u.journal.length,
        verification: st!.verification[unitId] ?? null,
        metrics: replayed.get(unitId)?.metrics ?? null,
      })),
    };
  };

  const corsHeaders = (req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin;
    if (origin && originOk(req)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'origin');
      res.setHeader('access-control-allow-headers', 'content-type, authorization');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
    }
  };

  const http = createServer(async (req, res) => {
    const path = (req.url ?? '/').split('?')[0];
    try {
      if (path === '/healthz') return json(res, 200, { ok: true });
      if (!originOk(req)) throw new HttpError(403, 'origin not allowed');
      corsHeaders(req, res);
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
      }
      if (req.method === 'GET' && (path === '/' || path === '/facilitator'))
        return serveConsole(res);
      if (path === '/api/session' && req.method === 'POST')
        return json(res, 201, await createSessionHttp(req));
      if (path === '/api/join' && req.method === 'POST') return json(res, 201, await joinHttp(req));
      if (path === '/api/session' && req.method === 'GET') {
        if (!st) throw new HttpError(404, 'no session');
        if (!isFacilitator(bearer(req))) throw new HttpError(401, 'facilitator token required');
        return json(res, 200, view());
      }
      if (path === '/api/report' && req.method === 'GET') {
        if (!st) throw new HttpError(404, 'no session');
        if (!isFacilitator(bearer(req))) throw new HttpError(401, 'facilitator token required');
        return json(res, 200, reportHttp());
      }
      throw new HttpError(404, 'not found');
    } catch (e) {
      if (e instanceof HttpError) return json(res, e.status, { error: e.message });
      log(`http error: ${(e as Error).stack ?? e}`);
      return json(res, 500, { error: 'internal error' });
    }
  });

  const serveConsole = (res: ServerResponse) => {
    if (!opts.consoleFile || !existsSync(opts.consoleFile)) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Facilitator console not built: run `npm run build:facilitator`.');
    }
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy':
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    });
    res.end(readFileSync(opts.consoleFile));
  };

  // ---- WebSocket -----------------------------------------------------------------------------
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: LIMITS.wsMessage,
    handleProtocols: protocols => (protocols.has(SUBPROTOCOL) ? SUBPROTOCOL : false),
  });
  http.on('upgrade', (req, socket, head) => {
    const deny = (code: number, text: string) => {
      socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    };
    if ((req.url ?? '').split('?')[0] !== '/ws') return deny(404, 'Not Found');
    if (!originOk(req)) return deny(403, 'Forbidden');
    const protocols = (req.headers['sec-websocket-protocol'] ?? '').split(',').map(p => p.trim());
    const tok = protocols.find(p => p.startsWith(AUTH_PREFIX))?.slice(AUTH_PREFIX.length) ?? null;
    if (!st || !tok) return deny(401, 'Unauthorized');
    let actor: Actor;
    if (isFacilitator(tok)) actor = { role: 'facilitator' };
    else {
      const unitId = unitByHash.get(sha256(tok));
      if (!unitId) return deny(401, 'Unauthorized');
      actor = { role: 'unit', unitId };
    }
    wss.handleUpgrade(req, socket, head, ws => onConnect(ws, actor));
  });

  const onConnect = (ws: WebSocket, actor: Actor) => {
    const conn: Conn = { ws, actor, window: Date.now(), count: 0 };
    conns.add(conn);
    if (actor.role === 'unit') {
      lastSeen[actor.unitId] = Date.now();
      send(ws, bootstrapFor(actor.unitId)); // the recovery snapshot
    } else send(ws, consoleMessage(view()));
    consoleSoon();
    ws.on('message', (data, isBinary) => {
      const now = Date.now();
      if (now - conn.window >= 1000) {
        conn.window = now;
        conn.count = 0;
      }
      if (++conn.count > rateLimit) return ws.close(4008, 'rate limit');
      if (isBinary) return reject(ws, 'bad_envelope');
      try {
        onMessage(conn, data.toString());
      } catch (e) {
        log(`ws error: ${(e as Error).stack ?? e}`);
        reject(ws, 'bad_envelope', 'internal error');
      }
    });
    ws.on('close', () => {
      conns.delete(conn);
      consoleSoon();
    });
    ws.on('error', () => ws.terminate());
  };

  // ---- Lifecycle -----------------------------------------------------------------------------
  await new Promise<void>((resolve, reject) => {
    http.once('error', reject);
    http.listen(opts.port ?? 8080, opts.host ?? '0.0.0.0', () => resolve());
  });
  const port = (http.address() as AddressInfo).port;
  log(`session server on port ${port} (tick ${tickMs} ms, build ${opts.build})`);

  return {
    port,
    url: `http://localhost:${port}`,
    session: () => st?.session ?? null,
    close: async () => {
      stopClock();
      clearInterval(consoleRefresh);
      if (dirty) persist();
      if (flushTimer) clearTimeout(flushTimer);
      for (const c of conns) c.ws.terminate();
      wss.close();
      const closed = new Promise<void>(resolve => http.close(() => resolve()));
      http.closeAllConnections();
      await closed;
    },
  };
}
