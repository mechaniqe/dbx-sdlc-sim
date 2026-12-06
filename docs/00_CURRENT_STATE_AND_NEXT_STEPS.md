# Current state and local development priorities

Handoff date: 2026-12-06. This newly compiled guide supplements, not replaces, the existing v2.0 documents. The playable baseline remains v0.10.8; no gameplay code or balance modifications were made during packaging.

## Current implemented contract

- Workshop: 45 minutes total, 24 minutes active simulation (480 hourly ticks × 3 seconds); phases unlock at ticks 120 and 240. Starting budget $145,000. Enterprise Document Portal, ten features introduced in waves. Human limit eight; autonomous agent limit four (v0.10.7 supersedes older eight-agent descriptions).
- Human roles PM, BA, Tech Lead, Developer, QA. Enabled compatible responsibilities, not percentage allocations. Existing legacy positive allocations normalize to 1. Separate execute/verify/both eligibility; competency affects work and review. Release authorization is independent and human for applicable high-risk work.
- Flow-driven, competency-aware scheduling with continuity; service demand, process setup/maintenance, and feature dependencies. No regular/backup control in shipped build. AI assistance is distinct from autonomous agents, which need qualified context/exception supervision and may have separate artifact review.
- Compact fixed-viewport interface: Team, Project, Process, Insights. Integrated isometric office with four independently selectable agent devices behind rear desks, one per column; introduced during agentic phase. Desk grid fallback retained. No separate server room in current UI. Compact HUD, timeline progress, play/pause icons, activity overlay. Human editor has Responsibilities and Working style tabs, shared save/cancel, staffing menu outside configuration. Agent popup is still legacy UI. Random editable unit name at onboarding.
- Insights: business value, spending trajectory, first releases, lead time, current waiting work, phase comparisons, quality/costs, actual capacity, competency distribution. Latent defects hidden from ordinary in-game reports until final evaluation (not a browser security boundary). Diagnostic thresholds and economy remain provisional.

## P0: v0.10.9 agent feedback (proposed, not implemented)

User playtest: Analysis agent active, Search/Approvals/Reporting remain context-blocked; agent review set to independent qualified human. Screenshots are in `reference/playtest-feedback/`. The existing engine requires an eligible human with the supervision service assignment to clear clarification work; independent artifact review is a separate mechanism. For Analysis the configuration permits BA (1.0), PM (0.75), QA (0.50) at the minimum competency 0.50; TL and DEV cannot supervise Analysis. The screenshots do not establish whether supervision was unassigned or merely occupied. The requested improvements remain a proposal.

1. Show outstanding clarification requests and affected features, distinguish missing supervisor from qualified supervisor busy. Determine eligibility from actual config and engine state, not static profession labels.
2. Show supervision coverage when activating/configuring agents. Link to the relevant employee inspector and configuration without bypassing responsibility validation.
3. Modernize agent Working style UI to match human editor where applicable; preserve agent-specific constraints, independent human review, phase availability and governance. Separate deactivate action from policy editing.
4. Add controlled regressions: no qualified supervision; assigned qualified supervisor resolves request; busy qualified supervisor; below-threshold or unrelated competency; independent review still pending after clarification; no fifth agent; mobile interaction. Verify actual progress resumes after the context request is cleared.
5. No automatic supervision, hidden extra capacity, or artificial penalties unless separately approved. Do not conflate clarification with review or QA. Do not infer collaboration pairs without actual telemetry.

## P0: release validation before workshop

- Resolve any carried-forward historical test assumptions, exercise actual desktop/mobile devices and Firefox, complete full current visual and interaction regression. Test integrated agent selection, focus/keyboard/touch, pause/restart and live scroll. Verify representative live runs through all phases; existing tests use controlled states as well as scripted simulations.
- Human playtests with conventional automation, selective AI assistance and lean governed hybrid. Check bottlenecks, quality, cost, competency trade-offs, UX discoverability and pace. No artificial AI wins. Re-evaluate balance only with evidence; existing workload increased 70% from pre-v0.10 baseline; do not apply that factor again inadvertently.
- The two responsibility studies found all-enabled responsibilities were not dominant in tested configurations; backup scheduling produced mixed results. Keep the playable scheduler unchanged for now. Study specialist availability forecasting separately, then validate before adding any player controls.

## Proposed subsequent sequence

| Milestone | Scope |
|---|---|
| v0.11 | Organization-wide execution/review policies with per-worker overrides, context/readiness and supervision UX validation |
| v0.12 | Onboarding and milestone transitions, selected enterprise events, guided debrief |
| v0.13 | Single-player release candidate, physical playtests and performance profiling |
| v0.14 | Server-authoritative multiplayer foundation: shared clock, scoped commands, replay, recovery and filtered projections |
| v0.15 | Facilitator controls and projector ecosystem/live performance/competitive landscape views |
| v1.0 | Workshop readiness after security, load, device and venue rehearsal gates |

These are proposed milestones, not delivered features or calendar commitments. Multiplayer is not present in this handoff. Consult multiplayer and workshop specs before selecting a server stack. Standalone remains an offline rehearsal fallback.

## Change discipline

Keep Markdown v2.0 as the specification baseline. When changing mechanics, update config/scenarios, tests and affected docs together, record the version and evidence, and rebuild the offline artifact. Maintain deterministic seed behavior. Numerical config is the implemented balance authority. Avoid copying historical test assertions about removed screens or eight agent slots into the current suite without adapting them.
