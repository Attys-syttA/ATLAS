// Replay integration: the package's bridge and viewer entry point, driven by
// event shapes copied from real adapter runs and real Codex session records.
// No sockets are required; binding is covered by the vendored server test,
// which skips where listen() is blocked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './helpers.mjs';
import { bridgeRun, bridgeRuns, writeReplay } from '../plugins/codex-on-crack/skills/crack/viewer/bridge.mjs';
import { authorizeRequest, createHandler, viewerState } from '../plugins/codex-on-crack/skills/crack/viewer/serve.mjs';
import { reduceEvents, validateEvent } from '../plugins/codex-on-crack/skills/crack/viewer/src/model.mjs';

const SECRET = 'fake-replay-value-not-a-credential-0123456789';

// The real adapter event envelope, as written by lead.mjs.
function runEvent(type, at, extra = {}) {
  return {
    schemaVersion: 1,
    eventId: `${type}-${at}`,
    runId: 'run-1',
    phase: 'phase-1',
    parentAgentId: 'host-thread-1',
    requestId: 'req-1',
    agentId: 'solo-lead',
    invocationId: 'inv-1',
    mode: 'solo',
    toolProfile: 'terminal',
    type,
    at,
    atSource: 'stream',
    status: 'recorded',
    requestedModel: 'claude-opus-5-5',
    observedModel: null,
    route: 'subscription',
    toolOwner: 'external-claude',
    usage: null,
    data: {},
    ...extra,
  };
}

function realRunEvents() {
  return [
    runEvent('agent.created', '2026-09-29T10:00:00Z', { data: { sessionId: 'session-a' } }),
    runEvent('agent.started', '2026-09-29T10:00:01Z', { observedModel: 'claude-opus-5-5', data: { sessionId: 'session-a', tools: ['Read', 'Bash'], permissionMode: 'default', cliVersion: '2.1.285', toolOwner: 'external-claude' } }),
    runEvent('model.observed', '2026-09-29T10:00:01Z', { observedModel: 'claude-opus-5-5', data: { via: 'system.init' } }),
    runEvent('tool.started', '2026-09-29T10:00:02Z', { data: { toolName: 'Bash', toolUseId: 'tu_1', toolOwner: 'external-claude' } }),
    runEvent('tool.finished', '2026-09-29T10:00:03Z', { status: 'completed', data: { toolName: 'Bash', toolUseId: 'tu_1', isError: false, toolOwner: 'external-claude' } }),
    runEvent('tool.started', '2026-09-29T10:00:04Z', { data: { toolName: 'Read', toolUseId: 'tu_2', toolOwner: 'external-claude' } }),
    runEvent('tool.finished', '2026-09-29T10:00:05Z', { status: 'error', data: { toolName: 'Read', toolUseId: 'tu_2', isError: true, toolOwner: 'external-claude' } }),
    runEvent('usage.recorded', '2026-09-29T10:00:06Z', { status: 'final', data: { usageScope: 'session', counterKind: 'authoritative-total', completeness: 'final', cumulative: true } }),
    runEvent('agent.returned', '2026-09-29T10:00:06Z', { status: 'completed', data: { reason: null, subtype: 'success', numTurns: 3 } }),
    runEvent('profile.transition', '2026-09-29T10:00:07Z', { status: 'authorized', executorRoute: 'host', toolOwner: 'codex-host', data: { from: 'files', to: 'terminal', previousRun: '/private/tmp/old', reason: 'host authorized' } }),
  ];
}

function runFixture(root, name, { events, summary = null, run = null, resumeDelta = null, publicEvents = null }) {
  const arm = path.dirname(path.join(root, name));
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'events.jsonl'), `${events.map((e) => JSON.stringify(e)).join('\n')}\n`);
  if (publicEvents) fs.writeFileSync(path.join(dir, 'events.public.jsonl'), `${publicEvents.map((e) => JSON.stringify(e)).join('\n')}\n`);
  if (summary) fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(summary, null, 2));
  if (run) fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify(run, null, 2));
  if (resumeDelta) fs.writeFileSync(path.join(dir, 'resume-delta.json'), JSON.stringify(resumeDelta, null, 2));
  assert.ok(arm, 'fixture path exists');
  return dir;
}

function summaryFor({ agentId = 'solo-lead', sessionId = 'session-a', mode = 'solo', toolProfile = 'terminal', usage = null, ok = true } = {}) {
  return {
    schemaVersion: 1, ok, agentId, parentAgentId: 'host-thread-1', runId: 'run-1', invocationId: 'inv-1',
    phase: 'phase-1', mode, toolProfile, startedAt: '2026-09-29T10:00:00Z', endedAt: '2026-09-29T10:00:06Z', wallDurationMs: 6000,
    sessionId, failureKind: null, resumedFrom: null,
    modelUsage: usage, usage: usage ? { billing: 'not-billed-via-api', billedUsd: null, equivalentUsd: 0.5 } : null,
  };
}

