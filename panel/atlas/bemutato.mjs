import { translate } from './szotar.mjs';
import { attachments } from './limits.mjs';
import { serve, interact } from './felulet.mjs';
import { createDemo } from '../src/demo.mjs';
import { PanelController } from '../src/controller.mjs';
import { demoProject } from './projekt-nezet.mjs';

// A single controller owns a temporary demo. No live registration, user environment or process launch.
export async function preview() {
  const demo = createDemo();
  let controller, web, pending;
  function cleanup() {
    try { controller?.close(); } finally { demo.cleanup(); }
  }
  async function snapshot() {
    pending ??= controller.snapshot().then(demoProject).finally(() => { pending = undefined; });
    return pending;
  }
  try {
    controller = new PanelController({ config: demo.config, provenance: 'demo', demo, env: {},
      spawnImpl() { throw Error('Launch disabled'); } });
    await snapshot();
    web = await startPreview(snapshot);
  } catch (error) {
    cleanup();
    throw error;
  }
  let closing;
  return { ...web, close: () => closing ??= web.close().finally(async () => {
    try { await pending; } finally { cleanup(); }
  }) };
}

// Supplementary examples cover screens for which the Plus demo has no data.
// Keep the core snapshot immutable. Localise only the two known status formats in
// the built-in examples. Titles, review text and unknown log records are data.
function demoStatus(event) {
  if (event.type !== 'activity.reported') return event;
  const found = /^(Running|Completed) · (\d+) tool calls (\([^)]+\)) · (?:Partial session counters · cost unavailable|([\d,]+) tokens recorded · list-price equivalent (\$[0-9.]+) \(not a charge\))$/.exec(event.text);
  if (!found) return event;
  const [, state, count, tools, tokens, amount] = found;
  const detail = tokens
    ? [Number(tokens.replaceAll(',', '')).toLocaleString('hu-HU'), 'naplózott token', '·',
      'listaár szerinti becslés', amount, '(nem számlázott összeg)'].join(' ')
    : 'A munkamenet számlálói részlegesek, költségadat nincs.';
  return { ...event, text: (state === 'Running' ? 'Folyamatban' : 'Befejezve') + ' · ' + count + ' eszközhívás ' + tools + ' · ' + detail };
}

