import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { validatePanelConfig } from '../src/config.mjs';
import { inspectSession, isThreadId } from '../src/session-source.mjs';
import { PanelController } from '../src/controller.mjs';
import { canonicalDirectory, readVerifiedSync } from '../src/paths.mjs';
import { isInsideRoot } from '../../plugins/codex-on-crack/skills/crack/scripts/lib/lead-protocol.mjs';
import { serve, interact } from './felulet.mjs';
import { projectRows, parseHead } from './projekt-nezet.mjs';

// No search for sessions, credentials, registrations or neighbouring repositories.
// Only HEAD and the optional, explicitly supplied session are read.
function branch(root) {
  try {
    const file = path.join(root, '.git', 'HEAD');
    if (!fs.lstatSync(path.dirname(file)).isDirectory()) return null;
    const { data } = readVerifiedSync([root], file, { exact: file, singleLink: true, maxBytes: 4096 });
    return parseHead(data.toString('utf8'))?.name ?? null;
  } catch { return null; }
}

// The session observer checks the registered file and workspace on each poll.
// A fixed label prevents title lookup in the user's separate session index.
class InputError extends Error {}

function selectedSession(file, root) {
  let identity;
  try { identity = inspectSession(file, root); }
  catch (error) {
    if (error.code === 'source_workspace')
      throw new InputError('A napló másik munkamappához tartozik. / The log belongs to another workspace.');
    throw new InputError('Ellenőrizd a Codex-napló útvonalát és fejlécét. / Check the Codex log path and header.');
  }
  if (!identity) throw new InputError('A napló nem található. / Log file not found.');
  if (!isThreadId(identity.id)) throw new InputError('Hibás szálazonosító a naplóban. / Invalid thread ID in the log.');
  return { id: 'selected-log', label: 'Codex', file, workspace: 'selected', details: false,
    sessionId: identity.id, fileIdentity: identity.fileIdentity };
}

const eventKinds = new Set(['agent.created', 'agent.started', 'agent.returned', 'agent.cancelled',
  'agent.failed', 'model.observed', 'plan.updated', 'review.accepted', 'tool.started', 'tool.finished']);
const instant = value => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;

// Keep the standard panel shape, without passing log-derived free text to the browser.
function statusOnly(run, name) {
  const { id, agent, label, state, errors, start, last, span, counts, total, incomplete } = run;
  const events = [];
  for (const { type, at } of run.events) {
    if (!eventKinds.has(type) || !instant(at)) continue;
    const text = type.startsWith('tool.') ? 'Tool ' + type.slice(5) : type.replaceAll('.', ' · ');
    events.push({ type, at: instant(at), text });
  }
  return { id, agent, label, state, errors, start: instant(start), last: instant(last), span, counts,
    total, incomplete, events, plan: [], children: [], repos: [{ name, home: true }],
    historyIndex: ['unavailable', 'unreadable'].includes(state) ? undefined : run.historyIndex };
}

