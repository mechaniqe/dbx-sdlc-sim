/* Server-side session for the lockstep clock (docs/07_MULTIPLAYER.md, "First stage: facilitator
   clock"). Pure: the host owns the timer, transport and storage and calls these functions; the
   session state is plain JSON, so it can be persisted after every change.

   PREP → RUNNING ⇄ PAUSED → FINISHED. Ticks are issued only while RUNNING. Reaching a beat (the
   week-2 process beat at `process_unlock_tick`, the milestones at the unlock ticks) pauses the clock;
   units acknowledge, but only the facilitator resumes. The server does not simulate: each unit's
   laptop runs its own Lab, uploads its decisions (the journal) and reports the tick it reached. */
import type { BalanceConfig } from '../types.ts';
import type { JournalEntry } from './journal.ts';
import type {
  ControlAction,
  PauseInfo,
  PauseReason,
  RejectReason,
  SessionStateName,
} from './protocol.ts';

export type Actor = { role: 'facilitator' } | { role: 'unit'; unitId: string };

export interface UnitRecord {
  alias: string;
  /** Highest tick the unit reported reaching (its Lab's tick). */
  reportedTick: number;
  /** Digest reported with `reportedTick`, if any. */
  digest: string | null;
  /** Pause ticks the unit acknowledged. */
  acks: number[];
  journal: JournalEntry[];
}

export interface CommandOutcome {
  unitId: string;
  accepted: boolean;
  reason?: RejectReason;
  at?: number;
}

export interface Session {
  id: string;
  state: SessionStateName;
  /** Committed tick: every unit may step its Lab up to it. */
  tick: number;
  /** Bumped on every change, for envelopes and stale-edit checks. */
  revision: number;
  deadline: number;
  /** Ticks that pause the clock, with the reason. */
  beats: Record<number, PauseReason>;
  pause: PauseInfo | null;
  units: Record<string, UnitRecord>;
  /** Outcome per `commandId` (ids are per unit, so keyed `unitId/commandId`). */
  outcomes: Record<string, CommandOutcome>;
}

export type Result = { ok: true } | { ok: false; reason: RejectReason };
const ok: Result = { ok: true };
const no = (reason: RejectReason): Result => ({ ok: false, reason });

/** The beats from the config's time block: the process beat and the two milestones. */
export function beatsFrom(time: BalanceConfig['time']): Record<number, PauseReason> {
  return {
    [time.process_unlock_tick]: 'process_beat',
    [time.assistance_unlock_tick]: 'milestone',
    [time.agents_unlock_tick]: 'milestone',
  };
}

export function createSession(id: string, time: BalanceConfig['time']): Session {
  return {
    id,
    state: 'PREP',
    tick: 0,
    revision: 0,
    deadline: time.deadline_tick,
    beats: beatsFrom(time),
    pause: null,
    units: {},
    outcomes: {},
  };
}

const bump = (s: Session): Result => {
  s.revision++;
  return ok;
};

/** Adds a unit. The roster locks at start (late joins are observer-only, not units). */
export function join(s: Session, unitId: string, alias: string): Result {
  if (s.state !== 'PREP') return no('roster_locked');
  if (s.units[unitId] || Object.values(s.units).some(u => u.alias === alias))
    return no('duplicate_unit');
  s.units[unitId] = { alias, reportedTick: 0, digest: null, acks: [], journal: [] };
  return bump(s);
}

/** Facilitator controls. Units may not start, pause, resume or finish. */
export function control(s: Session, actor: Actor, action: ControlAction): Result {
  if (actor.role !== 'facilitator') return no('not_facilitator');
  switch (action) {
    case 'start':
      if (s.state !== 'PREP') return no('wrong_state');
      s.state = 'RUNNING';
      return bump(s);
    case 'pause':
      if (s.state !== 'RUNNING') return no('wrong_state');
      s.state = 'PAUSED';
      s.pause = { reason: 'facilitator', tick: s.tick };
      return bump(s);
    case 'resume':
      if (s.state !== 'PAUSED') return no('wrong_state');
      s.state = 'RUNNING';
      s.pause = null;
      return bump(s);
    case 'finish':
      if (s.state === 'FINISHED') return no('wrong_state');
      s.state = 'FINISHED';
      s.pause = null;
      return bump(s);
  }
}

/** Advances the committed clock one tick; the host calls it on its timer. Returns the new tick,
 *  or null when the clock isn't running. Reaching a beat pauses; reaching the deadline finishes. */
export function issueTick(s: Session): number | null {
  if (s.state !== 'RUNNING' || s.tick >= s.deadline) return null;
  s.tick++;
  const beat = s.beats[s.tick];
  if (s.tick >= s.deadline) s.state = 'FINISHED';
  else if (beat) {
    s.state = 'PAUSED';
    s.pause = { reason: beat, tick: s.tick };
  }
  s.revision++;
  return s.tick;
}

/**
 * Records a unit's decision. A retried `commandId` returns the first outcome and changes
 * nothing. A decision belongs to the tick it was made at on the unit's Lab: not ahead of the
 * committed clock, and not before the unit's last journaled decision (the journal only grows).
 */
export function submitCommand(s: Session, unitId: string, entry: JournalEntry): CommandOutcome {
  const key = unitId + '/' + entry.commandId;
  const seen = s.outcomes[key];
  if (seen) return seen;
  const u = s.units[unitId];
  let reason: RejectReason | undefined;
  if (!u) reason = 'unknown_unit';
  else if (s.state === 'FINISHED') reason = 'wrong_state';
  else if (entry.tick >= s.deadline) reason = 'deadline';
  else if (entry.tick > s.tick) reason = 'future_tick';
  else if (u.journal.length && entry.tick < u.journal[u.journal.length - 1].tick)
    reason = 'stale_tick';
  const outcome: CommandOutcome = reason
    ? { unitId, accepted: false, reason }
    : { unitId, accepted: true, at: entry.tick };
  // Unknown units aren't recorded, so a stranger can't fill the outcome table.
  if (u) {
    s.outcomes[key] = outcome;
    if (outcome.accepted) u.journal.push({ ...entry });
    s.revision++;
  }
  return outcome;
}

/** A unit's Lab reached `tick`. With `ack`, it acknowledges the current pause if `tick` is the
 *  pause tick (a unit that hasn't reached the beat can't acknowledge it). */
export function report(
  s: Session,
  unitId: string,
  tick: number,
  opts: { digest?: string; ack?: boolean } = {},
): Result {
  const u = s.units[unitId];
  if (!u) return no('unknown_unit');
  if (tick > s.tick) return no('future_tick');
  if (tick >= u.reportedTick) {
    u.reportedTick = tick;
    u.digest = opts.digest ?? null;
  }
  if (opts.ack) {
    if (!s.pause || tick !== s.pause.tick) return no('stale_tick');
    if (!u.acks.includes(tick)) u.acks.push(tick);
  }
  return bump(s);
}

/** Units whose reported tick is more than `slack` ticks behind the committed clock. */
export function stragglers(s: Session, slack = 0): string[] {
  return Object.keys(s.units).filter(id => s.units[id].reportedTick < s.tick - slack);
}

/** Units that haven't acknowledged the current pause (none while not paused). */
export function pendingAcks(s: Session): string[] {
  const p = s.pause;
  if (!p) return [];
  return Object.keys(s.units).filter(id => !s.units[id].acks.includes(p.tick));
}
