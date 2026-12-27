// Optional, disposable checkpoints. The authorised log remains the only source of text.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { deflateRaw, inflateRaw } from 'node:zlib';
import { promisify } from 'node:util';
import { fileIdentity } from './session-source.mjs';
import { readVerifiedSync } from './paths.mjs';
import { protectPrivateDirectorySync } from '../../plugins/codex-on-crack/skills/crack/scripts/lib/private-storage.mjs';
import { SLOTS } from '../../plugins/codex-on-crack/skills/crack/viewer/src/tail.mjs';
import { validateEvent } from '../../plugins/codex-on-crack/skills/crack/viewer/src/model.mjs';

const encode = promisify(deflateRaw), decode = promisify(inflateRaw);
const MiB = 1024 * 1024;
const MAX_FILE = 4 * MiB, MAX_RAW = 48 * MiB, MAX_TOTAL = 24 * MiB;
const hash = data => createHash('sha256').update(data).digest('hex');
const valid = n => Number.isSafeInteger(n) && n >= 0;
const check = ok => { if (!ok) throw Error('Invalid history checkpoint'); };

// At most three short reads, independent of the file size. Codex logs are append-only.
// Keep the original mtime as an additional check for same-size rewrites.
async function anchor(handle, offset) {
  const sha = createHash('sha256');
  const size = Math.min(4096, offset);
  const bytes = Buffer.alloc(size);
  for (const pos of new Set([0, Math.floor((offset - size) / 2), offset - size])) {
    check((await handle.read(bytes, 0, size, pos)).bytesRead === size);
    sha.update(bytes);
  }
  check(bytes[size - 1] === 10);
  return sha.digest('hex');
}

function storage(dir, create) {
  if (create && !fs.existsSync(dir)) {
    const parent = path.dirname(dir);
    check(fs.realpathSync.native(parent) === parent);
    fs.mkdirSync(dir, { mode: 0o700 });
  }
  const stat = fs.lstatSync(dir);
  check(stat.isDirectory() && fs.realpathSync.native(dir) === dir);
  if (process.getuid) check(stat.uid === process.getuid() && !(stat.mode & 0o077));
  protectPrivateDirectorySync(dir);
}

function commit(dir, file, blob) {
  storage(dir, true);
  const tmp = file + '.' + randomUUID() + '.tmp';
  const fd = fs.openSync(tmp, 'wx', 0o600);
  try {
    try { fs.writeFileSync(fd, blob); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, { force: true }); }

  // Only evict our own oldest checkpoint files. Ignore unrelated files and links.
  let total = 0;
  const files = [];
  for (const name of fs.readdirSync(dir)) {
    if (/^[a-f0-9]{64}\.idx\.[a-f0-9-]{36}\.tmp$/.test(name)) {
      const partial = path.join(dir, name);
      const old = fs.lstatSync(partial, { throwIfNoEntry: false });
      if (old?.isFile() && old.nlink === 1 && old.mtimeMs < Date.now() - 86400000) fs.unlinkSync(partial);
      continue;
    }
    if (!/^[a-f0-9]{64}\.idx$/.test(name)) continue;
    const target = path.join(dir, name);
    const st = fs.lstatSync(target, { throwIfNoEntry: false });
    if (!st?.isFile() || st.nlink !== 1) continue;
    files.push({ target, st });
    total += st.size;
  }
  let remaining = files.length;
  for (const { target, st } of files.sort((a, b) => a.st.mtimeMs - b.st.mtimeMs)) {
    if (total <= MAX_TOTAL && remaining <= 256) break;
    if (target === file) continue;
    fs.unlinkSync(target);
    total -= st.size;
    remaining--;
  }
}

function projection(adapter) {
  // Save only metadata-mode events and the parser's deduplication state.
  // Never serialize the adapter, pending fragments, spawn arguments or raw log records.
  check(!adapter.details && !adapter.normalized && !adapter.errors);
  const { id, parent, model, codexTotals, events, completed, calls, responses } = adapter;
  check(events.length <= 160000 && completed.size <= 200000 && calls.size <= 10000);
  // Malformed IDs or call names may themselves contain arbitrary source data.
  for (const key of completed) check(typeof key === 'string' && /^[a-f0-9]{20}$/.test(key));
  for (const [key, call] of calls) check(typeof key === 'string' && /^[a-f0-9]{20}$/.test(key) &&
    typeof call.name === 'string' && /^[a-zA-Z0-9_ -]{1,160}$/.test(call.name));
  return { id, parent, model, codexTotals, events, completed: [...completed],
    calls: Array.from(calls, ([key, call]) => [key, call.name]),
    responses: [...(responses ?? [])] };
}

