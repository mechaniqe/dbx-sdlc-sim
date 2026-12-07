# CLAUDE.md

Workshop simulation game, "The AI-powered SDLC". Single-player standalone prototype: TypeScript
ES modules (engine, models and UI), built with Vite into one offline HTML file. Originally generated with ChatGPT, then reorganized; see
README.md for layout and CHANGELOG.md for history.

## Commands

- Dev server: `npm run dev` (Vite, opens `http://localhost:5173/app.html`; serves `src/` unbuilt,
  strips types without checking them). Tests use the built file, not the dev server.
- Build: `python tools/build.py` → `dist/SDLC_Single_Player_v<VERSION>.html` (thin wrapper around
  `vite build`, same as `npm run build`; needs `npm install` once)
- All checks: `.venv/Scripts/python tools/check.py` (build + typecheck + Node engine tests +
  Playwright browser tests, including the visual regression). Other engines:
  `--browser firefox|webkit --browser-only` (skips typecheck and engine tests)
- Typecheck: `npm run typecheck` (`tsc --noEmit` twice: `tsconfig.json`, every module with the DOM
  types; `tsconfig.engine.json`, the engine, models and `src/config/check.ts` without them)
- Engine only (fast): `python tools/check.py --engine-only`
- Format: `npm run format` (Prettier for TS/JS/CSS/HTML/JSON, Ruff for Python)
- Behavior fingerprint: `node tools/fingerprint.js` (hash of all 300 scenario × seed runs)
- Visual baselines: `cd tests/browser && python test_visual.py --update` (set `SDLC_BROWSER` for
  firefox/webkit). Only for intended UI changes; review the images.

## How the build works

Vite (`vite.config.js`) with `vite-plugin-singlefile` bundles `src/app.html` → `src/main.ts` and
its imports, inlining everything; output is not minified. Consequences:

- `src/*.ts` are ES modules with explicit imports (`package.json` has `"type": "module"`). The UI
  imports the config typed from `src/config/typed.ts` (`BASE`, `SCENARIOS`: the JSON objects as
  `BalanceConfig` and `ScenarioSuite`); the engine gets it passed in. There are no page globals.
- UI modules (`app`, `office`, `hybrid`, `supervision`, `performance`, `org_policy`, `debrief`, `recap`) import each
  other cyclically. Keep their top level free of side effects: DOM work, event bindings and render
  layers go in the module's `setup…()` function, which `main.ts` calls in order (app, office,
  hybrid, performance, org_policy, debrief, recap).
- To add to `render`, `inspect`, `featureDetails`, `showPerformance`, … call `.extend(prev => …)`
  (`src/hooks.ts`) during setup; ES module bindings can't be reassigned.
- Generated markup uses `data-action="name"` + `data-*` arguments, registered with
  `registerActions` (`src/actions.ts`). Never write inline `onclick=` and similar attributes.
- The bundle shares one scope, so a missing import can silently resolve to another module's
  top-level name in the build. Keep imports explicit and complete (`npm run typecheck` catches a
  missing one).
- `engine.ts`, `insights_model.ts`, `debrief_model.ts`, `supervision_model.ts` are pure: only `import type`, no DOM. Node
  imports them directly; the engine must stay browser-free (`tsconfig.engine.json` has no DOM types).
- TypeScript is **erasable syntax only** (`erasableSyntaxOnly`): Node runs the `.ts` files by type
  stripping and Vite bundles them, with nothing emitted. No enums, namespaces or parameter
  properties. Declare `Lab` fields with `declare` (a plain field declaration emits a field and
  changes the runtime objects). Import with the `.ts` extension, and types with `import type`.
- Strict, no `any` (justify one in a comment if ever needed). Use `!` or `as` only for invariants
  the compiler can't see, commented where not obvious. UI conventions: `$(id)` is typed as found;
  pass the element type where it matters (`$<HTMLInputElement>('seed')`). `lab` is typed as
  present (null only between sessions; code that can run then checks `if (!lab)`). Action handlers
  get `data-*` arguments as strings (`ActionData`). `window.__sdlc` is typed by `DebugSurface`.
- Domain types live in `src/types.ts`; they describe the code and the config's shape, never its
  values. `src/config/check.ts` checks the JSON against them, so a config change that breaks a type
  fails `npm run typecheck`.
- `src/assets.js` (1.3 MB) is **generated** by `tools/render_assets.py` (`--manifest-only` rebuilds
  it from `src/assets/`). Never hand-edit or format it. `src/assets.d.ts` types its export.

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
  substitutes for `src/engine.ts`; its scripts are CommonJS (`research/package.json`).
- Don't port historical tests from `history/browser-tests/` as-is. They assert removed UI (separate
  server room, eight agent slots).
- No automatic supervision, hidden capacity or artificial penalties/AI wins without explicit
  approval (design constraint, see docs/09_ROADMAP.md).

## Tests

- `tests/engine/*.js`: plain Node ES modules using `node:assert` (JSON via
  `with { type: 'json' }`), run from their own directory. They import `src/engine.ts` and the
  models directly (Node ≥ 22.18 strips the types). `test_scheduler.js` writes
  `test-output/batch_results.json`.
- `tests/browser/*.py`: Playwright scripts (not pytest). Load the built HTML via
  `browser_helpers.game_html()`; screenshots go to `browser_helpers.OUT` (`test-output/`).
  They drive the game through `window.__sdlc` (`src/debug.ts`: `lab`, `advance()`, `slots`, …) via
  `page.evaluate`; add to that surface deliberately.
- `game_html()` sets test mode, so the random unit name is seeded and screenshots repeat exactly.
  `test_visual.py` compares 30 screens × 2 viewports with `tests/browser/baselines/<browser>/`
  (rendered on Windows).

## Status

v0.12.1: milestone recaps before the AI announcements at ticks 120 and 240 (`recap.ts`, reusing
the debrief's phase sections). v0.12.0: guided debrief at the deadline (`debrief.ts`,
`debrief_model.ts`; five steps, also in the export). v0.11.1: automated interaction regression (`test_regression.py`); Process announcement
moved to week 2. v0.11.0: organization-wide execution/review policies with per-worker
overrides. Earlier: toolchain migration (Vite, TypeScript), engine housekeeping,
workshop-laptop/Safari tests and human playtests (feedback in v0.10.15–v0.10.19). Next in v0.12:
enterprise events (not decided: ask first). The projector and accessibility are checked on site; playtest
questions wait for v0.13 (docs/09_ROADMAP.md).
Specs in `docs/` describe the current state: edit them in place when behavior
changes (no appended "vX supersedes" sections) and log history in CHANGELOG.md.
