import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempDisposableSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { planService } from '../atlas/chatgpt-plan.mjs';
import { registered } from '../atlas/atlas.mjs';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'sample' };
const json = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function fixture(t) {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'atlas-plan-'));
  const dir = temp.path;
  const opts = { sub: 'synthetic', client: 'oaiapp_fixture', scope: 'resource.invoke chatgpt.tokens.use.direct', expires: 3600,
    event: { type: 'response.completed', response: { status: 'completed', output: [{ type: 'message', role: 'assistant',
      status: 'completed', content: [{ type: 'output_text', text: 'Sikeres próba' }] }] } }, claims: {}, calls: [], revoke: true };
  const transport = async (url, init) => {
    const endpoint = new URL(url).pathname.split('/').pop();
    opts.calls.push(endpoint);
    assert.equal(init.redirect, 'error');
    if (endpoint === 'token') {
      const field = name => init.body.get(name);
      assert.equal(field('client_id'), opts.client);
      if (field('grant_type') === 'authorization_code') {
        assert.equal(createHash('sha256').update(field('code_verifier')).digest('base64url'), opts.params.get('code_challenge'));
        assert.equal(field('redirect_uri'), opts.params.get('redirect_uri'));
      } else assert.equal(field('refresh_token'), 'test-refresh');
      const claims = { sub: opts.sub, iss: 'https://auth.openai.com', aud: opts.client, nonce: opts.params.get('nonce'),
        exp: Math.floor(Date.now() / 1000) + 3600, ...opts.claims };
      const data = json({ alg: 'RS256', kid: 'sample' }) + '.' + json(claims);
      return Response.json({ id_token: data + '.' + (opts.bad ? 'invalid' : sign('sha256', Buffer.from(data), privateKey).toString('base64url')),
        scope: opts.scope, expires_in: opts.expires, access_token: 'test-access', refresh_token: 'test-refresh', token_type: 'Bearer' });
    }
    if (endpoint === 'jwks.json') return Response.json({ keys: [jwk] });
    if (endpoint === 'revoke') return new Response('', { status: opts.revoke ? 200 : 503 });
    assert.equal(init.headers.Authorization, 'Bearer test-access');
    if (endpoint === opts.failAt) return Response.json({ error: { code: opts.code } }, { status: opts.http });
    if (endpoint === 'models') return Response.json({ models: [{ slug: 'fixture', visibility: 'list' }, { slug: 'hidden' }] });
    assert.equal(url, 'https://api.openai.com/v1/responses');
    const body = JSON.parse(init.body);
    assert.equal(body.stream, true); assert.equal(body.store, false);
    opts.input = body.input;
    if (!opts.history) assert.deepEqual(body.input, [{ role: 'user', content: 'hello' }]);
    if (opts.stream) return opts.stream(init.signal);
    if (opts.prefix !== undefined) return new Response(opts.prefix + 'data: ' + JSON.stringify(opts.event) + '\n\n');
    const raw = Buffer.from('data: ' + JSON.stringify(opts.event) + '\r\n\r\n');
    return new Response(new ReadableStream({ start(c) { for (const byte of raw) c.enqueue(Uint8Array.of(byte)); c.close(); } }));
  };
  let service = planService({ dir, transport });
  t.after(() => { service.close(); temp.remove(); });
  const begin = async (account = 0) => {
    const params = opts.params = new URL((await service.login({ account })).url).searchParams;
    assert.equal(params.get('client_id'), account ? opts.client : 'dynamic_agent_client');
    assert.equal(params.get('agent_name_hint'), account ? null : 'ATLAS');
    return (custom = {}) => fetch(params.get('redirect_uri') + '?' + new URLSearchParams({
      state: params.get('state'), code: 'fake', client_id: opts.client, ...custom }));
  };
  const send = more => service.send({ session: service.status().session, model: 'fixture', draft: 'hello', chat: '', revision: 0, confirm: true, ...more });
  return { get service() { return service; }, restart() { service.close(); service = planService({ dir, transport }); }, begin, opts, send, dir };
}