function restore(tail, doc, id) {
  const { line, offset, count, ranges, state } = doc;
  check(valid(line) && line > 0 && valid(count) && count <= line && state.id === id);
  check(ranges.length === 2 * Math.min(count, SLOTS));
  const ring = count ? new Float64Array(2 * SLOTS) : null;
  let end = 0;
  for (let i = 0; i < ranges.length; i += 2) {
    const start = ranges[i], len = ranges[i + 1];
    check(valid(start) && valid(len) && len > 0 && start >= end && start + len < offset);
    end = start + len + 1;
    const slot = ((count - ranges.length / 2 + i / 2) % SLOTS) * 2;
    ring[slot] = start;
    ring[slot + 1] = len;
  }
  const { parent, model, codexTotals, events } = state;
  check(Array.isArray(events) && events.length && events[0].agentId === id);
  for (const event of events) validateEvent(event);
  const calls = new Map(state.calls.map(([key, name]) => [key, { name, args: {} }]));
  const completed = new Set(state.completed), responses = new Map(state.responses);
  // No mutations until the entire checkpoint has passed validation.
  Object.assign(tail.adapter, { id, parent, model, codexTotals, events, calls, completed, responses, seq: line });
  Object.assign(tail, { offset, line, summaryCount: count, ranges: ring, restoredOffset: offset });
}

export function historyCache(directory, scope = '') {
  const dir = path.resolve(directory);
  return {
    open(source, workspace, identity) {
      const key = hash(JSON.stringify([scope, source, workspace]));
      const file = path.join(dir, key + '.idx');
      let saved = 0, nextSave = 0;
      return {
        async restore(tail, handle, stat) {
          saved = nextSave = 0;
          if (!identity() || !fs.existsSync(file)) return;
          storage(dir, false);
          const { data } = readVerifiedSync([dir], file, { exact: file, singleLink: true, maxBytes: MAX_FILE });
          const payload = data.subarray(64);
          check(hash(payload) === data.subarray(0, 64).toString('ascii'));
          const doc = JSON.parse((await decode(payload, { maxOutputLength: MAX_RAW })).toString('utf8'));
          check(doc.version === 1 && doc.key === key && doc.identity === fileIdentity(stat));
          check(valid(doc.offset) && doc.offset > 0 && doc.offset <= doc.size && valid(doc.size));
          check(doc.size <= Number(stat.size) && (doc.size < Number(stat.size) || doc.modified === String(stat.mtimeNs)));
          check(doc.anchor === await anchor(handle, doc.offset));
          restore(tail, doc, identity());
          saved = doc.offset;
        },
        async save(tail, handle, stat) {
          const offset = tail.offset - tail.pending.length;
          if (!offset || offset === saved || tail.adapter.errors || !identity() ||
              tail.adapter.id !== identity() || Date.now() < nextSave) return;
          // Avoid disk churn for small sessions or rapidly appended tool streams.
          if (!tail.summaryCount && offset < MiB) return;
          nextSave = Date.now() + 30000;
          const ranges = [];
          for (let i = tail.historyIndex.retained - 1; i >= 0; i--) {
            const range = tail.summaryRange(i);
            ranges.push(range.offset, range.length);
          }
          const doc = { version: 1, key, identity: fileIdentity(stat), modified: String(stat.mtimeNs),
            size: Number(stat.size), offset, line: tail.line, count: tail.summaryCount, ranges,
            anchor: await anchor(handle, offset), state: projection(tail.adapter) };
          const raw = JSON.stringify(doc);
          check(Buffer.byteLength(raw) <= MAX_RAW);
          const blob = await encode(raw, { level: 2, maxOutputLength: MAX_FILE - 64 });
          const latest = await handle.stat({ bigint: true });
          check(latest.size >= stat.size && (latest.size !== stat.size || latest.mtimeNs === stat.mtimeNs));
          commit(dir, file, Buffer.concat([Buffer.from(hash(blob)), blob]));
          saved = offset;
        }
      };
    }
  };
}
