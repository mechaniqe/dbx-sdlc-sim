/* Client-side clock follower for the lockstep clock (docs/07_MULTIPLAYER.md). The server owns
   the tick; a laptop steps its own Lab up to it. After sleep or a reconnect the Lab may be many
   ticks behind: `follow()` catches up in one call (or in bounded bursts) and never waits for
   local input on the way. Beats it passes are returned, so the UI can show them afterwards; the
   server's own pause keeps it from running past a beat the team hasn't seen live. Pure. */
import type { Lab } from '../engine.ts';

export interface FollowResult {
  from: number;
  /** The Lab's tick after following. */
  tick: number;
  /** Beat ticks reached on the way (including `tick` itself if it is one). */
  beats: number[];
  /** The Lab stands on a beat: show it (the server is paused there until the facilitator
   *  resumes, or has resumed already if the Lab was behind). */
  atBeat: boolean;
  /** More steps are needed: `maxSteps` stopped the burst before the server tick. */
  behind: boolean;
  /** The Lab can't step any further (deadline). */
  done: boolean;
}

/** The beat ticks a Lab's config defines: the process beat and the two milestones. */
export function beatTicks(lab: Lab): number[] {
  const t = lab.c.time;
  return [t.process_unlock_tick, t.assistance_unlock_tick, t.agents_unlock_tick];
}

/**
 * Steps `lab` toward `serverTick`, at most `maxSteps` steps in this call (to yield to the UI
 * between bursts). Never steps past the server tick and never rewinds: a Lab ahead of the server
 * (shouldn't happen) is left alone.
 */
export function follow(lab: Lab, serverTick: number, maxSteps = Infinity): FollowResult {
  const from = lab.tick,
    beats = beatTicks(lab),
    passed: number[] = [];
  let steps = 0,
    done = false;
  while (lab.tick < serverTick && steps < maxSteps) {
    if (!lab.step()) {
      done = true;
      break;
    }
    steps++;
    if (beats.includes(lab.tick)) passed.push(lab.tick);
  }
  if (lab.tick >= lab.c.time.deadline_tick) done = true;
  return {
    from,
    tick: lab.tick,
    beats: passed,
    atBeat: beats.includes(lab.tick),
    behind: !done && lab.tick < serverTick,
    done,
  };
}
