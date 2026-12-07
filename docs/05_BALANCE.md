# Balancing & Economy

Describes configuration **1.2.2** (`src/config/balance_config.json`), used by build v0.12.1. The
config is the numerical authority. The tables below are a readable reference, not an alternative
configuration. All values are provisional game values, not empirical, and are not yet validated by
human playtests. The historical v1.0 configuration is not in this repository; tune only this one.

## Time and budget

- 480 ticks (hours); 8 h/day, 5 days/week. AI assistance unlocks at tick 120 and agents at tick 240.
  Snapshots every 40 ticks. The Process tab opens at tick 40 (week 2; `process_unlock_tick`, UI only).
- **Starting budget:** $145,000.
- **AI compute:** human $20/h; agent $35/h plus a $5 active fee per tick. Shared knowledge activation
  costs $1,000.

## Features and workload

Execution work is in reference hours. Current values are the v0.9.7 workload × **1.7** (see
Calibration below). Release happens in the Deployment stage.

| Feature | Wave (tick) | Risk | Prerequisite | Value | BA / Arch / Dev / QA / Release |
| --- | ---: | --- | --- | ---: | --- |
| Authentication | 0 | high | — | 3 | 18.51 / 16.46 / 49.37 / 24.68 / 8.23 |
| Storage | 0 | medium | — | 2 | 16.46 / 20.57 / 57.60 / 22.63 / 8.23 |
| Notifications | 0 | low | — | 1 | 12.34 / 10.29 / 32.91 / 16.46 / 6.17 |
| History | 0 | low | — | 1 | 12.34 / 12.34 / 37.03 / 18.51 / 6.17 |
| Upload | 120 | low | Storage | 1 | 12.34 / 10.29 / 37.03 / 18.51 / 6.17 |
| Permissions | 120 | high | Authentication | 3 | 20.57 / 18.51 / 61.71 / 30.86 / 8.23 |
| Audit logs | 120 | high | History | 3 | 20.57 / 18.51 / 61.71 / 32.91 / 8.23 |
| Search | 240 | medium | Storage | 2 | 16.46 / 16.46 / 53.48 / 24.68 / 6.17 |
| Approvals | 240 | high | Permissions | 3 | 24.68 / 22.63 / 82.28 / 37.03 / 10.29 |
| Reporting | 240 | medium | Audit logs | 2 | 18.51 / 16.46 / 57.60 / 24.68 / 8.23 |

- Technical review is 20% of base effort (minimum 1 hour).
- High-risk features need human approval (1 hour). Low- and medium-risk features may skip review.

## Roles

| Role | Weekly cost | Productivity (primary = 1.0; others) |
| --- | ---: | --- |
| Project Manager | $1,800 | PM 1.0, BA 0.75 |
| Business Analyst | $1,500 | BA 1.0, PM 0.6, QA 0.4 |
| Technical Lead | $2,400 | Arch 1.0, Dev 0.85, Deploy 0.85, QA 0.6, PM 0.5 |
| Developer | $1,800 | Dev 1.0, Arch 0.75, Deploy 0.6, QA 0.5 |
| QA Engineer | $1,400 | QA 1.0, BA 0.5 |

Review competency mirrors productivity. Accuracy is 0.97 in the primary activity and lower
elsewhere. Independent review needs review competency ≥ 0.5. Up to eight humans; handover penalty
10%.

## AI and agents

| Execution method | Preparation | Production | Risk | Compute h / base unit |
| --- | ---: | ---: | ---: | ---: |
| Human | 1.0 | 1.0 | 1.0 | 0 |
| Assisted | 1.1 | 0.6 | 0.95 | 0.2 |
| Generated | 1.35 | 0.2 | 1.35 | 0.6 |

| Review method | Effort | Detection | Compute h / base unit |
| --- | ---: | ---: | ---: |
| Human | 1.0 | 1.0 | 0 |
| Assisted | 0.75 | 1.15 | 0.25 |
| AI-only | 0.25 | 0.95 | 0.6 |
| Skip | 0 | 0 | 0 |

- Preparation and production split work 25% / 75%. Human review of AI-generated output costs 1.5×
  effort.
- **Agents:**
  - At most 4 active.
  - Productivity 3, accuracy 0.88, review competency 0.9.
  - Context threshold 0.73; clarification and exception work 1.5 h each.
  - Supervisor competency ≥ 0.5; at most 2 unverified outputs.
