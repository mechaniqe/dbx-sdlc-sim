# Current state

Build **v0.10.9** · config 1.2.0 · updated 2026-12-06. A one-page snapshot; details are in the
linked specs. What comes next is in [09_ROADMAP.md](09_ROADMAP.md).

## Implemented

- **Session:**
  - 45-minute workshop format with 24 minutes of active simulation (480 hourly ticks × 3 s).
  - Phases unlock at ticks 120 (AI assistance) and 240 (agents).
  - $145,000 budget. Enterprise Document Portal: ten features in waves of 4/3/3.
  - Detail: [01_GDD.md](01_GDD.md).
- **Workforce:**
  - Up to eight humans (PM, BA, Tech Lead, Developer, QA) with enabled compatible
    responsibilities, not percentage allocations. Execute and verify eligibility are separate, and
    competency affects both work and review.
  - Release authorization is independent and human for high-risk work.
  - Up to four autonomous agents. They need qualified context and human exception supervision, and
    may have separate artifact review.
- **Simulation:**
  - Flow-driven, competency-aware greedy scheduling with continuity.
  - Service demand (coordination, knowledge, supervision), process setup and maintenance, and
    feature dependencies. Deterministic per seed.
  - No regular/backup scheduling control.
  - Detail: [02_SDD.md](02_SDD.md).
- **Interface:**
  - Compact fixed-viewport shell with four tabs: Team, Project, Process, Insights. Compact HUD with
    timeline progress and play/pause icons; activity overlay.
  - Integrated isometric office with four agent devices in phase 3, plus a desk-grid fallback.
  - Two-tab editors for employees (Responsibilities / Working style) and agents (Working style /
    Supervision). Agent supervision requests show why they wait (no qualified supervisor, busy,
    queued, being resolved), with links to assign supervision; activation previews coverage.
  - Random editable unit name at onboarding.
  - Detail: [04_UI_UX.md](04_UI_UX.md).
- **Insights:**
  - Business value, spend trajectory, first releases, lead time, current waiting work, phase
    comparison, quality and costs, actual capacity, competency distribution.
  - Latent defects stay hidden until the final evaluation (not a browser security boundary).
  - Diagnostic thresholds and the economy are provisional.

## Not implemented

- Multiplayer, server, persistence, facilitator and projector views ([07](07_MULTIPLAYER.md),
  [08](08_WORKSHOP.md)).
- Organization-wide AI/verification policies (v0.11).
- The guided debrief.

## Validation

- **Automated:** 7 engine and 8 browser test scripts (plus the build) pass in Chromium emulation.
  See [06_QA.md](06_QA.md).
- **Not yet done:**
  - Firefox and physical devices;
  - a full visual regression;
  - accessibility audit;
  - human playtests.
- Balance is shared-seed simulation only; not validated by humans ([05_BALANCE.md](05_BALANCE.md)).

## Known issues

- **Agent requests block human work too:** while an agent's request is open, no human can take
  that stage of the feature, and the request survives the agent's deactivation. This is
  existing engine behavior, now visible in the UI; whether it is intended needs a design decision
  (see [09_ROADMAP.md](09_ROADMAP.md)).
- **Stale config metadata and hard-coded scheduler constants:** see [02_SDD.md](02_SDD.md), "Known
  divergences".
