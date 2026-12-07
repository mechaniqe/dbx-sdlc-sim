# Multiplayer Architecture (proposed)

**Status: planned, not implemented.** Build v0.11.0 is standalone single-player. This document
keeps the original v1.0 TDD's architecture proposal, updated for the current engine. That TDD is
not in this repository; its old engine command mapping and baseline version are superseded.

## First stage: facilitator clock (lockstep)

The first goal is to keep every team at the same point in the session. Teams that forget to press
Play, or resume late, must not drift apart. A shared clock is enough for that. Full server
authority (below) comes later, only if participants join on their own devices.

- **Clock:** the server owns the tick. Each laptop runs its own `Lab` and calls `step()` once per
  tick the server sends. Synced sessions have no local Run/Pause or speed control.
- **Commands:** decisions still go through `lab.command(...)` on the laptop and apply at the next
  tick boundary. Each laptop uploads its journal of `{ tick, commandId, command }`.
- **Catch-up:** a laptop behind the server (sleep, reconnect) steps quickly up to the server's
  tick. The seeded engine makes the result identical to an uninterrupted run.
- **Pauses:** the day-2 process beat (tick `hours_per_day`) and the milestone announcements (ticks
  120 and 240) are global pauses. Teams can still make their choice or press Done, which shows as
  acknowledged on the facilitator screen. Only the facilitator resumes, for everyone at once.
- **Facilitator view:** every unit's reported tick, connection and acknowledgement state, so
  stragglers are visible before resuming.
- **Results:** the server replays each journal (config, scenario, seed) to verify the reported
  metrics and to produce the final report.

## Full server authority (later)

- **Engine:** wrap the pinned current engine as a server-authoritative unit service. There is one
  `Lab` per delivery unit, all with the same immutable config and shared seed.
- **Clock:** a global clock; the facilitator controls pause and milestone unlocks.
- **Clients:** separate participant, facilitator and read-only projector clients. No client
  simulates authoritative progress.
- **Transport:** HTTPS for join/bootstrap/reports; WebSocket for committed state and commands.
- **Server-owned records:**
  - IDs and unit identity;
  - phase telemetry and the accepted-command audit record;
  - final-only disclosure of latent defects.

## Session lifecycle

| State | Behavior |
| --- | --- |
| PREP | Join with an alias and get a unique unit credential; configure the team; mark ready |
| RUNNING | The facilitator starts global ticks; accepted commands apply at tick boundaries |
| PAUSED | No simulated work and no recurring charges; resume from the committed tick |
| Milestones | Day 2 (process beat) and ticks 120 and 240: pause globally, unlock capabilities, collect team acknowledgements; only the facilitator resumes |
| FINISHED | Deadline or explicit early finish; label the report incomplete if applicable |

The active roster locks at launch. Late joins are observer-only (proposed; the config already
carries `late_join: "observer_only"`).

## Command and recovery contract

Versioned envelope: `{ v, type, sessionId, revision, tick, payload }`.

| Message | Purpose |
| --- | --- |
| join/bootstrap | Return a scoped credential and the authorized latest state |
| command | Submit a `commandId`, the unit revision and an allowed action payload |
| command result | Acknowledge or reject, with reason and committed revision |
| snapshot/update | Publish the common committed tick and a filtered projection |
| facilitator control | Scoped start/pause/resume/display/export actions |

- `commandId` makes commands idempotent: a retry returns the existing outcome.
- A separate management revision rejects stale conflicting edits.
- Map the process and authorization commands explicitly.
- **Persistence:** keep an accepted-command journal and commit each tick atomically.
- **On crash:** restore the matching engine/config version and pause. Don't skip ticks or catch up
  on wall time.
- **On reconnect:** return the latest committed snapshot and command outcomes.
- Test round-trip serialization of process, knowledge and approval state, as well as workers,
  features and defects.

Exact wire schemas, the persistence adapter and hosting remain implementation decisions.

## Projections and security

- **Participants** see only their own authorized state.
- **The shared display** gets observed aggregates only: no latent defects, seed or private
  policies. The current metrics include latent-derived quality; separate observed reliability from
  the final true-quality reveal.
- **Identity:** a team alias and a random credential; no personal data needed. Server-side name
  uniqueness is required, since local name suggestions don't guarantee it.
- **Validation and transport:**
  - scoped tokens;
  - server-side validation of competency, phase, risk scope, authorization, budget and payload
    limits;
  - origin checks, TLS and rate limits.
- The read-only display cannot advance the simulation.

## Operations

- Use immutable builds, backups and rollback between sessions. Keep the standalone build as an
  offline fallback.
- Still to confirm:
  - hosting;
  - persistence technology;
  - asset production;
  - privacy and retention policy.

## Acceptance targets (from the original TDD; unvalidated)

- 60 simultaneous participants; load test at 100.
- p95 tick + commit under 500 ms.
- Reconnect within 5 s of network restoration.
- Verified token scope, cross-unit isolation, deterministic replay and hidden-state filtering.

## Delivery gates

1. Engine conformance and balancing.
2. Deterministic replay.
3. Protocol and security tests.
4. Shared clock, phases and crash recovery.
5. Responsive real-device tests.
6. Facilitator rehearsal and load test.
7. Human playtest.

Publish only once all P0 gates pass. Before choosing a server stack, read
[02_SDD.md](02_SDD.md) "Known divergences" and [08_WORKSHOP.md](08_WORKSHOP.md).
