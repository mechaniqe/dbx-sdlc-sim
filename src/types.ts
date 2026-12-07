/* Domain types for the engine and the pure models. Type-only: this module emits no code.
   They describe what src/engine.ts does now; the numbers live in src/config/*.json, which
   src/config/check.ts checks against BalanceConfig and ScenarioSuite. */

// ---------------------------------------------------------------- names

/** A delivery stage id from `project.stages` ('ba', 'arch', 'dev', 'qa', 'deploy'). */
export type StageId = string;
/** A stage id or 'pm' (coordination): the keys of role competency tables. */
export type CompetencyId = string;
/** A role id from `workforce.roles` ('pm', 'ba', 'tech_lead', 'dev', 'qa'). */
export type RoleId = string;
/** A feature risk level, a key of `quality.risk_multiplier` ('low', 'medium', 'high'). */
export type Risk = string;
/** A key of `ai.execution_methods` ('human', 'assisted', 'generated'). */
export type ExecutionMethodId = string;
/** A key of `ai.review_methods` ('human', 'assisted', 'ai_only', 'skip'). */
export type ReviewMethodId = string;
/** A key of `process` ('requirements', 'ci', 'tests', 'cd', 'workflow'). */
export type ProcessId = string;
/**
 * A worker responsibility: a stage (`dev`), a stage with a suffix (`dev_execute`,
 * `dev_review`), or 'pm', 'knowledge', 'supervision'. Allocation keys and scheduler duties use
 * these names; the scheduler also uses 'release_approval'.
 */
export type Duty = string;
/** Defect severity index into the `quality` severity arrays: 0 minor, 1 major, 2 critical. */
export type Severity = number;

// ---------------------------------------------------------------- balance config

export type CompetencyTable = Record<CompetencyId, number>;

export interface RoleConfig {
  primary: CompetencyId;
  weekly_cost_cents: number;
  productivity: CompetencyTable;
  accuracy: CompetencyTable;
  review_competency: CompetencyTable;
}

export interface FeatureSpec {
  id: string;
  name: string;
  /** Lower comes first in the flow order. */
  priority: number;
  risk: Risk;
  value: number;
  /** Feature ids that must be released or further along before this feature leaves BA. */
  prerequisites: string[];
  /** Reference hours per stage. */
  execution_work: Record<StageId, number>;
  /** Tick at which the feature enters the backlog. */
  release_tick: number;
}

export interface ExecutionMethodConfig {
  preparation_factor: number;
  production_factor: number;
  risk_factor: number;
  compute_hours_per_base_unit: number;
}

export interface ReviewMethodConfig {
  effort_factor: number;
  detection_factor: number;
  compute_hours_per_base_unit: number;
}

export interface ProcessConfig {
  name: string;
  /** Stage whose work it reduces; 'pm' reduces coordination demand. */
  stage: CompetencyId;
  /** Setup work in reference hours. */
  setup: number;
  /** One-off cost in cents. */
  cost: number;
  /** Maintenance hours per week. */
  maintenance: number;
  /** Running cost in cents per week. */
  weekly: number;
  /** Fraction of the stage's work it removes while operational. */
  reduction: number;
  description: string;
  /** BA defect-risk multiplier (requirements templates). */
  risk_factor?: number;
  /** Kind of automated check (descriptive; the engine keys checks on the ids 'ci' and 'tests'). */
  check?: string;
  /** Process that must be operational first. */
  requires?: ProcessId;
}

/**
 * src/config/balance_config.json, the numerical authority. Lists what the engine and models
 * read; the JSON also carries descriptive metadata (units, calibration notes, `status`, …) that
 * no code reads.
 */
