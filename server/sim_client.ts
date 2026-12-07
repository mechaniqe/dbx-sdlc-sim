/* Test client for the session server: fake units that join, follow the server's ticks with
   src/net/follower.ts, make a scenario's decisions through `lab.command()` (journaled and sent
   as `command`), acknowledge beats and report digests; plus a facilitator client. Used by
   server/test_integration.ts, and runnable against a live server for a rehearsal:

     node server/sim_client.ts --url http://localhost:8080 --session ABC123 --units 6
*/
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { WebSocket } from 'ws';
import balance from '../src/config/balance_config.json' with { type: 'json' };
import scenarios from '../src/config/scenarios.json' with { type: 'json' };
import { Lab } from '../src/engine.ts';
import type { ConsoleMessage, ConsoleView } from '../src/net/console_view.ts';
import { follow } from '../src/net/follower.ts';
import { digest, EMPTY_SCENARIO, replay, type JournalEntry } from '../src/net/journal.ts';
import type { Projection, ProjectionMessage } from '../src/net/projection.ts';
import {
  envelope,
  parseServer,
  type ClientPayloads,
  type ClientType,
  type ControlAction,
  type Envelope,
  type PauseInfo,
  type ProjectorView,
  type RejectReason,
  type ServerMessage,
  type ServerPayloads,
  type SessionStateName,
} from '../src/net/protocol.ts';
import type { BalanceConfig, Command, Scenario, ScenarioSuite } from '../src/types.ts';
import { AUTH_PREFIX, SUBPROTOCOL } from './server.ts';

export const CONFIG: BalanceConfig = balance;
export const SUITE = scenarios as ScenarioSuite;

const wsUrl = (http: string) => http.replace(/^http/, 'ws') + '/ws';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Polls `pred` until true; throws after `timeout` ms with `what` in the message. */
export async function waitFor(pred: () => boolean, what: string, timeout = 15000): Promise<void> {
  const end = Date.now() + timeout;
  while (!pred()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(5);
  }
}

/** A scripted decision: made when the unit's Lab stands on `tick`. */
interface Decision {
  tick: number;
  commandId: string;
  command: Command;
}

/** The scenario's team (hired at tick 0) and its scripted commands, with stable ids so a
 *  recovering unit can tell which it already made. */
function decisionsFor(scenario: Scenario): Decision[] {
  const hires = scenario.initial_workers.map((w, i): Decision => ({
    tick: 0,
    commandId: `hire-${i}`,
    command: { op: 'hire', ...w },
  }));
  const cmds = scenario.commands.map((x, i): Decision => {
    const { tick = 0, ...command } = x;
    return { tick, commandId: `cmd-${i}`, command };
  });
  return [...hires, ...cmds];
}

abstract class Client {
  ws: WebSocket | null = null;
  sessionId: string;
  revision = 0;
  serverTick = 0;
  state: SessionStateName = 'PREP';
  pause: PauseInfo | null = null;
  errors: RejectReason[] = [];
  url: string;
  abstract token(): string;
  constructor(url: string, sessionId: string) {
    this.url = url;
    this.sessionId = sessionId;
  }
  /** Opens the socket; resolves once it is open. */
  open(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl(this.url), [SUBPROTOCOL, AUTH_PREFIX + this.token()]);
      this.ws = ws;
      ws.on('open', () => resolve());
      ws.on('error', reject);
      ws.on('unexpected-response', (_req, res) =>
        reject(new Error(`ws refused: ${res.statusCode}`)),
      );
      ws.on('message', data => this.onRaw(data.toString()));
      ws.on('close', () => {
        if (this.ws === ws) this.ws = null;
      });
    });
  }
  close(): void {
    this.ws?.close();
    this.ws = null;
  }
  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
  send<T extends ClientType>(type: T, tick: number, payload: ClientPayloads[T]): void {
    const msg = envelope(
      type,
      this.sessionId,
      this.revision,
      tick,
      payload as Envelope<T>['payload'],
    );
    if (this.connected) this.ws!.send(JSON.stringify(msg));
  }
  protected onRaw(raw: string): void {
    const x = JSON.parse(raw) as { type?: string };
    if (x.type === 'console') return this.onConsole(x as ConsoleMessage);
    if (x.type === 'projection') return this.onProjection(x as ProjectionMessage);
    const p = parseServer(x);
    if (!p.ok) throw new Error('bad server message: ' + raw.slice(0, 200));
    const m: ServerMessage = p.message;
    this.revision = m.revision;
    if (m.type === 'error') this.errors.push(m.payload.reason);
    this.onMessage(m);
  }
  protected onConsole(_m: ConsoleMessage): void {}
  protected onProjection(_m: ProjectionMessage): void {}
  protected abstract onMessage(m: ServerMessage): void;
}