async function fixture(t) {
  const root = await fsp.realpath(await fsp.mkdtemp(path.join(os.tmpdir(), 'crack-replay-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('a real-shaped run projects tool activity, labels and a visible usage line', async (t) => {
  const root = await fixture(t);
  const arm = path.join(root, 'opus-solo');
  const dir = runFixture(arm, 'runs/lead-3', {
    events: realRunEvents(),
    summary: summaryFor({ usage: { 'claude-opus-5-5': { inputTokens: 60, outputTokens: 86525, cacheReadInputTokens: 2613387, cacheCreationInputTokens: 143783, costUSD: 3.4 } } }),
    run: { mode: 'solo', toolProfile: 'terminal', identity: { agentId: 'solo-lead', phase: 'phase-1' } },
  });
  const result = bridgeRun(dir, 0);
  for (const event of result.events) validateEvent(event);

  assert.equal(result.run.title, 'Project lead · solo · opus-solo', 'labelled from mode, not parent existence');
  assert.deepEqual(result.run.tools, { Bash: 1, Read: 1 });
  assert.equal(result.run.toolErrors, 1);
  const activity = result.events.at(-1);
  assert.equal(activity.type, 'activity.reported');
  assert.match(activity.data.text, /Completed · 2 tool calls \(Bash 1, Read 1\)/);
  assert.match(activity.data.text, /2,843,755 tokens recorded/);
  assert.match(activity.data.text, /list-price equivalent \$3\.40 \(not a charge\)/);
  assert.ok(result.events.some((e) => e.data.text === 'Bash started'));
  assert.ok(result.events.some((e) => e.data.text === 'Read failed'));

  const json = JSON.stringify(result.events);
  assert.ok(!json.includes('/private/tmp/old'), 'a transition path is not replayed');
  assert.ok(!json.includes('session-a'), 'the session id is not replayed');
  assert.ok(!json.includes('inv-1') && !json.includes('req-1') && !json.includes('phase-1'), 'ids and phases are not replayed');
  assert.equal(result.usage.models['claude-opus-5-5'].equivalentUsd, 3.4);
  assert.equal(result.usage.models['claude-opus-5-5'].billedUsd, null);
  assert.ok(!JSON.stringify(result.usage).includes('/private/'), 'the local summary keeps labels, not paths');
});

test('a run that is still in flight yields a provisional state instead of failing', async (t) => {
  const root = await fixture(t);
  const dir = runFixture(path.join(root, 'opus-flash'), 'runs/lead-4', {
    events: realRunEvents().slice(0, 7),
    publicEvents: realRunEvents().slice(0, 7),
    run: { mode: 'external-lead', toolProfile: 'files', identity: { agentId: 'flash-lead', phase: 'phase-1' }, startedAt: '2026-09-29T10:00:00Z' },
  });
  assert.equal(fs.existsSync(path.join(dir, 'summary.json')), false, 'no summary yet');
  const result = bridgeRun(dir, 0);
  assert.equal(result.run.state, 'running');
  assert.equal(result.run.title, 'Project lead · opus-flash');
  assert.match(result.events.at(-1).data.text, /Running · 2 tool calls/);
  assert.match(result.events.at(-1).data.text, /usage not recorded/);
  assert.match(result.usage.note, /nothing is inferred/);

  const state = await viewerState({ runs: [dir], clock: () => new Date('2026-09-29T10:01:00Z') });
  assert.equal(state.mode, 'Live');
  assert.equal(state.sources[0].state, 'running');
});

test('unbound nested and top-level sidecars cannot supply a run delta', async (t) => {
  const root = await fixture(t);
  const base = {
    events: realRunEvents(),
    summary: summaryFor({ usage: { 'claude-opus-5-5': { inputTokens: 15, outputTokens: 35, cacheReadInputTokens: 60, cacheCreationInputTokens: 50 } } }),
    run: { mode: 'solo' },
  };
  const nested = runFixture(path.join(root, 'arm-a'), 'runs/lead-2', {
    ...base,
    resumeDelta: { schemaVersion: 1, resumedFrom: 's', counterKind: 'delta-this-invocation', delta: { counterKind: 'delta-this-invocation', models: { 'claude-opus-5-5': { complete: true, inputTokens: 5, outputTokens: 15, cacheReadInputTokens: 30, cacheCreationInputTokens: 10 } } } },
  });
  const top = runFixture(path.join(root, 'arm-b'), 'runs/lead-2', {
    ...base,
    resumeDelta: { schemaVersion: 1, resumedFrom: 's', counterKind: 'delta-this-invocation', models: { 'claude-opus-5-5': { complete: true, inputTokens: 4, outputTokens: 14, cacheReadInputTokens: 20, cacheCreationInputTokens: 9 } } },
  });
  assert.equal(bridgeRun(nested, 0).usage.invocationUsage, undefined);
  const invocationUsage = { scope: 'invocation', source: 'result.usage', status: 'unknown', comparison: 'initial', reason: 'incomplete', scopeConfirmed: false, fields: {} };
  const modern = runFixture(path.join(root, 'arm-c'), 'runs/lead-2', {
    ...base, summary: { ...base.summary, invocationUsage: { ...invocationUsage, prompt: "omitted" } },
  });
  assert.deepEqual(bridgeRun(modern, 0).usage.invocationUsage, invocationUsage);
  for (const dir of [nested,top]) assert.equal(bridgeRun(dir,0).usage.delta,null);
  for(const [name,body] of [['foreign',JSON.stringify({resumedFrom:'other',delta:{models:{[served]:counters()}}})],
    ['broken','{'],['empty',''],['wrong','42']]){
    const f=usageFixture(root,name);
    fs.writeFileSync(path.join(f.dir,'resume-delta.json'),body);
    const r=bridgeRun(f.dir,0);
    assert.equal(r.usage.delta,null);
    assert.equal(selectedUsage(r.events).status,'verified');
  }
});

test('a resumed chain keeps one agent; a different session is a different agent', async (t) => {
  const root = await fixture(t);
  const arm = path.join(root, 'opus-solo');
  const first = runFixture(arm, 'runs/lead-2', {
    events: realRunEvents(),
    summary: summaryFor({ sessionId: 'session-a', usage: { 'claude-opus-5-5': { inputTokens: 10, outputTokens: 20, cacheReadInputTokens: 30, cacheCreationInputTokens: 40 } } }),
    run: { mode: 'solo' },
  });
  const sameSession = runFixture(arm, 'runs/lead-3', {
    events: realRunEvents(),
    summary: summaryFor({ sessionId: 'session-a', usage: { 'claude-opus-5-5': { inputTokens: 15, outputTokens: 35, cacheReadInputTokens: 60, cacheCreationInputTokens: 50 } } }),
    run: { mode: 'solo' },
  });
  const chained = bridgeRuns([first, sameSession]);
  const chainedAgents = reduceEvents(chained.events);
  assert.equal(chainedAgents.length, 1, 'the same session stays one agent');
  assert.deepEqual(chainedAgents[0].usage.usage, { inputTokens: 15, outputTokens: 35, cacheReadInputTokens: 60, cacheCreationInputTokens: 50 },
    'the latest cumulative total wins, never a sum');

  const otherSession = runFixture(arm, 'runs/lead-4', {
    events: realRunEvents(),
    summary: summaryFor({ sessionId: 'session-b', usage: { 'claude-opus-5-5': { inputTokens: 900, outputTokens: 900, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 } } }),
    run: { mode: 'solo' },
  });
  const mixed = reduceEvents(bridgeRuns([first, otherSession]).events);
  assert.equal(mixed.length, 2, 'a different Claude session is a separate agent');
  const totals = mixed.map((agent) => agent.usage.usage.outputTokens).sort((a, b) => a - b);
  assert.deepEqual(totals, [20, 900], 'one session never overwrites the other');
});

test('missing usage stays missing and an API bill is never reported as an equivalent', async (t) => {
  const root = await fixture(t);
  const noUsage = runFixture(path.join(root, 'arm-a'), 'runs/lead-1', {
    events: realRunEvents().slice(0, 8),
    summary: summaryFor({ usage: null, ok: false }),
    run: { mode: 'solo' },
  });
  const result = bridgeRun(noUsage, 0);
  assert.equal(result.events.some((e) => e.type === 'usage.recorded'), false, 'no counter is invented');
  assert.match(result.events.at(-1).data.text, /usage not recorded/);

  const billed = runFixture(path.join(root, 'arm-b'), 'runs/lead-1', {
    events: realRunEvents(),
    summary: {
      ...summaryFor({ agentId: 'worker-1', usage: { 'deepseek/deepseek-v4.1-flash': { inputTokens: 1, outputTokens: 2 } } }),
      parentAgentId: 'solo-lead', mode: 'delegated', toolProfile: 'files',
      usage: { billing: 'api-billed', billedUsd: 1.25, equivalentUsd: null },
    },
    run: { mode: 'delegated', toolProfile: 'files' },
  });
  const worker = bridgeRun(billed, 1);
  assert.equal(worker.usage.models['deepseek/deepseek-v4.1-flash'].billedUsd, 1.25);
  assert.equal(worker.usage.models['deepseek/deepseek-v4.1-flash'].cacheReadInputTokens, null, 'an unreported counter stays null');
  assert.match(worker.events.at(-1).data.text, /billed \$1\.25/);
});

test('a tool name that looks like a path or credential is redacted', async (t) => {
  const root = await fixture(t);
  const dir = runFixture(path.join(root, 'arm'), 'runs/lead-1', {
    events: [runEvent('tool.started', '2026-09-29T10:00:01Z', { data: { toolName: `/Users/example/secret/${SECRET}` } })],
    summary: summaryFor({ usage: null }),
    run: { mode: 'solo' },
  });
  const json = JSON.stringify(bridgeRun(dir, 0).events);
  assert.ok(!json.includes('fake-replay-value'), 'a credential-shaped tool name is not replayed');
  assert.ok(!json.includes('/Users/'), 'a path-shaped tool name is not replayed');
  assert.match(json, /started/);
});

test('one view can mix a host session, a worker session, and an adapter run', async (t) => {
  const root = await fixture(t);
  const hostSession = path.join(root, 'host.jsonl');
  const workerSession = path.join(root, 'worker.jsonl');
  const record = (type, payload, timestamp) => JSON.stringify({ type, payload, timestamp });
  fs.writeFileSync(hostSession, [
    record('session_meta', { id: 'host-1', source: 'cli' }, '2026-09-29T09:00:00Z'),
    record('turn_context', { model: 'gpt-6-astra' }, '2026-09-29T09:00:01Z'),
    record('event_msg', { type: 'task_started' }, '2026-09-29T09:00:02Z'),
    record('response_item', { type: 'function_call', name: 'update_plan', arguments: JSON.stringify({ plan: [{ step: 'Define acceptance', status: 'completed' }, { step: 'Delegate', status: 'in_progress' }] }) }, '2026-09-29T09:00:03Z'),
    record('event_msg', { type: 'token_count', info: { total_token_usage: { input_tokens: 120, cached_input_tokens: 20, output_tokens: 40 } } }, '2026-09-29T09:00:04Z'),
    record('event_msg', { type: 'task_complete' }, '2026-09-29T09:00:05Z'),
  ].join('\n') + '\n');
  fs.writeFileSync(workerSession, [
    record('session_meta', { id: 'worker-1', source: { subagent: { thread_spawn: { parent_thread_id: 'host-1' } } } }, '2026-09-29T09:01:00Z'),
    record('turn_context', { model: 'deepseek/deepseek-v4.1-flash' }, '2026-09-29T09:01:01Z'),
    record('event_msg', { type: 'task_started' }, '2026-09-29T09:01:02Z'),
    record('event_msg', { type: 'token_count', info: { total_token_usage: { input_tokens: 900, cached_input_tokens: 100, output_tokens: 500 } } }, '2026-09-29T09:01:03Z'),
    record('event_msg', { type: 'task_complete' }, '2026-09-29T09:01:04Z'),
  ].join('\n') + '\n');
  const runDir = runFixture(path.join(root, 'opus-solo'), 'runs/lead-1', {
    events: realRunEvents(),
    summary: summaryFor({ usage: { 'claude-opus-5-5': { inputTokens: 5, outputTokens: 6, cacheReadInputTokens: 7, cacheCreationInputTokens: 8 } } }),
    run: { mode: 'solo' },
  });

  const state = await viewerState({ runs: [runDir], sessions: [hostSession, workerSession], root: 'host-1', clock: () => new Date('2026-09-29T09:05:00Z') });
  assert.equal(state.sources.length, 3);
  const agents = reduceEvents(state.events);
  assert.equal(agents.length, 3, 'host, native worker, and external lead all appear');
  const host = agents.find((a) => a.model === 'gpt-6-astra');
  const worker = agents.find((a) => a.model === 'deepseek/deepseek-v4.1-flash');
  const lead = agents.find((a) => a.model === 'claude-opus-5-5');
  assert.ok(host && worker && lead, JSON.stringify(agents.map((a) => a.model)));
  assert.equal(worker.parent, host.id, 'the worker keeps its real parent');
  assert.equal(host.steps.length, 2, 'the host plan is shown');
  assert.equal(host.steps[0].step, 'Plan step 1', 'plan text stays generic');
  assert.ok(host.usage.usage.outputTokens >= 40, 'host tokens are segmented');
  assert.ok(worker.usage.usage.outputTokens >= 500, 'worker tokens are segmented');
  const json = JSON.stringify(state);
  assert.ok(!json.includes('Define acceptance'), 'plan text never leaves the session');
  assert.ok(!json.includes('/Users/') && !json.includes(root), 'no paths in the public payload');
  assert.ok(!json.includes('host-1'), 'session ids are not exposed');
  const detailed = await viewerState({ sessions: [hostSession, workerSession], runs: [runDir], details: true });
  assert.ok(JSON.stringify(detailed).includes('Define acceptance'), 'explicit local details show the plan');
});

test('the public state exposes only allowlisted source fields', async (t) => {
  const root = await fixture(t);
  const dir = runFixture(path.join(root, 'opus-solo'), 'runs/lead-3', {
    events: realRunEvents(),
    summary: summaryFor({ usage: { 'claude-opus-5-5': { inputTokens: 5, outputTokens: 6, cacheReadInputTokens: 7, cacheCreationInputTokens: 8 } } }),
    run: { mode: 'solo' },
  });
  const state = await viewerState({ runs: [dir] });
  const source = state.sources[0];
  assert.deepEqual(Object.keys(source).sort(), ['checkedAt', 'errors', 'failureKind', 'kind', 'label', 'mode', 'model', 'partialLine', 'state', 'status', 'toolProfile'].sort());
  assert.equal(source.mode, 'solo');
  assert.equal(source.toolProfile, 'terminal');
  assert.equal(source.label, 'Source 1');
  assert.equal(state.usage, undefined, 'the raw usage block is not part of the public state');
  assert.equal(state.details, false);
  assert.match(state.coverage, /Only the run directories and session files you named are read/);
  const json = JSON.stringify(state);
  assert.ok(!json.includes(root) && !json.includes('inv-1') && !json.includes('phase-1'));
});

test('writeReplay writes a portable bundle from explicit sources only', async (t) => {
  const root = await fixture(t);
  const dir = runFixture(path.join(root, 'arm'), 'runs/lead-1', {
    events: realRunEvents(),
    summary: summaryFor({ usage: { 'claude-opus-5-5': { inputTokens: 1, outputTokens: 2, cacheReadInputTokens: 0, cacheCreationInputTokens: 0 } } }),
    run: { mode: 'solo' },
  });
  const out = path.join(root, 'out');
  const written = await writeReplay(out, bridgeRuns([dir]));
  assert.deepEqual(written.files, ['replay.jsonl', 'replay.json', 'usage-summary.json']);
  const bundle = JSON.parse(fs.readFileSync(path.join(out, 'replay.json'), 'utf8'));
  assert.equal(bundle.redacted, true);
  assert.ok(!JSON.stringify(bundle).includes('solo-lead'), 'portable export anonymizes agent identifiers');
  assert.ok(bundle.events.length >= 3);
  const usage = JSON.parse(fs.readFileSync(path.join(out, 'usage-summary.json'), 'utf8'));
  assert.equal(usage.runs.length, 1);
  assert.equal(usage.runs[0].label, 'arm');
  assert.ok(!JSON.stringify(usage).includes(root));
  assert.equal(fs.readFileSync(path.join(out, 'replay.jsonl'), 'utf8').trim().split('\n').length, bundle.events.length);
});

test('the viewer refuses to start without an explicit source', async (t) => {
  await assert.rejects(() => viewerState({ runs: [] }), /at least one --run, --session, or --events source is required/);
  const root = await fixture(t);
  const dir = runFixture(path.join(root, 'arm'), 'runs/lead-1', {
    events: realRunEvents().slice(0, 2),
    run: { mode: 'solo' },
  });
  const state = await viewerState({ runs: [dir] });
  assert.equal(state.mode, 'Live');
  assert.ok(state.events.length >= 2);
});

test('the request handler enforces host, origin, method, and token', async (t) => {
  const root = await fixture(t);
  const dir = runFixture(path.join(root, 'arm'), 'runs/lead-1', {
    events: realRunEvents().slice(0, 2),
    run: { mode: 'solo' },
  });
  const token = 'test-token-0123456789';
  const handler = createHandler({ token, port: 4318, runs: [dir] });

  const call = async (overrides = {}) => {
    const res = {
      statusCode: null, headers: {}, body: '',
      setHeader(key, value) { this.headers[key] = value; },
      writeHead(code) { this.statusCode = code; },
      end(body = '') { this.body = body; return this; },
    };
    const req = { method: 'GET', url: '/api/state', headers: { host: '127.0.0.1:4318' }, ...overrides };
    await handler(req, res);
    return res;
  };

  assert.equal((await call()).statusCode, 401, 'no token');
  assert.equal((await call({ headers: { host: 'evil.example' } })).statusCode, 403, 'wrong host');
  assert.equal((await call({ headers: { host: '127.0.0.1:4318', origin: 'https://evil.example' } })).statusCode, 403, 'cross-origin');
  assert.equal((await call({ method: 'POST' })).statusCode, 405, 'read-only');
  const ok = await call({ headers: { host: '127.0.0.1:4318', authorization: `Bearer ${token}` } });
  assert.equal(ok.statusCode, null);
  const state = JSON.parse(ok.body);
  assert.equal(state.mode, 'Live');
  assert.ok(state.events.length >= 2);
  assert.ok(ok.headers['Content-Security-Policy'].includes("default-src 'self'"));
  const page = await call({ url: '/', headers: { host: '127.0.0.1:4318' } });
  assert.match(String(page.body), /Agent activity/);
  const css = await call({ url: '/style.css', headers: { host: '127.0.0.1:4318' } });
  assert.ok(String(css.body).length > 100, 'the stylesheet is served');
  assert.equal((await call({ url: '/nope', headers: { host: '127.0.0.1:4318' } })).statusCode, 404);
  assert.equal(authorizeRequest({ method: 'GET', headers: { host: '127.0.0.1:4318' } }, { token, port: 4318 }), 0);
});

test('the vendored viewer assets ship with the package', () => {
  for (const file of ['viewer/src/model.mjs', 'viewer/src/adapter.mjs', 'viewer/src/tail.mjs', 'viewer/src/server.mjs', 'viewer/public/index.html', 'viewer/public/app.mjs', 'viewer/public/style.css', 'viewer/fixtures/sample.json']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'plugins/codex-on-crack/skills/crack', file)), `${file} must ship`);
  }
});