export interface BalanceConfig {
  version: string;
  time: {
    /** Calendar for display only (the engine counts hourly ticks). */
    hours_per_day: number;
    days_per_week: number;
    deadline_tick: number;
    /** UI onboarding: the Process tab opens, with its own announcement, at this tick. */
    process_unlock_tick: number;
    assistance_unlock_tick: number;
    agents_unlock_tick: number;
  };
  project: {
    stages: StageId[];
    features: FeatureSpec[];
    review_fraction: number;
    minimum_review_work: number;
  };
  workforce: {
    human_limit: number;
    roles: Record<RoleId, RoleConfig>;
    independent_review_min_competency: number;
    handover_fraction: number;
  };
  economy: {
    starting_budget_cents: number;
    employee_compute_cents_per_hour: number;
    agent_compute_cents_per_hour: number;
    agent_active_tick_cents: number;
    knowledge_activation_cents: number;
  };
  quality: {
    generation_probability_cap: number;
    detection_probability_cap: number;
    risk_multiplier: Record<Risk, number>;
    /** Probabilities of minor, major, critical for a new defect. */
    severity_distribution: { default: number[]; high: number[] };
    severity_order: string[];
    detection_severity_factor: number[];
    rework_fraction: number[];
    monitoring_weekly_probability: number[];
    quality_severity_weight: number[];
    context_severity_weight: number[];
    human_context_risk_coefficient: number;
    ai_generated_context_risk_coefficient: number;
    self_review_correlation: number;
    ai_on_ai_correlation: number;
    base_detection: {
      ordinary_execution: number;
      qa_execution: number;
      deploy_execution: number;
      formal_review: number;
    };
  };
  coordination: {
    human_linear: number;
    human_pair: number;
    agent_linear: number;
    handoff_linear: number;
    handoff_cap: number;
    overhead_coefficient: number;
    overhead_cap: number;
    alignment_coefficient: number;
    handoff_coverage_threshold: number;
    handoff_min_humans: number;
    handoff_extra_ticks: number;
  };
  knowledge: {
    base_context: number;
    base_context_min: number;
    base_context_max: number;
    context_min: number;
    context_max: number;
    fresh_bonus: number;
    stale_penalty: number;
    maintenance_base_demand: number;
    maintenance_per_completion: number;
    coverage_gain: number;
    freshness_gain: number;
    freshness_decay: number;
    preparation_discount: number;
    agent_unshared_context_discount: number;
  };
  /** Continuous services (PM coordination, knowledge maintenance) in the hourly scheduler. */
  scheduler: {
    /** Most demand, in hours of work, a service backlog accumulates. */
    service_backlog_cap: number;
    /** Backlog at which a service gets a scheduled slot before feature work (batching). */
    service_batch_threshold: number;
  };
  ai: {
    preparation_fraction: number;
    production_fraction: number;
    employee_compute_capacity_per_tick: number;
    human_review_of_ai_generated_effort_multiplier: number;
    execution_methods: Record<ExecutionMethodId, ExecutionMethodConfig>;
    review_methods: Record<ReviewMethodId, ReviewMethodConfig>;
  };
  agents: {
    active_limit: number;
    productivity: number;
    capacity_per_tick: number;
    accuracy: number;
    review_competency: number;
    context_threshold: number;
    clarification_work: number;
    clarification_context_floor: number;
    exception_coefficient: number;
    exception_work: number;
    supervision_min_competency: number;
    unverified_output_limit: number;
  };
  governance: {
    mandatory_human_approval_risk: Risk[];
    approval_work: number;
    skip_review_allowed_risk: Risk[];
  };
  process: Record<ProcessId, ProcessConfig>;
  process_checks: {
    integration_coverage: number;
    regression_coverage: number;
    maintenance_grace_hours: number;
  };
}

// ---------------------------------------------------------------- commands and scenarios

/** Percentages (0–100) per responsibility; the engine stores them normalized to 1. */
export type Allocations = Record<Duty, number>;

/** Who verifies a stage's output: its producer, an independent person, or a review agent. */
export type ReviewOwner = 'self' | 'peer' | 'agent';

export type AgentFunction = 'execution' | 'verification';

/** A person to hire: a scenario's initial worker or the fields of a `hire` command. */
export interface WorkerSpec {
  id: string;
  role: RoleId;
  allocations: Allocations;
  /** Honored only for roles that may authorize releases. */
  releaseApprover?: boolean;
}

/** Fields every command may carry; `worker` and `id` also name the target in the event log. */
interface CommandBase {
  /** Scenario commands run before work at this tick. */
  tick?: number;
  worker?: string;
  id?: string;
}

export type HireCommand = CommandBase & WorkerSpec & { op: 'hire' };

/**
 * A player or scenario decision, applied by `Lab.command()`. The engine validates every field
 * at runtime and rejects (returns false for) anything it cannot apply, including unknown ops.
 */
export type Command =
  | (CommandBase & { op: 'queue_process' | 'cancel_process'; id: ProcessId })
  | (CommandBase & { op: 'set_release_approver'; worker: string; enabled: boolean })
  | HireCommand
  | (CommandBase & { op: 'release_worker' | 'deactivate_agent'; worker: string })
  | (CommandBase & { op: 'set_allocations'; worker: string; allocations: Allocations })
  | (CommandBase & {
      op: 'set_execution_method';
      worker: string;
      stage: CompetencyId;
      method: ExecutionMethodId;
    })
  | (CommandBase & {
      op: 'set_review_policy';
      worker: string;
      stage: StageId;
      owner: ReviewOwner;
      method: ReviewMethodId;
      /** Risk levels the policy applies to; other risks fall back to self-review. */
      risk_scope?: Risk[];
    })
  /** Organization policy for a stage: every person follows it unless they override the stage. */
  | (CommandBase & { op: 'set_org_execution_method'; stage: StageId; method: ExecutionMethodId })
  | (CommandBase & {
      op: 'set_org_review_policy';
      stage: StageId;
      owner: ReviewOwner;
      method: ReviewMethodId;
    })
  /** Drops a person's own execution method and review policy for a stage (back to the
   *  organization policy). */
  | (CommandBase & { op: 'clear_worker_policy'; worker: string; stage: StageId })
  | (CommandBase & { op: 'enable_knowledge' })
  | (CommandBase & {
      op: 'activate_agent';
      id: string;
      /** A stage, or 'pm' for a coordination agent. */
      stage: CompetencyId;
      function: AgentFunction;
      review_owner?: ReviewOwner;
      review_method?: ReviewMethodId;
    });

