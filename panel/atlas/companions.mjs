// Optional, read-only activity counters. No titles, messages, paths or source IDs leave this module.
import fs from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const canonical = file => !path.relative(file, fs.realpathSync.native(file));
function regular(file) {
  const stat = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isFile() || stat.nlink !== 1 || !canonical(file)) throw Error('source');
  return stat;
}
function claude(dir, owner, emit, limit) {
  if (!canonical(dir)) return;
  const files = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes:true})) {
    if (!entry.isFile() || !entry.name.endsWith('.jsonl') || !uuid.test(entry.name.slice(0,-6))) continue;
    try {
      const file = path.join(dir, entry.name), stat = regular(file);
      if (stat) files.push({file, stat, key:entry.name.slice(0,-6)});
    } catch { /* ignore links and rotated files */ }
  }
  for (const {file, stat, key} of files.sort((a,b)=>b.stat.mtimeMs-a.stat.mtimeMs).slice(0,limit)) {
    const fd = fs.openSync(file,'r');
    try {
      const current = fs.fstatSync(fd);
      if (current.ino !== stat.ino || current.dev !== stat.dev || current.nlink !== 1 || !canonical(file)) continue;
      const length = Math.min(256*1024,current.size), data = Buffer.alloc(length);
      if (fs.readSync(fd,data,0,length,current.size-length) !== length) continue;
      const after = regular(file);
      if (!after || after.ino !== current.ino || after.dev !== current.dev || after.size !== current.size ||
          after.ctimeMs !== current.ctimeMs) continue;
      const lines = data.toString('utf8').split('\n');
      lines.pop(); // incomplete final row
      if (current.size > length) lines.shift();
      for (const line of lines.reverse()) {
        let row;
        try { row=JSON.parse(line); } catch { continue; }
        if (row?.sessionId !== key || row.entrypoint !== 'claude-vscode' ||
            row.isSidechain !== false || row.agentId || !['user','assistant'].includes(row.type)) continue;
        if (owner(row.cwd)) {
          const ended = row.type==='assistant' && ['end_turn','stop_sequence'].includes(row.message?.stop_reason);
          emit('Claude', key, Date.parse(row.timestamp), ended ? 'idle' : 'running-observed', row.cwd);
        }
        break;
      }
    } finally { fs.closeSync(fd); }
  }
}

function summaries(file) {
  if (!regular(file)) return [];
  const wal=regular(file+'-wal');
  if (!wal?.size) regular(file+'-shm');
  if (wal?.size && !regular(file+'-shm')) return [];
  if (regular(file+'-journal')?.size) return [];
  const url=pathToFileURL(file);
  if (!wal?.size) url.searchParams.set('immutable','1');
  const {DatabaseSync}=createRequire(import.meta.url)('node:sqlite');
  const db=new DatabaseSync(url.href,{readOnly:true,timeout:0});
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON');
    const table = name => db.prepare("SELECT 1 FROM sqlite_schema WHERE name=? AND type='table'").get(name);
    if (!table('conversation_summaries')) return [];
    const columns = new Set(db.prepare('PRAGMA table_info(conversation_summaries)').all().map(row=>row.name));
    const extra = ['spawner_conversation_id','killed','has_waiting_steps','not_fully_idle']
      .map(k=>columns.has(k)?k:'NULL AS '+k);
    const linked = table('conversation_parents') ?
      "EXISTS (SELECT 1 FROM conversation_parents p WHERE p.conversation_id=s.conversation_id AND p.parent_id!='')" : '0';
    return db.prepare('SELECT conversation_id, last_modified_time, status, parent_conversation_id, nesting_depth, non_top_level, '+
      'CASE WHEN length(workspace_uris)<=16384 THEN workspace_uris END AS uris, '+linked+' AS linked, '+extra.join(',')+
      ' FROM conversation_summaries s ORDER BY last_modified_time DESC LIMIT 500').all();
  } finally { db.close(); }
}