test('loopback state, PKCE, account binding, credentials in memory only, logout and return', async t => {
  const { service, begin, opts, send, dir } = fixture(t);
  const callback = await begin();
  assert.equal((await callback({ state: 'wrong' })).status, 400);
  assert.deepEqual(opts.calls, []);
  assert.equal((await callback()).status, 200);
  const status = service.status(), host = opts.params.get('ext_agent_host_id');
  assert.equal(status.models.length, 1);
  assert.doesNotMatch(JSON.stringify(status), /test-access|test-refresh|oaiapp_/);
  assert.doesNotMatch(readFileSync(join(dir,'registrations.sqlite')).toString(), /test-access|test-refresh|synthetic/);
  await assert.rejects(send({ confirm: false }));
  await assert.rejects(send({ model: 'hidden' }));
  const first = send();
  await assert.rejects(send(), /busy/);
  assert.equal((await first).answer, 'Sikeres próba');
  await service.logout(status);
  assert.equal(opts.calls.at(-1), 'revoke');
  assert.equal((await (await begin(1))({ client_id: 'changed' })).status, 400);
  opts.sub = 'another';
  assert.equal((await (await begin(1))()).status, 400);
  opts.sub = 'synthetic';
  assert.equal((await (await begin(1))()).status, 200);
  assert.equal(opts.params.get('ext_agent_host_id'), host);
  await assert.rejects(send({ session: status.session }));
  assert.equal(opts.calls.filter(x => x === 'responses').length, 1);
});

for (const [name, change] of Object.entries({ signature: { bad: true }, expired: { claims: { exp: 1 } },
  nonce: { claims: { nonce: 'wrong' } }, issuer: { claims: { iss: 'other' } }, audience: { claims: { aud: 'other' } },
  permission: { scope: 'openid email' } })) {
  test('no inference after bad ' + name, async t => {
    const { service, begin, send, opts } = fixture(t);
    Object.assign(opts, change);
    assert.equal((await (await begin())()).status, 400);
    assert.equal(service.status().session, undefined);
    await assert.rejects(send());
    assert.ok(!opts.calls.includes('models') && !opts.calls.includes('responses'));
  });
}
test('consent denied, no token request', async t => {
  const { begin, opts, service } = fixture(t);
  await (await begin())({ error: 'access_denied' });
  assert.equal(service.status().error, 'denied'); assert.deepEqual(opts.calls, []);
});
test('refresh, SSE quota failure and partial response never retry', async t => {
  const { begin, opts, send } = fixture(t);
  opts.expires = 20;
  await (await begin())();
  opts.expires = 3600;
  opts.event = { type: 'response.failed', response: { error: { code: 'subscription_sharing_usage_limit_exceeded' } } };
  await assert.rejects(send(), /limit/);
  assert.equal(opts.calls.filter(x => x === 'token').length, 2);
  assert.equal(opts.calls.filter(x => x === 'responses').length, 1);
  opts.event = { type: 'response.output_text.delta', delta: 'partial' };
  await assert.rejects(send(), /interrupted/);
  assert.equal(opts.calls.filter(x => x === 'responses').length, 2);
});
test('only authenticated ATLAS client can start sign-in, API key route unavailable', async t => {
  const { service, opts } = fixture(t);
  const app = await registered(join(opts.dir ?? tmpdir(), 'atlas-absent-' + crypto.randomUUID()), { plan: service });
  t.after(() => app.close());
  const headers = { origin: app.origin, 'content-type': 'application/json' };
  const post = (path, body = {}) => fetch(app.origin + '/api/' + path, { method: 'POST', headers, body: JSON.stringify(body) });
  assert.ok(!(await post('chatgpt/login', { account: 0 })).ok);
  for (const op of ['read','list','remove','summarize','stop']) assert.ok(!(await post('chatgpt/' + op)).ok);
  headers.authorization = 'Bearer ' + app.token;
  assert.equal((await post('openai/send')).status, 405);
  assert.equal((await post('chatgpt/send', { key: 'other' })).status, 400);
  assert.equal((await post('chatgpt/list', { owner: 'other' })).status, 400);
  assert.equal((await post('chatgpt/send', { pairs: [] })).status, 400);
  assert.equal((await post('chatgpt/login', { account: 0 })).status, 200);
  assert.equal((await post('chatgpt/logout')).status, 200);
  assert.equal(service.status().pending, false);
  assert.deepEqual(opts.calls, []);
});

