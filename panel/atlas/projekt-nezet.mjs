export const own = (map, id) => Object.hasOwn(map, id) ? map[id] : undefined;

// SessionObserver keeps the verified adapter in source order. The shared
// reducer retains the exact steps array. Never infer ownership from text or time.
export function planScope(adapter, run) {
  if (!adapter?.id || !run.plan?.length || run.errors.length) return 'unknown';
  let plan, newerStart = false;
  const events = adapter.events;
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i];
    if (e.agentId !== adapter.id) continue;
    if (e.type === 'agent.started') {
      if (!plan) { newerStart = true; continue; }
      if (e.data.turn && plan.data.turn && e.data.turn !== plan.data.turn) return 'unknown';
      return newerStart ? 'previous' : 'current';
    }
    if (!plan && e.type === 'plan.updated') {
      if (e.data.steps !== run.plan) return 'unknown';
      plan = e;
    }
    if (e.type === 'agent.created' || (plan && ['agent.returned','agent.cancelled','agent.failed'].includes(e.type))) break;
  }
  return 'unknown';
}

// The preview accepts only the built-in demo. It never consults local plans or session files.
export function demoProject(snapshot) {
  if (snapshot.provenance !== 'demo' || snapshot.launchEnabled !== false || snapshot.sourceProblem ||
      snapshot.workspaces.length !== 1 || snapshot.workspaces[0].id !== 'demo' ||
      !snapshot.runs.length || snapshot.runs.some(r => r.kind === 'session' || r.workspaceId !== 'demo' || r.errors.length))
    throw Error('Invalid demo');
  return projectRows(snapshot, { hiddenSessions: {}, sessionLabels: {}, workspaceLabels: {} })[0];
}

export function projectRows(snapshot, display, tails, threads = new Map(), clients = {}, localPlan) {
  return snapshot.workspaces.map(({ id, label }) => {
    const runs = snapshot.runs.filter(r => r.workspaceId === id &&
      !(r.kind === 'session' && own(display.hiddenSessions, r.id))).map(r => {
      const session = r.kind === 'session';
      const agent = session ? 'Codex' : r.provider === 'antigravity' ? 'Antigravity' : 'Claude';
      const root = r.agents.find(a => a.id === r.agentRef) ?? r.agents.find(a => !a.parent);
      const observed = {
        id: r.id, agent, label: (session && own(display.sessionLabels, r.id)) || r.label,
        parent: own(display.hiddenSessions, r.parentRunId) ? null : r.parentRunId, state: r.state, task: r.task, phase: r.phase, round: r.round,
        start: r.startedAt, end: r.endedAt, last: r.lastActivityAt ?? r.activity[0]?.at ?? null,
        span: session ? r.timing.elapsedMs : null, api: agent === 'Claude' ? r.timing.activeMs : null,
        model: session ? r.model : r.reportedModel, requested: r.requestedModel,
        receipt: r.routeEvidence, errors: r.errors, failure: r.failureKind,
        ...(session && tails?.get(r.id)?.tail.historyIndex?.retained && { historyIndex: tails.get(r.id).tail.historyIndex }),
        interrupted: session && r.state === 'idle' && !!r.agentRef && root?.id === r.agentRef && root.status === 'Cancelled',
        // The run id is CoC's own hash of the log path. `thread` is a Codex id only when the log header
        // read now names the registered thread. Otherwise it is only `claimed` by the registration.
        ...(session && threads.get(r.id)?.pinned && {
          [threads.get(r.id).pinned === threads.get(r.id).found && !tails?.get(r.id)?.tail.error ? 'thread' : 'claimed']: threads.get(r.id).pinned }),
        ...(session && Object.hasOwn(clients, r.id) && { client: clients[r.id].client, ...(clients[r.id].found && { found: true }) }),
        ...(session && { planScope: planScope(tails?.get(r.id)?.tail.adapter, r) }),
        plan: (r.plan ?? []).map(({ step, status }) => ({ step, status })), counts: root?.steps,
        children: r.agents.filter(a => a.parent).map(({ title, status, model }) => ({ title, status, model })),
        events: r.activity.map(({ at, type, text }) => ({ at, type, text })),
        total: session ? r.usage.total : null, incomplete: r.usage.completeness === 'incomplete'
      };
      if (localPlan && observed.thread && !r.errors.length && observed.planScope !== 'current') {
        Object.assign(observed, localPlan(tails?.get(r.id)?.tail.adapter, observed.thread));
      }
      return observed;
    });
    if (new Set(runs.map(r => r.id)).size !== runs.length) throw Error('Ambiguous run');
    const reviews = snapshot.reviews.filter(r => r.workspaceId === id && !own(display.hiddenSessions, r.run))
      .map(r => ({ id: r.id, title: r.title, question: r.question, run: r.run, state: r.state,
        checks: r.checks, revision: r.revision?.number, changed: r.revision?.changedOnDisk,
        stale: r.decisions.some(d => !d.current && d.decision === 'approve') && r.state !== 'approved',
        gate: r.gateEnforcement.split(':')[0] }));
    const agy = snapshot.workspaceRoutes[id].find(r => r.provider === 'antigravity');
    return { id, label: own(display.workspaceLabels, id) ?? label, runs, reviews, availability: agy?.availability };
  });
}

export function parseHead(text) {
  const head = text.slice(0, 400).trim(), name = /^ref: refs\/heads\/([^\s\0]{1,200})$/.exec(head)?.[1];
  return name ? { name, loose: false } : /^[0-9a-f]{40,64}$/.test(head) ? { name: head.slice(0, 7), loose: true } : null;
}
