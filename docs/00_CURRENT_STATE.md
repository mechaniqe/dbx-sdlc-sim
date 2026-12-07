# Current state

Build **v0.12.1** · config 1.2.2 · updated 2026-12-07. A one-page snapshot; details are in the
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
  - Onboarding beats: only Team before launch; Process opens in week 2 with its own
    announcement; each AI phase opens with a recap of the phase that just ended, then its
    announcement, after which only Team is open until the players make an AI choice or press
    Done.
  - Integrated isometric office with four agent devices in phase 3, plus a desk-grid fallback.
  - Organization-wide working style (execution and review per activity) in Process; employees
    follow it unless they set their own for an activity.
  - Tabbed editors for employees (Responsibilities / Working style) and agents (Working style /
    Supervision). Agent supervision requests show why they wait (no qualified supervisor,
    queued, starting next hour, being resolved), with links to assign supervision; activation previews coverage.
  - Random editable unit name at onboarding.
  - Detail: [04_UI_UX.md](04_UI_UX.md).
- **Insights:**
  - Business value, spend trajectory, first releases, lead time, current waiting work, phase
    comparison, quality and costs, actual capacity, competency distribution.
  - Latent defects stay hidden until the final evaluation (not a browser security boundary).
- **Guided debrief:** opens at the deadline. Five steps, each with a discussion prompt from the
  workshop guide: outcome, where work waited, what AI changed by phase (with defects by
  production method), what review and supervision cost, reflection. Built from recorded data
  only; the JSON export carries the same numbers. Detail: [04_UI_UX.md](04_UI_UX.md),
  [08_WORKSHOP.md](08_WORKSHOP.md).
- **Milestone recaps:** at ticks 120 and 240, before the announcement, a look back at the phase
  that just ended (delivery, then waiting work or review and supervision), using the debrief's
  phase sections; nothing hidden is revealed early.
  - Diagnostic thresholds and the economy are provisional.

## Not implemented

- Multiplayer, server, persistence, facilitator and projector views ([07](07_MULTIPLAYER.md),
  [08](08_WORKSHOP.md)).
- Enterprise events (v0.12, not yet decided; [09](09_ROADMAP.md)).

## Validation

- **Automated:** 12 engine and 18 browser test scripts (plus the build) pass. The browser suite
  passes in Chromium, Firefox and WebKit (emulated viewports), including UI-driven live runs of
  three strategies through all three phases, an interaction regression that clicks every control
  and dialog link at each stage of a run, and a visual regression of the key screens against
  baseline screenshots. See [06_QA.md](06_QA.md).
- **Done by hand:** real Safari and the workshop laptops; human playtests, whose feedback is in
  v0.10.15–v0.10.19.
- **Not yet done:**
  - the projector;
  - accessibility audit.
- Balance is shared-seed simulation only; not validated by humans ([05_BALANCE.md](05_BALANCE.md)).

## Known issues

- Divergences from the original SDD: see [02_SDD.md](02_SDD.md), "Known divergences".
