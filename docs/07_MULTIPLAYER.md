# Multiplayer Architecture (proposed)

**Status: lockstep server built, game not hooked up.** Build v0.11.1 is standalone
single-player. The first stage's session server, facilitator console and read-only projector
exist (`server/`, see [server/README.md](../server/README.md)); the game doesn't follow the
server clock yet. This
document keeps the original v1.0 TDD's architecture proposal, updated for the current engine. That TDD is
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
- **Pauses:** the week-2 process beat (tick `process_unlock_tick`, 40) and the milestone announcements (ticks
  120 and 240) are global pauses. Teams can still make their choice or press Done, which shows as
  acknowledged on the facilitator screen. Only the facilitator resumes, for everyone at once.
- **Facilitator view:** every unit's reported tick, connection and acknowledgement state, so
  stragglers are visible before resuming.
- **Results:** the server replays each journal (config, scenario, seed) to verify the reported
  metrics and to produce the final report.
- **Projector:** the server's own replays of the journals, advanced to a common tick as decisions
  arrive, feed a filtered projection for the shared display (below, "Projections and
  security").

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
| Milestones | Week 2 (process beat, tick 40) and ticks 120 and 240: pause globally, unlock capabilities, collect team acknowledgements; only the facilitator resumes |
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
| facilitator control | Scoped start/pause/resume (`control`) and projector view/final reveal (`display`); export over HTTP |

- `commandId` makes commands idempotent: a retry returns the existing outcome.
- A separate management revision rejects stale conflicting edits.
- Map the process and authorization commands explicitly.
- **Persistence:** keep an accepted-command journal and commit each tick atomically.
- **On crash:** restore the matching engine/config version and pause. Don't skip ticks or catch up
  on wall time.
- **On reconnect:** return the latest committed snapshot and command outcomes.
- Test round-trip serialization of process, knowledge and approval state, as well as workers,
  features and defects.

The lockstep stage's wire schemas are `src/net/protocol.ts`; transport and persistence are in
`server/` (below). Full server authority would revisit both.

## Lockstep groundwork (`src/net/`)

Pure, browser-free modules for the facilitator clock, checked by `tsconfig.engine.json` and not
yet used by the game:

- `journal.ts`: journal entry `{ tick, commandId, command }` (`tick` is `lab.tick` when the
  decision was made); `replay(config, seed, journal, target)` rebuilds a unit's Lab; `digest(lab)`
  hashes its state (canonical JSON, config excluded); `serialize`/`restore` round-trip it.
- `protocol.ts`: the versioned envelope and message payloads (join/bootstrap, tick, command,
  journal upload, command result, status report with acknowledgement, facilitator control).
- `session.ts`: PREP → RUNNING ⇄ PAUSED → FINISHED; ticks only while running; auto-pause at
  `process_unlock_tick` and the two unlock ticks; per-unit acknowledgements; facilitator-only resume;
  `commandId` dedupe; stragglers by last reported tick.
- `follower.ts`: steps a Lab to the server tick, in capped bursts, reporting the beats it passes.
- `console_view.ts`: the facilitator console's view (clock, phase, per-unit tick, connection,
  acknowledgement, straggler and verification status, the projector's view), built by the
  server from the session.
- `projection.ts`: the projector's view. `advance()` brings a unit's replayed Lab to a target
  tick incrementally (same result as `replay()`, re-replaying only when an upload lands before
  the Lab's tick); `commonTick()` is the tick every team is compared at; `projection()` builds
  the filtered `Projection`; `setView()` holds the display rules (the reveal needs a finished
  session and sticks).
- `results.ts`: the session's results for export (`ResultsExport`, full metrics, phases, roster
  and journal per team) and `resultsSummary()`, a Markdown summary.

## Session server and facilitator console (`server/`)

A plain Node server (type stripping, `ws`) around `session.ts`; details in
[server/README.md](../server/README.md). One in-memory session, created from the facilitator
console; teams join over HTTP in PREP (unique alias, random credential) and then use a
WebSocket (`bootstrap` on connect, `tick`, `command_result`; `command`, `journal_upload`,
`status` with acknowledgement). The tick timer runs only while RUNNING, at `seconds_per_tick`.
State and journals go to a JSON file at every tick boundary; a restart comes back PAUSED at the
same tick. At the finish the server replays every journal and compares digests. The console
(`src/facilitator.html`, its own Vite build, served at `/`) shows the clock and phase, the
controls and each team's tick, connection, acknowledgement, straggler and verification status.
It also switches the projector's view, triggers the final reveal, hands out the projector link
and downloads the results (JSON and a Markdown summary); starting a new session warns that it
discards everything. The projector (`src/projector.html`, built with `--mode projector`, served
at `/projector`) holds a read-only token and renders the server's projections.
`server/sim_client.ts` provides fake teams (and a projector client) for rehearsals and
`server/test_integration.ts`.

Tests: `tests/engine/test_lockstep.js` (replay equals live play across scenarios × seeds, bursts
equal single steps, JSON round-trip at several ticks continues to the same digest),
`test_session.js` and `test_projection.js` (incremental replay equals full replay, the common
tick, display rules, the hidden-state filter, the export); `tests/browser/test_projector.py`
renders every projector view at 1920×1080 and 1366×768. A full digest of a finished Lab takes under 1 ms (about 27 KB of JSON).

### Engine gaps

Found while building the groundwork; none is fixed yet (the engine and UI are frozen for v0.11):

- **Snapshot/restore isn't an engine API.** `journal.ts` restores by assigning parsed JSON to a
  bare `Lab` instance, which works only because every field is `declare`d and set in the
  constructor. It round-trips today (tested at ticks 0, 8, 41, 130 and 300), but a class field
  initializer, a `Map`/`Set` or a non-JSON number in Lab state would silently break it. Give
  `Lab` its own `toJSON()`/`Lab.restore(config, json)` and keep the round-trip test.
- **`hire()` copies every command field into the worker.** A hired worker keeps `op: 'hire'`, and
  a scripted hire also keeps `tick`, so the same team reached through `scenario.commands` and
  through live `lab.command()` digests differently (behavior is identical). `hire()` should pick
  the `WorkerSpec` fields.
- **Commands at the deadline.** `Lab.command()` accepts most commands at tick 480 (only
  `queue_process` checks the deadline); the UI blocks them with `end()`. The session rejects
  journal entries at or after the deadline; the engine should too.
- **Beat ticks live in two places.** `app.ts` `advance()` hard-codes the beats (process beat and
  unlock ticks); `session.ts` `beatsFrom()` and `follower.ts` `beatTicks()` derive the same list
  from config. Move it to one shared helper (or a config list) when `app.ts` is next open.
- **Build identity on the client.** The server sends `build` = `VERSION` +
  `hash64(canonicalJson(config))` (`server/server.ts` `buildId`) in `bootstrap`; the game must
  compute the same and refuse a mismatch once it is hooked up.
- **Hooking `app.ts` to the follower (after v0.11 lands).** Replace the `setInterval` →
  `advance(1)` loop with `follow(lab, serverTick)` on each `tick` message; create the Lab from
  `EMPTY_SCENARIO` with the session seed; give every `lab.command()` in `actAll()` and the launch
  hires a `commandId` and upload it as a journal entry (rejected ones too: a rejection is logged
  state); turn the beat dialogs' "continue" into an acknowledgement, with resume left to the
  facilitator; on reload, `replay()` the bootstrap journal, then follow.

## Projections and security

- **Participants** see only their own authorized state.
- **The shared display** gets observed aggregates only: no latent defects, seed or private
  policies. The engine's `metrics()` mixes latent-derived numbers in (`quality`, `escaped`,
  `critical` count undetected defects), so `projection.ts` never forwards `metrics()`: it copies
  the observable fields one by one (delivered value, releases, spending, value per $10k, lead
  time, incidents, detected and open found defects, rework) and computes **observed
  reliability** = 100 × (1 − incidents ÷ released), floored at 0. The roster is counts of people
  by role, agents by stage and function, and running process automations: no allocations,
  execution methods, review policies or approvers. No seed, journals or digests.
