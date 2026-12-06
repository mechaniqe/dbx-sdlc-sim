# Balancing & Economy Document

## Current revision — v0.10.3 (supersedes conflicting earlier text)

No numerical balance changes. Separate 960-run backup study: two teams, four operating models, four policies, 30 paired seeds (201–230). Backup-only priority improves some strategies but hurts others; not adopted. Analytics review prompt: ≥8 assessed human delivery hours and ≥25% hours at reference coefficient below 0.70; provisional display threshold, not an economic mechanic.


## Current revision — v0.10.2

v0.10.2 retains v0.10 numerical parameters byte-for-byte. Spend projection extrapolates average spend since launch after 40h; not a forecast or new balance parameter.


## Current revision — v0.10 (supersedes earlier conflicting statements)

Current configuration 1.2.0 uses a uniform 1.7 multiplier to v0.9.7 execution work. Previous workload table is historical; current values below. Budget $145,000; 480 ticks and unlocks 120/240 unchanged. Automated comparison on same 30 seeds per strategy; 1.0/1.4/1.7/2.0 candidates in calibration.txt. Selected 1.7 for differentiation; not a final empirically validated balance.

| Feature | BA / Arch / Dev / QA / Release reference hours |
|---|---|
| Authentication | 18.51 / 16.46 / 49.37 / 24.68 / 8.23 |
| Storage | 16.46 / 20.57 / 57.60 / 22.63 / 8.23 |
| Upload | 12.34 / 10.29 / 37.03 / 18.51 / 6.17 |
| Permissions | 20.57 / 18.51 / 61.71 / 30.86 / 8.23 |
| Search | 16.46 / 16.46 / 53.48 / 24.68 / 6.17 |
| Approvals | 24.68 / 22.63 / 82.28 / 37.03 / 10.29 |
| Notifications | 12.34 / 10.29 / 32.91 / 16.46 / 6.17 |
| History | 12.34 / 12.34 / 37.03 / 18.51 / 6.17 |
| Audit logs | 20.57 / 18.51 / 61.71 / 32.91 / 8.23 |
| Reporting | 18.51 / 16.46 / 57.60 / 24.68 / 8.23 |


The AI-powered SDLC | Document v2.0 | Prototype v0.9.1

Status: Current prototype baseline; future requirements explicitly identified.

Active configuration internal version 1.1.0; provisional game values, not empirical. Original balance ZIP is historical only.

## Workload reference
| Feature | Unlock tick | Risk | Prerequisite ID | Value | BA / Arch / Dev / QA / Release reference hours |
|---|---:|---|---|---:|---|
| Authentication | 0 | high | — | 3 | 10.89 / 9.68 / 29.04 / 14.52 / 4.84 |
| Storage | 0 | medium | — | 2 | 9.68 / 12.10 / 33.88 / 13.31 / 4.84 |
| Upload | 120 | low | storage | 1 | 7.26 / 6.05 / 21.78 / 10.89 / 3.63 |
| Permissions | 120 | high | auth | 3 | 12.10 / 10.89 / 36.30 / 18.15 / 4.84 |
| Search | 240 | medium | storage | 2 | 9.68 / 9.68 / 31.46 / 14.52 / 3.63 |
| Approvals | 240 | high | permissions | 3 | 14.52 / 13.31 / 48.40 / 21.78 / 6.05 |
| Notifications | 0 | low | — | 1 | 7.26 / 6.05 / 19.36 / 9.68 / 3.63 |
| History | 0 | low | — | 1 | 7.26 / 7.26 / 21.78 / 10.89 / 3.63 |
| Audit logs | 120 | high | history | 3 | 12.10 / 10.89 / 36.30 / 19.36 / 4.84 |
| Reporting | 240 | medium | audit | 2 | 10.89 / 9.68 / 33.88 / 14.52 / 4.84 |

## Process investments
| Improvement | Setup work | Setup fee | Maintenance work/week | Fee/week | Effect |
|---|---:|---:|---:|---:|---|
| Requirements | 8 | $200 | 0.5 | $0 | 12% BA reduction; generation risk ×0.8 |
| CI | 16 | $500 | 1 | $100 | 12% Dev reduction; integration coverage 0.45 |
| Testing | 20 | $750 | 2 | $150 | 40% QA reduction; regression coverage 0.55 |
| CD | 16 | $500 | 1 | $100 | 60% deployment reduction; requires CI |
| Workflow | 10 | $300 | 0.5 | $50 | 30% PM demand reduction |


## Next balancing work (proposed)
Increase challenge or differentiate quality, time-to-value and cost without forcing an AI win. Run shared-seed comparisons of lean cross-functional, process-first, AI-assisted and governed agentic teams. Evaluate process setup/maintenance payback, release authorization queues, context preparation, hidden defects and late rework. Freeze a new config only after human playtests. Preserve old fixtures for regression.


## Numerical authority
Use the packaged balance_config.json for role competencies, salaries, AI method factors, defect probabilities, coordination, knowledge and all other numerical parameters. The table is a readable reference, not an alternative configuration. Scenario fixtures are test strategies, not prescribed optimal builds. Do not edit the historical v1.0 configuration to tune this release.

## Source and precedence
Consolidated from the v0.9.1 documentation pack, historical v1.0 GDD/SDD/TDD and UI/UX handoff, and v0.9.1 release notes. Current code and configuration govern implemented behavior; the current specifications govern approved design intent. Numerical values are provisional. Historical material is retained for traceability, not as an active specification.


## v0.10.2 revision

No numerical productivity, accuracy, AI, budget or workload coefficients changed. New scheduling benchmark (30 seeds each): manual balanced 8.77 releases/83.65% value; automated human-led 9.70/96.03%; AI development 9.57/94.60%; balanced AI 9.80/97.46%; governed agentic 9.73/96.51%; aggressive automation 3.77/31.11%. Provisional; independent seeds and human playtesting pending.


## v0.10.8 revision — current implementation

v0.10.7 reduces active agent cap to four and adapts the aggressive automation scenario; other parameters unchanged. v0.10.8 has no balancing changes.
