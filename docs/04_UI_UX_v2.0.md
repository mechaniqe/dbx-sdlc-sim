# UI/UX Design Document

## v0.10.5 — Workforce configuration and compact workspace (supersedes earlier conflicting UI descriptions)

Employee configuration is a two-tab Responsibilities / Working style editor with shared draft, conditional activity cards, phase-gated policy options and one Save/Cancel footer. Staffing removal is in the worker inspector action menu, with confirmation. Autonomous agent slots remain separate. Desktop HUD uses one row at widths >=1100px, two rows at smaller widths; portrait HUD combines metrics and launch/pause control on its second row. Redundant office title, occupancy label and human-zone heading are hidden; icon-only grid toggle retains accessible name and tooltip. Human/agent overview controls and status chips remain. Notices use a transient six-second overlay. No simulation or balance changes. Measured office SVG scale at 1366x768: 0.986 to 1.457; at 320x568: 0.366 to 0.613; at 390x844 unchanged due to width constraint. Chromium seven-viewport regression passed before notice refinement; latest editor, agentic policy and three desktop wheel regressions passed; final general rerun interrupted after five desktop passes. Physical devices and Firefox remain unverified.


## v0.10.4 update (supersedes conflicting earlier text)

Desktop Team right column is the sole vertical scroll owner; preserve position across live refreshes. Worker summary shows status, responsibilities, salary, actual capacity and Configure. Configuration dialog owns editing, policies and removal; no duplicate removal action. Saving responsibilities returns to summary (desktop side panel or mobile inspection).

## Current revision — v0.10.3 (supersedes conflicting earlier text)

Implemented Insights → Capacity → Inspect competency use, Delivery health → Inspect competency use and Team → Actual capacity → Inspect competency use. Week-to-date/project-to-date windows, three exclusive competency bands, weighted reference and per-activity/employee breakdown. Existing dashboard layout remains unchanged. Below-threshold review prompt is advisory, not a blocker.


## Current revision — v0.10.2

Insights now prioritizes live feedback, six compact metrics, value/spend trajectory with linear reference (not target), actionable latest-tick issue groups and phase comparison. Trend, capacity, quality/cost and phase details are contextual; short phones access chart via dialog. History/events accessible via trend details.


## Current revision — v0.10 (supersedes earlier conflicting statements)

Insights uses six primary metrics plus contextual Delivery health, Phase results and Quality & costs buttons. Desktop right panel displays phase results; details remain accessible on mobile. Final quality and escaped defects hidden until deadline. Existing hybrid workspace preserved.


The AI-powered SDLC | Document v2.0 | Prototype v0.9.1

Status: Current prototype baseline; future requirements explicitly identified.

## Information architecture
Team = individual human/agent capability; Project = work and blockers; Process = organizational capability; Insights = performance. Team is default; original Office label and redundant Team/Office split are superseded. Global HUD shows budget, time and delivery; controls and navigation remain visible. Use fixed viewport, avoid whole-page scrolling; contextual panels/dialogs may scroll internally.

| Tab | Desktop/tablet | Portrait mobile |
|---|---|---|
| Team | Isometric office/agents and selected worker details | Office or accessible desk grid; workspace/agents/activity switcher; contextual dialog |
| Project | Ten-feature pipeline plus feature/blocker details | Compact pipeline, five-feature pagination on short/narrow screens; tap for details |
| Process | Selectable improvement rows plus cost/status/action details | Compact list; detail sheet |
| Insights | Metrics/chart beside history/events | Six primary metrics, delivery chart, detailed analytics on demand |

Implemented breakpoint: 601 CSS px and wider uses desktop/tablet fixed-height shell; <=600 uses portrait layout. This differs from earlier conceptual 768px breakpoint. Desktop maximum workspace width 1600px. Preserve 8 selectable human desks and separate agent infrastructure. Employee hiring/configuration: compatible responsibility checkboxes, qualitative competency labels, explicit execution/review controls, governance authorization, AI methods by phase. Confirmation/configuration dialogs remain modal. Mobile accessible desk grid supports hard-to-tap isometric desks.