- **Correlation:** self-review 0.65, AI-on-AI review 0.5.

## Process investments

| Improvement | Setup work | Setup fee | Maintenance work/week | Fee/week | Effect |
| --- | ---: | ---: | ---: | ---: | --- |
| Requirements templates | 8 | $200 | 0.5 | $0 | −12% BA effort; defect generation risk ×0.8 |
| Continuous integration | 16 | $500 | 1 | $100 | −12% Dev effort; detects integration defects (coverage 0.45) |
| Automated testing | 20 | $750 | 2 | $150 | −40% QA effort; detects regression defects (coverage 0.55) |
| Continuous delivery | 16 | $500 | 1 | $100 | −60% deployment effort; requires CI |
| Workflow automation | 10 | $300 | 0.5 | $50 | −30% PM coordination demand |

Benefits are suspended when maintenance falls more than 2 hours behind.

## Calibration history

- **v0.10:** execution work was multiplied by 1.7 to expose operational trade-offs.
  - Candidates 1.0 / 1.4 / 1.7 / 2.0 were compared over 30 shared seeds per strategy (1,320 runs).
    See `research/calibration/calibration.txt`.
  - 1.7 was chosen for differentiation. It is recorded as `calibration.execution_work_multiplier_vs_v097`
    and is already applied: **do not apply it again.**
- **v0.10.7:** active agent cap cut from 8 to 4, and the `aggressive_automation` scenario adapted.
- **No numerical changes in:**
  - v0.10.1–v0.10.6;
  - v0.10.8;
  - v0.10.9 (supervision UX and telemetry only);
  - v0.10.10 (scheduling rules only: human takeover of agent requests, withdrawal on
    deactivation; scripted scenario results unchanged);
  - v0.10.15 (scheduling rule only: supervision interrupts the supervisor's own task;
    `governed_agentic` mean lead time 187 → 183 h, releases unchanged).
- **v0.10.3 backup study:** a separate 960-run study (two teams, four operating models, four
  policies, 30 paired seeds 201–230). Backup-only priority helped some strategies and hurt others,
  so it was not adopted. See `research/backup_study/`.
- **Analytics thresholds (display only, not economic mechanics):**
  - The competency review prompt needs ≥8 assessed hours, with ≥25% of them below 0.70 reference.
  - The spend projection extrapolates the average spend rate after 40 h. It is not a forecast.

## Benchmark (scripted scenarios, current build)

`tests/engine/test_scheduler.js` runs 10 scripted strategies × seeds 1–30 and writes
`test-output/batch_results.json`. Results from the 2026-12-06 run:

| Strategy | Mean releases | Mean value | All 10 released | Mean spend |
| --- | ---: | ---: | ---: | ---: |
| traditional_balanced | 8.77 | 83.7% | 0/30 | $128,400 |
| developer_heavy | 0.00 | 0.0% | 0/30 | $129,600 |
| small_no_pm | 4.97 | 51.7% | 0/30 | $85,200 |
| review_heavy | 7.83 | 74.0% | 0/30 | $128,400 |
| minimal_review | 8.90 | 84.6% | 0/30 | $128,400 |
| ai_development_only | 9.57 | 94.6% | 18/30 | $133,240 |
| ai_balanced | 9.80 | 97.5% | 25/30 | $132,601 |
| governed_agentic | 9.73 | 96.5% | 22/30 | $127,817 |
| aggressive_automation | 4.37 | 34.0% | 0/30 | $85,283 |
| stale_knowledge | 9.57 | 94.6% | 18/30 | $134,240 |

Automated human-led (traditional plus CI/testing/CD): 9.70 releases, 96.0% value
(`test_competency.js`).

These scenarios are test strategies, not prescribed optimal builds. Developer-heavy fails for lack
of competencies. Note that the AI strategies currently lead: check in playtests that this reflects
real trade-offs and not an AI advantage built into the coefficients.

## Next balancing work (proposed)

- Differentiate quality, time-to-value and cost without forcing an AI win.
- Run shared-seed comparisons of lean cross-functional, process-first, AI-assisted and governed
  agentic teams.
- Evaluate:
  - process payback;
  - authorization queues;
  - context preparation;
  - hidden defects and late rework.
- Use held-out seeds. Freeze a new config only after human playtests, and keep old fixtures for
  regression.
