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
import { chatRoutes } from './chat-routes.mjs';
import { serve, interact, chatPath } from './felulet.mjs';

// The live dashboard and the control view share a verified controller.
// Only the existing core handles registration, launches and review decisions.
export async function registered(configPath = defaultConfigPath(), { openai = null, plan = openai ? null : planService(), codexChat = false, historyDir } = {}) {
  if (openai && plan) throw Error('Choose a single account mode');
  const { controller, local } = localPanelController(configPath);
  // Only the registered dashboard persists metadata. Demo and read-only profiles stay ephemeral.
  const cacheRoot = historyDir ?? (process.platform === 'win32' && process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'ATLAS-History')
    : path.join(os.homedir(), '.atlas-history'));
  controller.sessionObserver.historyCache = historyCache(cacheRoot, path.resolve(configPath));
  const codex = codexChat ? registeredCodex(configPath, local) : null;
  const chat = chatRoutes(plan, openai, codex);
  function close() {
    try { plan?.close(); openai?.close(); } finally { controller.close(); }
  }
  let pending;
  async function snapshot() {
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
    return { projects, reports: [], repos };
  }
  try {
    const web = await serve(0, async (req, send, key) => {
      if (chatPath(req.url)) return chat(req, send, key);
      req.resume();
      if (key !== 'GET /api/atlas') return send(403);
      pending ??= snapshot().finally(() => { pending = undefined; });
      send(200, JSON.stringify(await pending));
    }, 'registered', auth => createHandler({ controller, local, ...auth }), { codex, openai });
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
    web = await registered(values.config ? path.resolve(values.config) : defaultConfigPath(), {
      codexChat: values['codex-chat'], openai: values.openai ? apiConnection({ key }) : null
    });
    if (values.check) {
      try {
        const response = await fetch(web.origin + '/api/atlas', { headers: { Authorization: 'Bearer ' + web.token } });
        if (!response.ok || !Array.isArray((await response.json()).projects)) throw Error('Check failed');
        console.log('ATLAS · OK');
      } finally { await web.close(); }
    } else interact(web, 'ATLAS 2.2.12 · Vezérlőpult / Control Panel', values.headless);
  } catch {
    console.error('Ellenőrizd a panel beállításait. / Check the panel configuration. For API mode check the local budget and key.');
    process.exitCode = 1;
  }
}