test('restart, account isolation, stale writes and deletion of one chat', async t => {
  const f = fixture(t);
  f.opts.history = true;
  const history = (op, args = {}) => f.service.history(op, { session: f.service.status().session, ...args });
  await (await f.begin())();
  const old = f.service.status().session;
  const a = await f.send({ draft: 'Kezdés 🎯' }), b = await f.send({ draft: 'Másik szál' });
  assert.equal(f.opts.input.length, 1);
  assert.deepEqual(history('list').items.map(x => x.chat), [b.chat, a.chat]);
  f.restart();
  assert.throws(() => history('list', { session: old }), /invalid/);
  await (await f.begin(1))();
  assert.throws(() => history('list', { session: old }), /invalid/);
  assert.equal(history('read', a).pairs[0].question, 'Kezdés 🎯');
  const next = await f.send({ ...a, draft: 'Folytatás' });
  assert.deepEqual(f.opts.input.map(m => m.content), ['Kezdés 🎯', 'Sikeres próba', 'Folytatás']);
  const calls = f.opts.calls.length;
  await assert.rejects(f.send(a), /stale_chat/);
  assert.throws(() => history('remove', { ...a, confirm: true }), /stale_chat/);
  assert.throws(() => history('remove', next), /invalid/);
  assert.equal(f.opts.calls.length, calls);
  await f.service.logout(f.service.status());
  f.opts.client = 'fixture2'; f.opts.sub = 'second';
  await (await f.begin())();
  assert.equal(history('list').items.length, 0);
  assert.throws(() => history('read', next), /stale_chat/);
  await assert.rejects(f.send(next), /stale_chat/);
  assert.throws(() => history('remove', { ...next, confirm: true }), /stale_chat/);
  await f.service.logout(f.service.status());
  f.opts.client = 'oaiapp_fixture'; f.opts.sub = 'synthetic';
  await (await f.begin(1))();
  assert.ok(history('remove', { ...next, confirm: true }).removed);
  f.restart();
  await (await f.begin(1))();
  assert.deepEqual(history('list').items.map(x => x.chat), [b.chat]);
  assert.throws(() => history('read', next), /stale_chat/);
  assert.doesNotMatch(readFileSync(join(f.dir,'history.sqlite')).toString(), /test-access|test-refresh|oaiapp_|synthetic/);
});

test('legacy client keeps six exchanges in context and incomplete replies never persist', async t => {
  const { begin, send, service, opts } = fixture(t);
  opts.history = true;
  await (await begin())();
  const session = service.status().session;
  let thread = {};
  for (let n = 1; n <= 14; n++) thread = await send({ ...thread, draft: String(n) });
  assert.deepEqual(opts.input.filter(m => m.role === 'user').map(m => m.content), ['8','9','10','11','12','13','14']);
  opts.event = { type: 'response.output_text.delta', delta: 'partial' };
  await assert.rejects(send(thread), /interrupted/);
  const recent = service.history('read', { session, ...thread });
  assert.equal(recent.revision, thread.revision);
  assert.equal(recent.pairs.length, 12);
  assert.equal(recent.pairs.at(-1).question, '14');
  const previous = service.history('read', { session, ...thread, before: recent.before });
  assert.equal(previous.before, 0);
  assert.deepEqual(previous.pairs.map(p => p.question), ['1','2']);
});

test('bounded list and Unicode records, deletion during inference cannot restore the chat', async t => {
  const { localHistory } = await import('../atlas/chatgpt-history.mjs');
  const { begin, send, service, opts, dir } = fixture(t);
  await (await begin())();
  const owner = createHash('sha256').update(opts.client + '\0' + opts.sub).digest('base64url');
  const db = localHistory(join(dir, 'history.sqlite'));
  try {
    const full = '字'.repeat(8000);
    const first = db.append(owner, '', 0, full, full);
    assert.equal(db.read(owner,first).pairs[0].answer, full);
    assert.throws(() => db.append(owner, '', 0, full + 'x', full), /invalid/);
    for (let i=0; i<40; i++) db.append(owner, '', 0, 'test', 'answer');
    const page = db.list(owner, {});
    assert.equal(page.items.length, 40);
    assert.equal(db.list(owner, { before:page.before }).items[0].chat, first.chat);
    const chat = await send();
    opts.history = true;
    const pending = send(chat);
    db.remove(owner, { ...chat, confirm:true });
    assert.deepEqual(await pending, { unsaved:true, answer:'Sikeres próba' });
    assert.throws(() => service.history('read', { ...chat, session:service.status().session }), /stale_chat/);
  } finally { db.close(); }
});

