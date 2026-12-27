import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { Tail } from '../../plugins/codex-on-crack/skills/crack/viewer/src/tail.mjs';
import { SessionObserver } from '../src/sessions.mjs';
import { inspectSession } from '../src/session-source.mjs';
import { historyCache } from '../src/history-cache.mjs';

const row = (type, payload) => JSON.stringify({ timestamp: '2026-10-10T00:00:00Z', type, payload }) + '\n';
const compact = row('compacted', { message: 'PRIVATE_SUMMARY' });
const id = 'private-thread';
function fixture(t) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-index-')));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const file = path.join(dir,'source.jsonl'), cache = path.join(dir,'index');
  const header = row('session_meta', { id, cwd: dir, source: 'cli' });
  fs.writeFileSync(file, header + compact);
  const poll = async (mode = 'default') => {
    const tail = new Tail(file, 'fixture', mode === 'details', false, async () => {
      if (mode === 'revoked') throw Object.assign(Error(), { code: 'revoked' });
    });
    if (mode !== 'cold') tail.checkpoint = historyCache(cache).open(file, dir, () => id);
    do { await tail.poll(); } while (tail.status === 'Loading');
    return tail;
  };
  return { dir, file, cache, header, poll, entry: () => path.join(cache, fs.readdirSync(cache).find(s => s.endsWith('.idx'))) };
}

test('restart resumes at LF, including split UTF-8, call outputs and cumulative counters', async t => {
  const f = fixture(t);
  const usage = row('token_usage_record', { response_id: 'PRIVATE_RESPONSE', model: 'test',
    usage: { input_tokens: 32, cached_input_tokens: 4, output_tokens: 5 } });
  const start = row('response_item', { type: 'function_call', name: 'spawn_agent', call_id: 'PRIVATE_CALL',
    arguments: JSON.stringify({ message: 'PRIVATE_PROMPT' }) });
  const end = row('response_item', { type: 'function_call_output', call_id: 'PRIVATE_CALL',
    output: JSON.stringify({agent_id:'worker',text:'PRIVATE_OUTPUT'}) });
  const chat = row('response_item', { type:'message',role:'user',content:[{type:'input_text',text:'PRIVATE_CHAT'}] });
  fs.appendFileSync(f.file, usage + start + chat);
  const pos = fs.statSync(f.file).size;
  const bytes = Buffer.from(row('compacted', { message:'PRIVATE_PARTIAL ő' }));
  const at = bytes.indexOf(Buffer.from('ő')) + 1;
  fs.appendFileSync(f.file, bytes.subarray(0,at));
  assert.equal((await f.poll()).historyIndex.retained, 1);
  const state = inflateRawSync(fs.readFileSync(f.entry()).subarray(64)).toString();
  assert.doesNotMatch(state, /PRIVATE_/);
  fs.appendFileSync(f.file, bytes.subarray(at));
  fs.appendFileSync(f.file, end + usage + row('event_msg', {type:'task_complete'}));
  const resumed = await f.poll(), cold = await f.poll('cold');
  assert.equal(resumed.restoredOffset, pos);
  assert.equal(resumed.historyIndex.retained, 2);
  assert.deepEqual(resumed.adapter.events, cold.adapter.events);
  assert.deepEqual(resumed.summaryRange(0), cold.summaryRange(0));
  const unchanged = await f.poll();
  assert.equal(unchanged.restoredOffset, fs.statSync(f.file).size);
  assert.equal(unchanged.line, cold.line);
  assert.equal((await f.poll('details')).restoredOffset, 0);
  assert.equal((await f.poll('revoked')).status, 'Unavailable');
});

test('restart keeps latest 4096 ranges and never serializes a giant compaction', async t => {
  const f = fixture(t);
  fs.appendFileSync(f.file, compact.repeat(4999) + row('compacted',{message:'x'.repeat(16*1024*1024)}));
  const a = await f.poll(), b = await f.poll();
  assert.equal(b.restoredOffset,a.offset);
  assert.equal(b.historyIndex.older,905);
  assert.deepEqual(b.summaryRange(4095),a.summaryRange(4095));
  assert.equal(b.summaryRange(4096),null);
  assert.ok(b.summaryRange(0).length > 15*1024*1024);
  assert.ok(fs.statSync(f.entry()).size < 65536);
  fs.appendFileSync(f.file,compact);
  const c = await f.poll();
  assert.equal(c.summaryRange(0).offset, b.offset);
  assert.deepEqual(c.summaryRange(1), b.summaryRange(0));
});

