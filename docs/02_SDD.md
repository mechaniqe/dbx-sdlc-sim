# Simulation Design Document

Describes the engine in build v0.12.1 (`src/engine.ts`, config 1.2.2). This is the implementation
contract at a readable level. For exact formulas and edge cases, `engine.ts` and
`balance_config.json` are authoritative. Coefficients are simulated, not empirically calibrated.

## State and clock

`Lab` owns: config, scenario, seed, tick, balance, workers, features, defects, events, history,
knowledge, PM service, process jobs, statistics, capacity history and telemetry.

A feature tracks: stage index, function (execution / verification / approval), remaining work,
producer, assigned worker, policy, attempts, repair, ready tick, release status and waiting reason.

- One step = one hour. Scenario commands for the current tick apply before work. Phases start at
  ticks 120 and 240.
- Monetary charges are rounded to integer cents. Work uses floating point, not the original SDD's
  fixed-point contract.
- **Randomness:** a stable synchronous 32-bit hash (`sample(...key)`) of seed plus
  feature/stage/attempt keys drives defect events. It is not SHA-256. The engine never calls
  `Math.random`. Presentation-only randomness, such as unit names, lives in the UI and does not
  touch simulation state.

## Eligibility and dependency gates

- **Human responsibilities:**
  - A worker needs at least one positive eligible entry; legacy weights normalize to 1.
  - The `_execute` / `_review` suffixes separate execution duties from review duties.
- **Independent review:** needs a different producer and review competency ≥ 0.5.
- **Self-review:** needs the producer to hold the compatible combined responsibility. If that isn't
  available, review converts to a peer/human reviewer.
- **Agent execution:** needs a matching stage and function, and fewer than 2 unverified outputs
  from that agent.
- **Agent peer verification:** needs a matching stage and function and a different producer.
- **Approval:** needs a distinct, authorized human Technical Lead, Developer or QA. A Deployment
  responsibility is not required.
- **Dependencies:**
  - BA has no cross-feature prerequisite gate.
  - For later stages, the prerequisite must be released or must have advanced past the current
    stage. In practice, release waits for the prerequisite's release.
- **Regressions:** a regression clears affected active reservations and keeps remaining work.
  Completed dependent stages are not invalidated retroactively.

## Tick and scheduling

1. Apply scenario commands; announce milestones and new scope.
2. Update process maintenance, operating fees and availability. Derive ready features, PM demand
   and prior coverage, coordination overhead and knowledge demand.
3. Charge recurring human and agent costs; reset capacity and compute. Mark unfunded workers
   blocked. Revalidate reservations and review ownership.
4. Assign work:
   1. Workers with the supervision service first serve open agent requests they are qualified
      for, interrupting their own work; the rest of the hour goes back to it.
   2. Keep ongoing eligible feature work and immediate self-verification.
   3. Free workers then serve supervision requests and accumulated coordination/knowledge demand
      (served once the backlog reaches `scheduler.service_batch_threshold`, 0.8; the backlog is
      capped at `scheduler.service_backlog_cap`, 2 reference hours).
   4. Then eligible process jobs.
   5. Then match the remaining free workers globally to flow-ordered eligible features. Features
      go in this order: repair first, later stage first, verification/approval before execution
      at the same stage, then priority, then ID. Among workers, prefer higher stage competency,
      then a stable worker ID.
   5. Remaining idle workers serve residual continuous demand.

   One active duty per worker per tick and one worker per feature. Approval uses real capacity.
5. Complete finished tasks; run defect detection, generation and rework; apply transitions; update
   waiting reasons and knowledge; advance the clock. Every 40 ticks, monitor released features for
   incidents and take a metrics snapshot. Clear invalid dependency reservations.

**Working style per stage.** When a person starts execution work, the execution method and
review policy come from their own setting for the stage (`exec`, `review`), else the
organization policy (`Lab.org`, set with `set_org_execution_method` / `set_org_review_policy`),
else human execution with self-review (`Lab.execMethod`, `Lab.reviewPolicy`). The two halves
resolve separately, so a person with only an own execution method follows the organization's
review policy. `clear_worker_policy` drops both of a person's settings for a stage. Agents ignore
the organization policy: an agent's review is its own, else AI-only self-review. The organization
policy covers the five stages, not PM coordination, and has the same phase gates as a person's
setting (AI execution and review from phase 2, review agents from phase 3). It applies to work
started after the change, like any policy change.

**Coordination coverage** is clamped exponential smoothing: 0.85 × previous coverage + 0.15 ×
(current service / demand).

This is a greedy, heuristic flow scheduler, not an optimizer or an exact percentage allocator.
- There is no strict WIP limit beyond the agent unverified-output cap.
- Process-job ordering is implementation-specific (see `processJob`).
- Continuous service demand is batched, with no exact time-share.

A two-pass "regular then backup duties" scheduler was tested in `research/backup_study/`. Its
results were mixed, so it was not adopted.

## Work and verification

- **Base effort:** the feature's config value for the stage, scaled by the repair fraction during
  rework.
- **Human methods:** effort splits into preparation (25%) and production (75%), each with
  method-specific factors. Shared knowledge discounts AI preparation. An operational process
  improvement multiplies future execution work for its stage.
- **Progress per tick:** min(remaining, available hours × competency, funded compute/capacity).
  Human AI compute use is based on the original task effort, not the process-reduced workload.
- **Review effort:** default technical review is 20% of base effort (minimum 1), times method
  factors. Reviewing AI-generated output costs humans extra effort (see `start`). Skipping review
  on a high-risk feature falls back to a permitted review.