test('live session identity and top-level usage survive completion', async (t) => {
  const root = await fixture(t);
  const counters = { inputTokens: 11, outputTokens: 7, cacheReadInputTokens: 3, cacheCreationInputTokens: 0 };
  const dir = runFixture(root, 'live', {
    events: [...realRunEvents().slice(0, 4), runEvent('usage.recorded', '2026-09-29T10:00:05Z', {
      usage: { 'claude-opus-5-5': counters }, data: { usageScope: 'session' },
    })],
    run: { mode: 'solo', identity: { agentId: 'solo-lead', parentAgentId: 'host-thread-1' } },
  });
  const live = bridgeRun(dir, 0);
  assert.equal(live.usage.models['claude-opus-5-5'].outputTokens, 7);
  fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(summaryFor({ usage: { 'claude-opus-5-5': counters } })));
  const finished = bridgeRun(dir, 0);
  assert.equal(live.run.agentId, finished.run.agentId, 'finishing must not create a second agent');
});

test('HTTP polling advances beyond the native-session read budget', async (t) => {
  const root = await fixture(t);
  const file = path.join(root, 'long.jsonl');
  const stamp = '2026-09-29T10:00:00Z';
  const record = (type, payload) => JSON.stringify({ type, payload, timestamp: stamp }) + '\n';
  fs.writeFileSync(file, record('session_meta', { id: 'large-session' }));
  // Bounded ignored records exceed one Tail poll, without creating UI events.
  const padding = record('ignored_fixture', { padding: 'x'.repeat(65536) });
  fs.appendFileSync(file, padding.repeat(130));
  fs.appendFileSync(file, record('turn_context', { model: 'gpt-6-sol' }));
  let time = Date.parse(stamp);
  const handler = createHandler({ token: 'test', port: 4318, sessions: [file], clock: () => new Date(time) });
  const request = async () => {
    let body;
    await handler({ method: 'GET', url: '/api/state', headers: { host: '127.0.0.1:4318', authorization: 'Bearer test' } }, {
      setHeader() {}, writeHead() {}, end(value) { body = value; },
    });
    return JSON.parse(body);
  };
  assert.equal((await request()).sources[0].status, 'Loading');
  time += 2000;
  const after = await request();
  assert.equal(after.sources[0].status, 'Watching');
  assert.ok(after.events.some((e) => e.type === 'model.observed' && e.data.model === 'gpt-6-sol'));
});


