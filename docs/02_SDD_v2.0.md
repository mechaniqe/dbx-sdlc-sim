# Simulation Design Document

## Current revision — v0.10.3 (supersedes conflicting earlier text)

No engine or scheduling change in playable v0.10.3. Experimental two-pass scheduling prioritizes regular duties for free workers then fills remaining capacity with backup duties, retaining existing active tasks. Mixed benchmark outcomes mean the policy is not adopted.


## Current revision — v0.10 (supersedes earlier conflicting statements)

Telemetry records accepted command payloads, first release per feature (including lead time from scheduled availability), phase-specific work/spend/rework and waiting feature-hour observations. First releases are not repeated after incidents; available value can decline. Waiting categories distinguish dependency, context, scheduled handoff, missing competency/reviewer, governance, budget and eligible capacity. Observational queues are not proof of causal bottlenecks. Phase accounting includes initial charges in phase 1 and charges between ticks in the next tick. Hidden defect mechanics unchanged.


The AI-powered SDLC | Document v2.0 | Prototype v0.9.1

Status: Current prototype baseline; future requirements explicitly identified.

Current implementation contract. For exact formulas and edge cases, `engine.js` and `balance_config.json` are authoritative.

## State and clock
`Lab` owns config, scenario, seed, tick, balance, workers, features, defects, events, history, knowledge, PM service, process jobs and statistics. A feature tracks stage index, function (execution/verification/approval), remaining work, producer, assigned worker, policy, attempts, repair, ready tick and release status. One step represents an hour. Scenario commands at current tick apply before work; phase determined by ticks 120/240. Monetary charges rounded to integer cents. Work uses floating-point arithmetic, not the original SDD fixed-point contract. Stable synchronous 32-bit hash samples defect events from seed and feature/stage/attempt keys; not SHA-256.

## Eligibility and dependency gates
Human responsibility selection requires at least one positive eligible entry (legacy weights normalized to 1); suffixes `_execute`/`_review` separate duties. Independent review requires a different producer and competency at least 0.5. Self-review requires producer and compatible combined activity allocation; unavailable self reviewer converts to peer/human. Agent execution requires matching stage/function and unverified output count below 2. Agent peer verification requires matching stage/function and different producer. Approval requires a distinct authorized human Lead/Dev/QA regardless of deployment allocation. BA has no cross-feature prerequisite gate; for later stages, prerequisite must be released or have advanced past the current stage. This means release waits for prerequisite release. Regressions clear affected active reservations and preserve remaining work; no retroactive invalidation of completed dependent stages.

## Tick and scheduling
1. Apply scenario commands; announce milestones/new scope.
2. Update process maintenance, operating fees and availability; derive ready features, PM demand and prior coverage, coordination overhead and knowledge demand.
3. Charge human/agent recurring cost, reset capacity/compute; mark unfunded workers blocked. Revalidate reservations and review ownership.
4. Preserve ongoing eligible feature work and immediate self-verification first. Free workers serve supervision requests and accumulated coordination/knowledge demand (threshold 0.8, cap 2 reference work hours), then eligible process jobs. Match remaining free workers globally to flow-ordered eligible features: repair first, later stage first, verification/approval first at same stage, priority then ID. Prefer higher stage competency, then stable worker ID. Serve residual continuous demand with remaining idle workers. One active duty per worker per tick and one worker per feature. Approval uses real capacity.
5. Complete finished tasks, perform detection/generation/rework and transitions; update waiting reasons and knowledge; increment clock. Every 40 ticks monitor released features for incidents and snapshot metrics. Clear invalid dependency reservations.

Note: this is heuristic flow scheduling, not an optimizer or exact percentage allocator; no strict WIP limit except agent unverified output cap. Process job ordering is implementation-specific; see `processJob`. Continuous service demand is batched; no exact time-share or optimal allocation is promised.

