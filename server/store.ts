/* Persistence for the session server: the whole server state as one JSON file, written
   atomically (temp file + rename) at every tick boundary and after every accepted change. A
   restart reads it back; a session that was running comes back PAUSED at the same tick. */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Verification } from '../src/net/console_view.ts';
import type { Display } from '../src/net/projection.ts';
import type { Session } from '../src/net/session.ts';

export const STORE_FORMAT = 1;

export interface Stored {
  format: typeof STORE_FORMAT;
  /** Engine + config identity the session ran with (see `buildId`). */
  build: string;
  seed: number;
  createdAt: string;
  session: Session;
  /** SHA-256 of the facilitator token (tokens themselves are never stored). */
  facilitatorHash: string;
  /** unitId → SHA-256 of the unit credential. */
  unitHashes: Record<string, string>;
  verification: Record<string, Verification>;
  /** SHA-256 of the read-only projector token (absent in state files from before it). */
  projectorHash?: string;
  /** The projector's view and whether the final reveal happened. */
  display?: Display;
}

export function load(file: string): Stored | null {
  if (!existsSync(file)) return null;
  const x = JSON.parse(readFileSync(file, 'utf8')) as Stored;
  if (x.format !== STORE_FORMAT) throw new Error(`${file}: unknown state format ${x.format}`);
  return x;
}

export function save(file: string, state: Stored): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  writeFileSync(tmp, JSON.stringify(state));
  try {
    renameSync(tmp, file);
  } catch {
    // Windows can refuse the replace while a scanner holds the file; write in place instead.
    writeFileSync(file, JSON.stringify(state));
  }
}

/** Deletes a state file. Nothing is retained between sessions (docs/07_MULTIPLAYER.md). */
export function discard(file: string): void {
  rmSync(file, { force: true });
}