test('malformed, incomplete writes, rotation, shrink and same-size rewrite all fail safely', async t => {
  const f = fixture(t);
  await f.poll();
  fs.writeFileSync(f.entry(), 'interrupted');
  assert.equal((await f.poll()).restoredOffset,0);
  fs.writeFileSync(f.entry()+'.tmp', 'orphan');
  assert.ok((await f.poll()).restoredOffset > 0);
  fs.renameSync(f.file,f.file+'.old');
  fs.writeFileSync(f.file,f.header+compact+compact);
  assert.equal((await f.poll()).restoredOffset,0);
  fs.writeFileSync(f.file,f.header+compact);
  assert.equal((await f.poll()).restoredOffset,0);
  fs.writeFileSync(f.file,f.header+compact.replace('compacted','different'));
  assert.equal((await f.poll()).summaryCount,0);
  fs.writeFileSync(f.file,f.header+compact+'broken\n');
  assert.ok((await f.poll()).adapter.errors);
});

test('SessionObserver reauthorises, resumes and reports exactly the same activity', async t => {
  const f = fixture(t);
  fs.appendFileSync(f.file,row('event_msg',{type:'task_started'}));
  const entry = { id:'s', file:f.file, workspace:'w', label:'Test', details:false,
    pinnedId:id, identity:inspectSession(f.file,f.dir,id) };
  async function snapshot() {
    const reader = new SessionObserver({});
    reader.historyCache = historyCache(f.cache);
    const [run] = await reader.snapshot([entry],[{id:'w',root:f.dir}],()=>new Date());
    return { run, tail:reader.tails.get('s').tail };
  }
  const a = await snapshot(), b = await snapshot();
  assert.ok(a.tail.offset > 0);
  assert.equal(a.tail.offset,b.tail.restoredOffset);
  assert.deepEqual(a.run.activity,b.run.activity);
  assert.equal(a.run.state,b.run.state);
  fs.renameSync(f.file,f.file+'.old');
  fs.writeFileSync(f.file,f.header+compact);
  const c = await snapshot();
  assert.equal(c.tail.status,'Unavailable');
  assert.equal(c.tail.restoredOffset,0);
});

test('unusable cache is optional and cannot redirect writing to another file', async t => {
  const f = fixture(t);
  fs.writeFileSync(f.cache,'other data');
  const a = await f.poll();
  assert.equal(a.status,'Watching');
  assert.equal(a.historyIndex.retained,1);
  assert.equal(fs.readFileSync(f.cache,'utf8'),'other data');
});

test('rejects oversized or mismatched checkpoints and bounds retained files', async t => {
  const f = fixture(t);
  await f.poll();
  const entry = f.entry();
  fs.truncateSync(entry, 4*1024*1024+1);
  assert.equal((await f.poll()).restoredOffset,0);
  const old = '0'.repeat(64)+'.idx';
  fs.writeFileSync(path.join(f.cache,old),'test');
  fs.utimesSync(path.join(f.cache,old),1,1);
  for (let n=1;n<256;n++) fs.writeFileSync(path.join(f.cache,n.toString(16).padStart(64,'0')+'.idx'),'test');
  fs.appendFileSync(f.file,compact);
  const b = await f.poll();
  assert.equal(b.historyIndex.retained,2);
  assert.equal(fs.existsSync(path.join(f.cache,old)),false);
  assert.equal(fs.readdirSync(f.cache).length,256);
  assert.ok(fs.existsSync(entry));
});

test('oldest checkpoints leave first when the byte budget fills before the file limit', async t => {
  const f = fixture(t);
  await f.poll();
  const entry = f.entry();
  const old = [];
  for (let i=0; i<6; i++) {
    const file = path.join(f.cache, i.toString(16).padStart(64,'0')+'.idx');
    fs.writeFileSync(file, '');
    fs.truncateSync(file, 4*1024*1024);
    fs.utimesSync(file, i+1, i+1);
    old.push(file);
  }
  fs.appendFileSync(f.file, compact);
  const resumed = await f.poll();
  assert.ok(resumed.restoredOffset > 0);
  assert.equal(fs.existsSync(old[0]), false);
  assert.ok(old.slice(1).every(file => fs.existsSync(file)));
  assert.ok(fs.existsSync(entry));
  assert.equal((await f.poll()).restoredOffset, fs.statSync(f.file).size);
});
