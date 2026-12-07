# Technical Design Document

Describes the implementation of build v0.12.2, plus the integration boundary for the planned
production architecture.

## Delivered architecture

One standalone HTML file. No server, network, database or authentication is needed. Everything,
including the art, is embedded, and the file opens offline.

| Module (`src/`) | Responsibility |
| --- | --- |
| `engine.ts` | Deterministic simulation `Lab` plus `sample` hash. TypeScript without browser dependencies; Node imports it too (tests, `tools/fingerprint.js`) |
| `types.ts` | Domain types (type-only, emits nothing): balance and scenario config, commands, workers, features, defects, process jobs, metrics, telemetry |
| `config/balance_config.json`, `config/scenarios.json` | All numerical parameters (v1.2.2); scripted strategy fixtures and seeds. Imported as JSON modules (`BASE`, `SCENARIOS`) |
| `config/check.ts` | Type-checks both JSON files against `BalanceConfig` and `ScenarioSuite`; only `tsc` reads it |
| `config/typed.ts` | The same JSON objects with those types (`BASE`, `SCENARIOS`), for the UI: the JSON import's own type cannot be indexed by a runtime role or process id |
| `app.html` | Page markup; loads `main.ts` |
| `main.ts` | Entry: imports the stylesheets, runs each UI module's setup in order (`app`, `office`, `hybrid`, `performance`, `org_policy`, `debrief`, `recap`), installs event delegation and the debug surface |
| `app.ts` | UI state, local timer, tabs, dialogs, hiring/configuration editors, onboarding, final report and JSON export (includes telemetry, the initial team/process and the debrief model); `deadlineReached` and `phaseAnnouncement` hooks; base render plus the project, process and desktop layers |
| `hooks.ts` | `extensible()`: functions that later layers extend (`render`, `inspect`, `featureDetails`, …) |
| `actions.ts` | Event delegation: generated markup carries `data-action` attributes; one document listener dispatches clicks, plus Enter/Space on SVG `role="button"` elements |
| `debug.ts` | `window.__sdlc`, the debug surface the browser tests use (live state getters, read and action functions) |
| `office.ts` | Office presentation adapter: maps worker status and observable assignments to sprites, SVG overlays and the desk grid |
| `hybrid.ts` | Integrated office composition: agent devices (phase 3), combined status counts, selection-scoped cross-type review/approval links |
| `insights_model.ts` | Pure analytics: `insightModel` (history, projections, waiting groups, phase accounting) and `competencyModel` (competency-use bands). Node-testable |
| `debrief_model.ts` | Pure analytics: `debriefModel` (per-phase delivery, waits, human hours by activity, agent hours, decisions; defects by production method after the deadline). Node-testable; also written to the export |
| `supervision_model.ts` | Pure supervision diagnostics: `supervisionCoverage` (who can and does supervise a stage) and `supervisionRequests` (open requests with a waiting state). Node-testable |
| `supervision.ts` | Supervision presentation: request explanations, coverage panel, agent editor, activation coverage preview |
| `performance.ts` | Insights presentation: diagnostics, phase results, quality & costs, capacity and competency dialogs |
| `org_policy.ts` | Organization policy: the Process tab summary (policy per stage, overrides) and its editor dialog |
| `debrief.ts` | Guided debrief: the five-step dialog opened at the deadline (and from Insights); phase sections (`phaseTable`, `waitsSection`, `deliverySection`, `oversightSection`), shared with the milestone recaps |
| `recap.ts` | Milestone recaps: extends `phaseAnnouncement` so a recap of the phase just ended (the debrief's sections for the phases so far) shows before the AI announcements at ticks 120 and 240 |
| `app.css`, `desktop.css`, `unit_name.css`, `debrief.css` | Base styling, the laptop layout and feature styles, in that cascade order; `app.css` holds the large-screen zoom (`--zoom`, `--vh`, `--vw`) |
| `assets/`, `assets.js` | 65 pre-rendered WebP sprites; generated ES module exporting the base64 manifest `OFFICE_ASSETS` (typed by the hand-written `assets.d.ts`) |

### Build

Vite (`vite.config.js`) with `vite-plugin-singlefile` builds `app.html` and everything `main.ts`
imports into `dist/SDLC_Single_Player_v<VERSION>.html`. Scripts, styles, JSON config and sprites
are inlined, and the output is not minified. `python tools/build.py` (used by `tools/check.py`) and
`npm run build` run the same build; it needs Node and a one-time `npm install`.

The sources are ES modules with explicit imports:

- **Setup order:** UI modules only define things at the top level. Their side effects (event
  bindings, extra DOM, render layers) run in a `setup…()` function, which `main.ts` calls in this
  order: `setupApp`, `setupOffice`, `setupHybrid`, `setupPerformance`, `setupOrgPolicy`,
  `setupDebrief`, `setupRecap`. The UI modules import each
  other cyclically, which works because nothing imported is used while modules load.
- **Layers:** the office, integrated office and Insights views add to `render()`, `inspect()` and
  a few other functions. They do this with `extend()` (from `hooks.ts`) during setup, never by
  reassignment, and each extension calls the previous layer.
- **Events:** generated HTML strings carry `data-action="…"` plus `data-*` arguments instead of
  inline handlers. Each module registers its actions with `registerActions()` (`actions.ts`).
  Markup copied into dialogs or desktop side panels keeps working.
- **Pure modules:** `engine.ts`, `insights_model.ts`, `debrief_model.ts` and `supervision_model.ts` import only types
  and never touch the DOM.

### TypeScript

All modules are TypeScript, except the generated `assets.js` (typed by `assets.d.ts`) and the
build tooling. Imports name the `.ts` files in full. The tsconfig files are for checking only;
`npm run typecheck` (also run by `tools/check.py`) runs both:

- `tsconfig.json`: every module, with the DOM types and Vite's module resolution (`bundler`).
- `tsconfig.engine.json`: the engine, the models, `types.ts` and `config/check.ts` again, as Node
  runs them (`nodenext`) and without the DOM types, so none of them can reach the browser.

Both are:

- **Strict, erasable syntax only** (`strict`, `erasableSyntaxOnly`, `verbatimModuleSyntax`): no
  enums, namespaces, parameter properties or emitting class fields. Removing the types leaves plain
  JavaScript, so Node 22.18+ runs the files directly with its built-in type stripping (the engine
  tests and `tools/fingerprint.js` import `src/engine.ts`) and Vite bundles them the same way.
  `Lab` declares its fields with `declare`, which emits nothing, so the runtime objects are
  unchanged.
- **Config stays the authority:** the types fix the shape of the config, never its values.
  `config/check.ts` checks the JSON against them; a JSON import types string literals as `string`,
  so command ops and review owners in `scenarios.json` are checked as plain strings.
- **Types follow the code:** a few invariants the compiler cannot see are asserted with `!` (for
  example, a feature's `policy` is set whenever it is in verification) and commented where used.
- `any` is not used. The one implicit source is `JSON.parse` in `copy()`, returned as its input
  type.
- **UI conventions:** `$(id)` is typed as found (elements in `app.html` always exist, dialog
  markup exists while it shows); pass the element type where it matters,
  `$<HTMLInputElement>('seed')`. `lab` is typed as present: it is null only before the first
  session and after New session, and code that can run then checks it. Action handlers read the
  clicked element's `data-*` arguments as strings (`ActionData`). `window.__sdlc` has a declared
  type (`DebugSurface`, `debug.ts`).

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
`clear_worker_policy`, `set_org_execution_method`, `set_org_review_policy`, `enable_knowledge`, `activate_agent`, `deactivate_agent`, `set_release_approver`, `queue_process`,
`cancel_process`.

`allocations` / `set_allocations` are kept for compatibility, and positive entries normalize to 1.
The engine is not hardened against hostile input, and the UI and engine share one runtime. A server
adapter must validate command shape strictly.

## Testing

`python tools/check.py` builds the game, type-checks it (`npm run typecheck`),
then runs two suites:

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
