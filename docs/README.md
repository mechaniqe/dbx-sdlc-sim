# Design documentation (Markdown baseline v2.0)

## Reading order

1. [00_CURRENT_STATE_AND_NEXT_STEPS.md](00_CURRENT_STATE_AND_NEXT_STEPS.md): what is implemented
   in v0.10.8, and the prioritized backlog.
2. [01_GDD_v2.0.md](01_GDD_v2.0.md): game design: vision, loop, phases, workforce, governance.
3. [02_SDD_v2.0.md](02_SDD_v2.0.md): simulation design: clock, scheduling, work, defects, economy,
   invariants.
4. [03_TDD_v2.0.md](03_TDD_v2.0.md): technical design: architecture, engine interface, integration
   boundaries.
5. [04_UI_UX_v2.0.md](04_UI_UX_v2.0.md), [05_Balance_v2.0.md](05_Balance_v2.0.md),
   [06_QA_v2.0.md](06_QA_v2.0.md).
6. Planned production work: [07_Multiplayer_v1.0.md](07_Multiplayer_v1.0.md),
   [08_Workshop_v1.0.md](08_Workshop_v1.0.md), [09_Roadmap_v2.0.md](09_Roadmap_v2.0.md).

## How to read the specs

- **Precedence:** code and `src/config/balance_config.json` govern actual behavior; the specs govern
  intent. Where they disagree, treat it as a bug in one or the other and resolve it explicitly.
- Each spec has a stable body plus **version amendments** (sections headed "vX.Y.Z …"). Later
  versions supersede conflicting earlier text. The amendments are not in chronological order within
  a file. The per-version summary is in [../CHANGELOG.md](../CHANGELOG.md).
- Old build/test commands quoted inside historical amendments (e.g. `test_desktop.py`,
  `test_office.py`, `/usr/bin/chromium`) refer to earlier layouts; see the root
  [README](../README.md) for current commands.
- The research studies (`research/`) are evidence, not shipped behavior.
