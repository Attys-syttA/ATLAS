import { tr, uiLocale, loading } from './allapot.mjs';
import { eventText, home } from './attekintes.mjs';
import { face } from './tagok-lap.mjs';
import { newest, repoText, threadName } from './valaszto.mjs';
export const agents = ['Codex', 'Claude', 'Antigravity'];
export const names = { launch: tr('Indítás'), home: tr('Áttekintés'), work: tr('Munkák'), posta: tr('Postaláda'), chat: tr('Csevegés'), local: tr('Helyi munka'), decision: tr('Jóváhagyások'), gauge: tr('Fogyasztás'), agents: tr('Ügynökök'), rights: tr('Jogosultságok'), log: tr('Eseménynapló') };
const states = {
  timeout: tr('Lejárt a válaszidő'),
  idle: tr('Üresjárat'), observed: tr('Csatlakoztatva'), unavailable: tr('Nem elérhető'), unreadable: tr('Nem olvasható'),
  failed: tr('Hiba'), ordered: tr('Elindítva, a vége nem ismert'), starting: tr('Indul'), completed: tr('Befejezve'), cancelled: tr('Megszakítva'),
  'running-observed': tr('Folyamatban'), running: tr('Folyamatban'), ready_for_review: tr('Döntésre vár'),
  awaiting_evidence: tr('Bizonyítékra vár'), changes_requested: tr('Javítást kértek'),
  approved: tr('Jóváhagyva'), feedback_received: tr('Visszajelzés érkezett'),
  Working: tr('Folyamatban'), 'Turn complete': tr('Kör lezárva'), Failed: tr('Hiba'), Returned: tr('Visszatért'), Cancelled: tr('Megszakítva')
};
const known = (obj, key) => Object.hasOwn(obj, key) ? obj[key] : tr('Ismeretlen');
const running = r => ['running', 'running-observed'].includes(r.state) && (r.agent !== 'Antigravity' || r.live);
export function active(r, stale) {
  if (stale || !running(r) || r.end || r.errors.length || r.failure) return false;
  if (r.agent === 'Codex') return true;
  // A run.json alone only supplies a provisional "running" state.
  const evidence = r.events.find(e => ['agent.started', 'agent.failed', 'agent.cancelled', 'agent.returned',
    'tool.started', 'tool.finished'].includes(e.type));
  return ['agent.started', 'tool.started'].includes(evidence?.type);
}
export const status = (r, stale) => loading(r) ? tr('Még tölt, nem ismert') : r.interrupted ? states.cancelled : running(r) && !active(r, stale) ? tr('Futás jelzett, aktivitás nem igazolt') : known(states, r.state);
const time = t => t && Number.isFinite(Date.parse(t)) ? new Date(t).toLocaleString(uiLocale) : tr('Ismeretlen');
const duration = n => Number.isFinite(n) ? (n / 1000).toLocaleString(uiLocale) + tr(' mp') : tr('Ismeretlen');
export const idText = r => r.thread ?? (r.claimed ? r.claimed + tr(' (nem igazolt)') : r.id);
const idLabel = r => r.label + ' · ' + idText(r) + (r.found ? ' · ' + (r.client ? r.client + ', ' : '') + tr('magától felismerve') : '');

// In a list the name and the time tell the threads apart. The long id is in the details.
const shortLabel = r => [threadName(r), r.last || r.start || r.end ? time(r.last ?? r.start ?? r.end) : r.agent === 'Codex' ? idText(r) : r.id, r.client].filter(Boolean).join(' · ');

// Dynamic values are always text nodes. Only local symbol ids are used for SVG.
export function el(tag, cls, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(...children.flat().filter(c => c !== undefined && c !== null && c !== false));
  return node;
}
// Build fragment identifiers only from local sprite keys. Runtime values select entries.
const navSymbols = new Map(['line', 'cut', 'solid', 'pixel'].map(set => {
  const symbols = new Map(Object.keys(names).map(key => [key, '#at-' + set + '-' + key]));
  symbols.set('logo', set === 'pixel' ? '#at-pixel-logo' : '#at-line-logo');
  return [set, symbols];
}));
export function navSymbol(set, name) {
  const symbols = navSymbols.get(set) ?? navSymbols.get('line');
  return symbols.get(name) ?? symbols.get('logo');
}
const agentSymbols = new Map(agents.map(agent => [agent.toLowerCase(), '#ik-' + agent.toLowerCase()]));
export function agentSymbol(agent) {
  return agentSymbols.get(agent?.toLowerCase()) ?? null;
}
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#ui-' + name);
  svg.setAttribute('class', 'ic');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}
