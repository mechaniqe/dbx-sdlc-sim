# Roadmap & Backlog

Current build: v0.12.2. Everything here is proposed. It is not a release commitment, and no
calendar dates or staffing estimates are assumed.

## Agent supervision, organization policy and debrief: check in the v0.13 playtests

v0.10.9 made agent supervision visible, and v0.10.10 stopped open requests from blocking people
and from outliving their agent (see [CHANGELOG](../CHANGELOG.md)). v0.11.0 added the
organization policy, v0.12.0 the guided debrief and v0.12.1 the milestone recaps, none yet played
by people. Check in the
v0.13 physical playtests:

- whether supervision coverage is discoverable enough, or needs an earlier prompt (for example in
  the phase 3 announcement);
- whether players notice an agent idling for lack of supervision now that the work flows to
  people instead of stalling;
- whether players find Process › Organization policy, and whether week 2 is the right moment
  for the Process announcement (moved from day 2 in v0.11.1);
- whether the guided debrief (v0.12.0) fits the 9-minute results block, and which of its steps
  start discussion;
- whether the milestone recaps (v0.12.1) leave enough of the 3-minute pauses for the
  announcements and the setup that follows.

## Release validation before any workshop (P0)

- **Testing:**
  - Resolve any historical test assumptions carried forward.
  - ~~Test on the workshop laptops and real Safari~~: done by hand. (Firefox and WebKit also
    pass the automated browser suite since v0.10.11.) The projector is still to check.
  - ~~Complete the interaction regression~~: automated in `test_regression.py` (v0.11.1; see
    [06_QA.md](06_QA.md)). Key screens have visual baselines in all three browser engines since
    v0.10.12.
  - ~~Do representative live runs through all three phases~~: automated in `test_playthrough.py`
    (v0.10.11); still do them by hand on real devices.
- ~~**Human playtests:**~~ done; the feedback is in v0.10.15–v0.10.19 (see
  [CHANGELOG](../CHANGELOG.md)).
- **Balance:** re-evaluate only with evidence. The workload ×1.7 is already applied; don't apply it
  again.
- **Scheduler:** the two responsibility studies found that enabling all responsibilities was not
  dominant, and backup scheduling gave mixed results. Keep the playable scheduler unchanged. Study
  specialist-availability forecasting separately, and validate it before adding any player
  controls.

## Milestones

| Milestone | Scope |
| --- | --- |
| v0.11 | Organization-wide execution/review policies with per-worker overrides (done in v0.11.0); context/readiness and supervision UX: covered by the playtest fixes, further work once concrete gaps are named |
| v0.12 | Guided debrief (done in v0.12.0); milestone recaps before the phase announcements, reusing the debrief's phase sections (done in v0.12.1); selected enterprise events (to be decided) |
| v0.13 | Single-player release candidate, physical playtests (including the supervision and organization-policy questions above), performance profiling |
| v0.14 | Server-authoritative multiplayer foundation: shared clock, scoped commands, replay, recovery, filtered projections |
| v0.15 | Facilitator controls and projector views (ecosystem, live performance, competitive landscape) |
| v1.0 | Workshop readiness after security, load, device and venue rehearsal gates |

## Production backlog

| Priority | Work | Acceptance |
| --- | --- | --- |
| P0 | Playtest and recalibrate the prototype | Shared-seed fixtures and human teams show meaningful trade-offs; no unexplained blockers |
| P0 | Server adapter, authoritative shared clock | Same seed and decisions replay identically; pause freezes all costs and work |
| P0 | Session/join/command protocol and persistence | Validated scoped commands, idempotency, reconnect, crash recovery |
| P0 | Participant projections and responsive web | Real iOS/Android and laptop; no leaked latent state or hidden controls |
| P0 | Facilitator and projector views | Common-tick summaries, milestones, final reveal; legible at full HD |
| P0 | Security, load and venue rehearsal | 6–7 team laptops per session, load test at 16 units; operator recovery and offline fallback |
| P1 | Toolchain migration to Vite + TypeScript, in stages: (1) Vite with plain-JS ES modules, inline `onclick` strings replaced by event delegation, an explicit debug surface for the browser tests, single-file offline build (done in v0.10.12); (2) TypeScript for the engine and models: strict, erasable syntax only so Node runs the `.ts` directly, typed domain, config checked against the types (done in v0.10.13); (3) TypeScript for the UI: every module strict, the DOM-free engine checked separately (done in v0.10.14) | Each stage leaves `node tools/fingerprint.js` unchanged, matches the visual baselines (`test_visual.py`) and passes the full check; the build stays one offline HTML file |
| P1 | Production art and motion | Isometric office, agent modules, accessible fallback, legible state. Optional 3D art only after functional parity |
| P1 | Process extensions | Policy editor, active decommissioning, independent automated runtime queues: only after balance testing |
| P2 | Engine housekeeping: stale config metadata (`quality.random`, `prerequisite_gate`) removed, hard-coded scheduler constants moved into the config's `scheduler` section (done in v0.10.20) | `node tools/fingerprint.js` unchanged |
| — | Optional polish | Continuously modeled room, task-transfer animations, detailed character animation; supervision links need counterpart telemetry first |
| — | Deferred | Historical causal diagnostics, robust forecasts, rolling utilization diagnostics |

**Dependencies:**

- The production protocol follows a frozen engine contract.
- The Vite + TypeScript migration came before more game logic was built (stages 1–3 in
  v0.10.12–v0.10.14), and well before the v0.14 server work, so server and client can share one
  typed engine.
- Deployment needs hosting and data-retention decisions.
- The multiplayer and workshop specs must be read before choosing a server stack.
- The standalone build stays as an offline rehearsal fallback.

## Change control

- **When changing mechanics:**
  - Update config/scenarios, tests and the affected specs together.
  - Bump `VERSION`, and the config's own `version` if the numbers changed.
  - Add a [CHANGELOG](../CHANGELOG.md) entry naming the affected specs, the build and config
    versions, the tests run and the evidence.
  - Rebuild and run `python tools/check.py`.
- **Determinism:** keep seed behavior deterministic. Refactors must leave `node tools/fingerprint.js`
  unchanged and match the visual baselines (`tests/browser/test_visual.py`).
- **Specs:** they describe the current state. Edit them in place rather than appending
  version amendments, and record history in the changelog.
