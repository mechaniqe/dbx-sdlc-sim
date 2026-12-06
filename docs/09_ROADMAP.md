# Roadmap & Backlog

Current build: v0.10.8. Everything here is proposed. It is not a release commitment, and no
calendar dates or staffing estimates are assumed.

## Next: v0.10.9, agent supervision feedback (P0)

**Problem (from user playtest):**

- The Analysis agent was active, but the Search, Approvals and Reporting agents stayed
  context-blocked.
- Agent review was set to "independent qualified human".
- Screenshots are in `reference/playtest-feedback/`.

**Engine behavior:** clearing a clarification request needs an eligible human holding the
**supervision** service. Independent artifact review is a separate mechanism. For Analysis, the
config permits BA (1.0), PM (0.75) and QA (0.50) at the minimum competency of 0.50; TL and DEV
cannot supervise it. The screenshots don't show whether supervision was unassigned or just busy.

**Scope:**

1. Show outstanding clarification requests and the affected features. Distinguish "no qualified
   supervisor" from "qualified supervisor busy". Derive eligibility from the actual config and
   engine state, not from static profession labels.
2. Show supervision coverage when activating or configuring agents. Link to the relevant employee
   inspector and configuration without bypassing responsibility validation.
3. Modernize the agent Working-style UI to match the human editor where it applies. Keep the
   agent-specific constraints, independent human review, phase availability and governance. Make
   deactivation a separate action from policy editing.
4. Add regression tests for each of these cases:
   - no qualified supervisor;
   - an assigned qualified supervisor resolves the request;
   - a busy qualified supervisor;
   - a supervisor below threshold or with unrelated competency;
   - independent review still pending after clarification;
   - no fifth agent;
   - mobile interaction.

   Each test must verify that real progress resumes once the request is cleared.

**Constraints:** no automatic supervision, hidden extra capacity or artificial penalties unless
separately approved. Don't conflate clarification with review or QA, and don't infer collaboration
pairs without real telemetry.

## Release validation before any workshop (P0)

- **Testing:**
  - Resolve any historical test assumptions carried forward.
  - Test on real desktop and mobile devices and in Firefox.
  - Complete the visual and interaction regression (see [06_QA.md](06_QA.md)).
  - Do representative live runs through all three phases.
- **Human playtests:** with conventional automation, selective AI assistance, and a lean governed
  hybrid. Check bottlenecks, quality, cost, competency trade-offs, discoverability and pace. No
  artificial AI wins.
- **Balance:** re-evaluate only with evidence. The workload ×1.7 is already applied; don't apply it
  again.
- **Scheduler:** the two responsibility studies found that enabling all responsibilities was not
  dominant, and backup scheduling gave mixed results. Keep the playable scheduler unchanged. Study
  specialist-availability forecasting separately, and validate it before adding any player
  controls.

## Milestones

| Milestone | Scope |
| --- | --- |
| v0.11 | Organization-wide execution/review policies with per-worker overrides; validated context/readiness and supervision UX |
| v0.12 | Onboarding and milestone transitions, selected enterprise events, guided debrief |
| v0.13 | Single-player release candidate, physical playtests, performance profiling |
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
| P0 | Security, load and venue rehearsal | 60 participants target, 100 load test; operator recovery and offline fallback |
| P1 | Production art and motion | Isometric office, agent modules, accessible fallback, legible state. Optional 3D art only after functional parity |
| P1 | Process extensions | Policy editor, active decommissioning, independent automated runtime queues: only after balance testing |
| P2 | Engine housekeeping | Remove stale config metadata (`quality.random`, `prerequisite_gate`); move hard-coded scheduler constants into config |
| — | Optional polish | Continuously modeled room, task-transfer animations, detailed character animation; supervision links need counterpart telemetry first |
| — | Deferred | Historical causal diagnostics, robust forecasts, rolling utilization diagnostics |

**Dependencies:**

- The production protocol follows a frozen engine contract.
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
  unchanged.
- **Specs:** they describe the current state. Edit them in place rather than appending
  version amendments, and record history in the changelog.
