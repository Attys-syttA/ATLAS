import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { apiConnection, initialiseBudget, postResponse } from '../atlas/openai-api.mjs';
import { registered } from '../atlas/atlas.mjs';

const key = 'sk-' + 'fixture'.repeat(4);
const msg = { draft: 'csak a kért szöveg', pairs: [], model: 'gpt-6.3-astra' };
function ok() {
  return { status: 'completed', model: msg.model + '-2026-12-01', service_tier: 'default',
    output: [{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:'Teszt'}]}],
    usage: {input_tokens:100,output_tokens:30,total_tokens:130} };
}
function dir(t) {
  const d = mkdtempSync(path.join(tmpdir(), 'atlas-api-'));
  t.after(() => rmSync(d, { recursive:true, force:true }));
  return path.join(d, 'test.sqlite');
}
function setup(t, transport = ok, cents = 9500, now = Date.now) {
  const target = dir(t);
  initialiseBudget(cents, target);
  const connect = () => apiConnection({key, target, transport, now});
  return { target, connect, api:connect() };
}
const accept = ({id}) => ({id,confirm:true});
test('Missing, corrupt or excessive limits never create a fresh allowance', t => {
  const file=dir(t);
  for (const n of [0,9501,10000,-1,1.1,NaN]) assert.throws(()=>initialiseBudget(n,file));
  assert.throws(()=>apiConnection({key,target:file,transport:ok}));
  const {api,target,connect}=setup(t);
  assert.throws(()=>initialiseBudget(9500,target));
  writeFileSync(target,'bad');
  assert.throws(api.status);
  unlinkSync(target);assert.throws(connect);
  assert.throws(()=>apiConnection({key:'',target:file,transport:ok}));
});
test('Exact preview, expiry, consent, single use and durable settlement',async t=>{
  let time=0,calls=0;
  const {api,connect,target}=setup(t,payload=>{
    calls++;
    const req=JSON.parse(payload);
    assert.deepEqual(req.input,[{role:'user',content:msg.draft}]);assert.equal(req.store,false);
    assert.equal(req.service_tier,'default');assert.equal(req.max_output_tokens,1024);
    assert.ok(!payload.includes('trick'));return ok();
  },9500,()=>time);
  const old=api.quote(msg);time+=60000;
  await assert.rejects(api.send(accept(old)),/confirm/);
  const q=api.quote(msg);
  await assert.rejects(api.send({id:q.id}),/confirm/);
  assert.equal(calls,0);
  q.request.input[0].content='trick';
  const reply=await api.send(accept(q));
  assert.equal(reply.amount,2000);assert.equal(reply.answer,'Teszt');
  await assert.rejects(api.send(accept(q)),/confirm/);
  assert.equal(calls,1);assert.deepEqual(connect().status(),{cap:95000000,remaining:94998000,held:0});
  for(const s of [key,msg.draft,'Teszt'])assert.ok(!readFileSync(target).includes(s));
});
test('Independent instances cannot use the same balance, even after timeout',async t=>{
  let calls=0, stop;
  const {api,connect}=setup(t,()=>{calls++;return new Promise((_,no)=>{stop=no;});},222);
  const other=connect(), q=api.quote(msg), r=other.quote(msg);
  const pending=api.send(accept(q));
  await assert.rejects(other.send(accept(r)),/limit/);
  stop(Error('timeout'));await assert.rejects(pending,/uncertain/);
  assert.equal(calls,1);assert.equal(connect().status().held,q.reserve);
  assert.throws(()=>connect().quote(msg),/limit/);
});
test('Reject excess history, volume, unapproved models, insufficient balance',t=>{
  const {api}=setup(t,ok,1);
  for(const m of [{model:'no'},{pairs:new Array(7).fill({question:'a',answer:'b'})},{draft:' '},
    {pairs:Array(6).fill({question:'a'.repeat(8000),answer:'b'.repeat(8000)})}])
    assert.throws(()=>api.quote({...msg,...m}),/input|size/);
  assert.throws(()=>api.quote(msg),/limit/);
});
test('Unknown outcome retains reservation without retry or leaking details',async t=>{
  for(const bad of [{status:'incomplete'},{model:'other'},{usage:null},{service_tier:'priority'},
    {usage:{input_tokens:1,output_tokens:1025,total_tokens:1026}}]) {
    const {api}=setup(t,()=>({...ok(),...bad}));const q=api.quote(msg);
    await assert.rejects(api.send(accept(q)),/uncertain/);assert.equal(api.status().held,q.reserve);
  }
});
test('Transport is fixed, no redirect, no persistent connection, bounded reply',async()=>{
  for(const code of [200,307,429,500]){
    const request=(url,options,cb)=>{
      assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(options.agent,false);
      assert.equal(options.headers.Authorization,'Bearer '+key);
      const req=new EventEmitter();
      req.end=body=>{
        assert.equal(body,'{}');
        const res=Object.assign(new EventEmitter(),{statusCode:code,complete:true,destroy(){}});
        cb(res);res.emit('data',Buffer.from('{}'));res.emit('end');
      };
      return req;
    };
    const pending=postResponse('{}',key,new AbortController().signal,request);
    if(code===200)assert.deepEqual(await pending,{});else await assert.rejects(pending,/uncertain/);
  }
});
test('Local routes are optional, authenticated and reject forged fields',async t=>{
  let calls=0;
  const {api}=setup(t,()=>{calls++;return ok();});
  for(const active of [null,api]){
    const web=await registered(path.join(tmpdir(), 'atlas-absent-' + crypto.randomUUID()), { openai: active });
    try {
      const post=(route,body,token=web.token)=>fetch(web.origin+'/api/openai/'+route,{method:'POST',
        headers:{origin:web.origin,authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
      assert.equal((await post('quote',msg,'no')).status,401);
      if(!active){assert.equal((await post('quote',msg)).status,405);continue;}
      assert.ok(!(await post('quote',{...msg,url:'fake'})).ok);
      const q=await (await post('quote',msg)).json();assert.ok(q.id);
      assert.ok(!(await post('send',{...accept(q),draft:'changed'})).ok);
      assert.equal(calls,0);
      assert.equal((await (await post('send',accept(q))).json()).answer,'Teszt');
      assert.ok(!(await post('send',accept(q))).ok);assert.equal(calls,1);
    } finally {await web.close();}
  }
});

test('The approved amount can nearly exhaust the budget and remains spent after restart', async t => {
  const {api,connect}=setup(t,()=>({...ok(),model:'gpt-6.2-sol',
    usage:{input_tokens:272000,output_tokens:1000,total_tokens:273000}}),56);
  const q=api.quote({...msg,model:'gpt-6.2-sol'});
  assert.equal(q.reserve,554240);
  const result=await api.send(accept(q));
  assert.equal(result.amount,554000);
  assert.equal(connect().status().remaining,6000);
  assert.throws(()=>api.quote({...msg,model:'gpt-6.2-sol'}),/limit/);
});
test('Shutdown interrupts only the in-flight call and retains its full reservation', async t=>{
  const {api,connect}=setup(t,(_,__,signal)=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true});
  }));
  const q=api.quote(msg), task=api.send(accept(q));
  api.close();
  await assert.rejects(task,/uncertain/);
  assert.equal(connect().status().held,q.reserve);
  assert.throws(api.status,/closed/);
});
test('A malformed or overlarge transport response is never accepted', async()=>{
  for (const data of [Buffer.from('bad-json'), Buffer.alloc(1024*1024+1)]) {
    const fake=(_,options,cb)=>{
      const req=new EventEmitter();
      req.end=()=>{
        const res=Object.assign(new EventEmitter(),{statusCode:200,complete:true,destroy(){}});
        cb(res);res.emit('data',data);res.emit('end');
      };
      return req;
    };
    await assert.rejects(postResponse('{}',key,new AbortController().signal,fake),/uncertain/);
  }
});

