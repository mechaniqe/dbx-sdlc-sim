# The AI-powered SDLC

A 45-minute facilitated workshop simulation. Each participant leads a delivery unit building the
same Enterprise Document Portal through three phases: human-led, AI-assisted, then agentic. They
staff people and autonomous agents, set responsibilities, process and governance, and compare
delivery, cost and quality, rather than assuming AI wins. This repository holds the single-player
standalone prototype: one offline HTML file, with no server or external AI service. AI behavior is
simulated locally.

**Current: v0.10.11** · documentation v2.0 · balance config 1.2.0 · see [CHANGELOG.md](CHANGELOG.md)

## Play

Build with `python tools/build.py` and open `dist/SDLC_Single_Player_v<VERSION>.html` in a modern
browser. The last frozen delivery is
[release/SDLC_Single_Player_v0.10.8.html](release/SDLC_Single_Player_v0.10.8.html). The standalone build exposes all state to the browser; it is not a secure multiplayer client.

## Develop

Requires Python 3 and Node.js (tested with Python 3.13, Node 22). The game itself is vanilla
JavaScript/HTML/CSS with no runtime dependencies.

```sh
python tools/build.py          # -> dist/SDLC_Single_Player_v<VERSION>.html
```

Edit files in `src/`, never the built HTML, and rebuild after each change. Open the result directly,
or serve it with `python -m http.server -d dist 8000`.

### Tests and tooling (one-time setup)

```sh
python -m venv .venv
.venv\Scripts\Activate.ps1                  # macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
npm install                                 # Prettier (formatting only)
```

| Command | What it does |
| --- | --- |
| `python tools/check.py` | Build, then run all engine (Node) and browser (Playwright) tests |
| `python tools/check.py --engine-only` | Build and engine tests only (fast, no browser) |
| `python tools/check.py --browser-only --browser firefox` | Build, then browser tests in Firefox (or `webkit`); needs `python -m playwright install firefox webkit` |
| `npm run format` | Format JS/CSS/HTML/JSON (Prettier) and Python (Ruff) |
| `npm run format:check` | Check formatting without writing |

Test screenshots and the scheduler's `batch_results.json` go to `test-output/` (gitignored). For a
system Chromium set `CHROMIUM_PATH`; `SDLC_NO_SANDBOX=1` exists for containers/CI only.

Art is pre-rendered and committed. To regenerate it, run `python tools/render_assets.py`, then
rebuild. This needs NumPy, SciPy and Pillow.

## Layout

| Path | Contents |
| --- | --- |
| `src/engine.js` | Deterministic simulation (`Lab`): commands, scheduling, defects, process, metrics. Runs in browser and Node |
| `src/config/balance_config.json` | **Numerical authority**: economy, time, workloads, roles, AI, process, governance |
| `src/config/scenarios.json` | Scripted strategy scenarios and seeds (used by tests and research) |
| `src/app.html`, `src/app.js` | UI shell, interaction, dialogs, controls. `app.html` holds the build placeholders |
| `src/desktop.css`, `src/fixed_mobile.css` | Responsive styling |
| `src/office.js`, `src/hybrid.js` | Isometric office, agent devices, interaction overlays |
| `src/insights_model.js`, `src/performance.js` | Performance and competency analytics, diagnostics |
| `src/assets/`, `src/assets.js` | 65 rendered WebP sprites and their generated embedded manifest |
| `tests/engine/` | Node engine tests (`test_*.js`) |
| `tests/browser/` | Playwright UI tests (`test_*.py`), shared setup in `browser_helpers.py` |
| `tools/` | `build.py`, `check.py`, `render_assets.py` |
| `VERSION` | The build version; used by the build and the tests |
| `docs/` | Design specifications: start with [docs/README.md](docs/README.md) |
| `release/` | Frozen v0.10.8 build as delivered (sha256 in `verification/`). Do not edit |
| `history/` | Earlier builds (v0.10.4–v0.10.7) and their original browser tests. Reference only |
| `research/` | Calibration data and scheduling experiments. Not shipped code |
| `reference/` | Screenshots and playtest feedback images |
| `verification/` | Record of the original handoff test run (2026-12-06) |

## Where things stand

See [docs/00_CURRENT_STATE.md](docs/00_CURRENT_STATE.md) and [docs/09_ROADMAP.md](docs/09_ROADMAP.md).
The next step is release validation and playtesting before the v0.11 milestone. Multiplayer
is planned but not implemented.
