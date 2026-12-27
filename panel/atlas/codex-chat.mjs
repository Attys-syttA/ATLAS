// A single user-initiated reply. No new thread, fork, shell, UI automation or automatic retry.
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline';
import { randomUUID, createHash } from 'node:crypto';
import { findNativeProgram } from '../../plugins/codex-on-crack/skills/crack/scripts/lib/external-lead.mjs';
import { loadPanelConfig } from '../src/config.mjs';
import { fileIdentity, isThreadId, verifySessionPathIdentity } from '../src/session-source.mjs';
import { validText } from './allapot.mjs';

export class ReplyError extends Error {
  constructor(code, status = 409) { super(code); this.code = code; this.status = status; }
}
const check = (ok, code) => { if (!ok) throw new ReplyError(code); };

// Explorer's PATH normally lacks Desktop's bundled CLI. Resolve the current
// user's registered Windows package without launching the graphical application.
async function codexProgram() {
  if (process.platform === 'win32') {
    const ps = path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe');
    try {
      const { stdout } = await promisify(execFile)(ps, ['-NoProfile', '-NonInteractive', '-Command',
        '[Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-AppxPackage -Name OpenAI.Codex).InstallLocation'],
      { windowsHide: true, timeout: 8000, maxBuffer: 8192 });
      const folder = stdout.trim().replace(/^\uFEFF/, '');
      if (path.isAbsolute(folder) && !/[\r\n]/.test(folder)) {
        const file = path.join(folder, 'app/resources/codex.exe');
        if (fs.statSync(file).isFile()) return file;
      }
    } catch { /* A standalone native CLI may be installed instead. */ }
  }
  return findNativeProgram('codex');
}
// Classify the CLI sign-in only. Never return the raw diagnostic (it may include a key suffix).
let probe, nextProbe = 0;
export function codexBilling(fresh = false) {
  if (fresh || Date.now() >= nextProbe) {
    nextProbe = Date.now() + 30000;
    probe = (async () => {
      try {
        const { stdout, stderr } = await promisify(execFile)(await codexProgram(), ['login', 'status'],
          { windowsHide: true, timeout: 5000, maxBuffer: 8192 });
        const status = (stdout + stderr).trim();
        if (/^Logged in using ChatGPT\b/i.test(status)) return 'plan';
        if (/^Logged in using (?:an? )?API key\b/i.test(status)) return 'key';
      } catch { /* Missing or unrecognised credentials. */ }
      return 'unknown';
    })();
  }
  return probe;
}
function same(a, b) {
  if (!a || !b) return false;
  const key = file => {
    const name = fs.realpathSync.native(file);
    return process.platform === 'win32' ? name.replace(/^\\\\\?\\/, '').toLowerCase() : name;
  };
  return key(a) === key(b);
}

// The installed app server must already allow the same or narrower access.
// Never set sandbox, approval policy, or configuration from client data.
function compatible(previous, current) {
  const policy = previous?.sandbox, now = current.sandbox;
  if (!policy || !now || typeof previous.policy !== 'string' || current.approvalPolicy !== previous.policy) return false;
  if (policy.type === 'danger-full-access') return ['dangerFullAccess', 'workspaceWrite', 'readOnly'].includes(now.type);
  if (!['workspace-write', 'read-only'].includes(policy.type) || (now.networkAccess && !policy.network_access)) return false;
  if (now.type === 'readOnly') return true;
  return policy.type === 'workspace-write' && now.type === 'workspaceWrite' &&
    (!policy.exclude_tmpdir_env_var || now.excludeTmpdirEnvVar) && (!policy.exclude_slash_tmp || now.excludeSlashTmp) &&
    (now.writableRoots ?? []).every(root => (policy.writable_roots ?? []).some(old => same(old, root)));
}

