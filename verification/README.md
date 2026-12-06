# Handoff checks (2026-12-06)

> Historical record of the original handoff. Paths and commands below refer to the original flat `source/` layout; for current commands see the root README.

- Extracted original source v0.10.8 and Markdown r0108. `python build.py` output matched the original shipped HTML byte-for-byte; application source and config are unchanged.
- All seven Node scripts passed, including 300 scheduler scenario runs, competency, governance, process, telemetry and analytics checks. Fresh output saved here.
- Eight carried-forward Python/Playwright scripts ran against v0.10.8 and passed: random naming, integrated office, employee editor, phase-three policies, scrolling, competency analytics, hiring competency and performance UI. Scripts adapted for current filename, portable Chromium launch and local screenshots. The hiring test initially failed at portrait size because the settings drawer was still open and intercepted the click. Closing it in the test navigation resolved the failure at all three sizes; initial log and test are retained. No app code was altered.
- This is targeted browser regression, not exhaustive end-to-end or visual testing. Historical separate-room tests are excluded from the current suite. Firefox, real devices, multiplayer and human-playtest validation remain outstanding.
- Historical benchmark results included separately; not rerun here. The Node scheduler's generated batch_results.json is preserved in this folder as the fresh run.