test('final usage activity remains visible after trailing adapter events', async (t) => {
  const root = await fixture(t);
  const dir = runFixture(root, 'run', {
    events: realRunEvents(),
    summary: summaryFor({ usage: { 'claude-opus-5-5': { inputTokens: 5, outputTokens: 6, costUSD: 0.5 } } }),
  });
  const agents = reduceEvents(bridgeRuns([dir]).events);
  assert.match(agents[0].activity, /list-price equivalent/);
  assert.match(agents[0].activity, /tool calls/);
});


import { usageView, usageLabels, tokenRow, projectCall, safeReplay } from '../plugins/codex-on-crack/skills/crack/viewer/src/model.mjs';
import { LeadStreamSummarizer } from '../plugins/codex-on-crack/skills/crack/scripts/lib/external-lead.mjs';

const served = 'claude-sonnet-5-5';
const counters = (inputTokens=7, cacheReadInputTokens=2, cacheCreationInputTokens=1, outputTokens=4) =>
  ({ inputTokens, cacheReadInputTokens, cacheCreationInputTokens, outputTokens });
const selectedUsage = events => usageView(reduceEvents(events)[0]);

// Go through the real stream reducer, projection and viewer transport.
function usageFixture(root, name, { calls='', replies='', totals=counters(), sub=false, agentId='one',
  sessionId='local', offset=0, stop=false, change=false }={}) {
  const identity = { agentId, invocationId: name, runId: name };
  const events=[];
  let tick=offset;
  const stream=new LeadStreamSummarizer({ ...identity, workspace:os.tmpdir(), requestedModel:served, toolProfile:'review',
    clock:()=>new Date(1700000000000+tick++), onEvent:e=>events.push(e) });
  const push=r=>stream.pushLine(JSON.stringify(r));
  push({type:'system',subtype:'init',model:served,claude_code_version:'2.1.302',session_id:sessionId,apiKeySource:'none',tools:[],cwd:os.tmpdir()});
  push({type:'assistant',message:{id:'part',model:served,content:[...calls].map(id=>({type:'tool_use',id,name:'Read',input:{}}))}});
  for(const id of replies)push({type:'user',message:{content:[{type:'tool_result',tool_use_id:id}]}});
  if(!stop)push({type:'result',subtype:'success',session_id:sessionId,stop_reason:'end_turn',
    result_index:0,queued_turn_count:0,subagent_stats:{spawned:sub?1:0},
    usage:{input_tokens:7,cache_read_input_tokens:2,cache_creation_input_tokens:1,output_tokens:4,iterations:[{output_tokens:3585}]},
    modelUsage:{[served]:totals,...(change?{'other-model':totals}:{})}});
  const summary={...stream.finish({exitCode:stop?1:0}),...identity,endedAt:new Date(1700000000000+tick).toISOString()};
  return {events,summary,dir:runFixture(root,name,{events,summary})};
}