## Work and verification
Base stage effort from feature config, scaled by repair fraction. Human methods split preparation (25%) and production (75%) with method-specific factors. Shared knowledge discounts AI preparation. Conventional process factor multiplies future execution work. Progress = min(remaining, available hours × competency, funded compute/capacity). Human AI compute usage is based on original task effort, not reduced process workload. Default technical review effort 20% of base (minimum 1), with method factors and extra human effort for AI-generated output; see `start`. High-risk review skip falls back to permitted review. Deployment preparation and verification transition to separate approval, then release; approval itself is 1 reference hour at rate 1 and does not add defect detection. Changes/handover can incur 10% effort penalty.

## Defects and context
Latent defects originate across stages, with probability driven by accuracy, risk, method, context and BA alignment. Severity minor/major/critical, stage detection and formal review may reveal them; correlation weakens self or AI-on-AI review. Detection initiates repair from origin through affected stages. Weekly production monitoring may reopen releases. Knowledge coverage/freshness improve through maintenance and decay without it; defects in own upstream artifacts or prerequisites reduce context. Agents may request human clarification/exception work; supervision is separate from artifact verification. All coefficients in JSON; output is simulated, not empirically calibrated.

## Process jobs
Queue a job if absent, even in preparation. First eligible setup work charges one-time cost. Setup and maintenance consume exclusive human capacity at role competency; CI requires Deployment execution capacity, other jobs corresponding stage execution. CD waits for operational CI. Maintenance accrues each tick (weekly work / 40); installed fees charged each tick; backlog >2 work units suspends benefit. Jobs may be cancelled before activation without refund; no operational decommissioning. Effects apply when operational at start of a new execution component, not retroactively. Requirements reduce BA effort and generation probability; CI/testing detect supported subsets of latent defects; workflow reduces coordination demand. No separate machine-runtime queue.

## Economy and evaluation
Budget starts 14,500,000 cents; salary weekly/40 per tick, agent active fee and compute, human AI compute, knowledge activation and process fees. Unfunded work blocks. Metrics: released features, weighted delivered value %, spend dollars, paid human utilization, rework hours, detected defects, approvals, unresolved defects among released features, critical escaped count, quality = 100 × clamp(1 − severity-weighted unresolved defects / released value), null before release. SavedWork is nominal reference work saved, not actual labor saved. No revenue or composite rank. See current config for all constants.

## Known divergences from original SDD
Floating point and prototype hash; activity gates instead of initial release gating despite stale config metadata; heuristic scheduler; separated release authorization; process infrastructure; no server clock, persistence or authoritative protocol. Reconcile before multiplayer implementation rather than silently enforcing historical formulas.

## Invariants and transition acceptance
- A completed execution component does not imply verified completion. A high-risk release cannot occur until an authorized human other than its producer has approved it.
- A worker cannot progress two assignments in one tick; a feature cannot be progressed simultaneously by two workers.
- Dependency-blocked tasks retain progress; later pending stages must not appear independently blocked.
- A process investment may consume capacity but cannot bypass phase restrictions or governance.
- Identical seed and ordered commands must produce identical results on the pinned engine/runtime.
- Do not infer strict allocation fairness or guaranteed throughput from the current heuristic.

## Production migration boundary
Approved target: global clock and equivalent independent units. Serialization, fixed-point migration and secure replay are not implemented; any migration requires explicit conformance tests and a new engine version.

## Source and precedence
Consolidated from the v0.9.1 documentation pack, historical v1.0 GDD/SDD/TDD and UI/UX handoff, and v0.9.1 release notes. Current code and configuration govern implemented behavior; the current specifications govern approved design intent. Numerical values are provisional. Historical material is retained for traceability, not as an active specification.


## v0.10.2 revision

Coordination coverage is clamped exponential smoothing of previous coverage (0.85) and current service/demand (0.15). Existing accuracy, review and AI rules unchanged; competency-based matching is greedy, not globally optimal.


## v0.10.8 revision — current implementation

v0.10.7 limits autonomous agents to four. v0.10.8 name generation is presentation-only and does not consume simulation randomness.