// No live provider. Inspect every input before a simulated successful or interrupted reply.
async function prepared(t, count) {
  const f = fixture(t);
  await (await f.begin())();
  f.opts.history = true;
  let thread = {};
  for (let i=1; i<=count; i++) thread = await f.send({ ...thread, draft: 'q' + i });
  const session = () => f.service.status().session;
  const settings = { recent: 6, cadence: 4, version: '' };
  return {
    f, settings, thread,
    request: (overrides = {}) => f.service.summarize({ model: 'fixture', chat: thread.chat, revision: thread.revision,
      session: session(), settings, confirm: true, confirmSummary: true, ...overrides }),
    state: () => f.service.history('read', { ...thread, session: session() }),
    count: () => f.opts.calls.filter(c => c === 'responses').length,
    answer: value => { f.opts.event.response.output[0].content[0].text = value; }
  };
}

test('rolling context requires separate consent, binds the cutoff and survives restart', async t => {
  const { f, thread, settings, count, request, state, answer } = await prepared(t, 7);
  await assert.rejects(request({ confirmSummary: false }), /invalid/);
  await assert.rejects(request({ confirm: false }), /invalid/);
  await assert.rejects(request({ settings: { ...settings, recent: 7 } }), /invalid/);
  await assert.rejects(request({ settings: { ...settings, summary: 'injected' } }), /invalid/);
  await assert.rejects(f.send({ ...thread, settings }), /summary_required/);
  assert.equal(count(), 7);
  answer('summary-one');
  const first = await request();
  assert.equal(first.covered, 1);
  assert.equal(f.opts.input.length, 1);
  assert.match(f.opts.input[0].content, /"q1"/);
  assert.doesNotMatch(f.opts.input[0].content, /"q2"/);
  await assert.rejects(request(), /stale_chat/);
  assert.equal(count(), 8);
  f.restart();
  await (await f.begin(1))();
  assert.deepEqual(state().memory, first);
  settings.version = first.version;
  answer('regular');
  for (let i=8; i<=11; i++) {
    Object.assign(thread, await f.send({ ...thread, settings, draft: 'q'+i }));
    assert.equal(f.opts.input[0].role, 'assistant');
    assert.match(f.opts.input[0].content, /summary-one/);
    assert.deepEqual(f.opts.input.filter(p => p.role==='user').map(p => p.content),
      Array.from({length:i-1}, (_,k) => 'q'+(k+2)));
  }
  answer('summary-two');
  const second = await request();
  assert.equal(second.covered, 5);
  assert.match(f.opts.input[0].content, /summary-one/);
  assert.deepEqual(JSON.parse(f.opts.input[0].content.split('\n').at(-1)).exchanges.map(p=>p.question), ['q2','q3','q4','q5']);
  assert.equal(state().pairs.length,11);
  assert.equal(count(),13);
});

test('failure leaves the earlier summary and original chat intact, no implicit retry or draft submission', async t => {
  const { f, thread, request, state, settings, count } = await prepared(t, 14);
  const old = await request();
  settings.version = old.version; settings.cadence = 1;
  f.opts.event = { type: 'response.incomplete' };
  await assert.rejects(request(), /interrupted/);
  assert.deepEqual(state().memory,old);
  assert.equal(state().revision,thread.revision);
  assert.equal(count(),16);
  await f.service.logout(f.service.status());
  f.opts.client = 'fixture-other'; f.opts.sub = 'other';
  await (await f.begin())();
  await assert.rejects(request(), /stale_chat/);
  assert.equal(count(),16);
});

