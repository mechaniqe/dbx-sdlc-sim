# CLAUDE.md

Workshop simulation game, "The AI-powered SDLC". Single-player standalone prototype: vanilla JS,
built into one offline HTML file. Originally generated with ChatGPT, then reorganized; see
README.md for layout and CHANGELOG.md for history.

## Commands

- Build: `python tools/build.py` → `dist/SDLC_Single_Player_v<VERSION>.html`
- All checks: `.venv/Scripts/python tools/check.py` (build + Node engine tests + Playwright browser tests)
- Engine only (fast): `python tools/check.py --engine-only`
- Format: `npm run format` (Prettier for JS/CSS/HTML/JSON, Ruff for Python)
- Behavior fingerprint: `node tools/fingerprint.js` (hash of all 300 scenario × seed runs)

## How the build works

`tools/build.py` replaces placeholder comments in `src/app.html` (`/*FIXED_MOBILE*/`, `/*DESKTOP*/`,
`/*CONFIG*/`, `/*ENGINE*/`, `/*APP*/`) with file contents. Consequences:

- All `src/*.js` share **one global script scope** in the browser. No modules/imports; order in
  `APP_MODULES` matters; top-level names can collide across files.
- Config is injected as globals `BASE` (balance_config.json) and `SCENARIOS`.
- `engine.js` and `insights_model.js` also export via `module.exports` for Node tests
  (`if (typeof module !== 'undefined')`). Keep that guard; the engine must stay browser-free.
- `src/assets.js` (1.3 MB) is **generated** by `tools/render_assets.py`. Never hand-edit or format it.

## Rules

- **Determinism:** the engine is seeded (`sample(...key)` hash, no `Math.random`). Keep it that way;
  presentation-only randomness (e.g. unit names) must not touch simulation state.
- **Config is the numerical authority.** Balance changes go in `src/config/balance_config.json`,
  not hard-coded in the engine. The v0.10 workload ×1.7 is already applied; never reapply it.
- **Change discipline (docs/09_ROADMAP.md):** when mechanics change, update config/scenarios, tests and
  affected docs together, add a CHANGELOG entry, and bump `VERSION`.
- **Refactors must be behavior-neutral:** compare `node tools/fingerprint.js` before/after, and run
  the full check. A changed fingerprint means behavior changed.
- **Frozen, don't edit:** `release/` (hash in `verification/release.sha256`), `history/`,
  `verification/`, `research/*` raw results. `research/` engines are experimental forks, never
  substitutes for `src/engine.js`.
- Don't port historical tests from `history/browser-tests/` as-is. They assert removed UI (separate
  server room, eight agent slots).
- No automatic supervision, hidden capacity or artificial penalties/AI wins without explicit
  approval (design constraint, see docs/09_ROADMAP.md).

## Tests

- `tests/engine/*.js`: plain Node scripts using `node:assert`, run from their own directory.
  `test_scheduler.js` writes `test-output/batch_results.json`.
- `tests/browser/*.py`: Playwright scripts (not pytest). Load the built HTML via
  `browser_helpers.game_html()`; screenshots go to `browser_helpers.OUT` (`test-output/`).
  They drive the game through its globals (`lab`, `advance()`, `slots`, …) via `page.evaluate`.
- Browser screenshots vary run-to-run only by the random unit name.

## Status

v0.10.8. Next: v0.10.9 agent supervision UX (docs/09_ROADMAP.md), then playtesting, then the
v0.11 milestone. Specs in `docs/` describe the current state: edit them in place when behavior
changes (no appended "vX supersedes" sections) and log history in CHANGELOG.md.