## Pipeline semantics
Completed green check; execution blue progress; verification purple progress; rework orange; waiting amber clock; dependency blocked lock; missing worker warning; governance blocked distinct purple symbol; context blocked question; budget blocked currency; pending gray dash. Risk labels on features, high-risk approval clearly indicated. Only the current affected stage should be identified as blocked; future stages remain pending. Selecting a feature reveals current explanation and dependency/approval requirements. Progress based on modeled effort, not elapsed time; high-risk approval remains visible after technical preparation.

## Process details
Show status, setup progress, costs, maintenance, effects and prerequisite; plan/cancel where available. Shared knowledge accessible in Process. Team handles individual AI and approval authorization. Organization-wide verification policy editor not shipped.

## Responsive acceptance
Tested prior release: 320×568, 390×844, 667×375, 820×700, 1280×720, 1366×768, 1920×1080. All ten rows visible after wave 3 at first four larger desktop/tablet sizes (820×700 and up); very short landscape requires panel scrolling. Long details/configurations may scroll. 44px touch targets where practical are a design target, not fully audited. Physical iOS/Android, keyboard accessibility and all-dialog regression pending. Do not claim absolute zero scrolling.

## Art direction (future production)
Premium miniature enterprise, fixed isometric camera, warm wood/slate human workspace, restrained blue AI infrastructure. Legible roles and state at small scale; no real portal UI necessary. Shared projector should be legible from back of room with three views; original UI/UX handoff contains production direction but outdated navigation/controls.

## Approved interaction and visual requirements
- Keep desk positions stable and make vacant/occupied states recognizable. Provide a non-animated equivalent for every status.
- Distinguish configured AI settings from current AI activity. Show agent exceptions separately from artifact review.
- Modal editors preserve draft values until apply or cancel; destructive removal requires confirmation.
- Target 44px touch controls where practical. Do not claim full accessibility conformance.

## Planned production display and assets
Read-only projector: ecosystem, live performance, comparative landscape. Use stable unit colors, common-tick data, large labels (proposed 24px at 1080p), table alternatives and explicit stale indicators. No latent quality before final reveal.
Asset brief: modular office shell, desk/chair/monitor kit, human role kit and loops, agent rack kit, campus buildings, state icons and restrained task-transfer effects. Proposed glTF/GLB exports, 30 FPS midrange phone, functional UI under 1 MB compressed and optional 3D assets under 5 MB compressed. These are unvalidated targets. Historical concept art is reference only.

## Source and precedence
Consolidated from the v0.9.1 documentation pack, historical v1.0 GDD/SDD/TDD and UI/UX handoff, and v0.9.1 release notes. Current code and configuration govern implemented behavior; the current specifications govern approved design intent. Numerical values are provisional. Historical material is retained for traceability, not as an active specification.

## v0.9.2 office implementation amendment
The Delivery Office now uses a self-contained procedural SVG environment with eight fixed desks, warm wood, slate walls, monitor/chair and seated character silhouettes, role abbreviations, high-contrast state outlines, selectable floating status/task labels and component effort progress where a matching in-flight assignment is observable. Status is last simulated hour, not future availability. Idle means no eligible work was selected; feature blockers are not automatically worker blockers. Rework and AI badges require matching observable assignments; completed/handoff tasks may retain last-hour text without progress/AI badge. Live status summary counts humans, including vacant desks; confirmed AI assignments are not configured AI adoption. CI/testing/CD operational indicators are derived from processOn. Accessible desk grid and agent rack cards mirror status colors and text. Lightweight movement only while running, reduced-motion support. No new simulation rules. Production sprites, separate infrastructure scene, detailed character animations and physical-device validation remain pending. Mobile labels are small; use desk grid for readability.