test('counter completeness and comparison are independent, including zero and overflow',()=>{
  const total=tokenRow(counters());
  assert.equal(total.input,10);assert.equal(total.total,14);
  assert.equal(tokenRow(counters(7,2,0)).total,13);
  assert.equal(tokenRow(counters(0,0,0,0)).total,0);
  for(const invalid of [-1,0.5,'1',null,undefined,Number.MAX_SAFE_INTEGER+1,Number.MAX_SAFE_INTEGER]){
    const values={...counters(),cacheCreationInputTokens:invalid};
    assert.equal(tokenRow(values).total,null);
    const fields=Object.fromEntries(Object.entries(values).map(([k,value])=>[k,{status:'match',value}]));
    assert.notEqual(projectCall({source:'result.usage',scope:'invocation',fields,scopeConfirmed:true,status:'verified'}).status,'verified');
  }
});

test('visible usage follows the real adapter verdict even for equal totals and interrupted runs',async t=>{
  const root=await fixture(t);
  for(const [name,opts,expected] of [
    ['normal',{},'verified'],['offset',{totals:counters(6,3)},'mismatch'],
    ['reverse',{calls:'AB',replies:'BA'},'verified'],['duplicate',{calls:'AB',replies:'AA'},'incomparable'],
    ['unknown',{calls:'A',replies:'B'},'incomparable'],['pending',{calls:'AB',replies:'A'},'incomparable'],
    ['sub',{sub:true},'incomparable'],['mixed',{change:true},'incomparable'],
    ['interrupted',{stop:true},'unknown'],
  ]){
    const {dir,summary}=usageFixture(root,name,opts);
    const {events}=await viewerState({runs:[dir]});
    const v=selectedUsage(events);
    assert.equal(v.status,expected,name);
    assert.equal(v.call.total,opts.stop?null:14,name);
    assert.equal(v.session.total,opts.stop||opts.change?null:14,name);
    if(!opts.stop)assert.equal(v.status,summary.invocationUsage.status,name);
    assert.doesNotMatch(JSON.stringify(safeReplay(events,'Recorded')),/invocationUsage|"turn"|"call"|supplement|3585/);
  }
});