test('rebuild after widening uses originals without overlap, disable excludes the cached summary', async t => {
  const { f, thread, request, state, settings, count, answer } = await prepared(t, 15);
  settings.recent = 2; settings.cadence = 1;
  answer('old-cache');
  for (const n of [6,12,13]) {
    const next = await request();
    assert.equal(next.covered,n);
    settings.version = next.version;
  }
  settings.recent = 12;
  answer('new-cache');
  const rebuilt = await request();
  assert.equal(rebuilt.covered, 3);
  assert.doesNotMatch(f.opts.input[0].content, /old-cache/);
  settings.version = rebuilt.version;
  answer('reply');
  Object.assign(thread,await f.send({ ...thread, settings }));
  assert.match(f.opts.input[0].content,/new-cache/);
  assert.equal(f.opts.input[1].content,'q4');
  assert.equal(f.opts.input.length,26);
  settings.cadence = 0;
  settings.recent = 4;
  Object.assign(thread,await f.send({ ...thread, settings }));
  assert.equal(f.opts.input.length,9);
  assert.doesNotMatch(JSON.stringify(f.opts.input),/new-cache/);
  assert.equal(state().memory.cadence,0);
  assert.equal(state().memory.recent,4);
  assert.equal(count(),21);
});

test('deleting during summary generation cannot restore the chat or save a detached summary', async t => {
  const { f, thread, request, state } = await prepared(t, 8);
  const { localHistory } = await import('../atlas/chatgpt-history.mjs');
  const db = localHistory(join(f.dir,'history.sqlite'));
  const owner = createHash('sha256').update(f.opts.client+'\0'+f.opts.sub).digest('base64url');
  try {
    const pending = request();
    db.remove(owner, { ...thread, confirm: true });
    await assert.rejects(pending,/interrupted/);
    assert.throws(state,/stale_chat/);
    assert.equal(db.list(owner,{}).items.length,0);
  } finally { db.close(); }
});

test('summary planning always keeps the latest exchanges with no gaps or duplicate coverage', async () => {
  const { contextPlan, recentOptions, cadenceOptions } = await import('../atlas/allapot.mjs');
  for (const recent of recentOptions) for (const cadence of cadenceOptions) {
    for(let total=0;total<=100;total++) for(let covered=0;covered<=total;covered++){
      const p = contextPlan({ total,covered,recent,cadence });
      assert.equal(p.full + p.omitted + p.from + p.batch, total);
      if (p.batch) {
        const after = contextPlan({ total, covered:p.from+p.batch, recent,cadence });
        assert.equal(!!after.batch, !!p.remaining);
        assert.ok(p.batch <= 6);
      } else {
        assert.ok(p.full >= Math.min(recent,total) && p.full <= recent + Math.max(0,cadence-1));
      }
    }
  }
});

test('Long completed answers survive reopening, replay and summaries, including over 1 MiB of small frames', async t => {
  const f = fixture(t);
  const {opts} = f;
  await (await f.begin())();
  opts.history = true;
  opts.prefix = '';
  let last;
  for (const n of [8000,8001,30000,7000]) {
    const answer = 'ő'.repeat(n);
    if (n === 7000) {
      opts.prefix = ('data: ' + JSON.stringify({type:'response.output_text.delta',delta:'ő',padding:'x'.repeat(160)}) + '\r\n\r\n').repeat(7000);
      assert.ok(Buffer.byteLength(opts.prefix) > 2 ** 20);
    }
    opts.event.response.output[0].content[0].text = answer;
    const result = await f.send(last);
    assert.equal(result.answer.length, n);
    assert.equal(result.unsaved, undefined);
    if (last) assert.equal(opts.input.at(-2).content, last.answer);
    last = result;
  }
  f.restart();
  await (await f.begin(1))();
  const session = f.service.status().session;
  const read = () => f.service.history('read', { ...last, session });
  assert.deepEqual(read().pairs.map(p => p.answer.length), [8000,8001,30000,7000]);
  opts.prefix = '';
  opts.event.response.output[0].content[0].text = 'summary';
  await f.service.summarize({ ...last, session, model:'fixture', settings:{recent:2,cadence:1,version:''},
    confirm:true, confirmSummary:true });
  assert.ok(opts.input[0].content.includes('ő'.repeat(8001)));
  opts.prefix = 'data: ' + 'x'.repeat(2 ** 20);
  await assert.rejects(f.send(last), /interrupted/);
  assert.equal(read().pairs.length, 4);
});

