/* Command journal for the lockstep clock (docs/07_MULTIPLAYER.md, "First stage: facilitator
   clock"). Pure and browser-free like the engine: a unit's run is its config, scenario, seed and
   the commands it made, each stamped with the tick it was made at. Replaying that journal
   rebuilds the Lab, and `digest()` compares two Labs without sending them. */
import { Lab } from '../engine.ts';
import type { BalanceConfig, Command, Scenario } from '../types.ts';

/** One player decision. `tick` is `lab.tick` when it was made: between the step that reached
 *  that tick and the next one, which is where the UI calls `lab.command()`. */
export interface JournalEntry {
  tick: number;
  /** Unique per unit (the client makes it); a retry with the same id is the same command. */
  commandId: string;
  command: Command;
}

/** The scenario a multiplayer unit starts from: no workers, no scripted commands (the team is
 *  hired by journaled commands at tick 0, as in the single-player game). */
export const EMPTY_SCENARIO: Scenario = { id: 'unit', initial_workers: [], commands: [] };

/** Journal entries in apply order: by tick, then in the order they were recorded. */
export function ordered(journal: readonly JournalEntry[]): JournalEntry[] {
  return journal
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.tick - b.e.tick || a.i - b.i)
    .map(x => x.e);
}

/** Applies the entries made at `lab.tick`, in order, starting at `from` in an `ordered()`
 *  journal; returns the index of the first entry not applied. Entries for earlier ticks than the
 *  Lab's are skipped (they can't be applied any more), so a caller must replay from tick 0. */
export function applyAt(lab: Lab, journal: readonly JournalEntry[], from = 0): number {
  let i = from;
  while (i < journal.length && journal[i].tick < lab.tick) i++;
  for (; i < journal.length && journal[i].tick === lab.tick; i++) lab.command(journal[i].command);
  return i;
}

/**
 * Rebuilds a unit's Lab at `target` (default: the deadline): new Lab, then for each tick the
 * commands made at it, then a step, exactly as the live game interleaves them. Commands made at
 * `target` itself are applied, so the result matches a live Lab that stands at `target` with its
 * decisions made. Rejected commands are replayed too: a rejection logs an event, so it is state.
 */
export function replay(
  config: BalanceConfig,
  seed: number,
  journal: readonly JournalEntry[],
  target = config.time.deadline_tick,
  scenario: Scenario = EMPTY_SCENARIO,
): Lab {
  const lab = new Lab(config, scenario, seed);
  const entries = ordered(journal);
  let i = 0;
  for (;;) {
    i = applyAt(lab, entries, i);
    if (lab.tick >= target || !lab.step()) break;
  }
  return lab;
}

/** The Lab's state as JSON, without the config (immutable, shared by every unit and identified
 *  by the build). `restore()` reads it back. */
export function serialize(lab: Lab): string {
  const { c: _config, ...state } = lab;
  return JSON.stringify(state);
}

/** A Lab from `serialize()` output and the config it ran with. The Lab has only `declare`d
 *  fields (all set in the constructor, none initialized by the class), so assigning the parsed
 *  fields to a bare instance restores it without running the constructor. */
export function restore(config: BalanceConfig, json: string): Lab {
  const lab: Lab = Object.create(Lab.prototype);
  Object.assign(lab, JSON.parse(json), { c: config });
  return lab;
}

/** JSON with object keys sorted, so equal state gives equal text whatever the insertion order. */
export function canonicalJson(x: unknown): string {
  if (x === null || typeof x !== 'object') {
    const s = JSON.stringify(x);
    // Mirrors JSON.stringify: undefined and functions inside arrays become null.
    return s === undefined ? 'null' : s;
  }
  if (Array.isArray(x)) return '[' + x.map(canonicalJson).join(',') + ']';
  const o = x as Record<string, unknown>;
  const keys = Object.keys(o)
    .filter(k => o[k] !== undefined && typeof o[k] !== 'function')
    .sort();
  return '{' + keys.map(k => JSON.stringify(k) + ':' + canonicalJson(o[k])).join(',') + '}';
}

/** 64-bit hash (two 32-bit FNV-1a lanes with different seeds and an avalanche) as 16 hex
 *  digits. Synchronous and dependency-free; for comparing states, not for security. */
export function hash64(text: string): string {
  let a = 0x811c9dc5,
    b = 0x01000193 ^ 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 16777619);
    b = Math.imul(b ^ ch, 0x5bd1e995);
    b ^= b >>> 15;
  }
  const mix = (h: number): number => {
    h ^= h >>> 16;
    h = Math.imul(h, 0x7feb352d);
    h ^= h >>> 15;
    h = Math.imul(h, 0x846ca68b);
    return (h ^ (h >>> 16)) >>> 0;
  };
  return (
    mix(a ^ Math.imul(b, 31))
      .toString(16)
      .padStart(8, '0') + mix(b).toString(16).padStart(8, '0')
  );
}

/** A stable digest of the Lab's state (config excluded, see `serialize()`). Two units with the
 *  same digest at the same tick are in the same state. */
export function digest(lab: Lab): string {
  const { c: _config, ...state } = lab;
  return hash64(canonicalJson(state));
}
