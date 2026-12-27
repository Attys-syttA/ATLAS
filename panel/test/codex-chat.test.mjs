import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { connectSession } from '../src/connect.mjs';
import { registered } from '../atlas/atlas.mjs';
import { registeredCodex } from '../atlas/codex-chat.mjs';
import { preview } from '../atlas/bemutato.mjs';
import { workspace } from '../atlas/sajat.mjs';

function fixture(t) {
  const folder = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-registered-')));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const root = path.join(folder, 'work'), file = path.join(folder, 'example.jsonl');
  fs.mkdirSync(root);
  const configPath = path.join(folder, 'config.json'), thread = randomUUID(), turn = randomUUID();
  const add = (data, type = 'event_msg') => fs.appendFileSync(file, JSON.stringify({
    type, timestamp: '2026-01-02T03:04:05Z', payload: { thread_id: thread, turn_id: turn, ...data }
  }) + '\n');
  add({ id: thread, cwd: root, source: 'cli' }, 'session_meta');
  const connect = details => connectSession({ workspace: root, file, configPath, details, label: 'Test' });
  const { sessionId } = connect(true);
  const display = { hiddenSessions: {}, sessionLabels: {} };
  const local = { display: () => display };
  const message = (text, type = 'UserMessage') => add({ type: 'item_completed',
    item: { id: randomUUID(), type, content: [{ type: 'text', text }] } });
  add({ type: 'task_started' });
  add({ cwd: root, approval_policy: 'on-request', sandbox_policy: { type: 'read-only' } }, 'turn_context');
  message('question');
  message('private diagnostic', 'CommandExecution');
  message('answer', 'AgentMessage');
  add({ type: 'task_complete' });
  return { root, file, thread, configPath, local, sessionId, display, add, message, connect };
}

test('live chat requires an exact, visible, opted-in registration and never returns tool output', t => {
  const { configPath, local, thread, file, display, sessionId, connect, message } = fixture(t);
  const codex = registeredCodex(configPath, local);
  const first = codex.live({ thread });
  assert.equal(first.canSend, true);
  assert.deepEqual(first.messages.map(m => m.text), ['question','answer']);
  assert.ok(!JSON.stringify(first).includes(file));
  assert.equal(codex.live({ thread, cursor: first.cursor }).messages, undefined);
  assert.throws(() => codex.live({ thread: randomUUID() }));
  display.hiddenSessions[sessionId] = true;
  assert.throws(() => codex.live({ thread }));
  delete display.hiddenSessions[sessionId];
  connect(false);
  assert.deepEqual(codex.list(), []);
  connect(true);
  for (let i=0; i<61; i++) message('row' + i);
  const tail = codex.live({ thread });
  assert.equal(tail.clipped, true);
  assert.equal(tail.messages.length, 60);
  assert.equal(tail.messages[0].text, 'row1');
  assert.equal(tail.messages.at(-1).text, 'row60');
  fs.appendFileSync(file, '{"type":');
  assert.equal(codex.live({ thread }).canSend, false);
  fs.renameSync(file, file + '.old');
  fs.copyFileSync(file + '.old', file);
  assert.throws(() => codex.live({ thread }));
});

test('a change in billing or revision blocks a send, and a receipt survives reopening', async t => {
  const { configPath, local, thread, add } = fixture(t);
  let deliveries = 0;
  const start = async (target, draft, check) => {
    assert.equal(target.thread, thread);
    assert.equal(draft, 'continue');
    await check();
    deliveries++;
    return { queued: randomUUID() };
  };
  const open = () => registeredCodex(configPath, local, start, async () => 'plan');
  const codex = open();
  const msg = { thread, revision: codex.live({ thread }).cursor, draft: 'continue', billing: 'plan' };
  await assert.rejects(codex.send({ ...msg, billing: 'key' }), /policy/);
  await assert.rejects(codex.send({ ...msg, revision: 'old' }), /stale/);
  assert.equal(deliveries, 0);
  assert.equal((await codex.send(msg)).state, 'queued');
  await assert.rejects(open().send(msg), /stale/);
  assert.equal(deliveries, 1);
  add({ type: 'task_started', turn_id: randomUUID() });
  assert.equal(codex.live({ thread }).canSend, false);
});

test('only registered chat routes behind the loopback gate can handle chat requests', async t => {
  const { configPath, root, thread } = fixture(t);
  const request = (web, route, body, token = web.token) => fetch(web.origin + '/api/' + route, {
    method: body ? 'POST' : 'GET', headers: { Origin: web.origin, Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  for (const app of [await preview(), await workspace(root)]) {
    t.after(app.close);
    for (const route of ['chatgpt/login','chatgpt/send','chatgpt/summarize','openai/send','codex/send','szal/elo']) {
      assert.equal((await request(app,route,{})).ok, false);
    }
  }
  const normal = await registered(configPath);
  t.after(normal.close);
  assert.equal((await request(normal,'codex/threads')).status, 405);
  const app = await registered(configPath, { codexChat: true });
  t.after(app.close);
  assert.equal((await request(app,'szal/elo',{ thread },'invalid')).status, 401);
  assert.equal((await request(app,'szal/elo',{ thread, file:'other' })).ok, false);
  assert.equal((await request(app,'szal/elo',{ thread })).status, 200);
  assert.equal((await request(app,'openai/send',{})).status, 405);
  await assert.rejects(registered(configPath, { plan:{},openai:{} }), /single account/);
});