test('Original SQLite table migrates in place, keeping prior chats, revision ordering and byte limits', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const { localHistory } = await import('../atlas/chatgpt-history.mjs');
  const { answerBytes } = await import('../atlas/allapot.mjs');
  const {dir} = fixture(t);
  const path = join(dir,'old.sqlite');
  const legacy = new DatabaseSync(path);
  legacy.exec(`CREATE TABLE exchanges(
    seq INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, chat TEXT NOT NULL,
    question TEXT NOT NULL, answer TEXT NOT NULL CHECK(length(CAST(answer AS BLOB)) BETWEEN 1 AND 24000)
  ) STRICT;`);
  legacy.close();
  // Seed the legacy schema with an actual linked row before the next open.
  const init = localHistory(path);
  const prev = init.append('user','',0,'old','answer');
  const deleted = init.append('user','',0,'remove','this');
  init.remove('user',{...deleted,confirm:true});
  init.close();
  const old = new DatabaseSync(path);
  old.exec(`ALTER TABLE exchanges RENAME TO temp_old;
    CREATE TABLE exchanges(seq INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, chat TEXT NOT NULL,
      question TEXT NOT NULL, answer TEXT NOT NULL CHECK(length(CAST(answer AS BLOB)) BETWEEN 1 AND 24000)) STRICT;
    INSERT INTO exchanges SELECT seq,owner,chat,question,answer FROM temp_old;
    UPDATE sqlite_sequence SET seq=2 WHERE name='exchanges';
    DROP TABLE temp_old;`);
  old.close();
  const db = localHistory(path);
  try {
    assert.equal(db.read('user',prev).pairs[0].answer,'answer');
    const text='é'.repeat(answerBytes/2);
    const next = db.append('user',prev.chat,prev.revision,'new',text);
    assert.ok(next.revision > deleted.revision);
    assert.equal(db.read('user',next).pairs.at(-1).answer.length,text.length);
    assert.throws(() => db.append('user',prev.chat,next.revision,'new',text+'a'), /invalid/);
    db.remove('user',{...next,confirm:true});
  } finally { db.close(); }
  const check = new DatabaseSync(path);
  try { assert.equal(check.prepare('SELECT count(*) AS n FROM exchanges').get().n, 0); }
  finally { check.close(); }
});

for (const [http, code, reason] of [[403,'subscription_sharing_user_not_eligible','ineligible'],
    [503,'subscription_sharing_usage_unavailable','unavailable'],[503,'other','unavailable']]) {
  test('Account errors at sign-in and sending, no automatic retry: ' + code, async t => {
    const {opts, begin, service, send} = fixture(t);
    Object.assign(opts, { http, code, failAt:'models' });
    assert.equal((await (await begin())()).status,400);
    assert.equal(service.status().error,reason);
    opts.failAt = 'responses';
    assert.equal((await (await begin(1))()).status,200);
    const session = service.status().session;
    await assert.rejects(send(), new RegExp(reason));
    assert.equal(service.status().session,session);
    assert.equal(service.status().error,reason);
    if (reason === 'ineligible') await assert.rejects(send(), /ineligible/);
    assert.equal(opts.calls.filter(x => x === 'responses').length,1);
    assert.equal(opts.calls.filter(x => x === 'token').length,2);
  });
}

// Use the real stream parser and SQLite store with a controllable network clock.
function controlledStream(opts) {
  let stream, signal;
  opts.stream = current => {
    signal = current;
    return new Response(new ReadableStream({ start(c) {
      stream = c;
      current.addEventListener('abort', () => c.error(current.reason), { once: true });
    } }));
  };
  return {
    get signal() { return signal; },
    async part(bytes = Buffer.from('data: {"type":"response.output_text.delta","delta":"a"}\n\n')) {
      stream.enqueue(bytes);
      await new Promise(resolve => setImmediate(resolve));
    },
    finish() { stream.enqueue(Buffer.from('data: ' + JSON.stringify(opts.event) + '\n\n')); stream.close(); }
  };
}

