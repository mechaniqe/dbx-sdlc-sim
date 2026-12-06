# Research and experiments (historical, isolated from playable code)

- `calibration/calibration.txt`: original v0.10 workload calibration output. Its factors were tested on the earlier pre-increase baseline; current source already includes the selected workload increase.
- `responsibility_study/`: 960 results, original runner, and exact v0.10.2 source/config/scenarios extracted from its archive. Original runner has absolute paths. The local runner defaults to the included baseline and writes to a new file. Run `node run_local.js` in that directory.
- `workload_benchmark/benchmark.js`: original v0.10 workload-multiplier benchmark (1.0/1.4/1.7/2.0 across all scenarios and seeds), runs against current `src/`. Run `node benchmark.js` in that directory; slow, prints JSON rows per factor.
- `backup_study/`: experimental fork and 960 results with its original README and runner. Run `node run.js` in a working copy; original runner overwrites its results.json. Not part of the shipped engine.

Do not substitute experimental engines for `src/engine.js` without a deliberate merge and testing. Fixed scripted teams do not establish universal optimality. Raw outputs are preserved; experiments were not rerun in this packaging task.
