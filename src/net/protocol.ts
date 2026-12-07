/* Wire messages for the lockstep clock (docs/07_MULTIPLAYER.md). Pure types plus envelope
   helpers; transport (HTTPS, WebSocket) and credentials are the host's concern. Every message is
   an envelope `{ v, type, sessionId, revision, tick, payload }`: `revision` is the session
   revision the sender last saw (the server's current one on server messages) and `tick` the
   committed session tick (a client's own Lab tick on client messages). */
import type { Command } from '../types.ts';
import type { JournalEntry } from './journal.ts';

export const PROTOCOL_VERSION = 1;

export type SessionStateName = 'PREP' | 'RUNNING' | 'PAUSED' | 'FINISHED';

/** Why the clock is paused: a scripted beat (the week-2 process beat at `process_unlock_tick`, the
 *  milestones at the unlock ticks) or the facilitator's own pause. */
export type PauseReason = 'process_beat' | 'milestone' | 'facilitator';

export interface PauseInfo {
  reason: PauseReason;
  /** The committed tick the clock stopped at. */
  tick: number;
}

export type ControlAction = 'start' | 'pause' | 'resume' | 'finish';

/** The projector's views (src/net/projection.ts): the teams' workforce, live performance at the
 *  common tick, value vs. cost vs. observed quality, and the final reveal of hidden defects. */
export type ProjectorView = 'ecosystem' | 'live' | 'landscape' | 'reveal';

/** A rejection reason, stable for clients to map to text. */
export type RejectReason =
  | 'bad_envelope'
  | 'wrong_version'
  | 'unknown_session'
  | 'unknown_unit'
  | 'not_facilitator'
  | 'roster_locked'
  | 'duplicate_unit'
  | 'wrong_state'
  | 'future_tick'
  | 'stale_tick'
  | 'deadline';

/** Client → server. */
export interface ClientPayloads {
  /** Join in PREP with a team alias; the server answers with `bootstrap`. */
  join: { alias: string };
  /** One decision the unit's Lab just applied (`applied` is what `lab.command()` returned). */
  command: JournalEntry & { applied: boolean };
  /** Entries the server may lack after a reconnect; each is deduplicated by `commandId`. */
  journal_upload: { entries: JournalEntry[] };
  /** The unit's Lab reached `tick` (the envelope tick); `ack` acknowledges the pause at that
   *  tick (a beat); `digest` (journal.ts) lets the server spot a diverged replay. */
  status: { digest?: string; ack?: boolean };
  /** Facilitator only; the server checks the sender's role. */
  control: { action: ControlAction };
  /** Facilitator only: switch the projector's view; 'reveal' is the final reveal (finished
   *  sessions only, and it can't be taken back). */
  display: { view: ProjectorView };
}

/** Server → client. */
export interface ServerPayloads {
  /** Answer to `join`, and the recovery snapshot on reconnect: replay `journal` from tick 0 with
   *  `seed` (journal.ts `replay`) and follow the clock to `tick`. */
  bootstrap: {
    unitId: string;
    alias: string;
    seed: number;
    /** The build that must run the session (immutable config and engine). */
    build: string;
    state: SessionStateName;
    pause: PauseInfo | null;
    journal: JournalEntry[];
  };
  /** The committed clock moved, or its state changed: step to the envelope tick. */
  tick: { state: SessionStateName; pause: PauseInfo | null };
  /** Outcome of a `command` (a retry gets the first outcome again). */
  command_result: {
    commandId: string;
    accepted: boolean;
    reason?: RejectReason;
    /** The journal tick the server recorded it at. */
    at?: number;
  };
  /** Any request the server refused outright. */
  error: { reason: RejectReason; message?: string };
}

export type ClientType = keyof ClientPayloads;
export type ServerType = keyof ServerPayloads;
export type MessageType = ClientType | ServerType;
type Payloads = ClientPayloads & ServerPayloads;

export interface Envelope<T extends MessageType = MessageType> {
  v: typeof PROTOCOL_VERSION;
  type: T;
  sessionId: string;
  revision: number;
  tick: number;
  payload: Payloads[T];
}

export type ClientMessage = { [T in ClientType]: Envelope<T> }[ClientType];
export type ServerMessage = { [T in ServerType]: Envelope<T> }[ServerType];

export function envelope<T extends MessageType>(
  type: T,
  sessionId: string,
  revision: number,
  tick: number,
  payload: Payloads[T],
): Envelope<T> {
  return { v: PROTOCOL_VERSION, type, sessionId, revision, tick, payload };
}

const CLIENT_TYPES: readonly string[] = [
  'join',
  'command',
  'journal_upload',
  'status',
  'control',
  'display',
] satisfies ClientType[];
const SERVER_TYPES: readonly string[] = [
  'bootstrap',
  'tick',
  'command_result',
  'error',
] satisfies ServerType[];

export type Parsed<M> = { ok: true; message: M } | { ok: false; reason: RejectReason };

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isTick = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0;

/** Checks the envelope (version, fields, known type); payload fields are left to the receiver,
 *  which validates what it uses. Takes raw text or an already-parsed value. */
function parse<M>(raw: unknown, types: readonly string[]): Parsed<M> {
  let x = raw;
  if (typeof raw === 'string') {
    try {
      x = JSON.parse(raw);
    } catch {
      return { ok: false, reason: 'bad_envelope' };
    }
  }
  if (!isRecord(x)) return { ok: false, reason: 'bad_envelope' };
  if (x.v !== PROTOCOL_VERSION) return { ok: false, reason: 'wrong_version' };
  if (
    typeof x.type !== 'string' ||
    !types.includes(x.type) ||
    typeof x.sessionId !== 'string' ||
    !isTick(x.revision) ||
    !isTick(x.tick) ||
    !isRecord(x.payload)
  )
    return { ok: false, reason: 'bad_envelope' };
  // Checked above: version, a known type, the header fields and an object payload.
  return { ok: true, message: x as M };
}

export const parseClient = (raw: unknown): Parsed<ClientMessage> => parse(raw, CLIENT_TYPES);
export const parseServer = (raw: unknown): Parsed<ServerMessage> => parse(raw, SERVER_TYPES);

/** Shape check for a journaled command payload (the engine validates the command itself). */
export function isJournalEntry(x: unknown): x is JournalEntry {
  return (
    isRecord(x) &&
    isTick(x.tick) &&
    typeof x.commandId === 'string' &&
    x.commandId.length > 0 &&
    x.commandId.length <= 128 &&
    isRecord(x.command) &&
    typeof (x.command as Partial<Command>).op === 'string'
  );
}