export async function resume(report, text, beforeStart, finish, executable) {
  executable ??= await codexProgram();
  check(executable && path.isAbsolute(executable), 'cli');
  const { thread: threadId, settings, file, root, turn } = report;
  check(same(settings?.cwd, root), 'scope');
  const child = spawn(executable, ['app-server'], {
    cwd: root, windowsHide: true, shell: false, stdio: ['pipe', 'pipe', 'ignore']
  });
  let pending, sequence = 0, active, stopped = false, ended;
  const write = data => child.stdin.write(JSON.stringify(data) + '\n');
  const close = reason => {
    if (stopped) return;
    stopped = true;
    if (pending) pending.reject(new ReplyError(reason));
    if (active) finish(reason);
    child.stdin.end();
    const timer = setTimeout(() => { if (child.exitCode === null) child.kill(); }, 5000);
    timer.unref();
    child.once('close', () => clearTimeout(timer));
  };
  const call = (method, params) => new Promise((resolve, reject) => {
    if (stopped) return reject(new ReplyError('offline'));
    const id = ++sequence;
    const timeout = setTimeout(() => close('timeout'), 30000);
    pending = { id, method, resolve, reject, timeout };
    write({ id, method, params });
  }).finally(() => { clearTimeout(pending?.timeout); pending = undefined; });
  child.on('error', () => close('cli'));
  child.on('close', () => close('offline'));
  child.stdin.on('error', () => close('offline'));
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  lines.on('error', () => close('offline'));
  lines.on('line', line => {
    if (stopped) return;
    let msg;
    try { msg = JSON.parse(line); } catch { return close('protocol'); }
    if (!msg || typeof msg !== 'object') return close('protocol');
    if (msg.method && msg.id != null) {
      // A server-side tool, permission or user-input request is never an approval from the panel.
      write({ id: msg.id, error: { code: -32601, message: 'Interactive request unavailable' } });
      return close('interactive');
    }
    if (pending && msg.id === pending.id) {
      if (msg.error || !msg.result) {
        const writer = pending.method === 'thread/resume' && msg.error?.code === -32600 &&
          msg.error.message === 'thread ' + threadId + ' already has an active writer';
        const stage = { initialize: 'initialize', 'thread/resume': 'resume', 'thread/read': 'metadata',
          'thread/turns/list': 'history', 'thread/queue/list': 'queueUnavailable' }[pending.method];
        pending.reject(new ReplyError(writer ? 'writer' : stage ?? 'protocol'));
      }
      else pending.resolve(msg.result);
    }
    if (msg.method === 'turn/completed' && msg.params?.threadId === threadId) {
      ended = msg.params.turn;
      if (active === ended?.id && active) close(ended.status === 'completed' ? 'done' : 'failed');
    }
  });
  try {
    await call('initialize', { clientInfo: { name: 'atlas', version: '1.0' }, capabilities: { experimentalApi: true } });
    write({ method: 'initialized', params: {} });
    let data, queue = false;
    try { data = await call('thread/resume', { threadId, excludeTurns: true }); }
    catch (e) {
      if (e.code !== 'writer') throw e;
      // Only the owner may start this turn. Never take its lock or change its settings.
      queue = true;
      data = await call('thread/read', { threadId, includeTurns: false });
    }
    check(data.thread?.id === threadId && same(data.thread.path, file) &&
      same(queue ? data.thread.cwd : data.cwd, root), 'scope');
    if (queue) {
      check(data.thread.canAcceptDirectInput !== false && !data.thread.ephemeral, 'scope');
      const current = await call('thread/queue/list', { threadId, limit: 1 });
      check(Array.isArray(current.data) && !current.data.length && !current.nextCursor, 'queueBusy');
    } else {
      check(data.thread.status?.type === 'idle', 'stale');
      check(compatible(settings, data), 'policy');
    }
    const page = await call('thread/turns/list', { threadId, limit: 1, sortDirection: 'desc', itemsView: 'notLoaded' });
    check(page.data?.[0]?.id === turn && page.data[0].status === 'completed', 'stale');
    const input = [{ type: 'text', text }];
    await beforeStart();
    if (queue) {
      const clientUserMessageId = randomUUID();
      const { queuedSubmission: saved } = await call('thread/queue/add', {
        threadId, clientUserMessageId, input
      });
      check(isThreadId(saved?.id) && saved.clientUserMessageId === clientUserMessageId &&
        Array.isArray(saved.input) && saved.input.length === input.length &&
        input.every((item, i) => saved.input[i]?.type === item.type &&
          (item.type === 'image' ? saved.input[i].url === item.url : saved.input[i].text === item.text)), 'protocol');
      close('queued');
      return { queued: clientUserMessageId };
    }
    const result = await call('turn/start', { threadId, input,
      ...(settings.model && { model: settings.model }), ...(settings.effort && { effort: settings.effort }),
      ...(settings.disabled?.length && { disabledPluginIds: settings.disabled }) });
    check(isThreadId(result.turn?.id) && result.turn.id !== turn && !stopped &&
      !['failed','interrupted'].includes(result.turn.status), 'protocol');
    active = result.turn.id;
    if (ended?.id === active) close(ended.status === 'completed' ? 'done' : 'failed');
    return active;
  } catch (error) {
    close('offline');
    throw error;
  }
}

