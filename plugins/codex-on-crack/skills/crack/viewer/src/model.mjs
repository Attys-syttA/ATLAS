export const TYPES = new Set(['tool.started','tool.finished','agent.created','agent.started','agent.returned','agent.cancelled','agent.failed','activity.reported','plan.updated','review.accepted','review.changes_requested','verification.reported','model.observed','usage.recorded']);
export const USAGE_KEYS=['inputTokens','outputTokens','cacheReadInputTokens','cacheCreationInputTokens'];
export const USAGE_SCOPES=['message','session'];
export const USAGE_COUNTERS=['per-message-snapshot','authoritative-total','cumulative-snapshot',
  'codex-response','codex-thread','codex-legacy','codex-legacy-delta'];
export const USAGE_COMPLETENESS=['provisional','final','incomplete'];
export const MAX_TOKENS=1e13;
// Envelope only: typed payload checks live in validateEvent so adapters can project raw metadata first.
export function validateEnvelope(e) {
  if(!e || e.schemaVersion!==1 || !TYPES.has(e.type) || typeof e.eventId!=='string' || !e.eventId || typeof e.agentId!=='string' || !e.agentId || !Number.isFinite(Date.parse(e.at)) || !e.data || typeof e.data!=='object' || Array.isArray(e.data)) throw Error('Invalid viewer event');
  if(e.parentAgentId!=null && typeof e.parentAgentId!=='string')throw Error('Invalid parent');
  return e;
}
export function validateUsage(u) {
  if(!u || typeof u!=='object' || Array.isArray(u))throw Error('Invalid usage');
  const keys=Object.keys(u);if(!keys.length||keys.some(k=>!USAGE_KEYS.includes(k)))throw Error('Invalid usage field');
  for(const k of keys)if(!Number.isSafeInteger(u[k])||u[k]<0||u[k]>MAX_TOKENS)throw Error('Invalid usage number');
  return u;
}
export function validateEvent(e) {
  validateEnvelope(e);
  if(e.type==='plan.updated' && (!Array.isArray(e.data.steps)||e.data.steps.some(s=>!s||typeof s.step!=='string'||!['pending','in_progress','completed'].includes(s.status))))throw Error('Invalid plan');
  if(e.type==='verification.reported' && !['passed','failed','not-run'].includes(e.data.status))throw Error('Invalid verification');
  if(e.type==='usage.recorded'){const d=e.data;
    if(!USAGE_SCOPES.includes(d.scope)||!USAGE_COUNTERS.includes(d.counterKind)||!USAGE_COMPLETENESS.includes(d.completeness))throw Error('Invalid usage kind');
    if(d.scope==='message'&&(typeof d.messageId!=='string'||!d.messageId||d.messageId.length>200))throw Error('Usage message ID required');
    if(d.counterKind.startsWith('codex-')
      && (d.scope==='message')!==['codex-response','codex-legacy-delta'].includes(d.counterKind))throw Error('Invalid Codex usage scope');
    validateUsage(d.usage);
  }
  if (e.data.call !== undefined) {
      const d = e.data;
      const c = d.call;
      if (!c || !(e.type === 'usage.recorded' && d.scope === 'session' && d.counterKind === 'authoritative-total' &&
          d.completeness === 'final' || ['agent.returned','agent.failed'].includes(e.type)) ||
          !/^turn-\d+$/.test(d.turn) || !callStates.has(c.status) || !c.values || typeof c.values !== 'object' || Array.isArray(c.values) ||
          Object.keys(c).some(k => !['status','values'].includes(k)) ||
          Object.keys(c.values).some(k => !USAGE_KEYS.includes(k) || (c.values[k] !== null && amount(c.values[k]) === null))) throw Error('Invalid call counters');
  }
  for(const [key,value] of Object.entries(e.data))if(!(key==='steps'&&e.type==='plan.updated')&&key!=='call'&&!(key==='usage'&&e.type==='usage.recorded') && typeof value!=='string')throw Error('Invalid display field');
  return e;
}
// Model labels survive safe export only when they look like model identifiers, never paths or credentials.
export function safeModelLabel(value) {
  if(typeof value!=='string')return 'Unknown';const v=value.trim();
  if(!/^[A-Za-z0-9][A-Za-z0-9._:+-]{0,63}(?:\/[A-Za-z0-9][A-Za-z0-9._:+-]{0,63})?$/.test(v))return 'Unknown';
  if(/^(?:sk|pk|rk|ghp|gho|ghs|ghu|github_pat|xox[a-z])[-_]|^(?:AKIA|AIza)[A-Z0-9_-]{8}/i.test(v)||/bearer/i.test(v)||/[A-Za-z0-9]{24,}/.test(v)||/^(?:Users|home|root|tmp|var|private|Volumes|mnt|opt|etc)\//i.test(v))return 'Unknown';
  return v;
}
const zero=()=>({inputTokens:0,outputTokens:0,cacheReadInputTokens:0,cacheCreationInputTokens:0});
const add=(a,b)=>Object.fromEntries(USAGE_KEYS.map(k=>[k,a[k]+(b[k]||0)]));
const max=(a,b)=>Object.fromEntries(USAGE_KEYS.map(k=>[k,Math.max(a[k]||0,b[k]||0)]));

// For native Codex usage, a field is known for a sum only if every term
// reports it. The normalized provider replay above keeps its own contract.
function sumKnown(a,b) {
  if (!a) return {...b};
  return Object.fromEntries(USAGE_KEYS.filter(k=>k in a&&k in b&&Number.isSafeInteger(a[k]+b[k]))
    .map(k=>[k,a[k]+b[k]]));
}

function recordCodexUsage(state,d) {
  const kind=d.counterKind.slice('codex-'.length);
  if(d.completeness==='incomplete')state.incomplete.add(kind);
  if(kind==='thread'||kind==='legacy'){state[kind]=d.usage;return}
  const stream=kind==='response'?state.response:state.legacyDelta;
  if(stream.ids.has(d.messageId))return;
  stream.ids.add(d.messageId);
  stream.total=sumKnown(stream.total,d.usage);
  const model=d.model||'Unknown';
  stream.models.set(model,sumKnown(stream.models.get(model),d.usage));
}

function summarizeCodexUsage(s) {
  const comparing=['inputTokens','outputTokens','cacheReadInputTokens'];
  const modelRows=(items,completeness,basis)=>[...items].map(([model,usage])=>({model,usage,completeness,basis}));
  if(s.response.total){
    const usage=s.response.total;
    const fields=[...comparing,...(usage.cacheCreationInputTokens!==undefined&&s.thread?.cacheCreationInputTokens!==undefined?['cacheCreationInputTokens']:[])];
    const agrees=s.thread&&fields.every(key=>usage[key]===s.thread[key]);
    const incomplete=s.incomplete.has('response')||s.incomplete.has('thread')||(s.thread&&!agrees);
    const basis=agrees?'Unique Codex responses, reconciled with the thread checkpoint'
      :s.thread?'Unique Codex responses, thread checkpoint differs':'Unique Codex responses, no thread checkpoint';
    const completeness=incomplete?'incomplete':'provisional';
    return {usage,basis,completeness,models:modelRows(s.response.models,completeness,basis)};
  }
  const kind=s.thread?'thread':'legacy';
  const usage=s[kind];
  const incomplete=s.incomplete.has(kind);
  const basis=kind==='thread'?'Codex thread checkpoint, response records unavailable':'Legacy Codex cumulative counter';
  const completeness=incomplete?'incomplete':'provisional';
  const legacy=s.legacyDelta;
  return {usage,basis,completeness,models:kind==='legacy'&&legacy.total&&!incomplete
      ?modelRows(legacy.models,completeness,basis):[]};
}

// Message snapshots repeat as responses stream: keep the per-field maximum per message, never a sum.
// Session records supersede message sums: final totals replace, running cumulative records take the maximum.
function recordUsage(a,d,n) {
  if(d.counterKind.startsWith('codex-')){
    const bucket=()=>({ids:new Set(),models:new Map(),total:null});
    const state=a.codexUsage??={thread:null,legacy:null,response:bucket(),legacyDelta:bucket(),incomplete:new Set()};
    recordCodexUsage(state,d);
    return;
  }
  const s=a.usageState||={messages:new Map(),finals:new Map(),running:new Map(),incomplete:new Set()};const u=max(zero(),d.usage);
  if(d.scope==='message'){const key=d.model||'Unknown';let m=s.messages.get(key);if(!m)s.messages.set(key,m=new Map());const prev=m.get(d.messageId);m.set(d.messageId,{usage:prev?max(prev.usage,u):u,first:prev?prev.first:n});return}
  const key=d.model||null;
  if(d.completeness==='final')s.finals.set(key,{usage:u,at:n});
  else{const prev=s.running.get(key);s.running.set(key,{usage:prev?max(prev.usage,u):u,at:n});if(d.completeness==='incomplete')s.incomplete.add(key)}
}
function settle(messages,final,running,incomplete) {
  let sum=zero(),after=zero(),later=false;
  for(const m of messages){sum=add(sum,m.usage);if(final&&m.first>final.at){after=add(after,m.usage);later=true}}
  if(final){let usage=add(final.usage,after);const newer=running&&running.at>final.at;if(newer)usage=max(usage,running.usage);return {usage,completeness:later||newer?(incomplete?'incomplete':'provisional'):'final',basis:later||newer?'Session total plus later records':'Session total'}}
  return {usage:running?max(sum,running.usage):sum,completeness:incomplete?'incomplete':'provisional',basis:running?'Running session counter':'Message snapshots'};
}
export function summarizeUsage(s) {
  const keys=new Set([...s.messages.keys(),...[...s.finals.keys(),...s.running.keys()].filter(k=>k!==null)]);
  const models=[...keys].map(model=>({model,...settle(s.messages.get(model)?.values()||[],s.finals.get(model),s.running.get(model),s.incomplete.has(model))}));
  let total;
  if(s.finals.has(null))total=settle([...s.messages.values()].flatMap(m=>[...m.values()]),s.finals.get(null),s.running.get(null),s.incomplete.has(null));
  else{const running=s.running.get(null);const usage=models.reduce((t,m)=>add(t,m.usage),zero());
    const completeness=s.incomplete.has(null)||models.some(m=>m.completeness==='incomplete')?'incomplete':!running&&models.length&&models.every(m=>m.completeness==='final')?'final':'provisional';
    total={usage:running?max(usage,running.usage):usage,completeness,basis:running?'Running session counter':models.length>1?'Sum of model segments':models[0]?.basis||'Message snapshots'}}
  return {...total,models};
}
// Callers pass only the events at or before the selected replay position; nothing here looks ahead.
export function reduceEvents(events) {
  const agents=new Map(),seen=new Set();let n=0;
  for(const e of events){if(seen.has(e.eventId))continue;seen.add(e.eventId);n++;
    let a=agents.get(e.agentId);if(!a){a={id:e.agentId,parent:e.parentAgentId||null,title:e.parentAgentId?'Worker':'Lead',model:'Unknown',status:'Observed',steps:[],history:[],verification:'not-run',created:e.at,last:e.at};agents.set(e.agentId,a)}
    if(e.parentAgentId&&!a.parent)a.parent=e.parentAgentId;
    a.last=e.at;a.history.push(e);if(!['agent.created','model.observed'].includes(e.type)&&!a.firstActivity)a.firstActivity=e.at;
    if(e.data.turn && (e.type==='agent.created' || e.type==='agent.started')) a.activity=null;
    if(e.type==='agent.created'){a.title=(e.data.title&&(!['Worker','Lead'].includes(e.data.title)||['Worker','Lead'].includes(a.title)))?e.data.title:a.title;a.assignment=e.data.assignment||a.assignment;if(a.status==='Observed')a.status='Queued'}
    if(e.type==='model.observed')a.model=e.data.model||'Unknown';
    if(e.type==='agent.started')a.status='Working';
    if(e.type==='agent.returned')a.status=a.parent?'Returned':'Turn complete';
    if(e.type==='agent.cancelled')a.status='Cancelled';
    if(e.type==='agent.failed')a.status='Failed';
    if(e.type==='review.accepted')a.status='Accepted';
    if(e.type==='review.changes_requested')a.status='Needs correction';
    if(e.type==='plan.updated')a.steps=e.data.steps;
    if(e.type==='verification.reported')a.verification=e.data.status;
    if(e.type==='usage.recorded'){recordUsage(a,e.data,n);if(a.model==='Unknown'&&e.data.model)a.model=e.data.model}
    if(e.data.text)a.activity=e.data.text;
  }
  return [...agents.values()].map(({usageState,codexUsage,...a})=>({...a,
    usage:codexUsage?summarizeCodexUsage(codexUsage):usageState?summarizeUsage(usageState):null}));
}
// Shareable replay: opaque agent and message IDs, model labels, allowlisted usage numbers. No free text.
export function safeReplay(events,mode) {
  const ids=new Map(),messages=new Map();for(const e of events)if(!ids.has(e.agentId))ids.set(e.agentId,`agent-${ids.size+1}`);
  const out=[];
  for(const e of events)try{let d={};
    if(e.type==='agent.created')d={title:e.parentAgentId?'Worker':'Lead'};
    if(e.type==='model.observed')d={model:safeModelLabel(e.data.model)};
    if(e.type==='plan.updated')d={steps:e.data.steps.map((s,j)=>({step:`Plan step ${j+1}`,status:s.status}))};
    if(e.type==='verification.reported')d={status:e.data.status};
    if(e.type==='usage.recorded'){const u=e.data.usage||{};d={scope:e.data.scope,counterKind:e.data.counterKind,completeness:e.data.completeness,usage:Object.fromEntries(USAGE_KEYS.filter(k=>k in u).map(k=>[k,u[k]]))};
      if(typeof e.data.messageId==='string'){const key=`${e.agentId}\n${e.data.messageId}`;if(!messages.has(key))messages.set(key,`message-${messages.size+1}`);d.messageId=messages.get(key)}
      if(e.data.model)d.model=safeModelLabel(e.data.model)}
    out.push(validateEvent({schemaVersion:1,eventId:`event-${out.length+1}`,agentId:ids.get(e.agentId),parentAgentId:ids.get(e.parentAgentId)||null,at:e.at,type:e.type,data:d}));
  }catch{}
  return {schemaVersion:1,mode:mode==='Sample'?'Sample':'Recorded',redacted:true,events:out};
}

// Display a single source at a time. Never fill gaps from another counter.
const callStates = new Set(['verified', 'provisional', 'partial', 'incomparable', 'mismatch', 'unknown']);
const amount = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
const safeSum = terms => terms.every(n => amount(n) !== null) ? amount(terms.reduce((a,b) => a+b, 0)) : null;
export function tokenRow(values) {
  const fields = Object.fromEntries(USAGE_KEYS.map(k => [k, amount(values?.[k])]));
  const input = safeSum([fields.inputTokens, fields.cacheReadInputTokens, fields.cacheCreationInputTokens]);
  return { ...fields, input, total: safeSum([input, fields.outputTokens]) };
}

export function projectCall(check) {
  if (check?.source !== 'result.usage' || check.scope !== 'invocation') return null;
  const values = Object.fromEntries(USAGE_KEYS.map(k => [k, amount(check.fields?.[k]?.value)]));
  let status = callStates.has(check.status) ? check.status : 'unknown';
  if (status === 'verified' && check.scopeConfirmed === true &&
      USAGE_KEYS.some(k => check.fields?.[k]?.status === 'mismatch')) status = 'mismatch';
  if (status === 'verified' && (check.scopeConfirmed !== true || check.reason != null ||
      !USAGE_KEYS.every(k => check.fields?.[k]?.status === 'match') || tokenRow(values).total === null)) status = 'unknown';
  return { status, values };
}

// Only the visible prefix participates. A new turn invalidates the last call
// immediately, even when the new turn has no counters or is interrupted.
export function usageView(agent, { imported = false } = {}) {
  if (!agent) return null;
  const events = agent.history;
  const start = events.findLastIndex(e => e.type === 'agent.started' || e.type === 'agent.created' || e.data.boundary === 'unbound');
  const current = events.slice(Math.max(start, 0));
  const turn = current[0]?.data.turn;
  const belongs = e => e.data.turn === turn;
  const totals = list => list.filter(e => e.type === 'usage.recorded' && e.data.scope === 'session'
    && e.data.completeness === 'final' && e.data.counterKind === 'authoritative-total');
  const records = totals(current).filter(belongs);
  const last = records.at(-1);
  const models = new Map(records.map(e => [e.data.model, e.data.usage]));
  const codex = !turn && (agent.usage?.basis?.includes('Codex') ||
    current.some(e => e.type === 'usage.recorded' && e.data.counterKind.startsWith('codex-')));
  if (codex) return { native: true, session: tokenRow(agent.usage?.usage), status: 'unknown' };
  const failed = current.some(e => belongs(e) && ['agent.failed','agent.cancelled'].includes(e.type));
  const ended = current[0]?.data.boundary === 'unbound' || failed || current.some(e => belongs(e) && e.type === 'agent.returned');
  const previous = start > 0 && !last && turn ? totals(events.slice(0,start)).at(-1) : null;
  const prior = !ended && previous && previous.data.turn !== turn && previous.data.turn &&
    previous.data.model === agent.model && !previous.data.multiple;
  const ambiguous = models.size > 1 || !!last?.data.multiple;
  const anchor = last ?? current.findLast(e => belongs(e) && e.data.call);
  const source = anchor?.data.call;
  const snapshot = !last && current.findLast(e => belongs(e) && e.type === 'usage.recorded' &&
    e.data.scope === 'session' && e.data.counterKind === 'cumulative-snapshot');
  const stale = current.some(e => !belongs(e) && e.type === 'usage.recorded');
  const lastModel = current.findLast(e => belongs(e) && e.type === 'model.observed')?.data.model;
  const call = tokenRow(source?.values);
  const session = tokenRow(ambiguous ? null : last?.data.usage ?? (prior ? previous.data.usage : null));
  let status = source?.status ?? (!ended && !last && turn ? 'provisional' : 'unknown');
  // The replay file is not an attestation, even if it copies local bridge metadata.
  const comparable = !imported && !failed && !ambiguous && !stale && turn &&
    records.length === 1 && current[0].data.boundary !== 'unbound' &&
    last.data.model === lastModel && current.every(e => e.type !== 'model.observed' ||
      (belongs(e) && e.data.model === lastModel && Date.parse(e.at) <= Date.parse(last.at)));
  let expected = null;
  if (comparable && last.comparison === 'initial' &&
      (status === 'mismatch' || !totals(events.slice(0,start)).length)) {
    expected = session;
  } else if (comparable && last.comparison === 'delta') {
    // Bridge requires the upstream scope check. Also require the immediate
    // visible turn's single final row in this same agent/session history.
    const history = events.slice(0,events.findIndex(belongs));
    const boundary = history.findLastIndex(e => ['agent.created','agent.started'].includes(e.type) || e.data.boundary);
    const preceding = history.slice(boundary);
    const finals = totals(preceding);
    const prev = finals[0];
    const base = tokenRow(prev?.data.usage);
    if (boundary >= 0 && !preceding[0].data.boundary && finals.length === 1 &&
        prev.data.turn && prev.data.turn !== turn && prev.data.turn === preceding[0].data.turn &&
        prev.data.model === lastModel && !prev.data.multiple && prev.data.call?.status === 'verified' &&
        ['initial','delta'].includes(prev.comparison) &&
        USAGE_KEYS.every(k => prev.data.call.values[k] === (prev.comparison === 'initial' ? base[k] : prev.delta?.[k])) &&
        base.total !== null && session.total !== null &&
        preceding.every(e => (e.data.turn === prev.data.turn || e.type === 'activity.reported') && !['agent.failed','agent.cancelled'].includes(e.type) &&
          Date.parse(e.at) <= Date.parse(current[0].at)) &&
        USAGE_KEYS.every(k => session[k] >= base[k] && session[k] - base[k] === last.delta?.[k])) {
      expected = last.delta;
    }
  }
  if (['verified','partial','mismatch'].includes(status)) {
    if (!expected) {
      if (status !== 'partial') status = 'incomparable';
    } else if (USAGE_KEYS.some(k => call[k] !== null && amount(expected[k]) !== null && call[k] !== expected[k])) {
      status = 'mismatch';
    } else if (status === 'verified' && (call.total === null || session.total === null)) {
      status = 'incomparable';
    }
  }
  return { status, call, session, prior: !!prior, rows: [...models].map(([model, data]) => ({ model, ...tokenRow(data) })),
    snapshot: snapshot ? tokenRow(snapshot.data.usage) : null, legacy: !turn, supplement: anchor?.supplement, hasCall: !!source, multiple: ambiguous };
}

export function usageLabels(view, t = en => en) {
  const labels = {
    verified: [t('Verified','Ellenőrzött'),t('All four counters agree.','Mind a négy számláló egyezik.')],
    provisional: [t('Provisional','Előzetes'),t('Running. No final call count yet.','A hívás fut, végleges adat még nincs.')],
    partial: [t('Partial','Részleges'),t('Some fields could not be compared.','Néhány mezőt nem lehetett összevetni.')],
    incomparable: [t('Not comparable','Nem minősíthető'),t('The counts cannot be reliably compared.','A számlálók nem vethetők össze megbízhatóan.')],
    mismatch: [t('Mismatch','Eltérés'),t('Individual counters differ, even if totals agree.','Az egyes számlálók eltérnek, az összegük egyezhet.')],
    unknown: [t('Unknown','Ismeretlen'),t('No reliable check was recorded.','Nincs megbízható ellenőrzési adat.')],
  };
  const [status, message] = labels[view.status];
  return { status, message, call: t('This call','Ez a hívás'),
    session: view.prior ? t('Last closed session total','Legutóbbi lezárt összesítés') : t('Session total','Munkamenet összesen'),
    source: t('Claude final counters','Claude végleges számlálói'),
    note: view.prior ? t('Previous total, before this call.','A hívást megelőző összesítés.') :
      view.status === 'verified' && view.session.total !== null ? t('The session already includes this call. Do not add the two.','A munkamenet már tartalmazza ezt a hívást. Ne add össze a két számot.') : '',
    fields: [['inputTokens', t('Direct input','Közvetlen bemenet')], ['cacheReadInputTokens',t('Cache read','Gyorsítótár olvasása')],
      ['cacheCreationInputTokens',t('Cache write','Gyorsítótár írása')], ['outputTokens',t('Output','Kimenet')]] };
}