- **Final reveal:** the hidden metrics (final quality, escaped and critical defects, defects never
  detected) join the projection only after the facilitator's reveal, which the server accepts
  only once the session finished; it can't be taken back.
- **Common tick:** teams are compared at the lowest tick reached by the teams keeping up
  (stragglers show as catching up, with their own tick), never above the committed clock. The
  projection is rebuilt at most once a second, and only while a projector is connected.
- **Checked by** `test_projection.js`: no hidden key anywhere in a projection before the reveal,
  and changing only undetected defects (severity, an extra one) leaves the projection identical
  while it changes `metrics()`. The integration test checks every projection streamed during a
  run.
- **Remaining leak (engine):** delivered value and incidents are observed outcomes, but an
  incident is the engine's weekly draw against the latent defects, so incident counts reflect
  hidden quality probabilistically. That is the game's design (production finds defects), not
  a filter gap. The weekly `lab.history` snapshots are whole `metrics()` objects, latent fields
  included; the projection takes only their tick, value and spending.
- **Identity:** a team alias and a random credential; no personal data needed. Server-side name
  uniqueness is required, since local name suggestions don't guarantee it.
- **Validation and transport:**
  - scoped tokens;
  - server-side validation of competency, phase, risk scope, authorization, budget and payload
    limits;
  - origin checks, TLS and rate limits.
- The read-only display cannot advance the simulation: the projector token gets
  `not_facilitator` for every message it sends and 401 from every facilitator endpoint. A new
  projector link (`POST /api/projector`) disconnects the old one.

## Operations

- **Hosting:** a plain Node server (Node ≥ 22.18, `server/index.ts`) on Fly.io or Render, one
  instance with a persistent volume (`Dockerfile`, `fly.toml`, `render.yaml`; health check
  `/healthz`, port from `PORT`). The platform terminates TLS. Static pages (the game) can be
  served anywhere; list their origin in `ALLOWED_ORIGINS`.
- **Persistence:** one JSON state file on the volume, written atomically at every tick boundary
  and after every accepted change. Tokens are stored only as hashes.
- Use immutable builds, backups and rollback between sessions: deploy only between workshops (a
  new build refuses an unfinished session of the previous one). Keep the standalone build as an
  offline fallback.
- **Scale:** one session of 6–7 team laptops at a time (the server caps a session at 16 units).
- **Retention:** nothing is kept between sessions. Creating a new session replaces the previous
  one entirely (journals, verification, tokens); a finished session left by an older build is
  deleted at startup. Export results before starting the next session.
- **Projector views:** built on the facilitator console, reading the same server state (see
  [08_WORKSHOP.md](08_WORKSHOP.md), "Projector and facilitator tools").
- Still to confirm: asset production.

## Acceptance targets (unvalidated)

- 6–7 team laptops per session; load test at 16 units (the server's cap).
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
