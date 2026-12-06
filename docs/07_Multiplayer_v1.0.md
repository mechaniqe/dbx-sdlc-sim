# Multiplayer Architecture Specification

## Current revision — v0.10 (supersedes earlier conflicting statements)

v0.10 remains standalone. Future server must own phase telemetry, accepted command audit records and final-only disclosure of latent defects; no change to implementation status.


The AI-powered SDLC | Document v1.0 | Prototype v0.9.1

Status: Planned / proposed; not shipped.

## Planned architecture
Retain original TDD as architectural proposal, with these updates: wrap pinned current engine as a server-authoritative unit service; one Lab per delivery unit with identical immutable config/shared seed; global clock with facilitator-controlled pause and milestone unlock. Separate participant, facilitator and read-only projector clients. HTTPS for join/bootstrap/reports, WebSocket for committed state and commands. Define versioned envelope {v,type,sessionId,revision,tick,payload}; commandId for idempotency, separate management revision for conflicting edits, server-owned IDs and unit identity. Map new process and authorization commands explicitly. Persist accepted command journal and atomic tick commits, restore matching engine/config and pause on recovery; no wall-clock catch-up. Test round-trip serialization of process/knowledge/approval state as well as workers/features/defects.

## Projections and security (planned)
Participant sees own authorized state; shared display receives only observed aggregates, not latent defects, seed or private policies. Current metrics expose latent-derived quality; filter and distinguish observed reliability from final true-quality reveal. Team alias and random credential, no personal data required. Scoped tokens, server validation of competency, phases, risk scope, authorizations, budget, payload limits; origin checks, TLS and rate limits. Read-only display cannot advance simulation. No client simulation of authoritative progress. Reconnect returns latest committed snapshot and command outcomes.

## Production visual/operations target
Participant responsive isometric workspace with desk-grid alternative; facilitator controls session lifecycle; projector ecosystem, live performance and competitive landscape. Original TDD proposes 60 simultaneous participants, load test 100, p95 tick+commit <500 ms and reconnect within 5 s on restored connection; targets not yet validated. Hosting, persistence technology, asset production and privacy retention policy require confirmation. Use immutable builds, backups and rollback between sessions. Keep local standalone as offline fallback.

## Delivery gates
Engine conformance and balancing; deterministic replay; protocol/security tests; shared clock/phase and crash recovery; responsive real-device tests; facilitator rehearsal and load test; human playtest; publish only once P0 gates pass. Original TDD has more detailed proposed protocol and operations; supersede its old engine command mapping and baseline version.

## Proposed session lifecycle
PREP: join with alias, assign unique unit credential, configure team and mark ready. RUNNING: facilitator starts global ticks; accepted commands apply at boundaries. PAUSED: no simulated work or recurring charges; resume from committed tick. Milestones at 120 and 240 prompt facilitator and unlock capabilities. FINISHED: deadline or explicit early finish, report labeled incomplete if applicable. Lock active roster at launch; late joins observer-only (proposed).

## Proposed command and recovery contract
| Message | Purpose |
|---|---|
| join/bootstrap | Return scoped credential and authorized latest state |
| command | Submit commandId, unit revision and allowed action payload |
| command result | Acknowledge or reject with reason and committed revision |
| snapshot/update | Publish common committed tick and filtered projection |
| facilitator control | Scoped start/pause/resume/display/export actions |

Reject stale conflicting edits; idempotently return existing command outcome for retries. Persist journal and atomic tick commits. On crash restore matching version and pause, without skipping ticks or catching up wall time. Exact wire schemas, persistence adapter and hosting remain implementation decisions.

## Acceptance
60 simultaneous participants target; load test 100. Proposed p95 tick+commit below 500 ms, reconnect below 5 seconds after network restoration. Verify token scope, cross-unit isolation, replay and hidden-state filtering. These are not delivered or measured production capabilities.

## Source and precedence
Consolidated from the v0.9.1 documentation pack, historical v1.0 GDD/SDD/TDD and UI/UX handoff, and v0.9.1 release notes. Current code and configuration govern implemented behavior; the current specifications govern approved design intent. Numerical values are provisional. Historical material is retained for traceability, not as an active specification.


## v0.10.8 revision — current implementation

Name suggestions in v0.10.8 are local and do not guarantee unique names across sessions; server-side identity/uniqueness remains future multiplayer work.
