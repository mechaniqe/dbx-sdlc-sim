# v0.10.5

## v0.10.5 — Workforce configuration and compact workspace (supersedes earlier conflicting UI descriptions)

Employee configuration is a two-tab Responsibilities / Working style editor with shared draft, conditional activity cards, phase-gated policy options and one Save/Cancel footer. Staffing removal is in the worker inspector action menu, with confirmation. Autonomous agent slots remain separate. Desktop HUD uses one row at widths >=1100px, two rows at smaller widths; portrait HUD combines metrics and launch/pause control on its second row. Redundant office title, occupancy label and human-zone heading are hidden; icon-only grid toggle retains accessible name and tooltip. Human/agent overview controls and status chips remain. Notices use a transient six-second overlay. No simulation or balance changes. Measured office SVG scale at 1366x768: 0.986 to 1.457; at 320x568: 0.366 to 0.613; at 390x844 unchanged due to width constraint. Chromium seven-viewport regression passed before notice refinement; latest editor, agentic policy and three desktop wheel regressions passed; final general rerun interrupted after five desktop passes. Physical devices and Firefox remain unverified.

Build: python build.py. Tests: test_employee_editor.py, test_employee_phase3.py, test_team_scroll.py, test_desktop.py, test_compact_hud.py.