export type CommandOp = Command['op'];

/** A scripted strategy from src/config/scenarios.json. */
export interface Scenario {
  id: string;
  initial_workers: WorkerSpec[];
  /** Applied at `tick` (the engine runs a command whose tick matches the current one). */
  commands: Command[];
  hypothesis?: string;
}

/** src/config/scenarios.json. */
export interface ScenarioSuite {
  version: string;
  seeds: number[];
  scenarios: Scenario[];
}

// ---------------------------------------------------------------- workers

export interface ReviewPolicy {
  owner: ReviewOwner;
  method: ReviewMethodId;
  risk_scope?: Risk[];
}

/** Organization-wide working style per stage, for people (agents keep their own review policy).
 *  A missing stage means the built-in default: human execution, self-review by a person. */
export interface OrgPolicy {
  exec: Record<StageId, ExecutionMethodId>;
  review: Record<StageId, ReviewPolicy>;
}

/**
 * Per-tick scheduler state. `step()` sets it on every worker before the scheduler runs, so it
 * is missing on a worker hired or activated since the last step.
 */
interface TickState {
  /** Could not be paid this tick: does no work. */
  blocked?: boolean;
  /** Hours left this tick. */
  cap?: number;
  /** Compute hours left this tick (people using AI methods). */
  computeLeft?: number;
  /** Feature whose agent request this person worked on this tick (telemetry). */
  supervising?: string | null;
  /** Feature the scheduler is offering this worker (only while it does so). */
  selectedFeature?: string | null;
}

export interface HumanWorker extends TickState {
  type: 'human';
  id: string;
  role: RoleId;
  /** Responsibilities, each normalized to 1. */
  allocations: Allocations;
  releaseApprover: boolean;
  /** This person's own execution method per stage (or 'pm'): an override of the organization
   *  policy. Missing means the organization policy applies (`Lab.execMethod`). */
  exec: Record<CompetencyId, ExecutionMethodId>;
  /** This person's own review policy per stage: an override of the organization policy.
   *  Missing means the organization policy applies (`Lab.reviewPolicy`). */
  review: Record<StageId, ReviewPolicy>;
  /** Last-hour activity, shown in the UI. */
  status: string;
  /** Hours worked this tick. */
  used: number;
  /** Not an agent: lets code read `w.stage` on any worker. */
  stage?: undefined;
}

export interface AgentWorker extends TickState {
  type: 'agent';
  id: string;
  /** The stage it works in, or 'pm'. */
  stage: CompetencyId;
  fn: AgentFunction;
  review: Record<StageId, ReviewPolicy>;
  status: string;
  used: number;
  /** Not a person: lets code read `w.role` on any worker. */
  role?: undefined;
}

export type Worker = HumanWorker | AgentWorker;
export type WorkerType = Worker['type'];

/** A worker during `step()`, after its per-tick capacity has been set. */
export type ScheduledWorker = Worker & { cap: number; computeLeft: number };

// ---------------------------------------------------------------- features and defects

/** The work a feature is waiting for at its current stage. */
export type FeatureFunction = 'execution' | 'verification' | 'approval';

/** How a stage was produced: an execution method, or 'agent'. */
export type ProductionMethod = ExecutionMethodId;

export interface Feature extends FeatureSpec {
  /** Index into `project.stages`. */
  stage: number;
  fn: FeatureFunction;
  /** Work left in the current function; null when not started (or reset). */
  remaining: number | null;
  /** Attempt number per stage; rework raises it from the earliest defective stage on. */
  attempt: number[];
  /** Set while reworking: the rework size and the stage it runs through. */
  repair: { fraction: number; through: number } | null;
  /** First tick the feature may be worked on again. */
  ready: number;
  released: boolean;
  /** Worker who executed the current stage. */
  producer: string | null;
  /**
   * Review policy for the current stage. Set when execution starts, so it is present whenever
   * `fn` is 'verification' or 'approval'.
   */
  policy: ReviewPolicy | null;
  /** Worker assigned to the current function. */
  worker: string | null;
  /** Tick the feature was first started. */
  first: number | null;
  /** Why it is (not) progressing; shown in the UI. */
  reason: string;