export function companionRuns(root, repos, env, filter, verified, id, now=Date.now()) {
  const home=env.USERPROFILE || env.HOME || homedir();
  const result=new Map(), blocked=new Set();
  const owner=dir=>{
    const real=verified(dir,root);
    return real && (repos.find(r=>!path.relative(r.dir,real)) || (!path.relative(root,real) && {name:null}));
  };
  function emit(agent,key,time,state,dir) {
    const repo=owner(dir);
    if (!repo || !Number.isFinite(time) || time>now+30000 || now-time>filter.hours*3600000) return;
    const runId=id(agent+':'+key.toLowerCase());
    if (result.get(runId)?.last >= new Date(time).toISOString()) return;
    if (state==='running-observed' && now-time>180000) state='observed';
    const last=new Date(time).toISOString();
    result.set(runId,{id:runId,agent,state,last,standalone:true,live:state==='running-observed',
      label:agent+' · '+runId.slice(-6),errors:[],children:[],plan:[],incomplete:true,
      repos:repo.name?[{name:repo.name,home:true}]:[],
      events:[{at:last,text:agent,type:state==='running-observed'?'agent.started':'agent.observed'}]});
  }
  const base=env.CLAUDE_CONFIG_DIR || path.join(home,'.claude');
  const dirs=new Set([root,...repos.map(r=>r.dir)].map(dir=>dir.replace(/[^a-z0-9]/gi,'-').toLowerCase()));
  const projects=path.join(base,'projects');
  try {
    if (canonical(projects)) {
      let remaining=32;
      for (const d of fs.readdirSync(projects,{withFileTypes:true})) {
        if (!d.isDirectory() || !dirs.has(d.name.toLowerCase())) continue;
        if (--remaining < 0) break;
        try { claude(path.join(projects,d.name),owner,emit,Math.min(filter.count,12)); } catch {}
      }
    }
  } catch { /* client absent */ }
  for (const source of ['antigravity','antigravity-cli']) {
    try {
      for (const row of summaries(path.join(home,'.gemini',source,'conversation_summaries.db'))) {
        const key=row.conversation_id;
        if (!uuid.test(key)) continue;
        const deny=()=>blocked.add(id('Antigravity:'+key.toLowerCase()));
        if (row.linked || row.parent_conversation_id || row.spawner_conversation_id || row.nesting_depth || row.non_top_level) { deny(); continue; }
        let dir;
        try {
          const urls=JSON.parse(row.uris);
          if (!Array.isArray(urls) || urls.length!==1) throw Error();
          const url=new URL(urls[0]);
          if (url.protocol!=='file:' || url.host) throw Error();
          dir=fileURLToPath(url);
          if (!owner(dir)) throw Error();
        } catch { deny(); continue; }
        const status=String(row.status).replace(/^CASCADE_RUN_STATUS_/,'');
        const state=row.killed || ['CANCELLED','CANCELED'].includes(status)?'cancelled':
          status==='FAILED'?'failed':row.has_waiting_steps || status==='WAITING_FOR_USER_INPUT'?'waiting':
          status==='IDLE' && !row.not_fully_idle?'idle':['RUNNING','IN_PROGRESS'].includes(status)?'running-observed':'observed';
        emit('Antigravity',key,Date.parse(row.last_modified_time),state,dir);
      }
    } catch { /* client absent or incompatible */ }
  }
  return [...result.values()].filter(r=>!blocked.has(r.id)).sort((a,b)=>b.last.localeCompare(a.last)).slice(0,filter.count);
}

const execute = promisify(execFile);
// Fixed host query; no folder, process arguments, titles or IDs cross the boundary.
export async function desktopStatus() {
  if (process.platform !== 'win32') return null;
  try {
    const shell=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
    const script = [
      "$ErrorActionPreference='Stop'",
      "$code = @(Get-Process -Name Code -ErrorAction SilentlyContinue)",
      "$window = @($code | Where-Object { $_.MainWindowHandle -ne 0 }).Count -gt 0",
      "$servers = @(Get-CimInstance Win32_Process -Filter \"Name='node.exe' OR Name='chrome-devtools-mcp.exe'\" | Where-Object { $_.Name -eq 'chrome-devtools-mcp.exe' -or $_.CommandLine -match '(?i)[\\\\/]chrome-devtools-mcp[\\\\/](build[\\\\/])?src[\\\\/]index\\.js' })",
      "[int]$window + 2 * [int]($servers.Count -gt 0)"
    ].join('; ');
    const {stdout}=await execute(shell,['-NoProfile','-NonInteractive','-Command',script],
      {windowsHide:true,timeout:6000,maxBuffer:1024});
    if (!/^[0-3]$/.test(stdout.trim())) return null;
    return {editor:!!(Number(stdout)&1), devtools:!!(Number(stdout)&2)};
  } catch { return null; }
}
