import { desktopStatus } from './companions.mjs';
import os from 'node:os';
import { historyCache } from '../src/history-cache.mjs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { localPanelController, defaultConfigPath } from '../src/cli.mjs';
import { createHandler } from '../src/http.mjs';
import { projectRows } from './projekt-nezet.mjs';
import { registeredCodex } from './codex-chat.mjs';
import { planService } from './chatgpt-plan.mjs';
import { apiConnection, initialiseBudget } from './openai-api.mjs';
import { threadFilter } from '../src/preferences.mjs';
import { discovery } from './discovery.mjs';
import { body, chatRoutes } from './chat-routes.mjs';
import { serve, interact, chatPath } from './felulet.mjs';

// The live dashboard and the control view share a verified controller.
// Only the existing core handles registration, launches and review decisions.
export async function registered(configPath, { env = process.env, openai = null, plan = openai ? null : planService(), codexChat = false, historyDir } = {}) {
  if (openai && plan) throw Error('Choose a single account mode');
  // An explicitly supplied profile is a request to open it. A normal startup
  // must not even load a registration left behind by a different installation.
  let manual = !!configPath, folder = null, core, gateway, revision = 0;
  configPath ??= defaultConfigPath(env);
  // Only the registered dashboard persists metadata. Demo and read-only profiles stay ephemeral.
  const cacheRoot = historyDir ?? (process.platform === 'win32' && process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'ATLAS-History')
    : path.join(os.homedir(), '.atlas-history'));
  const filter = threadFilter(path.resolve(env.LOCALAPPDATA || os.homedir(), '.atlas-public'));
  function openManual() {
    if (core) return;
    core = localPanelController(configPath, { env });
    core.controller.sessionObserver.historyCache = historyCache(cacheRoot, path.resolve(configPath));
    if (codexChat) chat = chatRoutes(plan, openai, registeredCodex(configPath, core.local));
  }
  let chat = chatRoutes(plan, openai, null);
  if (manual) openManual();
  function close() {
    folder?.close();
    try { plan?.close(); openai?.close(); } finally { core?.controller.close(); }
  }
  async function change(req, send) {
    try {
      const doc = await body(req, ['folder', 'manual', 'companions']);
      const companions = doc.companions === true;
      if ('companions' in doc && (typeof doc.companions !== 'boolean' || typeof doc.folder !== 'string')) throw Error();
      delete doc.companions;
      if (Object.keys(doc).length !== 1 || !(doc.manual === true || doc.folder === null ||
        (typeof doc.folder === 'string' && doc.folder.length > 0 && doc.folder.length <= 4096))) throw Error();
      const next = doc.folder ? discovery(doc.folder, env, companions) : null;
      if (doc.manual) openManual();
      folder?.close();
      folder = next;
      manual = doc.manual === true;
      revision++;
      pending = null;
      send(200);
    } catch { send(400); }
  }
  let pending, desktop;
  async function snapshot(refresh) {
    if (folder) return folder.snapshot(refresh, filter.value);
    if (!manual) return { projects: [], reports: [], repos: [] };
    const { controller, local } = core;
    const data = await controller.snapshot();
    if (data.sourceProblem) throw Error('Source unavailable');
    const projects = projectRows(data, local.display(), controller.sessionObserver.tails);
    const used = new Set();
    const repos = projects.map(({ id, label, runs }) => {
      let name = label;
      while (used.has(name)) name += ' · ' + id;
      used.add(name);
      for (const run of runs) run.repos = [{ name, home: true }];
      return { id, name };
    });
    return { projects, reports: [], repos, manual: true };
  }
  try {
    const web = await serve(0, async (req, send, key) => {
      if (req.url === '/api/thread-filter') {
        const before = filter.value;
        await filter.handle(req, send, body);
        if (before !== filter.value) { revision++; pending = null; }
        return;
      }
      if (key === 'POST /api/desktop-status') {
        try { await body(req, []); } catch { return send(400); }
        desktop ??= desktopStatus().finally(() => { desktop = null; });
        return send(200, JSON.stringify({ status: await desktop }));
      }
      if (key === 'POST /api/folder') return change(req, send);
      if (chatPath(req.url)) {
        if (!manual && /^\/api\/(codex|szal)\//.test(req.url)) return send(403);
        return chat(req, send, key);
      }
      req.resume();
      if (key !== 'GET /api/atlas') return send(403);
      const start = revision;
      pending ??= snapshot(req.headers['x-atlas-refresh'] === '1').finally(() => { if (revision === start) pending = null; });
      try {
        const data = await pending;
        if (revision !== start) return send(409);
        send(200, JSON.stringify(data));
      } catch {
        if (revision !== start) return send(409);
        if (!folder) throw Error('Source unavailable');
        folder.close();
        folder = null;
        revision++;
        send(200, JSON.stringify({ projects: [], repos: [], reports: [], revoked: true }));
      }
    }, 'registered', auth => {
      const assetsOnly = createHandler(auth);
      return (req, res) => {
        if (!manual) return assetsOnly(req, res);
        gateway ??= createHandler({ ...core, ...auth });
        return gateway(req, res);
      };
    }, { codex: codexChat, openai });
    return { ...web, close() {
      plan?.interrupt?.();
      return web.close().finally(close);
    } };
  } catch (error) {
    close();
    throw error;
  }
}

if (import.meta.main) {
  let web;
  try {
    const { values } = parseArgs({ options: {
      'codex-chat': { type: 'boolean' }, openai: { type: 'boolean' }, 'init-budget-cents': { type: 'string' },
      config: { type: 'string' }, headless: { type: 'boolean' }, check: { type: 'boolean' }
    } });
    const key = values.openai ? process.env.ATLAS_OPENAI_API_KEY : undefined;
    delete process.env.ATLAS_OPENAI_API_KEY;
    if (values['init-budget-cents'] !== undefined) {
      if (Object.keys(values).length !== 1 || !/^[1-9][0-9]{0,3}$/.test(values['init-budget-cents'])) throw Error();
      initialiseBudget(Number(values['init-budget-cents']));
      console.log('ATLAS · OK');
      process.exit(0);
    }
    web = await registered(values.config ? path.resolve(values.config) : undefined, {
      codexChat: values['codex-chat'], openai: values.openai ? apiConnection({ key }) : null
    });
    if (values.check) {
      try {
        const response = await fetch(web.origin + '/api/atlas', { headers: { Authorization: 'Bearer ' + web.token } });
        if (!response.ok || !Array.isArray((await response.json()).projects)) throw Error('Check failed');
        console.log('ATLAS · OK');
      } finally { await web.close(); }
    } else interact(web, 'ATLAS 2.2.29 · Vezérlőpult / Control Panel', values.headless);
  } catch {
    console.error('Ellenőrizd a panel beállításait. / Check the panel configuration. For API mode check the local budget and key.');
    process.exitCode = 1;
  }
}
