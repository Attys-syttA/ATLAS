import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import https from 'node:https';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { apiModels, apiRequest, apiReply, historyPairs } from './allapot.mjs';

// Microdollars, integer arithmetic throughout. No calendar reset or credits for caching.
// Standard text only. Review against https://developers.openai.com/api/docs/pricing/
// before enabling. Only the fixed text envelope below qualifies for this reserve.
export const ceiling = 95_000_000;
// No files, tools or server-side conversation references. The 64 KiB JSON
// includes all 13 messages at most. Reserve the entire standard short tier
// (over four times the wire bytes in tokens) plus the full output allowance.
const maxInput = 272_000;
const maxPayloadBytes = 64 * 1024;
const prices = new Map([
  ['gpt-6.3-astra', { input: 8, output: 40 }],
  ['gpt-6.2-sol', { input: 2, output: 10 }]
]);
const file = path.join(os.homedir(), '.atlas-openai', 'budget.sqlite');
const valid = n => Number.isSafeInteger(n) && n > 0;
const fail = code => { throw new ApiError(code); };
export class ApiError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export function initialiseBudget(cents, target = file) {
  if (!valid(cents) || cents * 10000 > ceiling) fail('limit');
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  fs.closeSync(fs.openSync(target, 'wx', 0o600));
  const db = new DatabaseSync(target);
  try {
    db.exec(`CREATE TABLE budget (id INTEGER PRIMARY KEY CHECK(id=1), cap INTEGER NOT NULL) STRICT;
      CREATE TABLE charges (id TEXT PRIMARY KEY, amount INTEGER NOT NULL CHECK(amount>0),
        held INTEGER NOT NULL CHECK(held IN (0,1))) STRICT;`);
    db.prepare('INSERT INTO budget VALUES (1,?)').run(cents * 10000);
  } finally { db.close(); }
}

function balance(db) {
  const cap = db.prepare('SELECT cap FROM budget WHERE id=1').get()?.cap;
  const { used, held } = db.prepare('SELECT coalesce(sum(amount),0) used, coalesce(sum(held*amount),0) held FROM charges').get();
  if (!valid(cap) || cap > ceiling || !Number.isSafeInteger(used) || used < 0 || used > cap ||
      !Number.isSafeInteger(held) || held < 0 || held > used) fail('ledger');
  return { cap, remaining: cap - used, held };
}

function ledger(target, op) {
  const stat = fs.lstatSync(target);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size === 0) fail('ledger');
  const db = new DatabaseSync(target, { timeout: 1000 });
  try {
    db.exec('PRAGMA synchronous=FULL; BEGIN IMMEDIATE');
    const result = op(db, balance(db));
    db.exec('COMMIT');
    return result;
  } finally { db.close(); } // Closing rolls back an unfinished transaction.
}

function settlement(data, model, limit) {
  const u = data?.usage, p = prices.get(model);
  if (!u || typeof data.model !== 'string' ||
      (data.model !== model && !(data.model.startsWith(model) && /^-\d{4}-\d{2}-\d{2}$/.test(data.model.slice(model.length)))) ||
      (data.service_tier != null && data.service_tier !== 'default') ||
      !valid(u.input_tokens) || u.input_tokens > maxInput || !valid(u.output_tokens) ||
      u.output_tokens > limit || u.total_tokens !== u.input_tokens + u.output_tokens) fail('uncertain');
  return u.input_tokens * p.input + u.output_tokens * p.output;
}

// A single POST to a fixed origin. No redirects, SDK retries, tools or client-supplied headers.
export function postResponse(payload, key, signal, request = https.request) {
  return new Promise((resolve, reject) => {
    const abort = () => reject(new ApiError('uncertain'));
    const req = request('https://api.openai.com/v1/responses', {
      method: 'POST', agent: false, signal, headers: {
        Authorization: 'Bearer ' + key, 'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, res => {
      res.on('error', abort);
      if (res.statusCode !== 200) { res.destroy(); return abort(); }
      const chunks = [];
      let size = 0;
      res.on('data', chunk => {
        if ((size += chunk.length) > 1024 * 1024) { res.destroy(); abort(); }
        else chunks.push(chunk);
      });
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch { abort(); }
      });
      res.on('close', () => { if (!res.complete) abort(); });
    });
    req.on('error', abort);
    req.end(payload);
  });
}

export function apiConnection({ key, target = file, transport = postResponse, now = Date.now }) {
  if (typeof key !== 'string' || !/^sk-[A-Za-z0-9_-]{16,512}$/.test(key)) fail('key');
  const stop = new AbortController();
  const quotes = new Map();
  function status() {
    if (stop.signal.aborted) fail('closed');
    return ledger(target, (_, state) => state);
  }
  status();
  function quote({ model, pairs, draft }) {
    if (!apiModels.includes(model) || !prices.has(model) || !Array.isArray(pairs) || pairs.length > historyPairs) fail('input');
    let body;
    try { body = apiRequest(model, pairs, draft); } catch { fail('input'); }
    const payload = JSON.stringify(body);
    if (Buffer.byteLength(payload) > maxPayloadBytes) fail('size');
    const p = prices.get(model);
    const reserve = maxInput * p.input + body.max_output_tokens * p.output;
    const state = status();
    if (reserve > state.remaining) fail('limit');
    const id = randomUUID();
    for (const [k,v] of quotes) if (now() >= v.until) quotes.delete(k);
    if (quotes.size >= 16) quotes.delete(quotes.keys().next().value);
    quotes.set(id, { until: now() + 60_000, payload, model, reserve, limit: body.max_output_tokens });
    return { ...state, id, reserve, request: body };
  }
  async function send({ id, confirm }) {
    const q = quotes.get(id);
    if (!q || stop.signal.aborted || now() >= q.until || confirm !== true) fail('confirm');
    quotes.delete(id);
    ledger(target, (db, state) => {
      if (q.reserve > state.remaining) fail('limit');
      db.prepare('INSERT INTO charges VALUES (?,?,1)').run(id, q.reserve);
    });
    try {
      const data = await transport(q.payload, key, AbortSignal.any([stop.signal, AbortSignal.timeout(90_000)]));
      const reply = apiReply(data);
      if (!reply) fail('uncertain');
      const amount = settlement(data, q.model, q.limit);
      if (amount > q.reserve) fail('uncertain');
      const state = ledger(target, db => {
        const res = db.prepare('UPDATE charges SET amount=?,held=0 WHERE id=? AND held=1 AND amount=?').run(amount, id, q.reserve);
        if (res.changes !== 1) fail('uncertain');
        return balance(db);
      });
      return { ...reply, amount, ...state };
    } catch { fail('uncertain'); } // Keep the reservation even on an ambiguous disconnect.
  }
  return { status, quote, send, close() { stop.abort(); quotes.clear(); } };
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 4 || process.argv[2] !== 'init' || !/^[1-9]\d{0,3}$/.test(process.argv[3])) fail('input');
    initialiseBudget(Number(process.argv[3]));
    console.log('ATLAS · A helyi keret elkészült. API-hívás nem történt.');
  } catch {
    console.error('Nem hozható létre a keret. Használat: node openai-api.mjs init 9500 (USD-cent). Meglévő keretet nem írunk felül.');
    process.exitCode = 1;
  }
}