  // Set by `start()` when a stage's execution starts.
  method?: ProductionMethod;
  accuracy?: number;
  /** Context quality at the start of execution. */
  ctx?: number;
  /** Work removed by automation for this execution. */
  processSaved?: number;
  /** Compute hours per unit of progress. */
  compute?: number;
  initialWork?: number;
  stageExecutionWork?: number | null;
  stageReviewWork?: number | null;

  // Agent supervision. Missing until the first agent request; comparisons such as
  // `request > 0` rely on a missing value comparing like 0.
  /** Supervision hours left on the open agent request; 0 when none. */
  request?: number;
  requestKind?: 'clarification' | 'exception';
  requestWork?: number;
  /** Agent that raised the request. */
  requestBy?: string;
  /** A supervisor resolved the request: context is raised for the next execution. */
  clarified?: boolean;
  /** Person who worked on the request this tick (telemetry). */
  supervisor?: string | null;

  lastWorkedTick?: number | null;
  /** Tick of the last progress, for waiting-work telemetry. */
  telemetryWorkedTick?: number;
  releaseTick?: number;
}

export type DefectStatus = 'latent' | 'known' | 'resolved';

export interface Defect {
  feature: string;
  /** Stage index where it was introduced. */
  origin: number;
  /** Attempt of the origin stage that introduced it. */
  attempt: number;
  severity: Severity;
  status: DefectStatus;
  method: ProductionMethod;
}

// ---------------------------------------------------------------- process automation

export interface ProcessJob {
  id: ProcessId;
  /** Setup work left. */
  remaining: number;
  /** Setup cost charged. */
  paid: boolean;
  /** Setup complete. */
  active: boolean;
  /** Maintenance hours owed. */
  maintenance: number;
  /** Person setting it up. */
  owner: string | null;
  /** Shown in the UI: 'Queued', 'Setting up', 'Operational', 'Budget blocked', … */
  state: string;
}

export interface ProcessStats {
  setup: number;
  maintenance: number;
  savedWork: number;
  checksDetected: number;
  /** Cents. */
  spend: number;
}

// ---------------------------------------------------------------- state, metrics, telemetry

export interface Knowledge {
  enabled: boolean;
  /** Coverage, 0–1. */
  k: number;
  /** Freshness, 0–1. */
  f: number;
}

export interface LabEvent {
  tick: number;
  /** 'decision', 'rejected', 'milestone', 'scope', 'release', 'rework', 'incident', … */
  type: string;
  message: string;
}

export interface Stats {
  /** Paid human hours. */
  paid: number;
  /** Human hours worked. */
  human: number;
  /** Agent hours worked. */
  agent: number;
  /** Hours spent on rework. */
  rework: number;
  detected: number;
  approvals: number;
  /** Coordination overhead hours. */
  overhead: number;
}

/** Hours per activity label ('DEV execution', 'Coordination', 'Idle', …). */
export type CapacityWeek = Record<string, number>;

export interface CapacityRow {
  /** Role for a person, stage for an agent. */
  role: RoleId | CompetencyId;
  type: WorkerType;
  /** Keyed by week number (tick / 40). */
  weeks: Record<number, CapacityWeek>;
}

export interface Metrics {
  firstReleased: number;
  meanLeadTime: number | null;
  valuePer10k: number | null;
  costPerReleased: number | null;
  incidents: number;
  tick: number;
  released: number;
  /** Released value, % of total. */
  value: number;
  quality: number | null;
  escaped: number;
  critical: number;
  /** Currency units (cents / 100). */
  spent: number;
  util: number;
  rework: number;
  detected: number;
  approvals: number;
}

export type WaitingKind =
  | 'dependency'
  | 'context'
  | 'handoff'
  | 'budget'
  | 'governance'
  | 'missing reviewer'
  | 'missing competency'
  | 'approval capacity'
  | 'review capacity'
  | 'execution capacity';

export interface WaitingItem {
  id: string;
  stage: StageId;
  kind: WaitingKind;
}

/** A decision the engine accepted: the command with the tick it was applied. */
export type Decision = Command & { tick: number };

export interface FirstRelease {
  id: string;
  tick: number;
  phase: number;
  value: number;
  leadTime: number;
}

export interface PhaseTelemetry {
  phase: number;
  ticks: number;
  /** Currency units. */
  spend: number;
  human: number;
  agent: number;
  rework: number;
  paid: number;
  firstReleases: number;
  firstValue: number;
  /** Feature-ticks spent waiting, per WaitingKind. */
  blocked: Partial<Record<WaitingKind, number>>;
  endValue: number;
  endReleased: number;
}

export interface Telemetry {
  decisions: Decision[];
  firstReleases: FirstRelease[];
  phases: PhaseTelemetry[];
}