function startPreview(snapshot) {
  const now = Date.now(), ago = seconds => new Date(now - seconds * 1000).toISOString();
  function sample(lang) {
    const t = value => translate(value, lang);
    const name = t('Csillagtérkép'), label = t('A térkép jelmagyarázatának ellenőrzése');
    const thread = 'atlas-minta-01', at = ago(23), answer = t('**Elkészült az ellenőrzés.**\n\n- A térképen minden csillagkép neve olvasható.\n- A sötét és a világos téma egyaránt használható.\n\nKövetkező lépésként a mobilnézetet javaslom.');
    const helpers = ['Claude', 'Antigravity'].map(agent => ({ agent, outcome: 'ok' }));
    const runs = ['Codex', 'Antigravity'].map((agent, i) => ({
      id: 'minta-' + i, agent, label: i ? t('Színkontraszt vizsgálata') : label,
      parent: i ? 'minta-0' : null, ...(i ? {} : { thread, repos: [{ name, count: 8, last: at }] }),
      model: agent + t(' · minta'),
      state: i ? 'completed' : 'idle', start: ago(110 - i * 10), last: ago(23 + i * 9), end: ago(23 + i * 9),
      span: (87 - i * 19) * 1000, errors: [], children: [], plan: [], total: { inputTokens: 1320, outputTokens: 318, cacheReadInputTokens: 480 },
      events: [{ at: ago(23 + i * 9), type: 'agent.completed', text: t('Ellenőrzés befejezve') }]
    }));
    const report = { key: runs[0].id, label, thread, turn: 'bemutato', revision: '1', at, state: 'waiting', canSend: true };
    const task = { turn: report.turn, label, sender: t('Tervezés'), at: ago(110), last: at, ended: at, helpers,
      text: t('MAP-01 · Ellenőrizd a feliratokat mindkét témában.'), answer, state: 'done' };
    const members = { claude: null, antigravity: null, local: { name: 'qwen3.5:9b', kind: 'ollama' }, copilot: { kind: 'copilot', name: 'Copilot' } };
    const agents = build => Object.fromEntries(Object.entries(members).map(([id, member]) => [id, {
      member, read: !member, available: true, threads: [], files: [], ...build(id)
    }]));
    const repo = { name, branch: 'main' };
    const chat = { agents: agents(() => ({ repo, messages: [
      { id: 'a', from: 'user', text: t('Mit nézzek meg a térképen?'), at: ago(82) },
      { id: 'b', from: 'agent', text: t('Válts a **Megjelenés** menüben világos témára, majd ellenőrizd a csillagképek feliratait.'), at }
    ] })) };
    const folder = t('Mintaprojektek');
    const programs = [['editor', t('Szerkesztő'), t('A beállított szerkesztő.')],
      ['vscode', 'VS Code', t('A fent választott mappával nyílik meg.')],
      ['diag', t('Codex- és MCP-folyamatok'), t('Csak ellenőrzés. A részletek lent, folyamatazonosítóval.')]];
    const launch = { programs, ready: true, launcher: true, folder, projects: [name], checks: {},
      profiles: [{ id: 'safe-default', items: ['editor'] }, { id: 'workspace-only', items: ['vscode'] }, { id: 'diagnose-only', items: ['diag'] }, { id: 'full-local-stack', items: ['editor', 'vscode', 'diag'] }],
      choice: { items: ['editor', 'vscode', 'diag'], project: name }, seen: { at: now, can: {}, services: {}, tree: { hosts: [], net: [], rest: [] } } };
    const routes = new Map([
      ['GET /api/posta/list', { letters: [], agents: [], folder: t('Bemutató'), hidden: 0, unreadable: 0 }],
      ['GET /api/inditas/allapot', launch], ['POST /api/inditas/ellenoriz', launch],
      ['GET /api/jogok/repok', { own: name, repos: [repo] }],
      ['GET /api/jogok/state', { own: name, agents: agents(() => ({ repo: name })), log: [] }],
      ['GET /api/cseveges/state', chat], ['GET /api/szal/lista', { threads: [] }],
      ['GET /api/munkak/lista', { tasks: [task], missing: [] }],
      ['GET /api/helyi/allapot', { models: [members.local.name], folder: null }],
      ['POST /api/dontes/olvas', { ...report, answer, screenshot: attachments }]
    ]);
    return { name, routes, runs, report };
  }
  const hu = sample('hu'), en = sample('en');
  return serve(0, async (req, send, key) => {
    const english = /^en(?:[-,;]|$)/i.test(req.headers['accept-language'] ?? '');
    const { name, routes, runs, report } = english ? en : hu;
    req.resume();
    if (key === 'GET /api/state') {
      const source = await snapshot();
      const core = english ? source : { ...source, runs: source.runs.map(run =>
        ({ ...run, events: run.events.map(demoStatus) })) };
      return send(200, JSON.stringify({
        pendingWork: [report.turn],
        projects: [core, { id: 'atlas-example', label: name, runs, reviews: [] }],
        repos: [{ name, branch: "main" }], reports: [report]
      }));
    }
    if (!routes.has(key)) return send(403, '{"error":"preview"}');
    send(200, JSON.stringify(routes.get(key)));
  }, true);
}

if (import.meta.main) {
  const web = await preview();
  if (process.argv.includes('--check')) {
    try {
      const r = await fetch(web.origin + '/api/state', { headers: { Authorization: 'Bearer ' + web.token } });
      if (!r.ok) throw Error('HTTP ' + r.status);
      const [core] = (await r.json()).projects;
      if (core.id !== 'demo' || !core.runs.length || !core.reviews.length) throw Error('Sikertelen próba');
      console.log('ATLAS + Plus OK', core.runs.length, core.reviews.length);
    } finally { await web.close(); }
  } else {
    interact(web, 'ATLAS 2.2.13 · Kétnyelvű előnézet / Bilingual preview', process.argv.includes('--headless'));
  }
}
