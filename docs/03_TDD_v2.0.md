# Technical Design Document

## v0.10.5 — Workforce configuration and compact workspace (supersedes earlier conflicting UI descriptions)

Employee configuration is a two-tab Responsibilities / Working style editor with shared draft, conditional activity cards, phase-gated policy options and one Save/Cancel footer. Staffing removal is in the worker inspector action menu, with confirmation. Autonomous agent slots remain separate. Desktop HUD uses one row at widths >=1100px, two rows at smaller widths; portrait HUD combines metrics and launch/pause control on its second row. Redundant office title, occupancy label and human-zone heading are hidden; icon-only grid toggle retains accessible name and tooltip. Human/agent overview controls and status chips remain. Notices use a transient six-second overlay. No simulation or balance changes. Measured office SVG scale at 1366x768: 0.986 to 1.457; at 320x568: 0.366 to 0.613; at 390x844 unchanged due to width constraint. Chromium seven-viewport regression passed before notice refinement; latest editor, agentic policy and three desktop wheel regressions passed; final general rerun interrupted after five desktop passes. Physical devices and Firefox remain unverified.


## v0.10.4 update (supersedes conflicting earlier text)

Team worker summary caches rendered markup; refresh only on change and preserve right-column scroll position. Single scroll owner via desktop CSS. Engine and balance unchanged.

## Current revision — v0.10.3 (supersedes conflicting earlier text)

Implemented pure competencyModel in insights_model.js, reading capacityHistory and role reference productivity/review competency. UI presentation is in performance.js; no engine or config changes. Study fork is separate.


## Current revision — v0.10.2

v0.10.2 adds a pure presentation analytics module insights_model.js, consuming existing weekly snapshots, live metrics, phase telemetry and waitingWork. Engine, scenario and balance files unchanged.


## Current revision — v0.10 (supersedes earlier conflicting statements)

Engine adds telemetry, first-release deduplication and waitingWork classification; performance.js wraps existing rendering, builds diagnostic, phase and quality dialogs; JSON final report includes telemetry and initial team/process. No additional external dependency. Configuration version 1.2.0. Build with python build.py.


The AI-powered SDLC | Document v2.0 | Prototype v0.9.1

Status: Current prototype baseline; future requirements explicitly identified.

Implementation baseline and planned production architecture.

## Delivered architecture
Standalone HTML, no server or network required. `app.html` is layout and base styling; `app.js` manages UI state, local timer, dialogs, rendering and reporting; `engine.js` exports `Lab` and `sample` for browser/Node; `balance_config.json` and `scenarios.json` define the data; `fixed_mobile.css` and `desktop.css` provide responsive overrides. `build.py` embeds config, scenarios, engine, app and CSS into `SDLC_Single_Player_v0.9.1.html`. `mobile.css` is retained in the source archive; the current build directly injects fixed_mobile.css and desktop.css. Local HTML can be opened without installing dependencies. No database or authentication in this build.

## Build and test
(Updated for the reorganized repository.) `python tools/build.py` assembles `src/` into `dist/SDLC_Single_Player_v<VERSION>.html`. `python tools/check.py` builds and runs the Node engine tests in `tests/engine/` and the Playwright browser tests in `tests/browser/`; `--engine-only` skips the browser. Setup is in the root README. See QA spec. Do not treat sample scenario commands or local debug controls as secure production APIs.

## Engine interface
`new Lab(config, scenario, seed)`; `hire(worker)`; `command(x)` returns boolean and logs decision/rejection; `step()` advances one tick; `run(target)` advances synchronously; `metrics()` and `snapshot()` provide aggregate output. Commands currently supported: hire, release_worker, set_allocations, set_execution_method, set_review_policy, enable_knowledge, activate_agent, deactivate_agent, set_release_approver, queue_process, cancel_process. Validate command shape more strictly in server adapter. Current code is not hardened against hostile clients. UI and engine operate in same runtime; there is no security boundary.


