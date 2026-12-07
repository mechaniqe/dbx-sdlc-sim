# The AI-powered SDLC

A 45-minute facilitated workshop simulation. Each participant leads a delivery unit building the
same Enterprise Document Portal through three phases: human-led, AI-assisted, then agentic. They
staff people and autonomous agents, set responsibilities, process and governance, and compare
delivery, cost and quality, rather than assuming AI wins. This repository holds the single-player
standalone prototype: one offline HTML file, with no server or external AI service. AI behavior is
simulated locally.

**Current: v0.10.13** · documentation v2.0 · balance config 1.2.0 · see [CHANGELOG.md](CHANGELOG.md)

## Play

Build with `python tools/build.py` (after a one-time `npm install`) and open
`dist/SDLC_Single_Player_v<VERSION>.html` in a modern browser. The last frozen delivery is
[release/SDLC_Single_Player_v0.10.8.html](release/SDLC_Single_Player_v0.10.8.html). The standalone build exposes all state to the browser; it is not a secure multiplayer client.

## Develop

Requires Python 3 and Node.js 22.18 or later (type stripping on by default; tested with
Python 3.13, Node 22.21). The game is
TypeScript (ES modules), HTML and CSS with no runtime dependencies. Node runs the engine and its
pure models directly (type stripping), and Vite bundles everything into the single offline file.

```sh
npm install                    # once: Vite (build), TypeScript (typecheck), Prettier (formatting)
npm run dev                    # dev server: opens http://localhost:5173/app.html, reloads on save
python tools/build.py          # -> dist/SDLC_Single_Player_v<VERSION>.html (same as npm run build)
```

Edit files in `src/`, never the built HTML. While developing, `npm run dev` serves the sources
directly (no build; types are stripped, not checked, so run `npm run typecheck` too). Build for the
tests and for the offline file; open the result directly, or serve it with
`python -m http.server -d dist 8000`.

### Tests and tooling (one-time setup)

```sh
python -m venv .venv
.venv\Scripts\Activate.ps1                  # macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
npm install                                 # Vite, TypeScript and Prettier
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server for `src/` at `http://localhost:5173/app.html`, reloads on save (no type checking) |
| `python tools/build.py` | Build the game (Vite); `npm run build` does the same |
| `python tools/check.py` | Build, typecheck, then run all engine (Node) and browser (Playwright) tests, including the visual regression |
| `python tools/check.py --engine-only` | Build, typecheck and engine tests only (fast, no browser) |
| `npm run typecheck` | Type-check every module, then the engine, models and config again without the DOM types (`tsc --noEmit`) |
| `python tools/check.py --browser-only --browser firefox` | Build, then browser tests in Firefox (or `webkit`); needs `python -m playwright install firefox webkit` |
| `npm run format` | Format JS/CSS/HTML/JSON (Prettier) and Python (Ruff) |
| `npm run format:check` | Check formatting without writing |

Test screenshots and the scheduler's `batch_results.json` go to `test-output/` (gitignored).
`tests/browser/test_visual.py` compares key screens with the baselines in
`tests/browser/baselines/<browser>/`, captured on Windows; after an intended UI change, rerun it with
`--update` in each browser and review the images. For a
system Chromium set `CHROMIUM_PATH`; `SDLC_NO_SANDBOX=1` exists for containers/CI only.

Art is pre-rendered and committed. To regenerate it, run `python tools/render_assets.py`, then
rebuild. This needs NumPy, SciPy and Pillow (`--manifest-only` just rebuilds `src/assets.js` from
the committed sprites).

## Layout

| Path | Contents |
| --- | --- |
| `src/engine.ts` | Deterministic simulation (`Lab`): commands, scheduling, defects, process, metrics. TypeScript for browser and Node |
| `src/types.ts` | Domain types: config, scenarios, commands, workers, features, metrics, telemetry |
| `src/config/balance_config.json` | **Numerical authority**: economy, time, workloads, roles, AI, process, governance |
| `src/config/scenarios.json` | Scripted strategy scenarios and seeds (used by tests and research) |
| `src/config/check.ts`, `src/config/typed.ts` | Type-checks both config files against the engine types; the config typed for the UI |
| `src/app.html`, `src/main.ts` | Page markup and the entry module (styles, setup order) |
| `src/app.ts` | UI shell, interaction, dialogs, controls |
| `src/hooks.ts`, `src/actions.ts`, `src/debug.ts` | Layer extension, `data-action` event delegation, the `window.__sdlc` test surface |
| `src/*.css` | Base and responsive styling |
| `src/office.ts`, `src/hybrid.ts` | Isometric office, agent devices, interaction overlays |
| `src/org_policy.ts` | Organization-wide working style (Process tab) |
| `src/insights_model.ts`, `src/performance.ts` | Performance and competency analytics, diagnostics |
| `src/debrief_model.ts`, `src/debrief.ts`, `src/recap.ts` | Guided debrief at the deadline (per-phase analytics, the five-step dialog) and the milestone recaps that reuse it |
| `src/assets/`, `src/assets.js` | 65 rendered WebP sprites and their generated embedded manifest (typed by `src/assets.d.ts`) |
| `tests/engine/` | Node engine tests (`test_*.js`) |
| `tests/browser/` | Playwright UI tests (`test_*.py`), shared setup in `browser_helpers.py`, visual `baselines/` |
| `vite.config.js`, `tsconfig.json`, `tsconfig.engine.json` | Single-file build configuration; type-check configurations |
| `tools/` | `build.py` (Vite wrapper), `check.py`, `fingerprint.js`, `render_assets.py` |
| `VERSION` | The build version; used by the build and the tests |
| `docs/` | Design specifications: start with [docs/README.md](docs/README.md) |
| `release/` | Frozen v0.10.8 build as delivered (sha256 in `verification/`). Do not edit |
| `history/` | Earlier builds (v0.10.4–v0.10.7) and their original browser tests. Reference only |
| `research/` | Calibration data and scheduling experiments (CommonJS scripts). Not shipped code |
| `reference/` | Screenshots and playtest feedback images |
| `verification/` | Record of the original handoff test run (2026-12-06) |

## Where things stand

See [docs/00_CURRENT_STATE.md](docs/00_CURRENT_STATE.md) and [docs/09_ROADMAP.md](docs/09_ROADMAP.md).
v0.12.1 adds milestone recaps before the AI announcements; v0.12.0 added the guided debrief at
the deadline. Next in v0.12: enterprise events (not decided yet). Remaining release validation: the
projector and accessibility. Multiplayer
is planned but not implemented.
