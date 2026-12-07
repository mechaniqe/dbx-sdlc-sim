/* The facilitator console's view of a lockstep session (docs/07_MULTIPLAYER.md, "Facilitator
   view"): the clock, the phase and, per unit, the reported tick, connection, acknowledgement,
   straggler and verification status. Pure, browser-free: the session server builds it from the
   session plus what only the host knows (open connections, last message time, verification) and
   sends it to facilitator sockets as a `console` message; `src/facilitator.ts` renders it. */
import type { BalanceConfig } from '../types.ts';
import type { PauseInfo, SessionStateName } from './protocol.ts';
import { PROTOCOL_VERSION } from './protocol.ts';
import type { Display } from './projection.ts';
import type { Session } from './session.ts';
import { pendingAcks, stragglers } from './session.ts';

/** Outcome of replaying a unit's journal at the finish and comparing its digest. */
export type VerifyStatus = 'match' | 'mismatch' | 'no_digest';

export interface Verification {
  status: VerifyStatus;
  /** The tick the digest was compared at (the unit's reported tick). */
  tick: number;
  /** Digest of the server's replay of the journal. */
  expected: string;
  /** Digest the unit reported. */
  reported: string | null;
}

/** What only the host knows about a unit. */
export interface UnitLink {
  /** Open sockets for this unit (a team may have the game open twice). */
  connections: number;
  /** Wall time (ms since epoch) of the unit's last message, or null if never. */
  lastSeen: number | null;
}

export interface UnitView {
  unitId: string;
  alias: string;
  reportedTick: number;
  /** Ticks behind the committed clock. */
  behind: number;
  connected: boolean;
  /** Seconds since the last message (null: never seen). */
  idleSeconds: number | null;
  /** Acknowledged the current pause; null while the clock isn't paused. */
  acked: boolean | null;
  straggler: boolean;
  commands: number;
  /** Set once the session finished and the unit reported the final tick. */
  verification: Verification | null;
}

/** The projector as the console sees it. */
export interface ProjectorStatus {
  display: Display;
  /** Open projector sockets. */
  connections: number;
}

export interface ConsoleView {
  sessionId: string;
  build: string;
  state: SessionStateName;
  tick: number;
  deadline: number;
  revision: number;
  pause: PauseInfo | null;
  /** 1-based working day of the committed tick. */
  day: number;
  phase: string;
  secondsPerTick: number;
  units: UnitView[];
  /** Aliases that haven't acknowledged the current pause. */
  pendingAcks: string[];
  /** Aliases more than `slack` ticks behind. */
  stragglers: string[];
  projector: ProjectorStatus;
}

/** Server → facilitator, alongside the protocol's server messages. */
export interface ConsoleMessage {
  v: typeof PROTOCOL_VERSION;
  type: 'console';
  sessionId: string;
  revision: number;
  tick: number;
  payload: ConsoleView;
}

/** The capability phase the tick falls in (the unlock ticks open phases 2 and 3). */
export function phaseName(time: BalanceConfig['time'], tick: number): string {
  if (tick < time.assistance_unlock_tick) return 'Phase 1 · manual delivery';
  if (tick < time.agents_unlock_tick) return 'Phase 2 · AI assistance';
  return 'Phase 3 · agents';
}

/** Ticks a unit may lag before it counts as a straggler (a laptop reports after it steps, so
 *  one tick behind is normal while running). */
export const STRAGGLER_SLACK = 2;

export function consoleView(
  s: Session,
  time: BalanceConfig['time'],
  secondsPerTick: number,
  build: string,
  links: Record<string, UnitLink>,
  verification: Record<string, Verification>,
  now: number,
  projector: ProjectorStatus = {
    display: { view: 'ecosystem', revealed: false },
    connections: 0,
  },
): ConsoleView {
  const pending = new Set(pendingAcks(s)),
    // While paused every unit should reach the pause tick, so no slack then.
    late = new Set(stragglers(s, s.state === 'RUNNING' ? STRAGGLER_SLACK : 0));
  const units = Object.keys(s.units).map((unitId): UnitView => {
    const u = s.units[unitId],
      link = links[unitId] ?? { connections: 0, lastSeen: null };
    return {
      unitId,
      alias: u.alias,
      reportedTick: u.reportedTick,
      behind: Math.max(0, s.tick - u.reportedTick),
      connected: link.connections > 0,
      idleSeconds:
        link.lastSeen === null ? null : Math.max(0, Math.round((now - link.lastSeen) / 1000)),
      acked: s.pause ? !pending.has(unitId) : null,
      straggler: late.has(unitId),
      commands: u.journal.length,
      verification: verification[unitId] ?? null,
    };
  });
  const alias = (id: string) => s.units[id].alias;
  return {
    sessionId: s.id,
    build,
    state: s.state,
    tick: s.tick,
    deadline: s.deadline,
    revision: s.revision,
    pause: s.pause,
    day: Math.floor(Math.min(s.tick, s.deadline - 1) / time.hours_per_day) + 1,
    phase: phaseName(time, s.tick),
    secondsPerTick,
    units,
    pendingAcks: [...pending].map(alias),
    stragglers: [...late].map(alias),
    projector,
  };
}

export function consoleMessage(view: ConsoleView): ConsoleMessage {
  return {
    v: PROTOCOL_VERSION,
    type: 'console',
    sessionId: view.sessionId,
    revision: view.revision,
    tick: view.tick,
    payload: view,
  };
}