test('stream activity keeps 100s and 130s answers alive and saved, even within a split frame', async t => {
  const {opts, begin, service, send} = fixture(t);
  await (await begin())();
  const stream = controlledStream(opts);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const seconds of [100, 130]) {
    const result = send();
    t.mock.timers.tick(50_000);
    await stream.part(Buffer.from('data: {"type":"response.'));
    t.mock.timers.tick((seconds - 50) * 1000);
    await stream.part(Buffer.from('output_text.delta","delta":"a"}\r\n\r\n'));
    stream.finish();
    const saved = await result;
    assert.equal(saved.answer, 'Sikeres próba');
    assert.equal(service.history('read', {session:service.status().session, ...saved}).pairs[0].answer, saved.answer);
  }
  assert.equal(opts.calls.filter(x=>x==='responses').length,2);
});

test('idle deadline starts before headers, resets on nonempty data only, and never retries', async t => {
  const {opts, begin, service, send} = fixture(t);
  await (await begin())();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  opts.stream = signal => new Promise((_, no) => signal.addEventListener('abort',()=>no(signal.reason),{once:true}));
  const missing = assert.rejects(send(), /idle/);
  t.mock.timers.tick(90_000);
  await missing;
  const stream = controlledStream(opts);
  const silent = assert.rejects(send(), /idle/);
  t.mock.timers.tick(80_000);
  await stream.part();
  t.mock.timers.tick(89_999);
  await stream.part(Buffer.alloc(0));
  assert.equal(stream.signal.aborted,false);
  t.mock.timers.tick(1);
  await silent;
  assert.equal(opts.calls.filter(x=>x==='responses').length,2);
  assert.equal(service.history('list',{session:service.status().session}).items.length,0);
});

test('continuous progress cannot extend the 15 minute deadline for a summary', async t => {
  const {f, request, state, count} = await prepared(t,7);
  const stream = controlledStream(f.opts), before = state();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const result = assert.rejects(request(), /deadline/);
  for (let i=0;i<14;i++) { t.mock.timers.tick(60_000); await stream.part(); }
  t.mock.timers.tick(59_999);
  assert.equal(stream.signal.aborted,false);
  t.mock.timers.tick(1);
  await result;
  assert.deepEqual(state(),before);
  assert.equal(count(),8);
});

test('Stop is scoped to the current session and operation, preserves history and allows later work', async t => {
  const {f, request, state, count} = await prepared(t,7);
  const before = state(), session = f.service.status().session, operation = crypto.randomUUID();
  const stream = controlledStream(f.opts);
  const stopped = assert.rejects(request({operation}), /stopped/);
  await stream.part();
  assert.throws(() => f.service.stop({session:'other',operation}),/invalid/);
  assert.equal(f.service.stop({session,operation:crypto.randomUUID()}).stopped,false);
  assert.equal(stream.signal.aborted,false);
  assert.equal(f.service.stop({session,operation}).stopped,true);
  assert.equal(f.service.stop({session,operation}).stopped,false);
  await stopped;
  assert.deepEqual(state(),before);
  assert.equal(count(),8);
  const next = f.send({operation:crypto.randomUUID()});
  assert.equal(f.service.stop({session,operation}).stopped,false);
  stream.finish();
  assert.ok((await next).chat);
  assert.equal(f.service.status().session,session);
});

test('authenticated HTTP Stop aborts a pending send without adding an exchange', async t => {
  const {service,opts,begin,dir} = fixture(t);
  await (await begin())();
  const app = await registered(join(dir,'empty.json'),{plan:service});
  t.after(()=>app.close());
  const headers = {origin:app.origin,'content-type':'application/json',authorization:'Bearer '+app.token};
  const post = (path,body) => fetch(app.origin+'/api/chatgpt/'+path,{method:'POST',headers,body:JSON.stringify(body)}).then(r=>r.json());
  const session = service.status().session, operation = crypto.randomUUID();
  const stream = controlledStream(opts);
  const {promise,resolve} = Promise.withResolvers();
  const start = opts.stream;
  opts.stream = signal => { resolve(); return start(signal); };
  const sending = post('send',{session,operation,chat:'',revision:0,model:'fixture',draft:'hello',confirm:true});
  await promise;
  assert.deepEqual(await post('stop',{session,operation,unexpected:true}),{error:'invalid'});
  assert.deepEqual(await post('stop',{session,operation}),{stopped:true});
  assert.deepEqual(await sending,{error:'stopped'});
  assert.ok(stream.signal.aborted);
  assert.deepEqual(service.history('list',{session}).items,[]);
  assert.equal(opts.calls.filter(x=>x==='responses').length,1);
});