test('a later run invalidates the call and a rewind removes the final observation',async t=>{
  const root=await fixture(t);
  const a=usageFixture(root,'earlier'),b=usageFixture(root,'later',{offset:100,totals:counters(6,3)});
  const {events}=await viewerState({runs:[a.dir,b.dir]});
  const i=events.findLastIndex(e=>e.data.call);
  assert.ok(i>0);
  for(const end of [i,i+1,i,i+1]){
    const v=selectedUsage(events.slice(0,end));
    assert.equal(v.status,end===i?'provisional':'mismatch');
    assert.equal(v.call.total,end===i?null:14);assert.equal(v.prior,end===i);
  }
  assert.equal(selectedUsage([...events,events[i]]).call.total,14);
  const second=usageFixture(root,'separate',{agentId:'two',offset:200});
  assert.equal(reduceEvents((await viewerState({runs:[a.dir,second.dir]})).events).length,2);
  const foreign=usageFixture(root,'other',{sessionId:'different',offset:300});
  assert.equal(reduceEvents((await viewerState({runs:[a.dir,foreign.dir]})).events).length,2);
});

test('unbound timestamps and identifiers never supply a certified call',async t=>{
  const root=await fixture(t);
  for(const [name,mutate] of [
    ['invalid time',e=>{e.at='bad'}],['wrong invocation',e=>{e.invocationId='other'}],
    ['wrong agent',e=>{e.agentId='other'}],['bad status',e=>{e.data.invocationUsage.status='mismatch'}],
  ]){
    const {events,summary}=usageFixture(root,name);
    summary.invocationUsage=structuredClone(summary.invocationUsage);mutate(events.find(e=>e.status==='final'));
    const dir=runFixture(root,name,{events,summary});
    assert.equal(selectedUsage(bridgeRun(dir,0).events).call.total,null,name);
  }
});

test('a later run without start metadata cannot inherit a completed call',async t=>{
  const root=await fixture(t);
  const a=usageFixture(root,'first');
  const later=runFixture(root,'next',{events:[],summary:{
    agentId:'one',sessionId:'local',invocationId:'next',ok:false,
    endedAt:new Date(1700000010000).toISOString(),
  }});
  const visible=bridgeRuns([a.dir,later]).events;
  const view=selectedUsage(visible);
  assert.equal(view.call.total,null);
  assert.equal(view.session.total,null);
  assert.equal(view.status,'unknown');
});

test('a mismatching field cannot be certified by a contradictory top-level label',()=>{
  const fields=Object.fromEntries(Object.entries(counters()).map(([k,value])=>[k,{value,status:'match'}]));
  fields.inputTokens.status='mismatch';
  fields.cacheReadInputTokens.status='mismatch';
  const check=projectCall({source:'result.usage',scope:'invocation',status:'verified',scopeConfirmed:true,fields});
  assert.equal(check.status,'mismatch');
  assert.equal(tokenRow(check.values).total,14);
});


test('complete call values survive an incomplete comparison and never borrow a missing field',async t=>{
  const root=await fixture(t);
  const {events,summary}=usageFixture(root,'partial');
  const final=events.find(e=>e.status==='final');
  for(const record of [summary.invocationUsage,final.data.invocationUsage]){
    record.status='partial';
    record.fields.outputTokens.status='unknown';
  }
  const view=selectedUsage(bridgeRun(runFixture(root,'partial',{events,summary}),0).events);
  assert.equal(view.status,'partial');
  assert.equal(view.call.total,14);
  delete final.data.invocationUsage.fields.cacheCreationInputTokens.value;
  delete summary.invocationUsage.fields.cacheCreationInputTokens.value;
  const missing=selectedUsage(bridgeRun(runFixture(root,'partial',{events,summary}),0).events);
  assert.equal(missing.call.total,null);
  assert.equal(missing.session.total,14);
});