export class FacilitatorClient extends Client {
  facilitatorToken: string;
  /** The read-only projector token issued with the session. */
  projectorToken: string;
  view: ConsoleView | null = null;
  constructor(url: string, sessionId: string, facilitatorToken: string, projectorToken = '') {
    super(url, sessionId);
    this.facilitatorToken = facilitatorToken;
    this.projectorToken = projectorToken;
  }
  token() {
    return this.facilitatorToken;
  }
  static async create(url: string, seed?: number) {
    const res = await fetch(url + '/api/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ seed }),
    });
    if (!res.ok) throw new Error(`create: ${res.status} ${await res.text()}`);
    const b = (await res.json()) as {
      sessionId: string;
      facilitatorToken: string;
      projectorToken: string;
      seed: number;
    };
    return {
      client: new FacilitatorClient(url, b.sessionId, b.facilitatorToken, b.projectorToken),
      seed: b.seed,
    };
  }
  control(action: ControlAction) {
    this.send('control', this.serverTick, { action });
  }
  /** Switches the projector's view ('reveal': the final reveal). */
  display(view: ProjectorView) {
    this.send('display', this.serverTick, { view });
  }
  protected onConsole(m: ConsoleMessage) {
    this.view = m.payload;
    this.serverTick = m.tick;
    this.state = m.payload.state;
    this.pause = m.payload.pause;
  }
  protected onMessage(m: ServerMessage) {
    if (m.type === 'tick') {
      this.serverTick = m.tick;
      this.state = m.payload.state;
      this.pause = m.payload.pause;
    }
  }
}

/** A projector: read-only, receives `projection` messages. */
export class ProjectorClient extends Client {
  projectorToken: string;
  projection: Projection | null = null;
  /** Every projection received (tests check that none leaked hidden state). */
  received: Projection[] = [];
  constructor(url: string, sessionId: string, projectorToken: string) {
    super(url, sessionId);
    this.projectorToken = projectorToken;
  }
  token() {
    return this.projectorToken;
  }
  protected onProjection(m: ProjectionMessage) {
    this.projection = m.payload;
    this.received.push(m.payload);
    this.serverTick = m.tick;
    this.state = m.payload.state;
  }
  protected onMessage(m: ServerMessage) {
    if (m.type === 'tick') {
      this.serverTick = m.tick;
      this.state = m.payload.state;
    }
  }
}

export interface UnitOptions {
  scenario: Scenario;
  /** Report a wrong digest at the finish (to test verification). */
  lie?: boolean;
}