## Integration boundaries
The current UI directly calls the local engine. The production server adapter must become the sole writer of simulation state; the client renders committed projections. See Multiplayer Architecture for the proposed wire contract, session lifecycle and recovery.

## Release and reproducibility
Pin the engine, config, scenario schema and build identifier together. Keep the standalone HTML as an offline fallback. Build from the packaged source rather than editing generated HTML. Record fixture seed and accepted commands when investigating a bug. Do not expose debug controls in production.

## Known gaps
No authentication, persistence, multiplayer, server-side input validation, or production 3D asset pipeline is delivered. Existing browser tests use emulation, not physical hardware. No hosting or database choice has been approved.

## Source and precedence
Consolidated from the v0.9.1 documentation pack, historical v1.0 GDD/SDD/TDD and UI/UX handoff, and v0.9.1 release notes. Current code and configuration govern implemented behavior; the current specifications govern approved design intent. Numerical values are provisional. Historical material is retained for traceability, not as an active specification.

## v0.9.2 presentation amendment
The standalone build concatenates app.js and office.js. The office presentation adapter maps existing worker status strings and matching feature/component assignments to SVG and grid indicators; engine.js, balance_config.json and scenarios.json remain byte-identical to v0.9.1. No new state, scheduling, governance, or persistence semantics. It must not expose latent defects. Build and test instructions are in README_v092.md.

## v0.9.3 compact office amendment
Office adapter now renders compact SVG tags with native title tooltips and compact accessible desk-grid buttons. Existing worker inspector displays observable component progress and active AI indicator. No new engine state. Engine, balance and scenarios verified byte-identical to v0.9.2.


## v0.9.4 implementation update

Presentation-only change. Preserves v0.9.3 compact role/status tags, controls and layout. Adds staggered flooring, window mullions, plant, contact shadows, monitor stands and screen details, chair arms, mugs, character color variation and glasses, and isometric SVG rack illustrations on AI cards. No external assets or runtime dependencies. Still procedural SVG, not custom rendered sprites or a full server-room scene.

Validation: test_office.py (3 viewports), test_desktop.py (7 viewports), test_racks.py (desktop and portrait, four activated agents) passed in Chromium. Engine, balance and scenarios byte-identical to v0.9.3; engine tests not rerun. Physical device testing outstanding.

## v0.9.5 implementation update

Presentation now embeds 24 pre-rendered WebP assets via assets.js. Offline regeneration uses render_assets.py (Python, NumPy, SciPy, Pillow); build.py embeds existing assets. No runtime network/3D dependency. Live state overlays remain SVG; monitor pulse replaces character bob. Engine/config/scenarios unchanged.


## v0.9.6 dynamic office implementation amendment

The offline asset renderer now builds 64 WebP sprites including 40 alternate idle/blocked variants. `render_assets.py --poses-only` regenerates those poses and the manifest; `build.py` embeds the assets. SVG/CSS overlays are derived from last-hour worker state and processOn. Release feedback is gated by current release tick and unique status match; it is not new engine telemetry. A same-tick rerender can replay the confirmation. All operational animation is disabled when paused or reduced motion is requested. No changes to engine.js, balance_config.json or scenarios.json.


## v0.9.7 hybrid workspace amendment

hybrid.js composes existing DOM/SVG scenes, computes combined counts and selection-scoped cross-type producer/reviewer or approver links from current feature state. No engine changes; no support interaction edges inferred. Rendered room shells are reused.


## v0.10.2 revision

`allocations` and `set_allocations` retained for compatibility; positive entries normalized to 1. `capacityHistory[workerId]` records role, type and weekly category hours. Removed employees remain in history. No runtime API migration needed.


## v0.10.8 revision — current implementation

v0.10.8 uses a curated 48-name pool and Math.random independently of the engine seed. Rerolls exclude the current name. A new session generates a fresh suggestion; project restart preserves the selected name.
