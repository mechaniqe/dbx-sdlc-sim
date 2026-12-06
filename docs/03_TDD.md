# Technical Design Document

Describes the implementation of build v0.10.12, plus the integration boundary for the planned
production architecture.

## Delivered architecture

One standalone HTML file. No server, network, database or authentication is needed. Everything,
including the art, is embedded, and the file opens offline.

| Module (`src/`) | Responsibility |
| --- | --- |
| `engine.js` | Deterministic simulation `Lab` plus `sample` hash. ES module without browser dependencies; Node imports it too (tests, `tools/fingerprint.js`) |
| `config/balance_config.json`, `config/scenarios.json` | All numerical parameters (v1.2.0); scripted strategy fixtures and seeds. Imported as JSON modules (`BASE`, `SCENARIOS`) |
| `app.html` | Page markup; loads `main.js` |
| `main.js` | Entry: imports the stylesheets, runs each UI module's setup in order (`app`, `office`, `hybrid`, `performance`), installs event delegation and the debug surface |
| `app.js` | UI state, local timer, tabs, dialogs, hiring/configuration editors, onboarding, final report and JSON export (includes telemetry and the initial team/process); base render plus the project, process, mobile and desktop layers |
| `hooks.js` | `extensible()`: functions that later layers extend (`render`, `inspect`, `featureDetails`, …) |
| `actions.js` | Event delegation: generated markup carries `data-action` attributes; one document listener dispatches clicks, plus Enter/Space on SVG `role="button"` elements |
| `debug.js` | `window.__sdlc`, the debug surface the browser tests use (live state getters, read and action functions) |
| `office.js` | Office presentation adapter: maps worker status and observable assignments to sprites, SVG overlays and the desk grid |
| `hybrid.js` | Integrated office composition: agent devices (phase 3), combined status counts, selection-scoped cross-type review/approval links |
| `insights_model.js` | Pure analytics: `insightModel` (history, projections, waiting groups, phase accounting) and `competencyModel` (competency-use bands). Node-testable |
| `supervision_model.js` | Pure supervision diagnostics: `supervisionCoverage` (who can and does supervise a stage) and `supervisionRequests` (open requests with a waiting state). Node-testable |
| `supervision.js` | Supervision presentation: request explanations, coverage panel, agent editor, activation coverage preview |
| `performance.js` | Insights presentation: diagnostics, phase results, quality & costs, capacity and competency dialogs |
| `app.css`, `fixed_mobile.css`, `desktop.css`, `unit_name.css` | Base styling and responsive layout (desktop/tablet ≥601 px, portrait ≤600 px), in that cascade order |
| `assets/`, `assets.js` | 65 pre-rendered WebP sprites; generated ES module exporting the base64 manifest `OFFICE_ASSETS` |

### Build

Vite (`vite.config.js`) with `vite-plugin-singlefile` builds `app.html` and everything `main.js`
imports into `dist/SDLC_Single_Player_v<VERSION>.html`. Scripts, styles, JSON config and sprites
are inlined, and the output is not minified. `python tools/build.py` (used by `tools/check.py`) and
`npm run build` run the same build; it needs Node and a one-time `npm install`.

The sources are ES modules with explicit imports:

- **Setup order:** UI modules only define things at the top level. Their side effects (event
  bindings, extra DOM, render layers) run in a `setup…()` function, which `main.js` calls in this
  order: `setupApp`, `setupOffice`, `setupHybrid`, `setupPerformance`. The UI modules import each
  other cyclically, which works because nothing imported is used while modules load.
- **Layers:** the office, integrated office and Insights views add to `render()`, `inspect()` and
  a few other functions. They do this with `extend()` (from `hooks.js`) during setup, never by
  reassignment, and each extension calls the previous layer.
- **Events:** generated HTML strings carry `data-action="…"` plus `data-*` arguments instead of
  inline handlers. Each module registers its actions with `registerActions()` (`actions.js`).
  Markup copied into dialogs or desktop side panels keeps working.