## v0.9.3 compact office amendment
Permanent human workstation overlays are now symbol-first: PM/BA/TL/DEV/QA, state symbol, optional thin component progress bar, and optional AI sparkle. No permanent assignment names, status words or percentages. Vacant desks use plus signs; outlines are restrained except for selected or blocked states. Full activity is available through native hover titles and selection; desk-grid alternative follows the same compact scheme. Agent cards retain detailed labels. Shared status summary remains. This supersedes the v0.9.2 floating-label detail requirement.


## v0.9.4 implementation update

Presentation-only change. Preserves v0.9.3 compact role/status tags, controls and layout. Adds staggered flooring, window mullions, plant, contact shadows, monitor stands and screen details, chair arms, mugs, character color variation and glasses, and isometric SVG rack illustrations on AI cards. No external assets or runtime dependencies. Still procedural SVG, not custom rendered sprites or a full server-room scene.

Validation: test_office.py (3 viewports), test_desktop.py (7 viewports), test_racks.py (desktop and portrait, four activated agents) passed in Chromium. Engine, balance and scenarios byte-identical to v0.9.3; engine tests not rerun. Physical device testing outstanding.

## v0.9.5 implementation update

Preserve compact role/status symbols, thin progress bars and contextual details. Office geometry rendered offline with furniture/character variants. Agent tab defaults to a dedicated isometric server room with eight interactive positions, compact symbols, state lighting and list fallback. Vacant slots invoke existing activation flow; existing phase and budget constraints apply. Rack positions follow current roster order.


## v0.9.6 dynamic office implementation amendment

Preserve v0.9.3 compact symbol-first overlays, existing room and fixed camera. Ready/idle use relaxed pose and dim monitor; blocked uses hand-to-head pose, red status and restrained light; working uses forward seated pose and localized light. Monitor line rhythm differs for verification versus other active work. Confirmed AI use adds cyan lighting. Active server rack LEDs animate; idle racks are dim. CI/Tests/CD compact equipment indicators show operational On/Off using actual process state. A release confirmation appears at a uniquely attributable worker or agent only on the current release tick while running; ambiguous matches are suppressed. Reduced-motion mode shows static feedback. No character limb animation or full 3D runtime.


## v0.9.7 hybrid workspace amendment

Default overview expands on entering phase 3, with adjacent zones on desktop and stacked zones on portrait. Workstations/AI agents focus buttons and Overview provide inspection modes. Eight slots per type, compact overlays, shared status summary and separate counts retained. Only identifiable cross-type review/approval connections shown on selection; no continuous architectural remodel or transfer animation.


## v0.10.2 revision

Hiring and configuration show Expert ≥1, Proficient ≥0.85, Competent ≥0.70, Basic ≥0.50, Limited >0 based on manual work rate. Tooltip includes manual rate and review competency. Knowledge/supervision marked Service. Actual capacity in worker detail and Insights > Capacity shows current week hours and percentages, humans/agents separately, with idle and overhead.

## v0.10.6 — Compact HUD and scene controls

Desktop widths at or above 850 px use one HUD row; narrower layouts retain two. The calendar displays week/day/hour and a native progress indicator of elapsed ticks out of 480. Launch and Resume use the same play icon, Pause uses a pause icon; accessible names identify the action. Budget, Features and Delivery retain existing metric definitions. Office focus and Activity buttons are icon-only overlays; overview and workstation focus are shown in the agentic phase. The underlying engine and balancing are unchanged.

Validation: targeted Chromium tests passed at 1366×768, 820×700, 667×375, 390×844 and 320×568, including launch/pause/resume, activity dialog, elapsed progress at tick 240 and all hybrid focus modes. Full regression, Firefox and physical devices not yet tested for this revision.


## v0.10.8 revision — current implementation

v0.10.7: one integrated office, four selectable devices behind the rear desk row, one per column, appearing in phase 3; separate agent room and view switchers removed. v0.10.8: editable prefilled delivery unit name with 44px dice icon button, accessible label and tooltip; blank name at join is automatically generated.