- **Release:**
  1. Deployment preparation and verification.
  2. A separate approval, for high-risk features: 1 reference hour at rate 1; adds no defect
     detection.
  3. Release.
- **Handover:** changes and handovers can add a 10% effort penalty.

## Defects and context

- **Origin:** latent defects can originate at every stage. Their probability depends on accuracy,
  risk, method, context and BA alignment.
- **Severity and detection:** severity is minor, major or critical. Stage work and formal review
  can detect defects. Correlation weakens self-review and AI-on-AI review.
- **Repair:** detection starts repair from the origin stage through the affected stages.
- **Incidents:** weekly production monitoring can reopen released features. A feature's first
  release is not repeated after an incident, so available value can decline.
- **Context:** knowledge coverage and freshness improve with maintenance and decay without it.
  Defects in a feature's own upstream artifacts or prerequisites reduce context.
- **Agents and context:** below the context threshold, agents raise clarification requests, and
  they can also raise exceptions. Both need human supervision from a worker with the supervision
  service and stage competency ≥ 0.5. For example, Analysis can be supervised by BA (1.0), PM
  (0.75) or QA (0.5), but not by TL or DEV. Supervision is separate from artifact verification.
  - The supervision rate is the worker's manual rate in the request's stage (`competency()`).
    Each supervisor clears requests one at a time, in flow order. Supervision interrupts the
    supervisor's own task: requests are served at the start of the hour, and any capacity left
    goes back to the task, which the supervisor keeps. A request raised during an hour is served
    the next hour.
  - While a request is open, no agent can take that stage's work. A free human eligible for it
    can take it over: starting the task withdraws the request (`handover` event). One agent can
    raise requests on every ready feature in its stage in the same tick, since raising one uses
    no capacity.
  - Deactivating (releasing) an agent withdraws the requests it raised (`f.requestBy`), each
    logged as a `handover` event.
  - **Telemetry (no effect on behavior):** `f.requestKind` (`clarification` or `exception`) and
    `f.requestWork` record the open request; `f.supervisor` and `w.supervising` record who
    worked on it in the last tick. `src/supervision_model.ts` derives
    coverage and request states from these and the config.

## Process jobs

- **Queueing:** a job is queued if it isn't already, even during preparation.
- **Setup:** the first eligible setup work charges the one-time fee. Setup and maintenance consume
  exclusive human capacity at role competency. CI needs Deployment execution capacity; the other
  jobs need execution capacity for their own stage. CD waits for operational CI.
- **Maintenance:** accrues each tick (weekly work ÷ 40), and installed fees are charged each tick.
  A backlog over 2 work units suspends the benefit.
- **Cancellation:** a job can be cancelled before activation, without refund. There is no
  decommissioning once operational.
- **Effects:** apply only once operational, at the start of a new execution component, never
  retroactively.
  - Requirements templates reduce BA effort and defect generation.
  - CI and automated testing detect supported subsets of latent defects.
  - Workflow automation reduces coordination demand.
- There is no separate machine-runtime queue.

## Economy and evaluation

- **Budget:** starts at 14,500,000 cents. Charges per tick:
  - salary (weekly ÷ 40);
  - agent active fee and agent compute;
  - human AI compute;
  - knowledge activation;
  - process fees.

  Unfunded work blocks.
- **Metrics:**
  - released features and weighted delivered value %;
  - spend;
  - paid human utilization;
  - rework hours;
  - detected defects and approvals;
  - unresolved defects among released features, and critical escaped count;
  - quality = 100 × clamp(1 − severity-weighted unresolved defects / released value), null before
    any release.
- `savedWork` is nominal reference work saved, not actual labor saved.
- There is no revenue and no composite rank.

## Telemetry

The engine records:

- accepted command payloads (decisions);
- each feature's first release, with lead time from scheduled availability;
- per-phase work, spend and rework;
- waiting feature-hour observations.

**Waiting categories:** dependency, context, scheduled handoff, missing competency or reviewer,
governance, budget, and eligible capacity. These are observational queues, not proof of causal
bottlenecks.

**Phase accounting:** initial charges count toward phase 1; charges between ticks count toward the
next tick.

`capacityHistory[workerId]` records role, type and weekly hours per category. Removed workers stay
in history.

## Invariants

- A completed execution component does not mean verified completion.
- A high-risk release cannot happen until an authorized human other than its producer has approved
  it.
- A worker cannot progress two assignments in one tick, and a feature cannot be progressed by two
  workers at once.
- Dependency-blocked tasks keep their progress. Later pending stages must not appear independently
  blocked.
- A process investment may consume capacity but cannot bypass phase restrictions or governance.
- The same seed and ordered commands must produce identical results on the pinned engine and
  runtime (check with `node tools/fingerprint.js`).
- Nothing guarantees strict allocation fairness or throughput.

## Known divergences and discrepancies

- **From the original SDD:**
  - floating point instead of fixed point, and a prototype hash instead of SHA-256;
  - activity gates instead of initial release gating;
  - a heuristic scheduler;
  - separate release authorization;
  - process infrastructure;
  - no server clock, persistence or authoritative protocol.

  Reconcile these before building multiplayer, rather than silently enforcing the historical
  formulas.

## Production migration boundary

The approved target is a global clock with equivalent, independent units. Serialization,
fixed-point migration and secure replay are not implemented. Any migration needs explicit
conformance tests and a new engine version. See [07_MULTIPLAYER.md](07_MULTIPLAYER.md).