export function logo(agent, on, model) {
  if (agent === 'Ollama') return face({ kind: 'ollama', model }, on);
  const symbol = agentSymbol(agent);
  const id = symbol ? symbol.slice(4) : 'unknown';
  const shape = icon('');
  if (symbol) shape.firstChild.setAttribute('href', symbol);
  else shape.firstChild.removeAttribute('href');
  shape.setAttribute('viewBox', '0 0 24 24');
  shape.setAttribute('class', 'm');
  return el('span', 'ai ai-' + id + (on ? ' on' : ''), shape, el('i', 'c'));
}
export const sub = (...t) => el('p', 'sub', ...t);
const title = t => el('h2', '', t);
const section = (...body) => el('section', 'runs', ...body);
function facts(values) {
  return el('dl', 'facts', Object.entries(values).map(([label, value]) =>
    el('div', 'fact', el('dt', '', tr(label)), el('dd', '', value ?? tr('Ismeretlen')))));
}
export function detail(key, heading, ...body) {
  const d = el('details', '', el('summary', '', heading), ...body);
  d.dataset.key = key;
  return d;
}
export function go(page, label, style = 'lnk') {
  const b = el('button', style, label);
  b.dataset.page = page;
  return b;
}
// Preserve the recorded plan. A step left open is not in itself proof of work.
export function planLabel(r) {
  if (r.agent !== 'Codex') return '';
  if (!r.plan.length && r.counts?.total) return tr('Csak lépésszám');
  if (r.planScope === 'previous') return tr('Korábbi terv');
  return r.planScope === 'current' ? '' : tr('Nem igazolt terv');
}
function openStepLabel(r, stale) {
  if (stale) return tr('Utolsó ismert állapot');
  if (planLabel(r)) return planLabel(r);
  if (active(r, stale)) return tr('Folyamatban');
  if (r.interrupted || r.state === 'cancelled') return tr('Megszakítva');
  if (r.failure || r.state === 'failed') return tr('Sikertelen');
  if (['idle', 'completed'].includes(r.state)) return tr('Legutóbbi lépés');
  return tr('Nem igazolt');
}
export function steps(r, stale) {
  if (!r.plan.length) return sub(r.counts?.total ? progress(r) : tr('Nincs rögzített terv.'));
  const list = el('ol', 'steps snake', r.plan.map((s, i) => {
    const done = s.status === 'completed', open = s.status === 'in_progress';
    const now = open && !planLabel(r) && active(r, stale);
    const label = done ? tr('Kész') : open ? openStepLabel(r, stale) : s.status === 'pending' ? tr('Hátralévő') : tr('Ismeretlen');
    const name = /^Plan step (\d+)$/.test(s.step) ? tr('{n}. lépés', { n: s.step.slice(10) }) : (i + 1) + '. ' + s.step;
    return el('li', done ? 'fin' : now ? 'cur' : 'todo',
      el('i', '', done ? icon('check') : now ? icon('run') : null), el('span', '', name, el('small', '', label)));
  }));
  // Keep the ordered list in reading order. Measure its own space, including in an opened details panel.
  let previous;
  new ResizeObserver(([entry]) => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const capacity = Math.max(1, Math.floor(entry.contentRect.width / (7.5 * rem)));
    const columns = Math.ceil(list.children.length / Math.ceil(list.children.length / capacity));
    if (previous === columns) return;
    previous = columns;
    list.style.setProperty('--columns', columns);
    list.classList.toggle('single', columns === 1);
    Array.from(list.children).forEach((item, index) => {
      const row = Math.floor(index / columns), offset = index % columns;
      item.style.gridRow = row + 1;
      item.style.gridColumn = row % 2 ? columns - offset : offset + 1;
      item.classList.toggle('back', row % 2 === 1);
      item.classList.toggle('turn', offset === columns - 1 && !!item.nextElementSibling);
    });
  }).observe(list);
  return list;
}
export function progress(r) {
  const total = r.plan.length || r.counts?.total;
  const done = r.plan.length ? r.plan.filter(s => s.status === 'completed').length : r.counts?.done;
  const prefix = planLabel(r);
  return total ? (prefix ? prefix + ' · ' : '') + (Number.isInteger(done) ? done + '/' : '') + tr('{n} lépés', { n: total }) : '';
}
export function errorText(error) {
  if (error.includes('session log is missing')) return tr('A regisztrált naplófájl hiányzik.');
  if (error.includes('receipt is missing')) return tr('A regisztrált igazolás hiányzik.');
  if (error.includes('receipt could not')) return tr('Az igazolás tartalma nem ellenőrizhető.');
  if (error.includes('Loading earlier')) return tr('A korábbi előzmények betöltése folyamatban van.');
  if (error.includes('incomplete source record')) return tr('A forrás utolsó bejegyzése még hiányos.');
  if (error.includes('session log was denied')) return tr('A munkamenet olvasása nem engedélyezett.');
  if (error.includes('source records could not')) return tr('A napló egyes bejegyzései nem olvashatók.');
  if (error.includes('changed identity')) return tr('A napló azonossága vagy mérete megváltozott.');
  if (error.includes('metadata could not')) return tr('A munkamenet forrása nem ellenőrizhető.');
  return error;
}
export function statusButton(r) {
  const b = el('button', 'btn', tr('Állapot másolása'));
  b.type = 'button';
  b.dataset.status = r.id;
  return el('div', 'acts', b);
}
function threadId(r) {
  const id = r.thread ?? r.claimed, value = el('code', 'thread', id), b = el('button', 'btn', tr('Másolás'));
  b.type = 'button';
  b.setAttribute('aria-label', tr('Codex-szálazonosító másolása'));
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(id); b.textContent = tr('Másolva'); }
    catch { getSelection().selectAllChildren(value); b.textContent = tr('Kijelölve, másold kézzel'); }
  };
  return el('div', 'copy', el('span', '', el('span', 'sub', r.thread ? tr('Codex-szálazonosító') : tr('Regisztrált szálazonosító, most nem igazolható')), value), b, sub(tr('ATLAS belső azonosító: ') + r.id));
}
export function runDetails(r, stale, { showProgress = false, overview = false } = {}) {
  const session = r.agent === 'Codex', claude = r.agent === 'Claude';
  const event = r.events[0];
  return el('div', 'body',
    session && !overview && statusButton(r), r.thread || r.claimed ? threadId(r) : sub(idLabel(r)), facts({
      'Állapot': status(r, stale), ...(r.task && { Feladat: r.task }), ...(r.round && { Kör: r.round }),
      ...(!session && !r.helper && { Fázis: r.phase }),
      ...(session && r.repos !== undefined && { 'Repó, a parancsai szerint': repoText(r) }),
      ...(session && { 'Megfigyelt modell': r.model, 'Kezdés': time(r.start), 'Utolsó esemény': loading(r) ? tr('Még tölt, nem ismert') : time(r.last),
        'Rögzített időszak, szünetekkel': loading(r) ? tr('Még tölt, nem ismert') : duration(r.span) }),
      ...(r.helper && r.agent === 'Ollama' && { Modell: r.model }),
      ...(r.decision && { 'Szakmai értékelés': r.decision }),
      ...(r.helper && { Kezdés: time(r.start), Befejezés: r.live ? tr('Még dolgozik') : r.ordered && !r.end ? tr('Nincs a naplóban') : time(r.end) }),
      ...(claude && !r.helper && { 'Kért modell': r.requested, 'Jelentett modell': r.model, Kezdés: time(r.start),
        Befejezés: time(r.end), 'Jelentett API-idő': duration(r.api) }),
      ...(r.agent === 'Antigravity' && !r.helper && { Igazolás: r.receipt ? tr('Ellenőrzött, lezárt bírálat') :
        r.state === 'unavailable' ? tr('Hiányzik') : tr('Nem igazolható') })
    }),
    (r.live || r.seen || r.ordered) && facts({ [r.live ? tr('Mit tehet?') : tr('Mit tehetett?')]: r.mode, ...(r.pid && { Folyamat: 'PID ' + r.pid }), 'Codex-szál': r.parent ? tr('ismert') : r.loose ? tr('több szál is lehet, vagy nem ismert') : tr('nincs') }),
    r.live && sub(tr('Most fut. A gép folyamataiból látszik, a Codex a naplójába csak a végén írja be. Hogy sikerült-e, az akkor derül ki.')),
    r.ordered && sub(r.state === 'completed' ? tr('A Codex naplójából ismert futás: az indítás és a megérkezett válasz is benne van. A válasz helyességét ez nem igazolja.') : tr('A Codex naplójában csak az indítás van benne, a futás vége nincs. Ha a panel közben nyitva van, a végét is látja.')),
    r.helper && !r.live && !r.ordered && sub((r.seen ? tr('A panel látta futni a gép folyamatai között. ') : tr('A Codex naplójából ismert futás. ')) + (r.state === 'completed' ? tr('A program hiba nélkül zárult. A válasza helyességét ez nem igazolja.') : r.state === 'failed' ? tr('A program hibával zárult. Az okát a Codex válaszában találod, a Munkák oldalon.') : r.seen ? tr('Elindult és véget ért, de az eredményét ebből nem lehet megállapítani.') : tr('Elindult és véget ért, de az eredménye a naplóból nem állapítható meg.'))),
    r.failure && el('p', 'error', r.failure),
    r.errors.filter(error => !loading(r) || !error.includes('incomplete source record'))
      .map(error => error.includes('Loading earlier') ? sub(errorText(error)) : el('p', 'error', errorText(error))),
    r.historyIndex && historyCount(r, stale),
    session && r.state === 'idle' && sub(tr('A kör véget ért. A teljes feladat állapota ebből nem állapítható meg.')),
    event && !loading(r) && sub(time(event.at), ' · ', event.text),
    showProgress && session && r.plan.length > 0 && sub(progress(r)),
    !overview && (session || claude) && !r.helper && steps(r, stale),
    r.children.length > 0 && el('div', '', el('b', '', tr('Ismert alügynökök')),
      r.children.map(a => sub(a.title, ' · ', a.model, ' · ', stale ? tr('Korábbi állapot') : known(states, a.status)))));
}
export function row(r, stale, prefix) {
  const entry = detail(prefix + r.id, el('span', 'row', logo(r.agent, active(r, stale), r.model), el('b', '', r.agent),
    // A run started by Codex is told apart by its time. Its inner id is in the details.
    el('span', '', r.helper ? r.label + ' · ' + time(r.start ?? r.end) : shortLabel(r)), status(r, stale)), runDetails(r, stale, { showProgress: true }));
  if (r.agent === 'Codex') entry.firstChild.dataset.session = r.id;
  return entry;
}
function card(agent, data, stale) {
  const runs = newest(data.runs.filter(r => r.agent === agent));
  const count = runs.filter(r => active(r, stale)).length;
  const single = runs.length === 1 && runs[0];
  const info = single ? status(single, stale) : runs.length ? count + tr(' aktív') : stale ? tr('Nem ellenőrizhető') : tr('Nincs futás');
  const availability = data.availability === 'available-unverified' ? tr('megtalálható') :
    data.availability === 'unavailable' ? tr('nem található') : tr('ismeretlen');
  const heading = el('div', 'lh', el('span', 'tile', logo(agent, count > 0)),
    el('span', 'ln1', el('b', '', agent), el('span', 'sub', single?.model ?? (tr('{n} bejegyzés', { n: runs.length })))),
    el('span', 'ln2', el('span', count ? 'st st-running' : 'st', icon(count ? 'run' : 'queued'), info),
      el('span', 'lnow', single ? single.task ?? single.label : runs.length ? tr('Összesített állapot') : tr('Ebben a nézetben'))),
    el('span', 'ln3', single ? progress(single) : ''), el('span', 'chev', '⌄'));
  const d = detail('card-' + agent, heading, el('div', 'lbd',
    agent === 'Antigravity' && sub(tr('Helyi program · '), availability, tr('. Ez önmagában nem igazol bírálatot.')),
    !runs.length && sub(stale ? tr('Az állapot most nem elérhető. Az utolsó ismert adatban nem volt futás.') : tr('Nincs ismert futás a kiválasztott körben.')),
    single ? runDetails(single, stale) : runs.map(r => row(r, stale, 'agent-'))));
  d.className = 'lane';
  return d;
}
export function review(r) {
  return detail('review-' + r.id, el('b', '', r.title, ' · ', known(states, r.state)),
    el('div', 'body', r.question, sub(r.run ? tr('Futás · ') + r.run : tr('Projektszintű ellenőrzés'),
      r.revision ? ' · ' + tr('{n}. változat', { n: r.revision }) : ''),
    el('p', '', r.gate === 'controller-enforced' ? tr('Indítási és folytatási feltétel') :
      r.gate === 'monitored' ? tr('Tájékoztató jelzés') : tr('Nincs hozzá kötött indítás')),
    r.stale && el('p', 'warning', tr('A korábbi jóváhagyás más bizonyítékra vonatkozott.')),
    r.changed && el('p', 'warning', tr('A bizonyíték megváltozott.')),
    r.checks.map(text => sub('• ', text))));
}
function quota() {
  const cells = el('div', 'cells', Array.from({ length: 20 }, () => el('i')));
  cells.setAttribute('aria-hidden', 'true');
  return el('section', 'left', title(tr('Előfizetési keret')), el('strong', 'unknown', tr('Ismeretlen')),
    cells, sub(tr('Nincs hiteles szolgáltatói mérés.')));
}
function usage(r) {
  const value = key => Number.isFinite(r.total?.[key]) ? r.total[key].toLocaleString(uiLocale) : tr('Nincs adat');
  return section(el('h3', '', shortLabel(r)), sub(tr('Teljes Codex-munkamenet · tokenek'), r.incomplete ? tr(' · részleges mérés') : ''),
    facts({ 'Közvetlen bemenet': value('inputTokens'), Kimenet: value('outputTokens'),
      'Gyorsítótár-olvasás': value('cacheReadInputTokens'), 'Gyorsítótár-írás': value('cacheCreationInputTokens') }));
}
export function events(runs, own = []) {
  return [...runs.flatMap(r => r.events.map(e => ({ ...e, source: r.agent, run: r.id, name: threadName(r), helper: Boolean(r.helper) }))), ...own]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
// Drawing many thousands of rows would only slow the page down. Searching and choosing always look at all of them.
const MOST_ROWS = 400;
export function journal(list) {
  return [sub(tr('Korlátozott előzmény · a Codex és a társügynökök futásai, a csevegések és a beállításaid')),
    list.length > MOST_ROWS && sub(tr('A legutóbbi ') + MOST_ROWS + tr(' látszik. A régebbiekhez keress vagy szűrj az Eseménynapló oldalon.')),
    ...list.slice(0, MOST_ROWS).map(e => el('article', 'event', sub([time(e.at), e.source, e.name ?? e.run].filter(Boolean).join(' · ')), el('p', '', eventText(e)))),
    !list.length ? sub(tr('Nincs megjeleníthető esemény.')) : sub(tr('{n} esemény', { n: list.length }))].filter(Boolean);
}
const HELPERS = tr('Társügynökök');
export function filters(state, log = false, extra = []) {
  const input = el('input');
  input.type = 'search';
  input.placeholder = log ? tr('Keresés a naplóban') : tr('Futás keresése');
  input.setAttribute('aria-label', input.placeholder);
  input.value = state.query;
  input.id = 'query';
  const select = el('select', '', [tr('Mind'), ...(log ? [HELPERS] : []), ...agents, ...extra].map(a => new Option(a, a)));
  select.id = 'agent';
  select.value = state.agent;
  select.setAttribute('aria-label', tr('Ügynök szűrése'));
  return el('div', 'acts', input, select);
}
export function mailCard({ problem, waiting, handed }) {
  const head = el('h2', '', tr('Postaláda'));
  if (problem) return el('section', 'ask', head, el('b', '', problem === 'loading' ? tr('Betöltés…') : tr('Nem elérhető')), go('posta', tr('Postaláda megnyitása')));
  return el('section', waiting.length ? 'ask hot' : 'ask', head,
    el('b', '', waiting.length ? tr('{n} levél vár rád', { n: waiting.length }) : tr('Most nincs teendőd')),
    waiting.slice(0, 2).map(l => sub(l.title)), handed > 0 && sub(handed + tr(' levélre még nem jött válasz.')), go('posta', tr('Postaláda megnyitása')));
}
export function render(view, data, state) {
  const { runs, reviews } = data;
  const { page, stale, agent, query } = state;
  const waiting = state.decisions ?? [];
  const match = (...values) => values.join(' ').toLocaleLowerCase(uiLocale).includes(query.toLocaleLowerCase(uiLocale));
  const selected = newest(runs.filter(r => agent === tr('Mind') || r.agent === agent));
  const filtered = selected.filter(r => match(r.id, r.thread ?? r.claimed ?? '', r.label, r.task, r.phase, status(r, stale)));
  const extra = runs.some(r => r.agent === 'Ollama') ? ['Ollama'] : [];
  const cards = agents.map(a => card(a, data, stale));
  const head = el('header', 'hh', title(page === 'home' ? tr('Ügynökök állapota') : names[page]),
    el('p', '', runs.filter(r => active(r, stale)).length + (state.local?.stage === 'fut' ? 1 : 0) + tr(' aktív · ') + tr('{n} teendő', { n: waiting.length + (state.outside ?? 0) + (state.todo ?? []).reduce((n, item) => n + item.count, 0) }) +
      (state.mail && !state.mail.problem ? ' · ' + tr('{n} levél vár rád', { n: state.mail.waiting.length }) : '')));
  const own = state.own ?? [], log = events(runs, own), models = new Set(runs.filter(r => r.agent === 'Ollama' && r.model).map(r => r.id));
  // The runs that Codex gave to a local model stand under the name of the model, together with its chat.
  const modelOf = new Map(runs.filter(r => models.has(r.id)).map(r => [r.id, r.model])), shown = log.map(e => modelOf.has(e.run) ? { ...e, source: modelOf.get(e.run) } : e);
  const others = [...new Set(shown.map(e => e.source))].filter(s => !agents.includes(s)).sort((a, b) => (a === tr('Te')) - (b === tr('Te')) || a.localeCompare(b, uiLocale));
  if (page === 'home') {
    view.replaceChildren(home(data, state, head, waiting, filtered, extra));
  } else if (page === 'decision') {
    view.replaceChildren(head, section(reviews.length ? reviews.map(review) : sub(tr('Nincs ellenőrzés.'))));
  } else if (page === 'gauge') {
    const sessions = runs.filter(r => r.agent === 'Codex');
    view.replaceChildren(head, quota(), ...(sessions.length ? sessions.map(usage) : [section(sub(tr('Nincs munkamenet-összesítés.')))]));
  } else if (page === 'agents') view.replaceChildren(...[head, ...cards, state.team].filter(Boolean));
  else view.replaceChildren(head, section(filters(state, true, others), journal(shown.filter(e => (agent === tr('Mind') || e.source === agent || (agent === HELPERS && e.helper)) && match(e.type, e.run, e.name ?? '', e.source, e.text, eventText(e))))));
  return log;
}

// Keep even a sample attachment or a draft inside the browser during the preview.
// The demo server independently implements only its fixed sample responses.
export function panelFetch(url, options) {
  if (globalThis.document?.documentElement?.hasAttribute('data-preview') && options.method === 'POST'
    && !(document.documentElement.hasAttribute('data-registered') && (url === '/api/folder' || url === '/api/thread-filter' || /^\/api\/(chatgpt|openai|codex|szal)\//.test(url)))
      && !['/api/dontes/olvas', '/api/inditas/ellenoriz'].includes(url)) {
    return Promise.resolve(Response.json({ error: 'preview' }, { status: 403 }));
  }
  if (globalThis.document?.documentElement?.hasAttribute('data-preview')) {
    options = { ...options, headers: { ...options.headers, 'Accept-Language': document.documentElement.lang } };
  }
  return fetch(url, options);
}
// Show the actual transport before submission. A client login cannot attest to a different thread owner's provider.
const charges = {
  plan: tr('ChatGPT-előfizetés · API-kulcs nélkül. Engedélyezett extra kreditek esetén pluszköltség lehetséges.'),
  key: tr('Fizetős API-kulcs · A küldés külön költséggel járhat.'),
  unknown: tr('A díjazás nem igazolt. API-használat és pluszköltség lehetséges.'),
  local: tr('Helyi feldolgozás · Fizetős API nélkül.'),
  mail: tr('Helyi mentés és másolás · API nélkül. A címzett alkalmazásban a küldés külön költséggel járhat.'),
  relay: tr('Helyi válasz · API-hívás nélkül. A futó Codex-kör a saját keretét használja.'),
  client: tr('Telepített kliens · Fiók vagy API-kulcs a kliens beállítása szerint. Az API-használat pluszköltséggel járhat.'),
  remote: tr('Felhős szolgáltatás · Az API-használat külön költséggel járhat.')
};
export function billingNote(mode, token) {
  const codex = mode.startsWith('codex') || mode === 'relay';
  const node = el('div', 'atlas-cost');
  node.setAttribute('role', 'status');
  function paint(value) {
    node.className = 'atlas-cost ' + (['local','mail'].includes(value) ? 'sub' : 'warning');
    node.textContent = (mode === 'relay' ? charges.relay + ' ' : '') +
      (codex ? tr('Codex bejelentkezése · ') : '') + charges[value] +
      (codex && value === 'plan' ? tr(' Másik ablak vagy egyéni szolgáltató díjazása eltérhet.') : '');
    node.dataset.billing = value;
  }
  paint(codex ? 'unknown' : mode);
  if (codex && token && document.documentElement.hasAttribute('data-codex-chat')) {
    let until = 0;
    async function check() {
      if (Date.now() < until) return;
      until = Date.now() + 30000;
      try {
        const response = await panelFetch('/api/codex/billing', { method: 'GET', cache: 'no-store', credentials: 'omit',
          redirect: 'error', headers: { Authorization: 'Bearer ' + token() }, signal: AbortSignal.timeout(15000) });
        const data = await response.json();
        paint(response.ok && ['plan','key'].includes(data.mode) ? data.mode : 'unknown');
      } catch { paint('unknown'); }
      if (mode !== 'codex-live' && node.isConnected) setTimeout(() => { if (node.isConnected) void check(); }, 30000);
    }
    node.refreshBilling = check;
    if (mode !== 'codex-live') void check();
  }
  return node;
}
export function previewNotice() {
  return tr('Ez az előnézet mintaadatokat használ. A műveletet nem hajtottam végre.');
}

export function historyCount(run, stale) {
  const { retained, capacity, older } = run.historyIndex;
  const ready = !stale && !run.errors.length && !['unavailable', 'unreadable'].includes(run.state);
  const title = tr('Előzmény-összefoglalók a mutatóban: {n} / {capacity}.', { n: retained, capacity }) +
    (older ? ' ' + tr('A legrégebbiek közül {n} csak az eredeti naplóban érhető el.', { n: older }) : '');
  const count = el('span', ready ? 'good' : '', retained + '/' + capacity);
  count.dataset.tip = title;
  count.tabIndex = 0;
  count.setAttribute('role', 'img');
  count.setAttribute('aria-label', title);
  return sub(count);
}

// Fixed actions use their translated captions. The text is never used as a fallback hint.
export const actionHints = new Map([
  [tr('Frissítés'), tr('Aktuális adatok újbóli lekérése')],
  [tr('Kinézet'), tr('A felület testreszabása')],
  [tr('Szűrő'), tr('Időhatár és szálszám beállítása')],
  [tr('Bezárás'), tr('Visszatérés az előző nézethez')],
  [tr('Mégse'), tr('Visszalépés változtatás nélkül')],
  [tr('Alapértékek visszaállítása'), tr('Eredeti beállítások visszaállítása')],
  [tr('Mentés'), tr('Szűrési feltételek alkalmazása')],
  [tr('Jóváhagyások ehhez a szálhoz'), tr('A szál döntéseinek megtekintése')],
  [tr('Összes jóváhagyás megnyitása szűrés nélkül'), tr('Minden függő döntés megjelenítése')],
  [tr('Jelentések és ellenőrzések'), tr('Válaszra váró ügyek áttekintése')],
  [tr('Teljes napló'), tr('Összes esemény időrendben')],
  [tr('Részletek'), tr('Tokenhasználat és keretek megtekintése')],
  [tr('Csevegés megnyitása'), tr('Beszélgetés a kiválasztott ügynökkel')],
  [tr('Állapot másolása'), tr('Állapotösszegzés előnézetének megnyitása')],
  [tr('Másolás'), tr('Szöveg másolása vágólapra')],
  [tr('Másolva'), tr('Szöveg a vágólapon')],
  [tr('Kijelölve, másold kézzel'), tr('Másolás a Ctrl+C billentyűkkel')],
  [tr('Állapot csatolása'), tr('Állapotösszegzés kiválasztása küldéshez')],
  [tr('Újraolvasás'), tr('Friss adatok újbóli lekérése')],
  [tr('Kijelöltek az üzenetbe'), tr('Kijelölt részletek beillesztése')],
  [tr('Küldés'), tr('Üzenet továbbítása a címzettnek')],
  [tr('Elfogadom és folytassuk'), tr('Azonnal elküldi a jóváhagyást')],
  [tr('Módosítást kérek'), tr('Szerkesztés küldés nélkül')],
  [tr('Egyelőre álljunk meg'), tr('Szünet rögzítése küldés nélkül')],
  [tr('ATLAS-sablon beillesztése'), tr('Mintaszöveg beillesztése a válaszba')],
  [tr('Fájlok csatolása'), tr('Fájlok kiválasztása a válaszhoz')],
  [tr('Képernyőkép csatolása'), tr('Kép kiválasztása a válaszhoz')],
  [tr('Hibás fájlok kihagyása'), tr('Folytatás a használható fájlokkal')],
  [tr('Eltávolítás'), tr('Melléklet levétele a válaszról')],
  [tr('Válasz elküldése'), tr('Válaszok továbbítása a Codexnek')],
  [tr('Állapot ellenőrzése'), tr('Kérdés állapotának lekérése')],
  [tr('Saját válasz'), tr('Szabadon megfogalmazható válasz írása')],
  [tr('Döntés visszavonása'), tr('Korábbi értékelés törlése')],
  [tr('Elfogadom'), tr('Eredmény elfogadásának rögzítése')],
  [tr('Nem fogadom el'), tr('Eredmény elutasításának rögzítése')],
  [tr('Ez a küldő a Dot'), tr('Dot azonosítása küldőként')],
  [tr('Mentés a postaládába'), tr('Levél tárolása küldés nélkül')],
  [tr('Tovább'), tr('Mentett levél megnyitása')],
  [tr('Új levél'), tr('Üres levél megnyitása')],
  [tr('Másolás: a munkát is jóváhagyom'), tr('Értesítő másolása munkavégzési engedéllyel')],
  [tr('Másolás: csak választ kérek'), tr('Értesítő másolása munkaengedély nélkül')],
  [tr('Válasz írása'), tr('Válaszlevél szerkesztésének megkezdése')],
  [tr('Válasz ellenőrzése'), tr('Érkezett már válasz?')],
  [tr('Lezárás'), tr('Levelezés befejezése törlés nélkül')],
  [tr('Elküldtem'), tr('Kézi elküldés rögzítése')],
  [tr('Másolás újra'), tr('Értesítő visszamásolása a vágólapra')],
  [tr('Értesítő másolása újra'), tr('Értesítő visszamásolása a vágólapra')],
  [tr('Újranyitás'), tr('Lezárt levelezés folytatása')],
  [tr('Jóváhagyások'), tr('Függő döntések megtekintése')],
  [tr('Jóváhagyom és elküldöm'), tr('Fizetős kérés elküldése')],
  [tr('Bejelentkezés előkészítése'), tr('Fiók csatlakoztatásának megkezdése')],
  [tr('Kijelentkezés'), tr('Aktív fiók leválasztása')],
  [tr('Új beszélgetés'), tr('Üres beszélgetés indítása')],
  [tr('További beszélgetések'), tr('Régebbi beszélgetések betöltése')],
  [tr('Beszélgetés törlése'), tr('Törlési szándék megerősítése')],
  [tr('Törlés'), tr('Beszélgetés végleges törlése')],
  [tr('Korábbi üzenetek'), tr('Előző üzenetek betöltése')],
  [tr('Újabb üzenetek'), tr('Következő üzenetek betöltése')],
  [tr('Legújabb üzenetek'), tr('Ugrás a beszélgetés végére')],
  [tr('Küldés ChatGPT-keretből'), tr('Üzenetküldés az előfizetés terhére')],
  [tr('Kérések áttekintése'), tr('Tervezett kérések ellenőrzése')],
  [tr('Jóváhagyom az összefoglalást'), tr('Korábbi körök összefoglalása')],
  [tr('Összefoglalás és küldés'), tr('Összegzés után üzenetküldés')],
  [tr('Kérés előnézete'), tr('Küldendő adatok megtekintése')],
  [tr('Vissza a próbához'), tr('Váltás díjmentes próbára')],
  [tr('Váltás fizetős API-ra'), tr('Fizetős küldés előkészítése')],
  [tr('Helyi előzmények törlése'), tr('Helyi üzenetek eltávolítása')],
  [tr('Próba törlése'), tr('Próbaüzenetek helyi törlése')],
  [tr('Próbakör'), tr('Kipróbálás küldés nélkül')],
  [tr('Folyamatban…'), tr('Várakozás a válaszra')],
  [tr('Küldés áttekintése'), tr('Várható költség ellenőrzése')],
  [tr('Codex-szál'), tr('Beszélgetésrészletek kiválasztása megosztáshoz')],
  [tr('Elvetem'), tr('Javaslat végleges eldobása')],
  [tr('Átvezetem az eredetibe'), tr('Eredeti fájlok módosítása')],
  [tr('Visszavonás'), tr('Eredeti fájlok visszaállítása')],
  [tr('Rendben, lezárom'), tr('Módosítások megtartása és lezárás')],
  [tr('Leállítás'), tr('Folyamatban lévő munka megszakítása')],
  [tr('Több kijelölése'), tr('Üzenetek kiválasztása másoláshoz')],
  [tr('Mind'), tr('Összes másolható üzenet kijelölése')],
  [tr('Kész'), tr('Kilépés a kijelölésből')],
  [tr('Egész másolása'), tr('Teljes beszélgetés a vágólapra')],
  [tr('Kijelöltek másolása'), tr('Kiválasztott üzenetek a vágólapra')],
  [tr('Üzenet másolása'), tr('Saját üzenet a vágólapra')],
  [tr('Válasz másolása'), tr('Kapott válasz a vágólapra')],
  [tr('Engedem'), tr('Fájl olvasásának engedélyezése')],
  [tr('Nem'), tr('Olvasási kérés elutasítása')],
  [tr('Megnyitás a Claude alkalmazásban'), tr('Átadás feltételeinek megtekintése')],
  [tr('Törlöm'), tr('Beszélgetés végleges törlése')],
  [tr('Jogosultságok'), tr('Hozzáférési engedélyek kezelése')],
  [tr('Postaláda megnyitása'), tr('Levelek és válaszok megtekintése')],
  [tr('Kezelőablak'), tr('A bot kezelőfelületének megnyitása')],
  [tr('Megnyitás'), tr('Program ablakának megjelenítése')],
  [tr('A többit ne indítsa'), tr('Hátralévő indítások kihagyása')],
  [tr('Ellenőrzés most'), tr('Programok állapotának lekérdezése')],
  [tr('Megnézem…'), tr('Állapotellenőrzés van folyamatban')],
  [tr('Ügynökök megnyitása'), tr('Csapattagok és modellek kezelése')],
  [tr('Mappa, kitalált adatokkal'), tr('Személyes adatok helyettesítése másolatokban')],
  [tr('Egy fájl, jelölésekkel'), tr('Érzékeny adatok kitakarása másolatban')],
  [tr('Saját feladat'), tr('Egyedi feldolgozási utasítás megadása')],
  [tr('Személyes adatok keresése'), tr('Kijelölt fájlok helyi átvizsgálása')],
  [tr('Érzékeny adatok keresése'), tr('Kitakarandó részek felderítése')],
  [tr('Indítás'), tr('Helyi feldolgozás megkezdése')],
  [tr('Mappa kiválasztása'), tr('Tallózás a helyi mappákban')],
  [tr('Másik mappa'), tr('Mappaválasztó újbóli megnyitása')],
  [tr('Ezt is cseréld le'), tr('Újabb adat hozzáadása cseréhez')],
  [tr('Ezt is takard ki'), tr('Újabb részlet megjelölése kitakarásra')],
  [tr('Eldobás'), tr('Eredmény elvetése mentés nélkül')],
  [tr('Másolatok és leltár mentése'), tr('Feldolgozott fájlok mentése leltárral')],
  [tr('Másolat mentése'), tr('Eredmény mentése külön fájlba')],
  [tr('Új munka'), tr('Visszatérés a feladatválasztóhoz')],
  [tr('Ugrás'), tr('Megadott útvonal megnyitása')],
  [tr('Eggyel feljebb'), tr('Ugrás a szülőmappába')],
  [tr('Igen, bekapcsolom'), tr('Kiválasztott jogosultság megadása')],
  [tr('Engedély visszavonása'), tr('További hozzáférés letiltása')],
  [tr('Mappa hozzáadása'), tr('Olvasható mappa kiválasztása')],
  [tr('Újra keresés'), tr('Elérhető modellek újbóli keresése')],
  [tr('Már a csapatban'), tr('Már használható a panelen')],
  [tr('Hozzáadás'), tr('Csatlakoztatás a csapathoz')],
  [tr('Hozzáadás…'), tr('Csatlakoztatás van folyamatban')],
  [tr('Ezt add hozzá'), tr('Megadott program csatlakoztatása')],
  [tr('Ügynök hozzáadása'), tr('Elérhető ügynökök keresése')],
  [tr('Beszélgetés'), tr('Csevegés a kiválasztott ügynökkel')],
  [tr('Leválasztás'), tr('Leválasztás következményeinek áttekintése')],
  [tr('Igen, leválasztom'), tr('Ügynök eltávolítása a csapatból')],
  [tr('Felderítés engedélyezése'), tr('Repók és szálak keresése')],
  [tr('Hozzáférés visszavonása'), tr('Mappa felderítésének letiltása')],
  [tr('Regisztrált profil megnyitása'), tr('Váltás a mentett munkaterületre')],
  [tr('Munkamappa'), tr('Felderítési engedélyek beállítása')],
  [tr('Munkamenet csatlakoztatása'), tr('Helyi beszélgetések kiválasztása')],
]);
