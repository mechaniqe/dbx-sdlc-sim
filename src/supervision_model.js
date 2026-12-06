/* Pure agent-supervision diagnostics. No DOM; derived only from config and engine state.
   Mirrors the engine's supervision duty: a human with the supervision responsibility whose
   stage rate (lab.competency) is at least agents.supervision_min_competency can clear a request. */

// Who could supervise agent requests in a stage, and who actually is set up to.
function supervisionCoverage(lab, stage) {
  const min = lab.c.agents.supervision_min_competency,
    humans = lab.workers.filter(w => w.type === 'human'),
    rate = w => lab.competency(w, stage),
    assigned = w => (w.allocations.supervision || 0) > 0;
  const busyWith = w =>
    lab.features.find(f => !f.released && f.worker === w.id) ||
    lab.features.find(
      f =>
        f.fn === 'verification' &&
        f.policy?.owner === 'self' &&
        f.producer === w.id &&
        lab.ready(f),
    ) ||
    null;
  // A request cleared in the last hour no longer occupies its supervisor.
  const supervising = w =>
    lab.features.some(f => f.id === w.supervising && f.request > 0) ? w.supervising : null;
  const person = w => ({
    id: w.id,
    role: w.role,
    rate: rate(w),
    blocked: !!w.blocked,
    supervising: supervising(w),
    busyWith: busyWith(w)?.id || null,
  });
  return {
    stage,
    needed: lab.c.project.stages.includes(stage),
    min,
    qualifiedRoles: Object.entries(lab.c.workforce.roles)
      .filter(([, r]) => (r.productivity[stage] || 0) >= min)
      .map(([role, r]) => ({ role, rate: r.productivity[stage] }))
      .sort((a, b) => b.rate - a.rate),
    // Assigned supervision and qualified for this stage.
    supervisors: humans.filter(w => assigned(w) && rate(w) >= min).map(person),
    // Assigned supervision but below threshold (or unrelated competency) for this stage.
    unqualified: humans.filter(w => assigned(w) && rate(w) < min).map(person),
    // Qualified for this stage but without the supervision responsibility.
    candidates: humans.filter(w => !assigned(w) && rate(w) >= min).map(person),
  };
}

// Outstanding agent requests, each with a state explaining why it is (not) being cleared.
//   resolving  a qualified supervisor worked on it in the last simulated hour
//   none       no qualified human holds the supervision responsibility
//   budget     qualified supervisors exist but cannot be funded
//   queued     qualified supervisors are clearing other requests
//   busy       qualified supervisors are finishing other assigned work first
//   next       a qualified supervisor is free and should pick it up next hour
// executors lists the people who may take the task over instead (withdrawing the request).
function supervisionRequests(lab) {
  const ready = lab.features.filter(f => f.request > 0 && !f.released);
  return ready.map(f => {
    const stage = lab.c.project.stages[f.stage],
      cov = supervisionCoverage(lab, stage),
      resolver = f.supervisor ? cov.supervisors.find(s => s.id === f.supervisor) : null,
      active = cov.supervisors.filter(s => !s.blocked);
    let state;
    if (resolver) state = 'resolving';
    else if (!cov.supervisors.length) state = 'none';
    else if (!active.length) state = 'budget';
    else if (active.every(s => s.supervising || s.busyWith))
      state = active.some(s => s.supervising) ? 'queued' : 'busy';
    else state = 'next';
    return {
      id: f.id,
      name: f.name,
      stage,
      fn: f.fn,
      kind: f.requestKind || 'clarification',
      remaining: f.request,
      work: f.requestWork || f.request,
      agent: f.requestBy || null,
      state,
      resolver: resolver?.id || null,
      executors: lab.workers.filter(w => w.type === 'human' && lab.eligible(w, f)).map(w => w.id),
      coverage: cov,
    };
  });
}

if (typeof module !== 'undefined') module.exports = { supervisionCoverage, supervisionRequests };