export class SimUnit extends Client {
  alias: string;
  credential = '';
  unitId = '';
  seed = 0;
  lab: Lab | null = null;
  /** Every decision this Lab applied, in order (the local journal). */
  journal: JournalEntry[] = [];
  /** Server rejections of commands (by commandId). */
  rejected: Record<string, RejectReason> = {};
  bootstraps = 0;
  opts: UnitOptions;
  private decisions: Decision[];
  constructor(url: string, sessionId: string, alias: string, opts: UnitOptions) {
    super(url, sessionId);
    this.alias = alias;
    this.opts = opts;
    this.decisions = decisionsFor(opts.scenario);
  }
  token() {
    return this.credential;
  }
  async join(): Promise<void> {
    const res = await fetch(this.url + '/api/join', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(envelope('join', this.sessionId, 0, 0, { alias: this.alias })),
    });
    if (!res.ok) throw new Error(`join ${this.alias}: ${res.status} ${await res.text()}`);
    const b = (await res.json()) as {
      credential: string;
      bootstrap: { payload: ServerPayloads['bootstrap'] };
    };
    this.credential = b.credential;
    this.unitId = b.bootstrap.payload.unitId;
    this.seed = b.bootstrap.payload.seed;
  }
  /** Loses the local Lab and journal, as a reloaded browser tab would. */
  crash(): void {
    this.close();
    this.lab = null;
    this.journal = [];
  }
  protected onMessage(m: ServerMessage): void {
    switch (m.type) {
      case 'bootstrap': {
        this.bootstraps++;
        this.seed = m.payload.seed;
        this.serverTick = m.tick;
        this.state = m.payload.state;
        this.pause = m.payload.pause;
        if (!this.lab) {
          // Recovery: rebuild from the server's journal at the committed tick, then follow.
          this.journal = m.payload.journal.map(e => ({ ...e }));
          this.lab =
            m.payload.journal.length || m.tick > 0
              ? replay(CONFIG, this.seed, this.journal, m.tick)
              : new Lab(CONFIG, EMPTY_SCENARIO, this.seed);
        } else if (this.journal.length) {
          // Reconnect with the Lab intact: upload what the server may have missed.
          this.send('journal_upload', this.lab.tick, { entries: this.journal });
        }
        return this.sync();
      }
      case 'tick':
        this.serverTick = m.tick;
        this.state = m.payload.state;
        this.pause = m.payload.pause;
        return this.sync();
      case 'command_result':
        if (!m.payload.accepted)
          this.rejected[m.payload.commandId] = m.payload.reason ?? 'bad_envelope';
        return;
      case 'error':
        return;
    }
  }
  /** Makes the decisions due at the Lab's tick that it hasn't made yet. */
  private decide(): void {
    const lab = this.lab!;
    if (this.state === 'FINISHED' || lab.tick >= CONFIG.time.deadline_tick) return;
    const made = new Set(this.journal.map(e => e.commandId));
    for (const d of this.decisions) {
      if (d.tick !== lab.tick || made.has(d.commandId)) continue;
      const entry: JournalEntry = { tick: lab.tick, commandId: d.commandId, command: d.command };
      const applied = lab.command(d.command);
      this.journal.push(entry);
      this.send('command', lab.tick, { ...entry, applied });
    }
  }
  /** Follows the server tick one step at a time (decisions between steps), then reports. */
  private sync(): void {
    const lab = this.lab;
    if (!lab) return;
    for (;;) {
      this.decide();
      if (lab.tick >= this.serverTick) break;
      if (follow(lab, this.serverTick, 1).done) break;
    }
    const final = this.state === 'FINISHED' && lab.tick === this.serverTick;
    const d = final && this.opts.lie ? '0000000000000000' : digest(lab);
    const ack = this.state === 'PAUSED' && this.pause?.tick === lab.tick;
    this.send('status', lab.tick, ack ? { digest: d, ack } : { digest: d });
  }
}

// ---- CLI: rehearsal against a running server ----------------------------------------------------
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: {
      url: { type: 'string', default: 'http://localhost:8080' },
      session: { type: 'string' },
      units: { type: 'string', default: '6' },
    },
  });
  if (!values.session) throw new Error('--session <id> required (create one in the console)');
  const n = Number(values.units);
  const units = Array.from(
    { length: n },
    (_, i) =>
      new SimUnit(values.url, values.session!, `Sim ${i + 1}`, {
        scenario: SUITE.scenarios[i % SUITE.scenarios.length],
      }),
  );
  for (const u of units) {
    await u.join();
    await u.open();
  }
  console.log(`${n} units joined session ${values.session}; start the clock in the console.`);
  setInterval(() => {
    const ticks = units.map(u => u.lab?.tick ?? '-').join(' ');
    console.log(`server ${units[0].serverTick} ${units[0].state}  units ${ticks}`);
  }, 3000);
}
