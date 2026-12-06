# Production Roadmap & Backlog

## v0.10.5 — Workforce configuration and compact workspace (supersedes earlier conflicting UI descriptions)

Employee configuration is a two-tab Responsibilities / Working style editor with shared draft, conditional activity cards, phase-gated policy options and one Save/Cancel footer. Staffing removal is in the worker inspector action menu, with confirmation. Autonomous agent slots remain separate. Desktop HUD uses one row at widths >=1100px, two rows at smaller widths; portrait HUD combines metrics and launch/pause control on its second row. Redundant office title, occupancy label and human-zone heading are hidden; icon-only grid toggle retains accessible name and tooltip. Human/agent overview controls and status chips remain. Notices use a transient six-second overlay. No simulation or balance changes. Measured office SVG scale at 1366x768: 0.986 to 1.457; at 320x568: 0.366 to 0.613; at 390x844 unchanged due to width constraint. Chromium seven-viewport regression passed before notice refinement; latest editor, agentic policy and three desktop wheel regressions passed; final general rerun interrupted after five desktop passes. Physical devices and Firefox remain unverified.


## v0.10.4 update (supersedes conflicting earlier text)

v0.10.4 UI-only hotfix complete. Continue playtest; backup scheduling remains experimental.

## Current revision — v0.10.3 (supersedes conflicting earlier text)

v0.10.3 competency-use analytics implemented. Regular/backup test completed; defer UI adoption pending forecast-aware backup dispatch experiments and playtest. Keep v0.10.2 scheduler and provisional balance. Prioritize player playtest and v0.11 AI operating model when ready.


## Current revision — v0.10.2

v0.10.2 feedback cockpit implemented before human playtests. Historical causal diagnostics and robust forecasts remain deferred; proceed with provisional v0.10 balance validation.


## Current revision — v0.10 (supersedes earlier conflicting statements)

v0.10 implemented provisional balancing, performance metrics, waiting-work diagnostics and phase/decision telemetry. Next validate with human playtests and held-out seeds; then consider organization-wide AI policies and context readiness (v0.11). Advanced rolling utilization diagnostics, rich debrief, events and multiplayer remain planned.


The AI-powered SDLC | Document v2.0 | Prototype v0.9.1

Status: Planned delivery backlog; not a release commitment.

## Prioritized backlog
| Priority | Work | Acceptance |
|---|---|---|
| P0 | Freeze current prototype baseline; playtest and recalibrate | Shared-seed fixtures and human teams show meaningful tradeoffs; no unexplained blockers |
| P0 | Server adapter, authoritative shared clock | Same seed/decisions replay identically; pause freezes all costs and work |
| P0 | Session/join/command protocol and persistence | Validated scoped commands, idempotency, reconnect, crash recovery |
| P0 | Participant projections and responsive web | Real iOS/Android, laptop; no leaked latent state or hidden controls |
| P0 | Facilitator and projector views | Common-tick summaries, milestones, final reveal; legible full HD |
| P0 | Security, load and venue rehearsal | 60 participants target, 100 load test; operator recovery and offline fallback |
| P1 | Production art and motion | Isometric office, agent modules, accessible fallback and legible state |
| P1 | Process extensions | Consider policy editor, active decommissioning, independent automated runtime queues only after balance testing |

Dependencies: production protocol follows frozen engine contract; final deployment requires hosting and retention decisions. Older Development_Backlog.md is historical. No production release dates or staffing estimates have been assumed.

## Release sequence (proposed)
1. Baseline sign-off: review v2.0 docs against v0.9.1, resolve stale config metadata and tune only after playtesting.
2. Engine/server foundation: freeze interface, deterministic snapshots and journal, shared clock, command validation.
3. Participant and operator integration: join, reconnect, projections, milestone controls, export.
4. Projector and presentation: ecosystem, performance and comparative landscape; optional 3D art after functional parity.
5. Readiness: security, real-device, load and venue rehearsal.

## Change control
Each change should name impacted specifications, implementation version, configuration revision, regression tests and owner. No calendar commitment or staffing estimate is assumed. Historical documents are non-authoritative.

## Source and precedence
Consolidated from the v0.9.1 documentation pack, historical v1.0 GDD/SDD/TDD and UI/UX handoff, and v0.9.1 release notes. Current code and configuration govern implemented behavior; the current specifications govern approved design intent. Numerical values are provisional. Historical material is retained for traceability, not as an active specification.

## v0.9.2 implementation update
Completed office SVG redesign, status/role labels, task progress where available, selection/vacancy indicators, workforce summary, process operational indicators, AI-assignment badge, agent card styling and restrained running-state animation. Production sprites/3D, arrival/release effects and separate infrastructure scene remain future polish. Next proposed milestone remains v0.10 balancing, metrics and bottleneck diagnostics, subject to user approval.

## v0.9.3 compact office amendment
Completed v0.9.3 reduction in human workstation text density with contextual disclosure and compact desk grid. Next proposed milestone remains v0.10 balancing and diagnostics.


## v0.9.4 implementation update

Presentation-only change. Preserves v0.9.3 compact role/status tags, controls and layout. Adds staggered flooring, window mullions, plant, contact shadows, monitor stands and screen details, chair arms, mugs, character color variation and glasses, and isometric SVG rack illustrations on AI cards. No external assets or runtime dependencies. Still procedural SVG, not custom rendered sprites or a full server-room scene.

Validation: test_office.py (3 viewports), test_desktop.py (7 viewports), test_racks.py (desktop and portrait, four activated agents) passed in Chromium. Engine, balance and scenarios byte-identical to v0.9.3; engine tests not rerun. Physical device testing outstanding.

## v0.9.5 implementation update

v0.9.5 implements custom offline-rendered sprite assets and an interactive server room. Retains fixed-viewport layouts and compact overlays. Production DCC art and animated character rigs remain optional future polish; next substantive milestone remains simulation balance and performance.


## v0.9.6 dynamic office implementation amendment

Completed v0.9.6 dynamic office visual pass: alternate poses, monitor and agent activity lighting, operational process indicators and release feedback. Preserve compact UI. Outstanding: physical-device verification, complete visual-state coverage, detailed character animation if justified, performance profiling. Next proposed major milestone remains v0.10 simulation balance and performance.


## v0.9.7 hybrid workspace amendment

Hybrid overview implemented in v0.9.7. A continuously modeled room and transfer animations remain optional future polish; supervision links require explicit counterpart telemetry. Next priority remains simulation balance and performance.


## v0.10.2 revision

v0.10.2 competency-based workforce implemented; next step human playtesting and independent seed validation before v0.11.

## v0.10.6 — Compact HUD and scene controls

Desktop widths at or above 850 px use one HUD row; narrower layouts retain two. The calendar displays week/day/hour and a native progress indicator of elapsed ticks out of 480. Launch and Resume use the same play icon, Pause uses a pause icon; accessible names identify the action. Budget, Features and Delivery retain existing metric definitions. Office focus and Activity buttons are icon-only overlays; overview and workstation focus are shown in the agentic phase. The underlying engine and balancing are unchanged.

Validation: targeted Chromium tests passed at 1366×768, 820×700, 667×375, 390×844 and 320×568, including launch/pause/resume, activity dialog, elapsed progress at tick 240 and all hybrid focus modes. Full regression, Firefox and physical devices not yet tested for this revision.


## v0.10.8 revision — current implementation

v0.10.7 integrated office/four-agent cap and v0.10.8 name randomizer implemented. Next major milestone remains organization-wide AI and verification policy.