- **Pure modules:** `engine.js`, `insights_model.js` and `supervision_model.js` import nothing and
  never touch the DOM.

### Assets

`tools/render_assets.py` is a custom offline renderer (Python, NumPy, SciPy, Pillow). It produces
the integrated room (`room_integrated`), the earlier office and server-room shells, the agent rack,
the vacant workstation, and workstations for five roles × four appearances in working, relaxed
(`_idle`) and blocked poses. It then writes the `assets.js` manifest.
`--poses-only` regenerates only the alternate poses and the manifest; `--manifest-only` rebuilds the
manifest from the committed sprites. There is no runtime 3D, WebGL
or network dependency. Live state is drawn on top as SVG/CSS overlays.

### Presentation rules

- The worker summary caches its rendered markup and re-renders only on change, which keeps the
  scroll position stable.
- Overlays derive from each worker's last-hour state and from `lab.processOn`. They add no engine
  state.
- **Release confirmation:** shown only when a single worker's last-hour status uniquely matches a
  feature released on the current tick, and only while running. A rerender in the same tick may
  replay it. It is not engine telemetry.
- Cross-type links are computed from the current feature producer and assigned worker. No
  supervision or support edges are drawn in the office. Supervision state is shown in panels,
  from the engine's request telemetry (see [02_SDD.md](02_SDD.md)), never inferred.
- All operational animation stops when paused or when reduced motion is requested.
- The latent defect state must never be exposed before the final report.

## Engine interface

```js
const lab = new Lab(config, scenario, seed);
lab.hire(worker);
lab.command({ op, ...payload }); // returns boolean; logs a decision or a rejection
lab.step();                      // advances one tick; returns false at the deadline
lab.run(target);                 // advances synchronously
lab.metrics(); lab.snapshot();   // aggregate output
```

Commands: `hire`, `release_worker`, `set_allocations`, `set_execution_method`, `set_review_policy`,
`enable_knowledge`, `activate_agent`, `deactivate_agent`, `set_release_approver`, `queue_process`,
`cancel_process`.

`allocations` / `set_allocations` are kept for compatibility, and positive entries normalize to 1.
The engine is not hardened against hostile input, and the UI and engine share one runtime. A server
adapter must validate command shape strictly.

## Testing

`python tools/check.py` builds the game, then runs two suites:

- **Engine tests**, `tests/engine/*.js`: Node ES modules with `node:assert`.
- **Browser tests**, `tests/browser/*.py`: Playwright with Chromium (Firefox and WebKit on
  request). They drive the game through the UI and `window.__sdlc`, and compare key screens with
  baseline screenshots.

`node tools/fingerprint.js` hashes all scenario × seed runs, to show that a refactor didn't change
behavior; the visual baselines show that it didn't change the UI. Details are in
[06_QA.md](06_QA.md).

## Integration boundaries

The current UI calls the local engine directly. In production, a server adapter must be the only
writer of simulation state, and clients render committed projections. The proposed wire contract,
session lifecycle and recovery are in [07_MULTIPLAYER.md](07_MULTIPLAYER.md).

## Release and reproducibility

- Pin the engine, config, scenario schema and build version together. `VERSION` sets the build
  version, and `balance_config.json` carries its own `version`.
- Build from `src/`; never edit generated HTML. `release/` holds the frozen v0.10.8 build; its
  sha256 is in `verification/release.sha256`.
- When investigating a bug, record the seed and the accepted commands.
- Keep the standalone HTML as an offline fallback. Don't expose debug controls in production
  (the standalone build exposes `window.__sdlc` for its browser tests).

## Known gaps

- Not delivered: authentication, persistence, multiplayer, server-side validation, or a production
  art pipeline.
- Browser tests use device emulation, not physical hardware.
- No hosting or database choice has been approved.
