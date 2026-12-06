# Design documentation

All specs describe the **current** build (v0.10.8) as a single coherent text. History is in
[../CHANGELOG.md](../CHANGELOG.md).

| Doc | Contents |
| --- | --- |
| [00_CURRENT_STATE.md](00_CURRENT_STATE.md) | One-page snapshot: implemented, not implemented, validation, known issues. **Start here** |
| [01_GDD.md](01_GDD.md) | Game design: vision, loop, phases, workforce, governance, process, AI |
| [02_SDD.md](02_SDD.md) | Simulation: state, eligibility, scheduling, work, defects, economy, telemetry, invariants |
| [03_TDD.md](03_TDD.md) | Technical: module map, build, engine interface, integration boundaries |
| [04_UI_UX.md](04_UI_UX.md) | Interface: IA, HUD, office, editors, pipeline, Insights, responsive rules |
| [05_BALANCE.md](05_BALANCE.md) | Numbers: features, roles, AI, process, calibration history, benchmark |
| [06_QA.md](06_QA.md) | Test suite, validation status, pre-workshop checklist |
| [07_MULTIPLAYER.md](07_MULTIPLAYER.md) | Proposed server architecture and protocol (not implemented) |
| [08_WORKSHOP.md](08_WORKSHOP.md) | Facilitator guide and session plan |
| [09_ROADMAP.md](09_ROADMAP.md) | Next work (v0.10.9), milestones, backlog, change control |

## Rules

- **Precedence:** code and `src/config/balance_config.json` govern actual behavior; the specs
  govern intent. If the two disagree, treat it as a bug in one or the other and resolve it
  explicitly.
- **Edit in place:** when behavior changes, update the affected spec text directly. Don't append
  "vX supersedes…" sections. Put the per-version summary in the CHANGELOG.
- The research studies (`research/`) are evidence, not shipped behavior.
- The pre-consolidation specs (Markdown baseline v2.0 r0108, with per-version amendments and
  historical validation logs) are preserved at git tag `docs-v2.0-r0108`, for example
  `git show docs-v2.0-r0108:docs/03_TDD_v2.0.md`.