const masks = [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, /\b(?:sk|rk|pk)-[A-Za-z0-9_-]{16,}/g, /\bgh[a-z]_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bAIza[A-Za-z0-9_-]{30,}/g, /\bxox[a-z]-[A-Za-z0-9-]{10,}/g, /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g];
export const masked = value => masks.reduce((s, re) => s.replace(re, m => '[kitakarva]' + '\n'.repeat((m.match(/\n/g) ?? []).length)), value);
const joined = content => (Array.isArray(content) ? content : []).map(c => /^(input_|output_)?text$/i.test(c?.type ?? '') && typeof c.text === 'string' ? c.text : /image/i.test(c?.type ?? '') ? '[kép]' : '').filter(Boolean).join('\n').trim();
// Texts that a client puts in the user's name, such as the project rules or the environment.
const injected = text => /^(<[a-z_]+[ >]|# AGENTS\.md)/i.test(text);

// Only completed, user-visible messages. Never expose tools or internal phases in the live pane.
function visibleMessage(e, expected) {
  const p = e?.payload, item = p?.item;
  if (e?.type !== 'event_msg' || p?.type !== 'item_completed' ||
      (expected && p.thread_id && p.thread_id !== expected)) return;
  const mine = item?.type === 'UserMessage';
  if (!mine && (item?.type !== 'AgentMessage' || ![undefined, null, 'commentary', 'final_answer'].includes(item.phase))) return;
  const text = joined(item.content);
  if (!text || (mine && injected(text))) return;
  return { from: mine ? 'user' : 'codex', at: e.timestamp ?? null, note: !mine && item.phase === 'commentary', text };
}


// Keep only byte ranges and the last turn's policy. The JSONL stays read-only.
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function reader(thread) {
  let offset = 0, ranges = new Map(), turn, settings, complete = false, clipped = false;
  let previous, skipping = false, rotation = 0;
  function accept(buf, pos) {
    if (!buf.length) return;
    let e;
    try { e = JSON.parse(buf.toString('utf8')); }
    catch { complete = false; turn = settings = null; clipped = true; return; }
    const p = e?.payload;
    if (!p || (p.thread_id && p.thread_id !== thread)) return;
    const message = visibleMessage(e, thread);
    if (message) {
      const key = p.item.id ? digest(p.item.id) : pos;
      ranges.delete(key);
      ranges.set(key, { pos, length: buf.length });
      if (ranges.size > 60) { ranges.delete(ranges.keys().next().value); clipped = true; }
    }
    if (e.type === 'event_msg' && p.type === 'task_started') {
      turn = isThreadId(p.turn_id) ? p.turn_id : null;
      complete = false; settings = null;
    }
    if (!turn || p.turn_id !== turn) return;
    if (e.type === 'turn_context') settings = { policy: p.approval_policy, sandbox: p.sandbox_policy,
      model: p.model, effort: p.effort, cwd: p.cwd, disabled: p.disabled_plugin_ids };
    if (e.type === 'event_msg' && ['task_complete','turn_aborted'].includes(p.type)) complete = p.type === 'task_complete';
  }
  return (entry, cursor) => {
    const { file, pinnedFile } = entry;
    const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
    try {
      const before = fs.fstatSync(fd, { bigint: true });
      check(fileIdentity(before) === pinnedFile, 'scope');
      verifySessionPathIdentity(file, before, before);
      const size = Number(before.size);
      if (size < offset || (previous && size <= previous.size && previous.mtime !== before.mtimeNs)) {
        ranges.clear(); offset = 0; clipped = complete = skipping = false; turn = settings = null; rotation++;
      }
      previous = { size, mtime: before.mtimeNs };
      function bytes(start, length) {
        const buf = Buffer.allocUnsafe(length);
        check(fs.readSync(fd, buf, 0, length, start) === length, 'stale');
        return buf;
      }
      const block = 8 * 1024 * 1024;
      if (offset < size) {
        const buf = bytes(offset, Math.min(block, size - offset));
        let at = 0, end;
        while ((end = buf.indexOf(10, at)) >= 0) {
          if (!skipping) accept(buf.subarray(at, end), offset);
          skipping = false; offset += end + 1 - at; at = end + 1;
        }
        if (!at && buf.length === block) {
          offset += block; skipping = clipped = true; complete = false; settings = turn = null;
        }
      }
      const pending = skipping || offset < size;
      const revision = digest([thread, pinnedFile, turn, settings, rotation, offset]);
      const state = { id: thread, cursor: revision, pending, busy: !!turn && !complete, clipped,
        canSend: !!(complete && !pending && settings && settings.cwd && settings.sandbox && settings.policy),
        full: settings?.sandbox?.type === 'danger-full-access' };
      if (cursor !== revision) {
        const rows = [];
        let remaining = 192 * 1024, source = 16 * 1024 * 1024;
        for (const { pos, length } of [...ranges.values()].reverse()) {
          if ((source -= length) < 0) { state.clipped = true; break; }
          const m = visibleMessage(JSON.parse(bytes(pos, length).toString('utf8')), thread);
          check(m, 'stale');
          m.text = masked(m.text);
          if ((remaining -= Buffer.byteLength(JSON.stringify(m)) + 1) < 0) { state.clipped = true; break; }
          rows.push(m);
        }
        state.messages = rows.reverse();
      }
      const after = fs.fstatSync(fd, { bigint: true });
      verifySessionPathIdentity(file, after, before);
      check(after.size === before.size && after.mtimeNs === before.mtimeNs, 'stale');
      return { state, report: { thread, turn, settings, root: entry.root, file } };
    } finally { fs.closeSync(fd); }
  };
}

export function registeredCodex(configPath, local, start = resume, billing = codexBilling) {
  const readers = new Map(), inFlight = new Set();
  function entries() {
    if (!fs.existsSync(configPath)) return [];
    const config = loadPanelConfig(configPath);
    const display = local.display();
    return config.sessions.filter(s => s.details && isThreadId(s.pinnedId) &&
      s.pinnedFile && s.identity?.role === 'host' && s.identity.id === s.pinnedId && s.identity.fileIdentity === s.pinnedFile &&
      !Object.hasOwn(display.hiddenSessions, s.id)).map(s => ({ ...s, stateDir: config.stateDir,
        root: config.workspaces.find(w => w.id === s.workspace).root,
        label: display.sessionLabels[s.id] || s.label }));
  }
  function lookup(thread, cursor) {
    const entry = entries().find(s => s.pinnedId === thread);
    check(entry, 'scope');
    if (readers.get(thread)?.id !== entry.pinnedFile) {
      if (readers.size >= 100) readers.delete(readers.keys().next().value);
      readers.set(thread, { id: entry.pinnedFile, read: reader(thread) });
    }
    const value = readers.get(thread).read(entry, cursor);
    const receipt = path.join(entry.stateDir, 'atlas-chat-' + digest([thread,value.report.turn]) + '.receipt');
    if (inFlight.has(thread) || fs.existsSync(receipt)) value.state.canSend = false;
    return { ...value, receipt };
  }
  return {
    billing,
    list: () => entries().map(s => ({ thread: s.pinnedId, label: s.label })),
    live: ({ thread, cursor }) => lookup(thread, cursor).state,
    async send({ thread, revision, draft, billing: shown }) {
      check(validText(draft) && typeof revision === 'string', 'invalid');
      check(masked(draft) === draft, 'sensitive');
      const { state, report, receipt } = lookup(thread, revision);
      check(state.canSend && state.cursor === revision, 'stale');
      inFlight.add(thread);
      try {
        check(['plan', 'key', 'unknown'].includes(shown) && shown === await billing(true), 'policy');
        const result = await start(report, draft, async () => {
          const latest = lookup(thread, revision);
          check(latest.state.cursor === revision && !latest.state.pending && latest.receipt === receipt &&
            latest.report.file === report.file && latest.report.root === report.root, 'stale');
          fs.mkdirSync(path.dirname(receipt), { recursive: true, mode: 0o700 });
          fs.writeFileSync(receipt, 'submitted', { flag: 'wx', mode: 0o600 });
        }, () => {});
        return { state: result.queued ? 'queued' : 'sent' };
      } finally { inFlight.delete(thread); }
    }
  };
}
