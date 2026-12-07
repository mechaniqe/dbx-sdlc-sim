/* Standalone deterministic prototype. No browser dependencies: imported by the game and by Node
   (tests, tools/fingerprint.js). TypeScript with erasable syntax only: Node runs it with type
   stripping, and the code left after stripping is the runtime code. */
import type {
  BalanceConfig,
  CapacityRow,
  Command,
  CompetencyId,
  Defect,
  Duty,
  ExecutionMethodId,
  Feature,
  FeatureFunction,
  HumanWorker,
  Knowledge,
  LabEvent,
  Metrics,
  OrgPolicy,
  ProcessConfig,
  ProcessJob,
  ProcessStats,
  ReviewPolicy,
  Scenario,
  ScheduledWorker,
  StageId,
  Stats,
  Telemetry,
  WaitingItem,
  WaitingKind,
  Worker,
  WorkerSpec,
  WorkerType,
} from './types.ts';

const clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
// A JSON deep copy of JSON-shaped data; the parse result (`any`) is returned as the input type.
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));
// Stable synchronous hash; prototype alternative to SDD SHA-256.
function sample(...key: unknown[]): number {
  let h = 2166136261;
  for (const c of JSON.stringify(key)) {
    h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
class Lab {
  declare c: BalanceConfig;
  declare scenario: Scenario;
  declare seed: number;
  declare tick: number;
  /** Cents. */
  declare balance: number;
  declare workers: Worker[];
  declare events: LabEvent[];
  /** A metrics snapshot at the start and every 40 ticks. */
  declare history: Metrics[];
  declare defects: Defect[];
  declare knowledge: Knowledge;
  /** Organization-wide execution and review policy per stage; people override it per stage. */
  declare org: OrgPolicy;
  /** Coordination hours delivered this tick. */
  declare pm: number;
  /** Outstanding coordination and knowledge-maintenance work. */
  declare serviceBacklog: { pm: number; knowledge: number };
  /** Smoothed share of coordination demand that was served. */
  declare serviceCoverage: number;
  /** Coordination coverage for the current tick. Set by `step()` before anything reads it, so
      it is undefined only before the first step. */
  declare coverage: number;
  /** Hours per worker, week and activity (Insights capacity dialogs). */
  declare capacityHistory: Record<string, CapacityRow>;
  declare process: Record<string, ProcessJob>;
  declare processStats: ProcessStats;
  /** Completions this tick (knowledge maintenance demand). */
  declare completions: number;
  declare telemetry: Telemetry;
  declare stats: Stats;
  declare features: Feature[];
  constructor(c: BalanceConfig, s: Scenario, seed = 1) {
    this.c = c;
    this.scenario = copy(s);
    this.seed = seed;
    this.tick = 0;
    this.balance = c.economy.starting_budget_cents;
    this.workers = [];
    this.events = [];
    this.history = [];
    this.defects = [];
    this.knowledge = { enabled: false, k: 0, f: 0 };
    this.org = { exec: {}, review: {} };
    this.pm = 0;
    this.serviceBacklog = { pm: 0, knowledge: 0 };
    this.serviceCoverage = 0;
    this.capacityHistory = {};
    this.process = {};
    this.processStats = { setup: 0, maintenance: 0, savedWork: 0, checksDetected: 0, spend: 0 };
    this.completions = 0;
    this.telemetry = {
      decisions: [],
      firstReleases: [],
      phases: [1, 2, 3].map(phase => ({
        phase,
        ticks: 0,
        spend: 0,
        human: 0,
        agent: 0,
        rework: 0,
        paid: 0,
        firstReleases: 0,
        firstValue: 0,
        blocked: {},
        endValue: 0,
        endReleased: 0,
      })),
    };
    this.stats = { paid: 0, human: 0, agent: 0, rework: 0, detected: 0, approvals: 0, overhead: 0 };
    this.features = c.project.features.map(f => ({
      ...copy(f),
      stage: 0,
      fn: 'execution' as FeatureFunction,
      remaining: null,
      attempt: [0, 0, 0, 0, 0],
      repair: null,
      ready: 0,
      released: false,
      producer: null,
      policy: null,
      worker: null,
      first: null,
      reason: 'Pending',
    }));
    for (const w of s.initial_workers) this.hire(w);
    this.snapshot();
  }
  phase(): 1 | 2 | 3 {
    return this.tick >= this.c.time.agents_unlock_tick
      ? 3
      : this.tick >= this.c.time.assistance_unlock_tick
        ? 2
        : 1;
  }
  log(type: string, message: string): void {
    this.events.push({ tick: this.tick, type, message });
  }
  hire(w: WorkerSpec): boolean {
    if (
      this.workers.filter(x => x.type === 'human').length >= this.c.workforce.human_limit ||
      this.workers.some(x => x.id === w.id) ||
      !this.c.workforce.roles[w.role]
    )
      return false;
    if (!this.validAlloc(w.role, w.allocations)) return false;
    this.workers.push({
      ...copy(w),
      allocations: this.normalizeAlloc(w.allocations),
      type: 'human',
      releaseApprover: this.canAuthorize(w) && w.releaseApprover === true,
      exec: {},
      review: {},
      status: 'Idle',
      used: 0,
    });
    return true;
  }
  canAuthorize(w: { role: string; type?: WorkerType }): boolean {
    return ['tech_lead', 'dev', 'qa'].includes(w.role) && w.type !== 'agent';
  }
  normalizeAlloc(a: Record<string, number>): Record<string, number> {
    return Object.fromEntries(
      Object.entries(a)
        .filter(([k, v]) => v > 0)
        .map(([k]) => [k, 1]),
    );
  }
  validAlloc(role: string, a: Record<string, number> | undefined): boolean {
    let r = this.c.workforce.roles[role];
    if (!a || !Object.keys(a).length) return false;
    let entries = Object.entries(a);
    return (
      entries.some(([k, v]) => v > 0) &&
      entries.every(
        ([k, v]) =>
          Number.isFinite(v) &&
          v >= 0 &&
          v <= 100 &&
          (v === 0 ||
            ['knowledge', 'supervision'].includes(k) ||
            (r.productivity[k.replace(/_(review|execute)$/, '')] > 0 &&
              (!k.endsWith('_review') ||
                r.review_competency[k.replace(/_review$/, '')] >=
                  this.c.workforce.independent_review_min_competency))),
      )
    );
  }
  capacityRecord(w: Worker, d: string, h: number): void {
    let row =
      this.capacityHistory[w.id] ||
      (this.capacityHistory[w.id] = { role: w.role || w.stage!, type: w.type, weeks: {} });
    let week =
      row.weeks[Math.floor(this.tick / 40)] || (row.weeks[Math.floor(this.tick / 40)] = {});
    week[d] = (week[d] || 0) + h;
  }
  charge(n: number): boolean {
    n = Math.max(0, Math.round(n));
    if (n > this.balance) return false;
    this.balance -= n;
    return true;
  }
  command(x: Command): boolean {
    let w = this.workers.find(w => w.id === x.worker);
    let ok = false;
    switch (x.op) {
      case 'queue_process': {
        let d = this.c.process?.[x.id];
        if (d && !this.process[x.id] && this.tick < this.c.time.deadline_tick) {
          this.process[x.id] = {
            id: x.id,
            remaining: d.setup,
            paid: false,
            active: false,
            maintenance: 0,
            owner: null,
            state: 'Queued',
          };
          ok = true;
        }
        break;
      }
      case 'cancel_process': {
        let j = this.process[x.id];
        if (j && !j.active) {
          delete this.process[x.id];
          ok = true;
        }
        break;
      }
      case 'set_release_approver':
        if (w?.type === 'human' && this.canAuthorize(w) && typeof x.enabled === 'boolean') {
          w.releaseApprover = x.enabled;
          ok = true;
        }
        break;
      case 'hire':
        ok = this.hire(x);
        break;
      case 'release_worker':
        if (w) {
          this.workers = this.workers.filter(v => v !== w);
          // A deactivated agent's open supervision requests are withdrawn with it.
          for (const f of this.features)
            if (f.request! > 0 && f.requestBy === w.id) {
              f.request = 0;
              this.log('handover', `${f.name}: agent deactivated; supervision request withdrawn`);
            }
          for (const f of this.features)
            if (f.worker === w.id) {
              f.worker = null;
              if (f.remaining !== null) f.remaining *= 1 + this.c.workforce.handover_fraction;
            }
          ok = true;
        }
        break;
      case 'set_allocations':
        if (w?.type === 'human' && this.validAlloc(w.role, x.allocations)) {
          w.allocations = this.normalizeAlloc(x.allocations);
          ok = true;
        }
        break;
      case 'set_execution_method':
        if (
          w?.type === 'human' &&
          this.phase() >= 2 &&
          this.c.ai.execution_methods[x.method] &&
          this.c.workforce.roles[w.role].productivity[x.stage] > 0
        ) {
          w.exec[x.stage] = x.method;
          ok = true;
        }
        break;
      case 'set_review_policy':
        if (
          w &&
          this.c.ai.review_methods[x.method] &&
          (x.method === 'human' || x.method === 'skip' || this.phase() >= 2) &&
          (x.owner !== 'agent' || this.phase() >= 3)
        ) {
          w.review[x.stage] = { owner: x.owner, method: x.method, risk_scope: x.risk_scope };
          ok = true;
        }
        break;
      case 'set_org_execution_method':
        if (
          this.phase() >= 2 &&
          this.c.project.stages.includes(x.stage) &&
          this.c.ai.execution_methods[x.method]
        ) {
          this.org.exec[x.stage] = x.method;
          ok = true;
        }
        break;
      case 'set_org_review_policy':
        if (
          this.c.project.stages.includes(x.stage) &&
          this.c.ai.review_methods[x.method] &&
          ['self', 'peer', 'agent'].includes(x.owner) &&
          (x.method === 'human' || x.method === 'skip' || this.phase() >= 2) &&
          (x.owner !== 'agent' || this.phase() >= 3)
        ) {
          this.org.review[x.stage] = { owner: x.owner, method: x.method };
          ok = true;
        }
        break;
      case 'clear_worker_policy':
        if (w?.type === 'human' && this.c.project.stages.includes(x.stage)) {
          delete w.exec[x.stage];
          delete w.review[x.stage];
          ok = true;
        }
        break;
      case 'enable_knowledge':
        if (!this.knowledge.enabled && this.charge(this.c.economy.knowledge_activation_cents)) {
          this.knowledge.enabled = true;
          ok = true;
        }
        break;
      case 'activate_agent':
        if (
          this.phase() >= 3 &&
          this.workers.filter(w => w.type === 'agent').length < this.c.agents.active_limit &&
          !this.workers.some(w => w.id === x.id) &&
          [...this.c.project.stages, 'pm'].includes(x.stage) &&
          ['execution', 'verification'].includes(x.function)
        ) {
          this.workers.push({
            id: x.id,
            type: 'agent',
            stage: x.stage,
            fn: x.function,
            review: {
              [x.stage]: { owner: x.review_owner || 'self', method: x.review_method || 'ai_only' },
            },
            status: 'Idle',
            used: 0,
          });
          ok = true;
        }
        break;
      case 'deactivate_agent':
        return this.command({ op: 'release_worker', worker: x.worker });
    }
    if (ok) this.telemetry.decisions.push({ tick: this.tick, ...copy(x) });
    this.log(ok ? 'decision' : 'rejected', `${x.op} ${x.worker || x.id || ''}`);
    return ok;
  }
  /** Execution method a person uses for a stage: their own override, else the organization
   *  policy, else human work. */
  execMethod(w: HumanWorker, s: CompetencyId): ExecutionMethodId {
    return w.exec[s] || this.org.exec[s] || 'human';
  }
  /** Review policy for work a worker produces at a stage: their own override, else (for people)
   *  the organization policy, else self-review (by a person, or AI-only for an agent). */
  reviewPolicy(w: Worker, s: StageId): ReviewPolicy {
    return (
      w.review[s] ||
      (w.type === 'human' ? this.org.review[s] : undefined) || {
        owner: 'self',
        method: w.type === 'agent' ? 'ai_only' : 'human',
      }
    );
  }
  processOn(id: string): boolean {
    let j = this.process[id];
    return !!(j?.active && j.state === 'Operational');
  }
  processEligible(w: Worker, d: ProcessConfig): boolean {
    let stage = d.stage === 'dev' ? 'deploy' : d.stage;
    return (
      w.type === 'human' &&
      !w.blocked &&
      (w.allocations[stage] || 0) + (w.allocations[stage + '_execute'] || 0) > 0 &&
      this.competency(w, stage) > 0
    );
  }
  processRate(w: Worker, d: ProcessConfig): number {
    return this.competency(w, d.stage === 'dev' ? 'deploy' : d.stage);
  }
  processFactor(stage: CompetencyId): number {
    return Object.entries(this.c.process || {}).reduce(
      (n, [id, d]) => (d.stage === stage && this.processOn(id) ? n * (1 - d.reduction) : n),
      1,
    );
  }
  processTick(): void {
    for (const j of Object.values(this.process)) {
      let d = this.c.process[j.id];
      if (!j.active) {
        j.state =
          d.requires && !this.processOn(d.requires)
            ? 'Waiting for ' + this.c.process[d.requires].name
            : !this.workers.some(w => this.processEligible({ ...w, blocked: false }, d))
              ? 'Missing qualified worker'
              : j.owner
                ? 'Setting up'
                : 'Queued';
        continue;
      }
      j.maintenance += d.maintenance / 40;
      let fee = Math.round(d.weekly / 40);
      let funded = this.charge(fee);
      if (funded) this.processStats.spend += fee;
      j.state = !funded
        ? 'Budget blocked'
        : d.requires && !this.processOn(d.requires)
          ? 'Prerequisite offline'
          : j.maintenance > (this.c.process_checks?.maintenance_grace_hours || 2)
            ? 'Maintenance overdue'
            : 'Operational';
    }
  }
  processJob(w: Worker): ProcessJob | undefined {
    for (const j of Object.values(this.process)) {
      if (
        j.owner &&
        !this.workers.some(v => v.id === j.owner && this.processEligible(v, this.c.process[j.id]))
      )
        j.owner = null;
    }
    let jobs = Object.values(this.process).filter(j => {
      let d = this.c.process[j.id];
      return (
        this.processEligible(w, d) &&
        (!j.owner || j.owner === w.id) &&
        (j.active ? j.maintenance >= 1 : !d.requires || this.processOn(d.requires))
      );
    });
    return (
      jobs.find(j => j.owner === w.id) ||
      jobs.find(j => j.active && j.state === 'Maintenance overdue') ||
      jobs.find(j => !j.active) ||
      jobs[0]
    );
  }
  workProcess(w: ScheduledWorker, j: ProcessJob): boolean {
    let d = this.c.process[j.id];
    if (!j.active && !j.paid) {
      if (!this.charge(d.cost)) {
        j.state = 'Budget blocked';
        return false;
      }
      j.paid = true;
      this.processStats.spend += d.cost;
    }
    let rate = this.processRate(w, d),
      work = Math.min(j.active ? j.maintenance : j.remaining, w.cap * rate);
    if (work <= 1e-8) return false;
    let used = work / rate;
    w.cap -= used;
    w.used += used;
    this.stats.human += used;
    w.status = (j.active ? 'Maintaining · ' : 'Setting up · ') + d.name;
    this.capacityRecord(w, j.active ? 'Process maintenance' : 'Process setup', used);
    if (j.active) {
      j.maintenance = Math.max(0, j.maintenance - work);
      this.processStats.maintenance += used;
      this.serviceBacklog.knowledge = Math.max(0, this.serviceBacklog.knowledge - used);
    } else {
      j.remaining = Math.max(0, j.remaining - work);
      j.owner = w.id;
      j.state = 'Setting up';
      this.processStats.setup += used;
      if (j.remaining < 1e-8) {
        j.remaining = 0;
        j.active = true;
        j.owner = null;
        j.state = 'Starting next hour';
        this.log('process', d.name + ' setup complete');
      }
    }
    return true;
  }
  automatedCheck(f: Feature, stage: string): boolean {
    let id = stage === 'dev' ? 'ci' : stage === 'qa' ? 'tests' : null;
    if (!id || !this.processOn(id)) return false;
    let coverage =
      this.c.process_checks[id === 'ci' ? 'integration_coverage' : 'regression_coverage'];
    let found = this.defects.filter(
      d =>
        d.feature === f.id &&
        d.status === 'latent' &&
        d.origin <= f.stage &&
        (id === 'ci' ? [1, 2].includes(d.origin) : [0, 1, 2].includes(d.origin)) &&
        this.rand(f, d.origin, d.attempt, 'automatable-' + id) < coverage,
    );
    if (!found.length) return false;
    this.processStats.checksDetected += found.length;
    this.log('process', this.c.process[id].name + ' flagged a defect in ' + f.name);
    this.repair(f, found);
    return true;
  }
  context(f: Feature): number {
    let q = this.c.quality,
      k = this.knowledge,
      c = this.c.knowledge;
    let base = clamp(
      c.base_context -
        this.defects
          .filter(
            d =>
              d.status !== 'resolved' &&
              (d.feature === f.id || f.prerequisites.includes(d.feature)) &&
              (d.feature !== f.id || d.origin < f.stage),
          )
          .reduce((n, d) => n + q.context_severity_weight[d.severity], 0),
      c.base_context_min,
      c.base_context_max,
    );
    return clamp(
      base + (k.enabled ? c.fresh_bonus * k.k * k.f - c.stale_penalty * k.k * (1 - k.f) : 0),
      c.context_min,
      c.context_max,
    );
  }
  agentContext(f: Feature): number {
    let k = this.knowledge;
    return clamp(
      this.context(f) -
        (this.c.knowledge.agent_unshared_context_discount || 0) * (1 - (k.enabled ? k.k * k.f : 0)),
    );
  }
  rand(
    f: Feature,
    origin: number,
    attempt: number,
    kind: string,
    stage: number | null = null,
    da: number | null = null,
    fn: FeatureFunction | null = null,
  ): number {
    return sample(this.seed, f.id, origin, attempt, kind, stage, da, fn);
  }
  competency(w: Worker, s: CompetencyId, review = false): number {
    return w.type === 'agent'
      ? review
        ? this.c.agents.review_competency
        : this.c.agents.productivity
      : this.c.workforce.roles[w.role][review ? 'review_competency' : 'productivity'][s] || 0;
  }
  eligible(w: Worker, f: Feature): boolean {
    let s = this.c.project.stages[f.stage];
    if (!s || w.blocked) return false;
    if (f.fn === 'approval')
      return (
        w.type === 'human' &&
        w.id !== f.producer &&
        this.canAuthorize(w) &&
        w.releaseApprover === true
      );
    if (f.fn === 'execution') {
      if (w.type === 'agent')
        return (
          w.stage === s &&
          w.fn === 'execution' &&
          this.features.filter(v => v.producer === w.id && v.fn === 'verification' && !v.released)
            .length < this.c.agents.unverified_output_limit
        );
      return (
        (w.allocations[s] || w.allocations[s + '_execute'] || 0) > 0 && this.competency(w, s) > 0
      );
    }
    let p = f.policy!;
    if (p.owner === 'self')
      return w.id === f.producer && (w.type === 'agent' || (w.allocations[s] || 0) > 0);
    if (p.owner === 'agent')
      return w.type === 'agent' && w.stage === s && w.fn === 'verification' && w.id !== f.producer;
    return (
      w.type === 'human' &&
      w.id !== f.producer &&
      (w.allocations[s + '_review'] || w.allocations[s] || 0) > 0 &&
      this.competency(w, s, true) >= this.c.workforce.independent_review_min_competency
    );
  }
  duty(w: Worker, f: Feature): Duty {
    if (f.fn === 'approval') return 'release_approval';
    let s = this.c.project.stages[f.stage];
    // `fn` cannot be 'approval' below (it returned above); the casts keep these existing
    // unreachable checks compiling.
    if (w.type === 'agent')
      return (f.fn as FeatureFunction) === 'approval'
        ? 'deploy_review'
        : f.fn === 'verification' && f.policy!.owner !== 'self'
          ? s + '_review'
          : s;
    return (f.fn as FeatureFunction) === 'approval' ||
      (f.fn === 'verification' && f.policy!.owner !== 'self')
      ? (w.allocations[s + '_review'] ? ' ' + s + '_review' : s).trim()
      : f.fn === 'execution' && w.allocations[s + '_execute']
        ? s + '_execute'
        : s;
  }
  missingDependencies(f: Feature): (Feature | undefined)[] {
    if (f.stage === 0 || f.released) return [];
    return f.prerequisites
      .map(id => this.features.find(v => v.id === id))
      .filter(v => !v || !(v.released || v.stage > f.stage));
  }
  ready(f: Feature): boolean {
    return (
      !f.released &&
      (f.release_tick || 0) <= this.tick &&
      f.ready <= this.tick &&
      !this.missingDependencies(f).length
    );
  }
  flowCompare(a: Feature, b: Feature): number {
    return (
      Number(!!b.repair) - Number(!!a.repair) ||
      b.stage - a.stage ||
      Number(b.fn !== 'execution') - Number(a.fn !== 'execution') ||
      a.priority - b.priority ||
      a.id.localeCompare(b.id)
    );
  }
  start(w: Worker, f: Feature): void {
    let c = this.c,
      s = c.project.stages[f.stage];
    if (f.fn === 'execution') {
      let method = w.type === 'agent' ? 'agent' : this.execMethod(w, s);
      let p: ReviewPolicy = copy(this.reviewPolicy(w, s));
      if (
        (p.risk_scope && !p.risk_scope.includes(f.risk)) ||
        (p.method === 'skip' && !c.governance.skip_review_allowed_risk.includes(f.risk))
      )
        p = { owner: 'self', method: w.type === 'agent' ? 'ai_only' : 'human' };
      if (
        w.type === 'human' &&
        w.allocations[s + '_execute'] &&
        p.owner === 'self' &&
        p.method !== 'skip'
      )
        p = { owner: 'peer', method: p.method };
      f.policy = p;
      f.method = method;
      f.producer = w.id;
      let base = f.execution_work[s] * (f.repair ? f.repair.fraction : 1);
      let m = c.ai.execution_methods[method];
      f.remaining =
        base *
        (m
          ? c.ai.preparation_fraction *
              m.preparation_factor *
              (method === 'human'
                ? 1
                : 1 - c.knowledge.preparation_discount * this.knowledge.k * this.knowledge.f) +
            c.ai.production_fraction * m.production_factor
          : 1);
      let beforeAutomation = f.remaining;
      f.remaining *= this.processFactor(s);
      f.processSaved = beforeAutomation - f.remaining;
      f.compute = m ? (base * m.compute_hours_per_base_unit) / Math.max(f.remaining, 1e-9) : 0;
      f.accuracy = w.type === 'agent' ? c.agents.accuracy : c.workforce.roles[w.role].accuracy[s];
      f.ctx = w.type === 'agent' ? this.agentContext(f) : this.context(f);
      if (f.clarified) f.ctx = Math.max(f.ctx, c.agents.clarification_context_floor);
      if (f.first === null) f.first = this.tick;
    } else if (f.fn === 'verification') {
      let m = c.ai.review_methods[f.policy!.method];
      f.remaining =
        Math.max(c.project.minimum_review_work, f.execution_work[s] * c.project.review_fraction) *
        (w.type === 'agent' ? 1 : m.effort_factor) *
        (w.type === 'human' &&
        ['generated', 'agent'].includes(f.method!) &&
        f.policy!.method !== 'ai_only'
          ? c.ai.human_review_of_ai_generated_effort_multiplier
          : 1);
      f.compute =
        w.type === 'agent' ? 0 : m.compute_hours_per_base_unit / Math.max(m.effort_factor, 0.01);
    } else {
      f.remaining = c.governance.approval_work;
      f.compute = 0;
    }
    f.initialWork = f.remaining;
    if (f.fn === 'execution') f.stageExecutionWork = f.remaining;
    else if (f.fn === 'verification') f.stageReviewWork = f.remaining;
    f.worker = w.id;
  }
  repair(f: Feature, found: Defect[]): void {
    let q = this.c.quality;
    for (const d of found) {
      d.status = 'known';
      this.stats.detected++;
    }
    let earliest = Math.min(...found.map(d => d.origin));
    let sev = Math.max(...found.map(d => d.severity));
    f.repair = { fraction: q.rework_fraction[sev], through: f.stage };
    f.stage = earliest;
    f.stageExecutionWork = null;
    f.stageReviewWork = null;
    f.lastWorkedTick = null;
    f.fn = 'execution';
    f.remaining = null;
    f.worker = null;
    f.released = false;
    f.ready = this.tick + 1;
    for (let i = earliest; i < 5; i++) f.attempt[i]++;
    f.clarified = false;
    f.request = 0;
    this.log(
      'rework',
      `${f.name}: ${q.severity_order[sev]} defect → ${this.c.project.stages[earliest]}`,
    );
  }
  detect(w: Worker, f: Feature, base: number, method = 'human', self = false): boolean {
    let q = this.c.quality,
      s = this.c.project.stages[f.stage],
      comp = this.competency(w, s, true);
    let found = this.defects.filter(
      d =>
        d.feature === f.id &&
        d.status === 'latent' &&
        d.origin <= f.stage &&
        this.rand(f, d.origin, d.attempt, 'detect', f.stage, f.attempt[f.stage], f.fn) <
          clamp(
            base *
              comp *
              q.detection_severity_factor[d.severity] *
              (this.c.ai.review_methods[method]?.detection_factor ?? 1) *
              (self ? q.self_review_correlation : 1) *
              ((method === 'ai_only' || w.type === 'agent') &&
              ['generated', 'agent'].includes(d.method)
                ? q.ai_on_ai_correlation
                : 1),
            0,
            q.detection_probability_cap,
          ),
    );
    if (found.length) {
      this.repair(f, found);
      return true;
    }
    return false;
  }
  complete(w: Worker, f: Feature): void {
    let c = this.c,
      q = c.quality,
      s = c.project.stages[f.stage];
    f.worker = null;
    f.remaining = null;
    f.ready = this.tick + 1;
    f.request = 0;
    f.clarified = false;
    if (f.fn === 'execution') {
      this.processStats.savedWork += f.processSaved || 0;
      if (
        this.detect(
          w,
          f,
          q.base_detection[
            s === 'qa' ? 'qa_execution' : s === 'deploy' ? 'deploy_execution' : 'ordinary_execution'
          ],
        )
      )
        return;
      for (const d of this.defects)
        if (d.feature === f.id && d.origin === f.stage && d.status === 'known')
          d.status = 'resolved';
      let prob = clamp(
        (1 - f.accuracy!) *
          q.risk_multiplier[f.risk] *
          (c.ai.execution_methods[f.method!]?.risk_factor ??
            c.ai.execution_methods.generated.risk_factor) *
          (1 +
            (f.method === 'human'
              ? q.human_context_risk_coefficient
              : q.ai_generated_context_risk_coefficient) *
              (1 - f.ctx!)) *
          (s === 'ba' ? 1 + c.coordination.alignment_coefficient * (1 - this.coverage) : 1) *
          (s === 'ba' && this.processOn('requirements')
            ? this.c.process.requirements.risk_factor!
            : 1),
        0,
        q.generation_probability_cap,
      );
      if (this.rand(f, f.stage, f.attempt[f.stage], 'generation') < prob) {
        let v = this.rand(f, f.stage, f.attempt[f.stage], 'severity'),
          a = q.severity_distribution[f.risk === 'high' ? 'high' : 'default'];
        this.defects.push({
          feature: f.id,
          origin: f.stage,
          attempt: f.attempt[f.stage],
          severity: v < a[0] ? 0 : v < a[0] + a[1] ? 1 : 2,
          status: 'latent',
          method: f.method!,
        });
      }
      if (this.automatedCheck(f, s)) return;
      if (f.policy!.method !== 'skip') {
        f.fn = 'verification';
        return;
      }
    } else if (
      f.fn !== 'approval' &&
      this.detect(w, f, q.base_detection.formal_review, f.policy!.method, w.id === f.producer)
    )
      return;
    if (
      f.stage === 4 &&
      f.fn !== 'approval' &&
      c.governance.mandatory_human_approval_risk.includes(f.risk)
    ) {
      f.fn = 'approval';
      return;
    }
    if (f.fn === 'approval') this.stats.approvals++;
    this.completions++;
    if (f.repair && f.stage >= f.repair.through) f.repair = null;
    if (f.stage === 4) {
      f.released = true;
      f.releaseTick = this.tick + 1;
      if (!this.telemetry.firstReleases.some(x => x.id === f.id)) {
        this.telemetry.firstReleases.push({
          id: f.id,
          tick: this.tick + 1,
          phase: this.phase(),
          value: f.value,
          leadTime: this.tick + 1 - f.release_tick,
        });
        let p = this.telemetry.phases[this.phase() - 1];
        p.firstReleases++;
        p.firstValue += f.value;
      }
      f.reason = 'Released';
      this.log('release', `${f.name} released`);
    } else {
      f.stage++;
      f.stageExecutionWork = null;
      f.stageReviewWork = null;
      f.lastWorkedTick = null;
      f.fn = 'execution';
      f.ready =
        this.tick +
        1 +
        (this.coverage < c.coordination.handoff_coverage_threshold &&
        this.workers.filter(w => w.type === 'human').length >= c.coordination.handoff_min_humans
          ? c.coordination.handoff_extra_ticks
          : 0);
    }
  }
  step(): boolean {
    let c = this.c;
    if (this.tick >= c.time.deadline_tick) return false;
    let phaseRow = this.telemetry.phases[this.phase() - 1],
      before = {
        balance:
          this.c.economy.starting_budget_cents -
          this.telemetry.phases.reduce((n, p) => n + p.spend * 100, 0),
        ...this.stats,
      };
    for (const x of this.scenario.commands.filter(x => x.tick === this.tick)) this.command(x);
    if ([c.time.assistance_unlock_tick, c.time.agents_unlock_tick].includes(this.tick))
      this.log('milestone', `Phase ${this.phase()} unlocked`);
    for (const f of this.features)
      if (f.release_tick === this.tick) this.log('scope', `${f.name} enters the backlog`);
    this.processTick();
    let N = this.workers.filter(w => w.type === 'human').length,
      A = this.workers.length - N,
      Q = this.features.filter(f => this.ready(f)).length,
      k = c.coordination;
    let demand =
      k.human_linear * N +
      k.human_pair * N * (N - 1) +
      k.agent_linear * A +
      k.handoff_linear * Math.min(Q, k.handoff_cap);
    demand *= this.processFactor('pm');
    this.coverage = demand ? this.serviceCoverage : 1;
    this.serviceBacklog.pm = Math.min(
      c.scheduler.service_backlog_cap,
      this.serviceBacklog.pm + demand,
    );
    let overhead = Math.min(
      k.overhead_cap,
      ((k.overhead_coefficient * demand) / Math.max(N, 1)) * (1 - this.coverage),
    );
    let kd =
      c.knowledge.maintenance_base_demand +
      c.knowledge.maintenance_per_completion * this.completions;
    this.completions = 0;
    this.pm = 0;
    if (this.knowledge.enabled)
      this.serviceBacklog.knowledge = Math.min(
        c.scheduler.service_backlog_cap,
        this.serviceBacklog.knowledge + kd,
      );
    let maintenance = 0;
    let ready = this.features.filter(f => this.ready(f)).sort((a, b) => this.flowCompare(a, b));
    let finished: [ScheduledWorker, Feature][] = [];
    for (const f of this.features)
      if (f.worker && this.missingDependencies(f).length) f.worker = null;
    for (const f of this.features) f.supervisor = null;
    for (const w of this.workers) {
      w.used = 0;
      w.status = 'Idle';
      w.supervising = null;
      w.blocked = !this.charge(
        w.type === 'human'
          ? c.workforce.roles[w.role].weekly_cost_cents / 40
          : c.economy.agent_active_tick_cents,
      );
      w.cap = w.blocked ? 0 : w.type === 'human' ? 1 - overhead : c.agents.capacity_per_tick;
      w.computeLeft = c.ai.employee_compute_capacity_per_tick;
      if (w.blocked) w.status = 'Budget blocked';
      else if (w.type === 'human') {
        this.stats.paid++;
        this.stats.overhead += overhead;
      }
    }
    // Each worker's targeted fractions, then flexible spillover. Component remains exclusive per tick.
    for (const f of ready) {
      if (
        f.fn === 'verification' &&
        f.policy!.owner === 'self' &&
        !this.workers.some(w => w.id === f.producer && this.eligible(w, f))
      ) {
        f.policy = { ...f.policy!, owner: 'peer', method: 'human' };
        f.remaining = null;
        f.worker = null;
        this.log(
          'handover',
          `${f.name}: original reviewer unavailable; independent review required`,
        );
      }
      if (f.worker && !this.workers.some(w => w.id === f.worker && this.eligible(w, f))) {
        f.worker = null;
        if (f.remaining !== null) {
          f.remaining *= 1 + c.workforce.handover_fraction;
          this.log('handover', `${f.name}: work reassigned`);
        }
      }
    }
    let occupied = new Map<string, string>();
    let done = new Set<string>();
    const use = (w: ScheduledWorker, duty: Duty, limit: number): number => {
      if (limit <= 1e-8 || w.cap <= 1e-8) return 0;
      let h = Math.min(limit, w.cap),
        used = 0;
      if (duty === 'pm') {
        let rate = this.competency(w, 'pm');
        if (w.type === 'human' && w.exec.pm === 'assisted') rate /= 0.725;
        used = Math.min(h, Math.max(0, this.serviceBacklog.pm) / Math.max(rate, 1e-9));
        let price =
          w.type === 'agent'
            ? c.economy.agent_compute_cents_per_hour
            : w.exec.pm === 'assisted'
              ? c.economy.employee_compute_cents_per_hour * 0.2
              : 0;
        if (price) used = Math.min(used, this.balance / price);
        this.charge(used * price);
        if (w.type === 'agent') this.stats.agent += used;
        this.pm += used * rate;
        this.serviceBacklog.pm = Math.max(0, this.serviceBacklog.pm - used * rate);
        w.status = 'Coordinating';
      } else if (duty === 'knowledge' && this.knowledge.enabled) {
        used = Math.min(h, Math.max(0, this.serviceBacklog.knowledge));
        maintenance += used;
        this.serviceBacklog.knowledge = Math.max(0, this.serviceBacklog.knowledge - used);
        w.status = 'Maintaining context';
      } else if (duty === 'supervision') {
        let f = ready.find(
          f =>
            f.request! > 0 &&
            this.competency(w, c.project.stages[f.stage]) >= c.agents.supervision_min_competency,
        );
        if (f) {
          let rate = this.competency(w, c.project.stages[f.stage]);
          used = Math.min(h, f.request! / rate);
          f.request! -= used * rate;
          // Telemetry only: who worked on which request this tick.
          f.supervisor = w.id;
          w.supervising = f.id;
          if (f.request! < 1e-8) {
            f.request = 0;
            f.clarified = true;
          }
          w.status = 'Resolving exception';
        }
      } else {
        let f = ready.find(
          f =>
            (!w.selectedFeature || w.selectedFeature === f.id) &&
            !done.has(f.id) &&
            (!occupied.has(f.id) || occupied.get(f.id) === w.id) &&
            (!f.worker ||
              f.worker === w.id ||
              !this.workers.some(v => v.id === f.worker && this.eligible(v, f))) &&
            this.eligible(w, f) &&
            this.duty(w, f) === duty &&
            // An open agent request blocks other agents, not a qualified person taking over.
            (!f.request || w.type === 'human'),
        );
        if (!f) return 0;
        if (
          w.type === 'agent' &&
          f.remaining === null &&
          !f.clarified &&
          (this.agentContext(f) < c.agents.context_threshold ||
            this.rand(
              f,
              f.stage,
              f.attempt[f.stage],
              'exception',
              f.stage,
              f.attempt[f.stage],
              f.fn,
            ) <
              c.agents.exception_coefficient * (1 - this.agentContext(f)))
        ) {
          let clarification = this.agentContext(f) < c.agents.context_threshold;
          f.request = clarification ? c.agents.clarification_work : c.agents.exception_work;
          // Request kind and size are telemetry; requestBy also lets deactivation withdraw it.
          f.requestKind = clarification ? 'clarification' : 'exception';
          f.requestWork = f.request;
          f.requestBy = w.id;
          f.reason = 'Awaiting supervision';
          w.status = 'Context blocked';
          return 0;
        }
        if (f.request) {
          f.request = 0;
          this.log('handover', `${f.name}: taken over by a person; agent request withdrawn`);
        }
        if (f.remaining === null) this.start(w, f);
        else if (f.fn === 'execution' && f.producer !== w.id) {
          let fraction = clamp(
            f.remaining / Math.max(f.initialWork || f.remaining, 1e-9),
            0,
            1 + c.workforce.handover_fraction,
          );
          this.start(w, f);
          f.remaining *= fraction;
        } else f.worker = w.id;
        let rate =
          f.fn === 'approval'
            ? 1
            : this.competency(w, c.project.stages[f.stage], f.fn !== 'execution');
        if (w.type === 'agent' && f.fn !== 'execution') rate = c.agents.productivity;
        // start() above set `remaining` if it was null.
        let progress = Math.min(f.remaining!, h * rate);
        let compute = w.type === 'agent' ? 1 / rate : f.compute || 0;
        let price =
          compute *
          (w.type === 'agent'
            ? c.economy.agent_compute_cents_per_hour
            : c.economy.employee_compute_cents_per_hour);
        if (price) progress = Math.min(progress, this.balance / price);
        if (w.type === 'human' && compute) progress = Math.min(progress, w.computeLeft / compute);
        if (progress <= 1e-8) {
          w.status = 'Compute budget blocked';
          return 0;
        }
        this.charge(progress * price);
        if (w.type === 'human') w.computeLeft -= progress * compute;
        used = progress / rate;
        f.remaining! -= progress;
        f.lastWorkedTick = this.tick;
        f.telemetryWorkedTick = this.tick;
        occupied.set(f.id, w.id);
        w.status = `${f.fn === 'execution' ? 'Executing' : f.fn === 'approval' ? 'Approving' : 'Reviewing'} · ${f.name}`;
        f.reason = w.status;
        if (f.repair) this.stats.rework += used;
        if (f.remaining! < 1e-7) {
          done.add(f.id);
          finished.push([w, f]);
        }
      }
      if (used > 0)
        this.capacityRecord(
          w,
          (
            {
              pm: 'Coordination',
              knowledge: 'Knowledge',
              supervision: 'Supervision',
              release_approval: 'Release approval',
            } as Record<Duty, string | undefined>
          )[duty] ||
            duty.replace(/_(execute|review)$/, '').toUpperCase() +
              (w.status.startsWith('Reviewing')
                ? ' verification'
                : w.status.startsWith('Executing')
                  ? ' execution'
                  : ''),
          used,
        );
      w.cap -= used;
      w.used += used;
      if (w.type === 'human') this.stats.human += used;
      else if (duty !== 'pm') this.stats.agent += used;
      return used;
    };
    // Globally match free workers to flow-ordered tasks; keep existing assignments first.
    const duties = (w: Worker): Duty[] => [
      ...(w.type === 'human'
        ? Object.keys(w.allocations).filter(k => w.allocations[k] > 0)
        : [w.stage === 'pm' ? 'pm' : w.fn === 'verification' ? w.stage + '_review' : w.stage]),
      ...(w.type === 'human' && w.releaseApprover && this.canAuthorize(w)
        ? ['release_approval']
        : []),
    ];
    // The loop above set `cap` and `computeLeft` on every worker.
    const available = new Set(this.workers.filter(w => !w.blocked) as ScheduledWorker[]);
    const canTake = (w: Worker, f: Feature): boolean =>
      !done.has(f.id) &&
      !occupied.has(f.id) &&
      (!f.worker || f.worker === w.id) &&
      (!f.request || w.type === 'human') &&
      this.eligible(w, f) &&
      duties(w).includes(this.duty(w, f));
    const take = (w: ScheduledWorker, d: Duty, f: Feature | null = null): boolean => {
      w.selectedFeature = f?.id || null;
      let used = use(w, d, w.cap);
      w.selectedFeature = null;
      if (used > 1e-8 || f?.worker === w.id) {
        available.delete(w);
        return true;
      }
      return false;
    };
    const score = (w: Worker, f: Feature): number =>
      f.fn === 'approval' ? 1 : this.competency(w, c.project.stages[f.stage], f.fn !== 'execution');
    // Supervision interrupts a person's own work: open agent requests are answered first, and the
    // rest of the hour goes back to the person's current task. A worker whose hour is used up stays
    // in `available` with no capacity left, so the passes below give it nothing more.
    for (const w of available)
      if (duties(w).includes('supervision')) while (use(w, 'supervision', w.cap) > 1e-8);
    for (const w of [...available]) {
      w.selectedFeature = null;
      let f =
        ready.find(f => f.worker === w.id && canTake(w, f)) ||
        ready.find(
          f =>
            f.fn === 'verification' &&
            f.policy?.owner === 'self' &&
            f.producer === w.id &&
            canTake(w, f),
        );
      if (f) take(w, this.duty(w, f), f);
    }
    for (const w of available)
      for (const f of this.features) if (f.worker === w.id) f.worker = null;
    // Batch fractional continuous demand into service opportunities, avoiding low-demand starvation.
    for (const d of ['supervision', 'pm', 'knowledge'] as const) {
      let service = [...available].filter(w => duties(w).includes(d));
      if (d === 'pm') service.sort((a, b) => this.competency(b, 'pm') - this.competency(a, 'pm'));
      for (const w of service) {
        if (d === 'supervision' || this.serviceBacklog[d] >= c.scheduler.service_batch_threshold)
          take(w, d);
      }
    }
    for (const w of [...available]) {
      let job = this.processJob(w);
      if (job && this.workProcess(w, job)) available.delete(w);
    }
    for (const f of ready) {
      let candidates = [...available]
        .filter(w => canTake(w, f))
        .sort((a, b) => score(b, f) - score(a, f) || a.id.localeCompare(b.id));
      for (const w of candidates) {
        if (take(w, this.duty(w, f), f)) break;
      }
    }
    for (const w of [...available])
      for (const d of ['supervision', 'pm', 'knowledge'])
        if (duties(w).includes(d) && take(w, d)) break;
    // Coverage is an exponentially smoothed service/demand ratio, not a one-tick pulse.
    this.serviceCoverage = clamp(
      0.85 * this.serviceCoverage + 0.15 * (demand ? this.pm / demand : 1),
    );
    for (const w of this.workers) {
      if (w.type === 'human' && !w.blocked) {
        this.capacityRecord(w, 'Coordination overhead', overhead);
        this.capacityRecord(w, 'Idle', Math.max(0, 1 - overhead - w.used));
      } else if (w.type === 'agent' && !w.blocked)
        this.capacityRecord(w, 'Idle', Math.max(0, c.agents.capacity_per_tick - w.used));
    }
    for (const [w, f] of finished) this.complete(w, f);
    for (const f of ready)
      if (!done.has(f.id) && !occupied.has(f.id))
        f.reason = f.request
          ? 'Awaiting supervision'
          : f.fn === 'approval'
            ? 'Awaiting independent approval'
            : f.fn === 'verification'
              ? 'Awaiting reviewer'
              : c.project.stages[f.stage] === 'deploy' &&
                  c.governance.mandatory_human_approval_risk.includes(f.risk) &&
                  !this.workers.some(w => this.eligible(w, f))
                ? 'No feasible independent release path'
                : 'Awaiting eligible capacity';
    if (this.knowledge.enabled) {
      let z = c.knowledge;
      this.knowledge.k = clamp(this.knowledge.k + z.coverage_gain * maintenance);
      this.knowledge.f = clamp(
        this.knowledge.f + z.freshness_gain * maintenance - z.freshness_decay * kd,
      );
    }
    for (const b of this.waitingWork(this.tick))
      phaseRow.blocked[b.kind] = (phaseRow.blocked[b.kind] || 0) + 1;
    phaseRow.ticks++;
    phaseRow.spend += (before.balance - this.balance) / 100;
    for (const k of ['human', 'agent', 'rework', 'paid'] as const)
      phaseRow[k] += this.stats[k] - before[k];
    this.tick++;
    if (this.tick % 40 === 0) {
      for (const f of this.features.filter(f => f.released)) {
        let found = this.defects.filter(
          d =>
            d.feature === f.id &&
            d.status === 'latent' &&
            this.rand(f, d.origin, d.attempt, 'monitor', Math.floor(this.tick / 40)) <
              c.quality.monitoring_weekly_probability[d.severity],
        );
        if (found.length) {
          this.log('incident', `${f.name}: production incident`);
          this.repair(f, found);
        }
      }
      this.snapshot();
    }
    for (const f of this.features)
      if (f.worker && this.missingDependencies(f).length) f.worker = null;
    let current = this.metrics();
    phaseRow.endValue = current.value;
    phaseRow.endReleased = current.released;
    return true;
  }
  waitingWork(t = this.tick): WaitingItem[] {
    return this.features
      .filter(f => !f.released && f.release_tick <= t && f.telemetryWorkedTick !== t)
      .map(f => {
        let stage = this.c.project.stages[f.stage],
          kind: WaitingKind;
        if (this.missingDependencies(f).length) kind = 'dependency';
        else if (f.request) kind = 'context';
        else if (f.ready > t) kind = 'handoff';
        else if (!this.workers.some(w => this.eligible(w, f)))
          kind = this.workers.some(w => w.blocked && this.eligible({ ...w, blocked: false }, f))
            ? 'budget'
            : f.fn === 'approval'
              ? 'governance'
              : f.fn === 'verification'
                ? 'missing reviewer'
                : 'missing competency';
        else
          kind =
            f.fn === 'approval'
              ? 'approval capacity'
              : f.fn === 'verification'
                ? 'review capacity'
                : 'execution capacity';
        return { id: f.id, stage, kind };
      });
  }
  metrics(): Metrics {
    let released = this.features.filter(f => f.released),
      value = released.reduce((n, f) => n + f.value, 0),
      total = this.features.reduce((n, f) => n + f.value, 0),
      latent = this.defects.filter(
        d => d.status !== 'resolved' && released.some(f => f.id === d.feature),
      ),
      weight = latent.reduce((n, d) => n + this.c.quality.quality_severity_weight[d.severity], 0);
    let first = this.telemetry.firstReleases;
    return {
      firstReleased: first.length,
      meanLeadTime: first.length ? first.reduce((n, f) => n + f.leadTime, 0) / first.length : null,
      valuePer10k:
        this.c.economy.starting_budget_cents === this.balance
          ? null
          : (100 * value) /
            total /
            ((this.c.economy.starting_budget_cents - this.balance) / 1000000),
      costPerReleased: released.length
        ? (this.c.economy.starting_budget_cents - this.balance) / 100 / released.length
        : null,
      incidents: this.events.filter(e => e.type === 'incident').length,
      tick: this.tick,
      released: released.length,
      value: (100 * value) / total,
      quality: value ? 100 * clamp(1 - weight / value) : null,
      escaped: latent.length,
      critical: latent.filter(d => d.severity === 2).length,
      spent: (this.c.economy.starting_budget_cents - this.balance) / 100,
      util: this.stats.paid ? (100 * this.stats.human) / this.stats.paid : 0,
      rework: this.stats.rework,
      detected: this.stats.detected,
      approvals: this.stats.approvals,
    };
  }
  snapshot(): void {
    this.history.push(this.metrics());
  }
  run(target = this.c.time.deadline_tick): Metrics {
    while (this.tick < target && this.step());
    return this.metrics();
  }
}
export { Lab, sample, clamp, copy };
