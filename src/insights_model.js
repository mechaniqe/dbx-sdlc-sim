// Pure presentation analytics; no scheduling or balancing changes.
function insightModel(l) {
  const m = l.metrics(),
    t = l.tick,
    deadline = l.c.time.deadline_tick,
    budget = l.c.economy.starting_budget_cents / 100,
    total = l.features.reduce((a, f) => a + f.value, 0),
    elapsed = (100 * t) / deadline,
    spent = (100 * m.spent) / budget;
  const points = [...l.history.filter(x => x.tick < t), m];
  const prior = points.filter(x => x.tick <= t - 40).at(-1);
  const recent = prior
    ? {
        hours: t - prior.tick,
        value: m.value - prior.value,
        spent: m.spent - prior.spent,
        releases: m.released - prior.released,
      }
    : null;
  const scope = l.features.filter(f => f.release_tick <= t),
    available = scope.filter(f => f.released).length;
  const waiting = t ? l.waitingWork(t - 1) : [],
    groups = {};
  for (const x of waiting) (groups[x.kind] ??= []).push(x);
  const order = [
    'budget',
    'governance',
    'missing reviewer',
    'missing competency',
    'context',
    'dependency',
    'approval capacity',
    'review capacity',
    'execution capacity',
  ];
  const issues = order.filter(k => groups[k]?.length).map(k => ({ kind: k, items: groups[k] }));
  const phases = l.telemetry.phases.map(p => ({
    ...p,
    util: p.paid ? (100 * p.human) / p.paid : null,
    rate: p.ticks ? (40 * p.firstReleases) / p.ticks : null,
    share: p.ticks ? (100 * p.firstValue) / total : null,
  }));
  return {
    m,
    t,
    deadline,
    budget,
    total,
    elapsed,
    spent,
    points,
    recent,
    scope: scope.length,
    available,
    issues,
    waiting: issues.reduce((n, g) => n + g.items.length, 0),
    projected: t >= 40 ? (m.spent * deadline) / t : null,
    phases,
  };
}
if (typeof module !== 'undefined') module.exports = { insightModel };

// Reference competency, not realized performance (AI/process/context effects excluded).
function competencyModel(l, week = null, workerId = null) {
  const bands = { primary: 0, secondary: 0, low: 0 },
    workers = [],
    stages = {},
    totals = { hours: 0, reference: 0, execution: 0, verification: 0 };
  for (const [id, row] of Object.entries(l.capacityHistory)) {
    if (row.type !== 'human' || (workerId !== null && workerId !== id)) continue;
    const role = l.c.workforce.roles[row.role];
    if (!role) continue;
    const w = { id, role: row.role, hours: 0, primary: 0, secondary: 0, low: 0, reference: 0 };
    for (const [n, data] of Object.entries(row.weeks)) {
      if (week !== null && Number(n) !== week) continue;
      for (const [key, h] of Object.entries(data)) {
        const match = /^(BA|ARCH|DEV|QA|DEPLOY) (execution|verification)$/.exec(key);
        if (!match || !(h > 0)) continue;
        const stage = match[1].toLowerCase(),
          mode = match[2],
          rate = role[mode === 'verification' ? 'review_competency' : 'productivity'][stage];
        if (!Number.isFinite(rate)) continue;
        const primary = stage === role.primary,
          low = rate < 0.7,
          b = primary ? 'primary' : low ? 'low' : 'secondary';
        bands[b] += h;
        totals.hours += h;
        totals.reference += h * rate;
        totals[mode] += h;
        w.hours += h;
        w.reference += h * rate;
        w[primary ? 'primary' : 'secondary'] += h;
        if (low) w.low += h;
        const st = (stages[stage] ??= {
          hours: 0,
          primary: 0,
          low: 0,
          reference: 0,
          execution: 0,
          verification: 0,
        });
        st.hours += h;
        st.primary += primary ? h : 0;
        st.low += low ? h : 0;
        st.reference += h * rate;
        st[mode] += h;
      }
    }
    if (w.hours) workers.push(w);
  }
  const share = n => (totals.hours ? (100 * n) / totals.hours : null);
  return {
    week,
    bands,
    totals,
    workers,
    stages,
    primaryShare: share(bands.primary),
    secondaryShare: share(bands.secondary + bands.low),
    lowShare: share(bands.low),
    reference: share(totals.reference),
    warning: totals.hours >= 8 && share(bands.low) >= 25,
  };
}
if (typeof module !== 'undefined') module.exports.competencyModel = competencyModel;