test('a replay label cannot certify counters, even with copied local evidence',async t=>{
  const root=await fixture(t);
  const local=bridgeRun(usageFixture(root,'local').dir,0).events;
  assert.equal(selectedUsage(local).status,'verified');
  for(const input of [100,6,7]){
    const events=structuredClone(local);
    const i=events.findIndex(e=>e.data.call);
    events[i].data.call.values.inputTokens=input;
    const at=end=>usageView(reduceEvents(events.slice(0,end))[0],{imported:true});
    const v=at(events.length);
    assert.deepEqual([v.status,v.call.total,v.session.total],['incomparable',input+7,14]);
    assert.equal(usageLabels(v).note,'');
    assert.equal(at(i).call.total,null);
    assert.deepEqual(at(events.length),v);
    assert.doesNotMatch(JSON.stringify(safeReplay(events,'Recorded')),/comparison|supplement|"call"/);
  }
});

test('visible local counters require one matching scope and a direct baseline',async t=>{
  const root=await fixture(t);
  const first=bridgeRun(usageFixture(root,'start').dir,0).events;
  const last=first.find(e=>e.data.call);
  const values=last.data.call.values;
  values.inputTokens=6;
  values.cacheReadInputTokens=3;
  assert.equal(selectedUsage(first).status,'mismatch');
  values.outputTokens=null;
  assert.equal(selectedUsage(first).status,'mismatch');
  Object.assign(values,counters());
  assert.equal(selectedUsage([...first,{...last,eventId:'duplicate-final'}]).status,'incomparable');
  const next=structuredClone(first);
  for(const e of next){
    e.at=new Date(Date.parse(e.at)+1000).toISOString();
    e.eventId+='-next';
    e.data.turn='turn-2';
  }
  const end=next.find(e=>e.data.call);
  end.comparison='delta';
  end.delta=counters();
  end.data.usage=counters(14,4,2,8);
  const current=()=>selectedUsage([...first,...next]);
  assert.deepEqual([current().status,current().call.total,current().session.total],['verified',14,28]);
  assert.equal(selectedUsage(next).status,'incomparable');
  delete end.comparison;
  assert.equal(current().status,'incomparable');
  end.comparison='delta';
  const foreign=first.map(e=>({...e,agentId:'foreign'}));
  assert.equal(selectedUsage([...next,...foreign]).status,'incomparable');
  Object.assign(end.data.call.values,counters(6,3));
  assert.equal(current().status,'mismatch');
  end.data.usage.inputTokens=5;
  assert.equal(current().status,'incomparable');
});

test('saved scope labels and repeated terminal records cannot attest continuity',async t=>{
  const root=await fixture(t);
  const a=usageFixture(root,'base');
  const b=usageFixture(root,'resume',{offset:100,totals:counters(14,4,2,8)});
  const terminal=b.events.find(e=>e.status==='final');
  terminal.data.resumed=true;
  terminal.data.delta={models:{[served]:counters()}};
  for(const record of [terminal.data.invocationUsage,b.summary.invocationUsage]){
    Object.assign(record,{comparison:'delta',scopeConfirmed:true,status:'verified',reason:null});
    for(const field of Object.values(record.fields)) field.status='match';
  }
  const state=async()=>{
    runFixture(root,'resume',b);
    return selectedUsage((await viewerState({runs:[a.dir,b.dir]})).events);
  };
  const view=await state();
  assert.deepEqual([view.status,view.call.total,view.session.total],['incomparable',14,28]);
  assert.equal(bridgeRun(b.dir,1).usage.invocationUsage.scopeConfirmed,false);
  terminal.data.delta.models[served].inputTokens=8;
  assert.equal((await state()).status,'incomparable');
  terminal.data.delta.models[served].inputTokens=7;
  b.events.push(structuredClone(terminal));
  assert.notEqual((await state()).status,'verified');
});