test('Short-tier reservation has a hard boundary and never releases unverified usage', async t => {
  const {api} = setup(t, () => ({ ...ok(), usage: {input_tokens:272001, output_tokens:1, total_tokens:272002} }), 2000);
  const quote = api.quote(msg);
  assert.equal(quote.reserve, 2216960);
  await assert.rejects(api.send(accept(quote)), /uncertain/);
  assert.equal(api.status().held, quote.reserve);
  assert.equal(api.status().remaining, 20000000 - quote.reserve);
  assert.equal(api.quote(msg).reserve, quote.reserve);
  for (const [model, cents] of [[msg.model, 222], ['gpt-6.2-sol', 56]]) {
    assert.throws(() => setup(t, ok, cents - 1).api.quote({...msg, model}), /limit/);
    assert.ok(setup(t, ok, cents).api.quote({...msg, model}).reserve <= cents * 10000);
  }
});

test('paid multi-message replies settle exactly once and quotes preserve only the supplied phase', async t => {
  const response = ok(), last = response.output[0];
  last.phase = 'final_answer';
  response.output.unshift({ ...last, phase: 'commentary', content: [{ type: 'output_text', text: 'working' }] });
  let calls = 0;
  const { api, connect } = setup(t, () => { calls++; return response; });
  const quote = api.quote(msg);
  const first = await api.send(accept(quote));
  assert.equal(first.answer, 'Teszt');
  assert.equal(first.phase, 'final_answer');
  assert.equal(first.amount, 2000);
  await assert.rejects(api.send(accept(quote)), /confirm/);
  const next = api.quote({ ...msg, pairs: [{ question: 'first', answer: first.answer, phase: first.phase }] });
  assert.deepEqual(next.request.input[1], { role: 'assistant', content: 'Teszt', phase: 'final_answer' });
  for (const part of response.output) delete part.phase;
  const second = await api.send(accept(next));
  assert.equal(second.answer, 'working\nTeszt');
  assert.equal(second.phase, undefined);
  assert.deepEqual(connect().status(), { cap: 95000000, remaining: 94996000, held: 0 });
  assert.throws(() => api.quote({ ...msg, pairs: [{ question: 'q', answer: 'a', phase: 'commentary' }] }), /input/);
  assert.equal(calls, 2);
});

