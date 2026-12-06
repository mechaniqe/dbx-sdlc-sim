# CLAUDE.md

Workshop simulation game, "The AI-powered SDLC". Single-player standalone prototype: plain JS
ES modules, built with Vite into one offline HTML file. Originally generated with ChatGPT, then reorganized; see
README.md for layout and CHANGELOG.md for history.

## Commands

- Build: `python tools/build.py` → `dist/SDLC_Single_Player_v<VERSION>.html` (thin wrapper around
  `vite build`, same as `npm run build`; needs `npm install` once)
- All checks: `.venv/Scripts/python tools/check.py` (build + Node engine tests + Playwright browser
  tests, including the visual regression). Other engines: `--browser firefox|webkit --browser-only`
- Engine only (fast): `python tools/check.py --engine-only`
- Format: `npm run format` (Prettier for JS/CSS/HTML/JSON, Ruff for Python)
- Behavior fingerprint: `node tools/fingerprint.js` (hash of all 300 scenario × seed runs)
- Visual baselines: `cd tests/browser && python test_visual.py --update` (set `SDLC_BROWSER` for
  firefox/webkit). Only for intended UI changes; review the images.

## How the build works

Vite (`vite.config.js`) with `vite-plugin-singlefile` bundles `src/app.html` → `src/main.js` and
its imports, inlining everything; output is not minified. Consequences:

- `src/*.js` are ES modules with explicit imports (`package.json` has `"type": "module"`). Config is
  imported as JSON (`import BASE from './config/balance_config.json'`). There are no page globals.
- UI modules (`app`, `office`, `hybrid`, `supervision`, `performance`) import each other cyclically.
  Keep their top level free of side effects: DOM work, event bindings and render layers go in the
  module's `setup…()` function, which `main.js` calls in order (app, office, hybrid, performance).
- To add to `render`, `inspect`, `featureDetails`, `showPerformance`, … call `.extend(prev => …)`
  (`src/hooks.js`) during setup; ES module bindings can't be reassigned.
- Generated markup uses `data-action="name"` + `data-*` arguments, registered with
  `registerActions` (`src/actions.js`). Never write inline `onclick=` and similar attributes.
- The bundle shares one scope, so a missing import can silently resolve to another module's
  top-level name in the build. Keep imports explicit and complete.
- `engine.js`, `insights_model.js`, `supervision_model.js` are pure: no imports, no DOM. Node
  imports them directly; the engine must stay browser-free.
- `src/assets.js` (1.3 MB) is **generated** by `tools/render_assets.py` (`--manifest-only` rebuilds
  it from `src/assets/`). Never hand-edit or format it.

## Rules

- **Determinism:** the engine is seeded (`sample(...key)` hash, no `Math.random`). Keep it that way;
  presentation-only randomness (e.g. unit names) must not touch simulation state.
- **Config is the numerical authority.** Balance changes go in `src/config/balance_config.json`,
  not hard-coded in the engine. The v0.10 workload ×1.7 is already applied; never reapply it.
- **Change discipline (docs/09_ROADMAP.md):** when mechanics change, update config/scenarios, tests and
  affected docs together, add a CHANGELOG entry, and bump `VERSION`.
- **Refactors must be behavior-neutral:** compare `node tools/fingerprint.js` before/after, and run
  the full check (Chromium, plus `--browser-only` in Firefox and WebKit). A changed fingerprint
  means behavior changed; a `test_visual.py` failure means the UI changed.
- **Frozen, don't edit:** `release/` (hash in `verification/release.sha256`), `history/`,
  `verification/`, `research/*` raw results. `research/` engines are experimental forks, never
  substitutes for `src/engine.js`; its scripts are CommonJS (`research/package.json`).
- Don't port historical tests from `history/browser-tests/` as-is. They assert removed UI (separate
  server room, eight agent slots).
- No automatic supervision, hidden capacity or artificial penalties/AI wins without explicit
  approval (design constraint, see docs/09_ROADMAP.md).

## Tests

- `tests/engine/*.js`: plain Node ES modules using `node:assert` (JSON via
  `with { type: 'json' }`), run from their own directory. `test_scheduler.js` writes
  `test-output/batch_results.json`.
- `tests/browser/*.py`: Playwright scripts (not pytest). Load the built HTML via
  `browser_helpers.game_html()`; screenshots go to `browser_helpers.OUT` (`test-output/`).
  They drive the game through `window.__sdlc` (`src/debug.js`: `lab`, `advance()`, `slots`, …) via
  `page.evaluate`; add to that surface deliberately.
- `game_html()` sets test mode, so the random unit name is seeded and screenshots repeat exactly.
  `test_visual.py` compares 24 screens × 2 viewports with `tests/browser/baselines/<browser>/`
  (rendered on Windows).

## Status

v0.10.12: toolchain migration stage 1 of 3 (Vite, ES modules) done. Next: stages 2 and 3,
TypeScript for the engine and models, then the UI (docs/09_ROADMAP.md), before more game logic.
Release validation and playtesting precede the v0.11 milestone.
Specs in `docs/` describe the current state: edit them in place when behavior
changes (no appended "vX supersedes" sections) and log history in CHANGELOG.md.