test('only an uncontradicted initial scope can certify the saved call', async t => {
  const root = await fixture(t);
  const delta = { counterKind:'delta-this-invocation', models:{[served]:counters()} };
  for (const [name, signal] of Object.entries({
    clean: {}, normal: {resumed:false, includesPriorTurns:false, delta:null, deltaScope:null, cumulative:true},
    prior: {includesPriorTurns:true}, absent: {includesPriorTurns:true}, resumed: {resumed:true},
    kind: {counterKind:'authoritative-total-with-delta'}, delta: {delta}, scope: {deltaScope:'this-invocation'},
    multiple: {includesPriorTurns:true,delta}, bad: {delta:false}, empty: {delta:{}},
    invalid: {includesPriorTurns:'false'}, badKind: {counterKind:0}, badScope: {deltaScope:0},
    profile: {}, unbound: {}, summary: {}, repeat: {}, conflict: {}, savedOnly: {}, orphan: {}, failedSummary: {}, missingSummary: {},
    noCheck: {}, negative: {}, confirmed: {}, eventDelta: {}, summaryDelta: {}, priorMismatch: {includesPriorTurns:true},
  })) {
    const {events,summary}=usageFixture(root,name,name==='priorMismatch'?{totals:counters(6,3)}:{});
    const last=events.find(e=>e.status==='final');
    summary.invocationUsage=structuredClone(last.data.invocationUsage);
    Object.assign(last.data,signal);
    if(name==='absent') delete last.data.resumed;
    if(name==='summary') summary.resumedFrom=summary.sessionId;
    if(name==='eventDelta') last.data.invocationUsage.comparison='delta';
    if(name==='summaryDelta') summary.invocationUsage.comparison='delta';
    if(name==='repeat'||name==='conflict') events.push({...structuredClone(last),
      data:{...last.data,...(name==='conflict'?{includesPriorTurns:true}:{})}});
    if(['savedOnly','orphan','failedSummary'].includes(name)) events.splice(events.indexOf(last),1);
    if(name==='orphan') delete summary.invocationId;
    if(name==='failedSummary') summary.ok=false;
    if(name==='noCheck') delete summary.invocationUsage;
    if(name==='confirmed') summary.invocationUsage.scopeConfirmed=false;
    if(name==='negative') Object.assign(summary.invocationUsage,{scopeConfirmed:false,reason:'prior_scope',status:'incomparable'});
    const run={identity:{agentId:summary.agentId},startedAt:events[0].at};
    if(name!=='unbound') run.invocationId=name;
    if(name==='profile'||name==='unbound') run.resume=summary.sessionId;
    const dir=runFixture(root,name,{events,summary:name==='missingSummary'?null:summary,run});
    if(name==='missingSummary') fs.rmSync(path.join(dir,'summary.json'),{force:true});
    const expected=['clean','normal','savedOnly','noCheck','unbound','missingSummary'].includes(name)?'verified':'incomparable';
    let annotation;
    const result=bridgeRun(dir,0,{annotate:({check})=>{annotation=check;}});
    const state=await viewerState({runs:[dir]});
    const view=selectedUsage(state.events);
    assert.deepEqual([view.status,view.call.total,view.session.total],[expected,14,14],name);
    assert.equal(result.usage.invocationUsage.status,expected,name);
    assert.equal(annotation.status,expected,name);
    assert.equal(annotation.scopeConfirmed,expected==='verified',name);
    if(name==='negative') assert.equal(annotation.reason,'prior_scope');
    const i=state.events.findIndex(e=>e.data.call);
    assert.ok(i>0);
    assert.equal(selectedUsage(state.events.slice(0,i)).call.total,null,name);
    assert.equal(state.events[i].comparison,expected==='verified'?'initial':undefined,name);
    assert.equal(result.usage.delta!==null,['delta','multiple'].includes(name),name);
  }
});

test('a saved verified label cannot fill a missing counter in the local summary', async t => {
  const root = await fixture(t);
  for (const [name, status, call, session] of [
    ['call', 'unknown', null, 14], ['session', 'incomparable', 14, null],
  ]) {
    const {events, summary} = usageFixture(root, name);
    const last = events.find(e => e.status === 'final');
    if (name === 'call') {
      delete last.data.invocationUsage.fields.cacheCreationInputTokens.value;
      delete summary.invocationUsage.fields.cacheCreationInputTokens.value;
    } else {
      delete last.usage[served].cacheCreationInputTokens;
      delete summary.modelUsage[served].cacheCreationInputTokens;
    }
    const result = bridgeRun(runFixture(root, name, {events, summary}), 0);
    const view = selectedUsage(result.events);
    assert.deepEqual([view.status, view.call.total, view.session.total], [status, call, session]);
    assert.equal(result.usage.invocationUsage.status, status);
  }
});

test('a saved terminal conflict cannot certify even the first visible usage frame', async t => {
  const root = await fixture(t);
  for (const kind of ['failed', 'cancelled', 'other-model', 'absent']) {
    const {events, summary} = usageFixture(root, kind);
    const last = events.find(e => e.status === 'final');
    const at = new Date(Date.parse(last.at) + 10).toISOString();
    const raw = events.filter(e => e.type !== 'agent.returned' && (kind !== 'absent' || e.type !== 'model.observed'));
    if (kind !== 'absent') raw.push({
      ...last, at, eventId: 'late', type: kind === 'other-model' ? 'model.observed' : 'agent.' + kind,
      observedModel: 'other', data: {},
    });
    const run = {invocationId:kind, identity:{agentId:summary.agentId}, startedAt:raw[0].at};
    const dir = runFixture(root, kind, {events:raw, run});
    fs.rmSync(path.join(dir, 'summary.json'), {force:true});
    const result = bridgeRun(dir, 0);
    const state = await viewerState({runs:[dir]});
    const i = state.events.findIndex(e => e.data.call);
    assert.ok(i > 0);
    for (const prefix of [state.events.slice(0, i+1), state.events]) {
      const view = selectedUsage(prefix);
      assert.deepEqual([view.status, view.call.total, view.session.total], ['incomparable',14,14], kind);
    }
    assert.equal(result.usage.invocationUsage.scopeConfirmed, false);
  }
});

test('saved model evidence follows the timestamped, bound turn, not input order', async t => {
  const root = await fixture(t);
  for (const kind of ['missing', 'early', 'synthetic', 'reordered', 'unidentified', 'invalid-time']) {
    const {events, summary} = usageFixture(root, kind);
    const model = events.find(e => e.type === 'model.observed');
    const start = events.find(e => e.type === 'agent.started');
    const last = events.find(e => e.status === 'final');
    const raw = [start, model, last];
    if (kind === 'missing' || kind === 'synthetic') raw.shift();
    if (kind === 'missing') delete summary.startedAt;
    if (kind === 'synthetic') summary.startedAt = start.at;
    if (kind === 'early' || kind === 'synthetic') model.at = new Date(Date.parse(start.at)-1).toISOString();
    if (kind === 'invalid-time') model.at = 'invalid';
    if (kind === 'reordered') {
      model.at = last.at;
      assert.ok(Date.parse(model.at) > Date.parse(start.at));
      raw.splice(0, 2, model, start);
    }
    if (kind === 'unidentified') {
      raw.pop();
      for (const event of raw) delete event.invocationId;
    }
    const dir = runFixture(root, kind, {events:raw, summary});
    const expected = kind === 'reordered' ? 'verified' : 'incomparable';
    const result = bridgeRun(dir, 0);
    const view = selectedUsage((await viewerState({runs:[dir]})).events);
    assert.equal(result.usage.invocationUsage.status, expected, kind);
    assert.deepEqual([view.status, view.call.total, view.session.total], [expected,14,14], kind);
  }
});
