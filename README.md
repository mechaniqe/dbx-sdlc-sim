# The AI-powered SDLC — local development handoff

**Baseline: single-player v0.10.8 | documentation v2.0 r0108 | configuration 1.2.0**

This is a complete editable handoff of the existing standalone prototype, not a new gameplay release. The source, configuration, assets and original playable HTML are included. The build was reproduced byte-for-byte. The current release is the starting point for new development; historical builds and experimental engines are not production sources.

## 1. Play immediately

Open `release/SDLC_Single_Player_v0.10.8.html` in a modern browser. No server, Node installation, API key, cloud account or external AI service is needed. AI behavior is simulated locally. The standalone app exposes its underlying state to the browser; it is not a secure multiplayer client.

## 2. Develop locally

Install Python 3 and Node.js (verified with Python 3.13.5 and Node 22.16.0). From the extracted pack:

```sh
cd source
python build.py
```

Open the resulting `source/SDLC_Single_Player_v0.10.8.html`, or serve it using `python -m http.server 8000` and open `http://localhost:8000/SDLC_Single_Player_v0.10.8.html`. Edit the source modules, not the generated standalone file. Rebuild after edits. No npm dependencies are required for the engine or the bundle. The source uses vanilla JavaScript, HTML and CSS. The build script assembles the configuration, engine, UI modules and embedded WebP art into one offline HTML file.

To run browser tests or regenerate art, from the pack root:

```sh
python -m venv .venv
```

Activate on Windows PowerShell with ` .\.venv\Scripts\Activate.ps1` (without the leading space); on macOS/Linux use `source .venv/bin/activate`. Then:

```sh
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python tools/check.py
```

The runner builds the current HTML and runs all seven Node test scripts and eight current browser test scripts. For engine-only checks use `python tools/check.py --engine-only`. For a system Chromium set `CHROMIUM_PATH` to its executable; `SDLC_NO_SANDBOX=1` is available for environments that require it (not recommended on ordinary workstations). Browser tests write screenshots under `source/test-output/`. Tests are sequential and fail with a nonzero exit code if any check fails. Dependencies are listed but not version-locked; the versions exercised during handoff are in `verification/environment.txt`.

To regenerate assets, from `source/` run `python render_assets.py` then `python build.py`. The renderer requires NumPy, Pillow and SciPy. Existing artwork and `assets.js` are included, so regeneration is not needed for UI or engine development.

## 3. Where to work

| Location | Contents |
|---|---|
| `release/` | Original standalone release; immutable reference |
| `source/engine.js` | Deterministic simulation class `Lab`, commands, scheduling, defects, process and metrics |
| `source/balance_config.json` | Numerical authority: economy, time, workloads, roles, AI, process and governance |
| `source/scenarios.json` | Scripted strategy scenarios and seeds |
| `source/app.html`, `app.js` | UI shell, interaction, dialogs, controls |
| `source/desktop.css`, `fixed_mobile.css`, `mobile.css` | Responsive styling; inspect build.py for active stylesheet inputs |
| `source/office.js`, `hybrid.js` | Isometric office, integrated agent slots and interaction overlays |
| `source/insights_model.js`, `performance.js` | Performance and competency analytics, diagnostic presentation |
| `source/assets/`, `assets.js`, `render_assets.py` | 65 rendered WebP assets, embedded manifest and procedural art generator |
| `source/test_*.js`, `test_*.py` | Current engine and carried-forward browser tests |
| `docs/` | Authoritative Markdown specifications, plus current handoff amendments |
| `research/` | Calibration data and two reproducible 960-run responsibility experiments |
| `reference/` | Selected implemented screenshots and actual playtest feedback |
| `history/` | Original historical browser scripts and their referenced v0.10.4–v0.10.7 release HTMLs |
| `verification/` | Fresh test output, original release hash, handoff environment |

## 4. Read in this order

1. `docs/00_CURRENT_STATE_AND_NEXT_STEPS.md` — latest snapshot and prioritized local backlog.
2. `docs/START_HERE.md`, then `01_GDD_v2.0.md`, `02_SDD_v2.0.md`, `03_TDD_v2.0.md`.
3. `04_UI_UX_v2.0.md`, `05_Balance_v2.0.md`, `06_QA_v2.0.md`.
4. `07_Multiplayer_v1.0.md`, `08_Workshop_v1.0.md`, `09_Roadmap_v2.0.md` for planned production work.

Current code/config govern actual implementation; approved design documents govern intent. Later revision amendments supersede older conflicting descriptions. The studies are historical evidence, not shipped behavior. No parallel DOCX/PDF copies of the specifications are included. The next proposed major milestone is v0.11; first address v0.10.9 agent UX and complete playtesting.