export async function workspace(folder, label = '', file = '') {
  if (!path.isAbsolute(folder) || folder.split(/[\\/]/).includes('..'))
    throw new InputError('Add meg a mappa teljes útját. / Enter the full folder path.');
  let stat;
  try { stat = fs.lstatSync(folder); }
  catch (error) {
    if (error.code === 'ENOENT') throw new InputError('A mappa nem létezik. / The folder does not exist.');
    throw new InputError('A mappa nem érhető el. / The folder is inaccessible.');
  }
  if (!stat.isSymbolicLink() && !stat.isDirectory()) throw new InputError('Ez nem mappa. / This is not a folder.');
  const root = canonicalDirectory(folder);
  // Accept a different drive-letter case, but never follow an alias or junction.
  const resolved = path.resolve(folder);
  const samePath = process.platform === 'win32' && /^[A-Za-z]:/.test(resolved)
    ? root === resolved[0].toUpperCase() + resolved.slice(1) || root === resolved[0].toLowerCase() + resolved.slice(1)
    : root === resolved;
  if (stat.isSymbolicLink() || !samePath)
    throw new InputError('Hivatkozás vagy eltérő útvonal. Add meg a mappa eredeti helyét. / Linked or non-canonical path. Use the original folder.');
  const temp = fs.realpathSync(os.tmpdir());
  if (isInsideRoot(root, temp))
    throw new InputError('A mappa túl tág, tartalmazza az ideiglenes tárat. / This folder is too broad. It contains temporary storage.');
  const name = label.trim() || path.basename(root);
  if (!name || name.length > 80 || /[\u0000-\u001f\u007f\\/\u202a-\u202e\u2066-\u2069]/u.test(name))
    throw new InputError('A megjelenített név legfeljebb 80 karakter lehet, perjelek és vezérlőjelek nélkül. / Use a display name of up to 80 characters without slashes or control characters.');
  const pin = file => {
    const s = fs.lstatSync(file, { bigint: true });
    if (!s.isDirectory() || fs.realpathSync(file) !== file) throw Error('Folder unavailable');
    return [s.dev, s.ino].join('/');
  };
  const expected = pin(root);
  const sessions = file === '' ? [] : [selectedSession(file, root)];
  const stateDir = fs.mkdtempSync(path.join(temp, 'atlas-empty-'));
  const storage = pin(stateDir);
  let controller, web, closing;
  const cleanup = () => {
    controller?.close();
    if (pin(stateDir) !== storage) throw Error('Storage changed');
    fs.rmSync(stateDir, { recursive: true });
  };
  function verify() {
    if (pin(root) !== expected || pin(stateDir) !== storage) throw Error('Folder changed');
  }
  async function snapshot() {
    verify();
    const result = await controller.snapshot();
    verify();
    if (result.provenance !== 'real' || result.launchEnabled || result.sourceProblem ||
        result.runs.length !== sessions.length || result.runs.some(run =>
          run.id !== sessions[0].id || run.workspaceId !== 'selected' || run.kind !== 'session') ||
        result.reviews.length || result.profiles.length ||
        result.workspaces.length !== 1 || result.workspaces[0].id !== 'selected') throw Error('Unexpected records');
    const projects = projectRows(result, { hiddenSessions: {}, workspaceLabels: {}, sessionLabels: {} },
      controller.sessionObserver.tails);
    projects[0].runs = projects[0].runs.map(run => statusOnly(run, name));
    return { projects, reports: [], repos: [{ name, branch: branch(root) }] };
  }
  try {
    const { ok, config } = validatePanelConfig({ schemaVersion: 1, stateDir, sessions,
      workspaces: [{ id: 'selected', label: name, root }], launch: { enabled: false } });
    if (!ok) throw Error('Invalid profile');
    controller = new PanelController({ config, provenance: 'real', env: {}, doctor: () => ({}),
      spawnImpl() { throw Error('Disabled'); } });
    const initial = await snapshot();
    if (initial.projects[0].runs.some(r => ['unavailable', 'unreadable'].includes(r.state))) throw Error('Log unavailable');
    // Multiple open tabs must never advance the same reader concurrently.
    let pending;
    const current = () => pending ??= snapshot().finally(() => { pending = undefined; });
    web = await serve(0, async (req, send, key) => {
      req.resume();
      if (key === 'GET /api/state') return send(200, JSON.stringify(await current()));
      if (key === 'GET /api/munkak/lista') return send(200, '{"tasks":[],"missing":[]}');
      if (key === 'GET /api/posta/list') return send(200, '{"letters":[],"agents":[],"hidden":0,"unreadable":0}');
      return send(403, '{"error":"preview"}');
    }, 'workspace');
  } catch (e) { cleanup(); throw e; }
  return { ...web, close: () => closing ??= web.close().finally(cleanup) };
}

if (import.meta.main) {
  const check = process.argv.includes('--check'), headless = process.argv.includes('--headless');
  const args = process.argv.slice(2).filter(x => !['--headless', '--check'].includes(x));
  let test, web;
  try {
    if (check && !args.length) args.push(test = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-check-')));
    if (!args.length && !headless) {
      const prompt = createInterface({ input: process.stdin, output: process.stdout });
      try {
        args.push((await prompt.question('Munkamappa teljes útja / Full workspace path > ')).trim().replace(/^"(.*)"$/, '$1'));
        args.push(await prompt.question('Megjelenített név (Enter = mappanév) / Display name (Enter = folder name) > '));
        args.push((await prompt.question('Codex .jsonl teljes útja (Enter = kihagyás) / Full log path (Enter = skip) > '))
          .trim().replace(/^"(.*)"$/, '$1'));
      } finally { prompt.close(); }
    }
    if (!args[0] || args.length > 3) throw new InputError('Adj meg egy munkamappát, majd szükség esetén nevet és naplót. / Enter a workspace, then an optional name and log.');
    web = await workspace(...args);
    if (check) {
      const response = await fetch(web.origin + '/api/state', { headers: { Authorization: 'Bearer ' + web.token } });
      if (!response.ok || (await response.json()).projects[0].id !== 'selected') throw Error('Check failed');
      console.log('ATLAS · workspace OK');
    } else interact(web, 'ATLAS 2.2.10 · Saját mappa / My workspace', headless);
  } catch (error) {
    console.error(error instanceof InputError ? error.message : 'A próba nem indítható. Ellenőrizd a hozzáférést. / Could not start the preview. Check access.');
    process.exitCode = 1;
  } finally {
    if (check) await web?.close();
    if (test) fs.rmdirSync(test);
  }
}
