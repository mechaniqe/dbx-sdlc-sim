# Experimental regular/backup scheduling study — v0.10.2 engine fork

960 runs: 2 fixed teams × 4 operating models × 4 policies × 30 paired seeds (201–230). No balancing coefficients changed. All scenario commands accepted. Run `node run.js` from this directory to reproduce; `engine.js` is an experimental fork, not the playable engine. `results.json` contains all raw run metrics. The benchmark uses the same human roster within each matched cell, the same process investments or AI policies, and identical authorization. Hybrid retains humans and adds two agents, with knowledge/supervision duties assigned as in the earlier responsibility study. Full compatibility enables all positive productivity responsibilities (including PM where allowed); services and process-job scheduling do not use backup tiers. All-regular and selective use the original one-pass scheduler. All-backup and selective-plus-backup use a global regular-first pass followed by backup fill, preserving active assignments and self-review. All-backup uses only the profession's primary delivery stage as regular; selective-plus-backup uses the original enabled delivery stages as regular and expands the remaining compatible duties as backup. Agents and independent approval remain regular. No anticipation of future arrivals or intentional waiting for busy specialists. The experiment does not test a player-facing control or dynamic decisions. Effects are descriptive for these scenarios, not guarantees or isolated causal estimates.

## Results (arithmetic means per configuration)

| Team | Model | Policy | Releases | Value (%) | Utilization (%) | Rework h | Spend ($) | Escaped defects | Secondary delivery hours (%) |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| balanced | ai | all_backup | 9.67 | 95.56 | 58.48 | 51.54 | 132523.73 | 0.57 | 45.94 |
| balanced | ai | all_regular | 9.37 | 91.43 | 58.86 | 58.66 | 132527.01 | 0.60 | 51.88 |
| balanced | ai | selective | 9.83 | 97.62 | 49.26 | 35.96 | 132608.75 | 0.33 | 15.62 |
| balanced | ai | selective_plus_backup | 9.57 | 94.13 | 59.43 | 52.11 | 132519.96 | 0.60 | 50.34 |
| balanced | automation | all_backup | 9.13 | 87.94 | 69.12 | 51.38 | 133845.88 | 0.53 | 53.17 |
| balanced | automation | all_regular | 8.70 | 82.54 | 69.25 | 64.16 | 133845.88 | 0.40 | 58.41 |
| balanced | automation | selective | 9.80 | 97.30 | 55.33 | 32.72 | 134121.25 | 0.33 | 13.86 |
| balanced | automation | selective_plus_backup | 9.13 | 87.78 | 69.17 | 55.03 | 133845.88 | 0.53 | 53.20 |
| balanced | hybrid | all_backup | 9.77 | 96.98 | 53.66 | 53.69 | 138136.84 | 0.77 | 45.83 |
| balanced | hybrid | all_regular | 9.47 | 93.33 | 53.10 | 54.00 | 138299.63 | 0.77 | 53.02 |
| balanced | hybrid | selective | 9.77 | 96.98 | 43.91 | 45.07 | 138887.33 | 0.73 | 19.97 |
| balanced | hybrid | selective_plus_backup | 9.67 | 95.71 | 55.01 | 58.33 | 138147.75 | 0.80 | 52.15 |
| balanced | manual | all_backup | 8.07 | 76.03 | 70.10 | 53.23 | 128400.00 | 0.43 | 46.44 |
| balanced | manual | all_regular | 7.50 | 69.37 | 68.46 | 60.56 | 128400.00 | 0.47 | 58.01 |
| balanced | manual | selective | 8.77 | 83.97 | 58.49 | 35.01 | 128400.00 | 0.33 | 15.22 |
| balanced | manual | selective_plus_backup | 7.67 | 71.11 | 69.92 | 58.21 | 128400.00 | 0.50 | 51.22 |
| lean | ai | all_backup | 6.97 | 62.70 | 78.86 | 38.25 | 89149.17 | 0.37 | 42.22 |
| lean | ai | all_regular | 6.63 | 58.25 | 74.44 | 47.33 | 88878.15 | 0.53 | 59.50 |
| lean | ai | selective | 5.90 | 56.51 | 58.22 | 18.43 | 88532.24 | 0.13 | 5.54 |
| lean | ai | selective_plus_backup | 7.27 | 66.67 | 78.06 | 43.21 | 89022.74 | 0.43 | 45.56 |
| lean | automation | all_backup | 4.10 | 36.35 | 82.76 | 35.24 | 90696.25 | 0.10 | 35.10 |
| lean | automation | all_regular | 5.23 | 49.84 | 81.30 | 47.32 | 90696.25 | 0.13 | 59.25 |
| lean | automation | selective | 5.00 | 51.75 | 64.08 | 17.46 | 90921.25 | 0.10 | 3.03 |
| lean | automation | selective_plus_backup | 5.47 | 52.54 | 82.44 | 35.69 | 90696.25 | 0.27 | 35.94 |
| lean | hybrid | all_backup | 9.37 | 92.06 | 71.06 | 55.91 | 96567.09 | 1.13 | 43.52 |
| lean | hybrid | all_regular | 7.10 | 65.71 | 70.22 | 56.61 | 95967.19 | 0.50 | 61.02 |
| lean | hybrid | selective | 9.73 | 96.67 | 57.97 | 40.01 | 97035.27 | 0.70 | 10.89 |
| lean | hybrid | selective_plus_backup | 9.07 | 88.89 | 70.06 | 61.29 | 96869.20 | 0.80 | 45.87 |
| lean | manual | all_backup | 4.80 | 41.90 | 81.34 | 31.81 | 85200.00 | 0.23 | 37.97 |
| lean | manual | all_regular | 4.93 | 45.24 | 79.29 | 41.89 | 85200.00 | 0.27 | 61.53 |
| lean | manual | selective | 4.90 | 50.63 | 62.64 | 18.40 | 85200.00 | 0.13 | 5.26 |
| lean | manual | selective_plus_backup | 4.60 | 39.52 | 80.58 | 32.17 | 85200.00 | 0.13 | 40.30 |

## Decision
Do not introduce the experimental policy in the playable build yet. All-backup improves over all-regular in six of eight cells but loses to selective in several cells; lean manual and automated delivery are worse under all-backup. Retain checkbox assignments and test forecast-aware backup dispatch separately.