test('streamed commentary stays private and only the final answer is replayed after restart', async t => {
  const f = fixture(t);
  await (await f.begin())();
  f.opts.history = true;
  const output = f.opts.event.response.output;
  output[0].phase = 'final_answer';
  output.unshift({ ...output[0], phase: 'commentary', content: [{ type: 'output_text', text: 'Not the answer' }] },
    { type: 'reasoning' });
  const first = await f.send();
  assert.equal(first.answer, 'Sikeres próba');
  f.restart();
  await (await f.begin(1))();
  const stored = f.service.history('read', { session: f.service.status().session, ...first });
  assert.equal(stored.pairs[0].phase, 'final_answer');
  assert.doesNotMatch(JSON.stringify(stored), /Not the answer/);
  const second = await f.send(first);
  assert.deepEqual(f.opts.input[1], { role: 'assistant', content: first.answer, phase: 'final_answer' });
  output.splice(1);
  await assert.rejects(f.send(second), /interrupted/);
  assert.equal(f.service.history('read', { session: f.service.status().session, ...second }).pairs.length, 2);
  assert.equal(f.opts.calls.filter(s => s === 'responses').length, 3);
});

test('unphased stream joins messages in order without inventing phase on replay', async t => {
  const f = fixture(t);
  await (await f.begin())();
  f.opts.history = true;
  const output = f.opts.event.response.output;
  output.push({ ...output[0], phase: null, content: [{ type: 'output_text', text: 'második 🎯' }] });
  const first = await f.send();
  assert.equal(first.answer, 'Sikeres próba\nmásodik 🎯');
  await f.send(first);
  assert.deepEqual(f.opts.input[1], { role: 'assistant', content: first.answer });
});

test('RC6 history opens unphased, preserves revisions, and accepts a phased follow-up', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const { localHistory } = await import('../atlas/chatgpt-history.mjs');
  const path = join(fixture(t).dir, 'rc6.sqlite');
  const old = localHistory(path);
  const first = old.append('owner', '', 0, 'old', 'legacy');
  old.close();
  const rc6 = new DatabaseSync(path);
  rc6.exec('ALTER TABLE exchanges DROP COLUMN phase');
  rc6.close();
  const db = localHistory(path);
  try {
    assert.equal(db.read('owner', first).revision, first.revision);
    const second = db.append('owner', first.chat, first.revision, 'new', 'final', undefined, 'final_answer');
    const rows = db.context('owner', second.chat, second.revision).pairs;
    assert.deepEqual(rows.map(p => [p.answer, p.phase]), [['legacy', undefined], ['final', 'final_answer']]);
    assert.throws(() => db.append('owner', first.chat, second.revision, 'bad', 'progress', undefined, 'commentary'), /invalid/);
    assert.equal(db.read('owner', second).pairs.length, 2);
  } finally { db.close(); }
});

test('summarization uses only the completed final text and keeps synthetic context unphased', async t => {
  const { f, thread, settings, request, state } = await prepared(t, 7);
  const output = f.opts.event.response.output;
  output[0].phase = 'final_answer';
  output.unshift({ ...output[0], phase: 'commentary', content: [{ type: 'output_text', text: 'progress' }] });
  const result = await request();
  assert.equal(state().memory.summary, 'Sikeres próba');
  await f.send({ ...thread, settings: { ...settings, version: result.version } });
  assert.match(f.opts.input[0].content, /Sikeres próba/);
  assert.equal(f.opts.input[0].phase, undefined);
  assert.doesNotMatch(JSON.stringify(f.opts.input), /progress/);
});