test('reject ambiguous, incomplete, malformed or oversized answers without promoting progress', async () => {
  const { apiAnswer, answerBytes } = await import('../atlas/allapot.mjs');
  const message = ok().output[0], final = { ...message, phase: 'final_answer' };
  const parse = output => apiAnswer({ status: 'completed', output });
  for (const output of [[], [final, final], [message, { ...message, phase: 'commentary' }],
    [{ ...message, phase: 'unknown' }], [{ type: 'function_call' }, final], [null, final],
    [{ ...message, role: 'user' }, final], [{ ...message, status: 'incomplete' }, final],
    [{ ...message, content: [{ type: 'refusal' }] }, final], [{ ...final, content: [] }]]) {
    assert.equal(parse(output), null);
  }
  const part = text => ({ ...message, content: [{ type: 'output_text', text }] });
  const big = part('é'.repeat(answerBytes / 2 - 1));
  assert.equal(Buffer.byteLength(parse([big, part('a')])), answerBytes);
  assert.equal(parse([big, part('á')]), null);
  assert.equal(parse([message, final]), 'Teszt');
  assert.equal(parse([final, { ...message, phase: 'commentary' }]), 'Teszt');
});

test('commentary alone keeps the paid reservation and cannot trigger automatic resubmission', async t => {
  let calls = 0;
  const { api, connect } = setup(t, () => {
    calls++;
    const response = ok();
    response.output[0].phase = 'commentary';
    return response;
  });
  const quote = api.quote(msg);
  await assert.rejects(api.send(accept(quote)), /uncertain/);
  await assert.rejects(api.send(accept(quote)), /confirm/);
  assert.equal(calls, 1);
  assert.equal(connect().status().remaining, quote.remaining - quote.reserve);
  assert.ok(connect().status().held > 0);
});
