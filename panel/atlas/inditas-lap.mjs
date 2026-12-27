import { tr, uiLocale } from './allapot.mjs';
import { panelFetch, previewNotice, el, icon } from './view.mjs';

const problems = { preview: previewNotice(), denied: tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'), offline: tr('A panel kiszolgálója nem érhető el.'), windows_only: tr('Innen csak Windowson lehet programot indítani.'),
  busy: tr('Már fut egy indítás.'), nothing: tr('Jelölj ki legalább egy dolgot.'), project: tr('Ez a projekt már nincs meg. Válassz másikat.'), gone: tr('Ez az indítás már befejeződött.'),
  look: tr('A futó programokat most nem tudom megnézni.'), not_running: tr('Ez most nem fut, ezért nincs mit megnyitni.'), not_found: tr('Nem találom ezt a programot a gépen.'), open: tr('A megnyitás nem sikerült.') };
const labels = { 'full-local-stack': tr('Teljes csomag'), 'safe-default': tr('Alap'), 'diagnose-only': tr('Csak ellenőrzés'), 'workspace-only': tr('Csak VS Code') };
const order = ['full-local-stack', 'safe-default', 'workspace-only', 'diagnose-only'];
const issued = { var: ['queued', tr('Sorra vár'), ''], indul: ['run', tr('Folyamatban'), 'run'], kesz: ['done', tr('Rendben'), 'ok'], futott: ['done', tr('Már futott'), 'ok'], figyelj: ['decision', tr('Nézd meg'), 'warn'], hiba: ['failed', tr('Nem sikerült'), 'bad'], kimaradt: ['none', tr('Kimaradt'), ''] };
const works = { igen: ['done', tr('Működik'), 'ok'], nem: ['none', tr('Nem fut'), ''], indul: ['queued', tr('Indul'), 'run'], reszben: ['decision', tr('Nem biztos'), 'warn'], ismeretlen: ['none', tr('Nem ellenőrizhető'), ''] };
const clock = t => new Date(t).toLocaleTimeString(uiLocale);
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));

export function launchPage({ token, visible, changed = () => {} }) {
  let rows = [];
  let data = null, problem = '', busy = false, checking = false, timer, chosen = null, project = '';
  const view = el('div', 'chat inditas');
  async function api(route, body) {
    let response, result;
    try {
      response = await panelFetch('/api/inditas/' + route, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error', headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60_000) });
      result = await response.json();
    } catch { throw 'offline'; }
    if (!response.ok) throw [401, 403].includes(response.status) && !result.error ? 'denied' : result.error ?? 'unknown';
    return result;
  }
  const running = () => Boolean(data?.run && !data.run.ended);
  const attention = () => data?.run?.ended ? data.run.steps
    .filter(s => ['hiba', 'figyelj'].includes(s.state)).map(s => data.run.id + ':' + s.key) : [];
  function take(next) {
    const local = document.getElementById('local-launch-profile');
    rows = next.programs ?? (local ? JSON.parse(local.content.textContent) : []);
    data = next;
    if (!chosen) { chosen = new Set(data.choice.items); project = data.choice.project; }
    clearTimeout(timer);
    if (running()) timer = setTimeout(follow, 1000);
  }
  async function follow() {
    const before = running();
    try { take(await api('allapot')); problem = ''; } catch (code) { problem = code; if (before) timer = setTimeout(follow, 3000); }
    draw();
    if (!running()) changed();
  }
  async function act(route, body, focus) {
    if (busy) return;
    busy = true; problem = ''; draw();
    try { take(await api(route, body)); } catch (code) { problem = code; }
    busy = false; draw(); changed();
    if (focus) view.querySelector(focus)?.focus({ preventScroll: true });
  }
  // Looking at the programs takes a second or two. The page says when it looked, and does not repeat it by itself.
  async function check() {
    if (checking) return;
    checking = true; draw();
    try { take(await api('ellenoriz', {})); problem = ''; } catch (code) { problem = code; }
    checking = false; draw();
  }
  async function load() {
    await follow();
    if (data?.ready && !running() && (!data.seen || Date.now() - data.seen.at > 20_000)) await check();
  }
  const button = (text, run, cls = 'btn') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };
  const mark = ([shape, text, tone]) => el('span', 'jel ' + tone, icon(shape), text);
  function row([key, name, about]) {
    const box = el('input'), step = data.run?.steps.find(s => s.key === key), now = data.seen?.services[key], last = data.checks[key];
    box.type = 'checkbox'; box.checked = chosen.has(key); box.disabled = running() || busy; box.id = 'ind-' + key;
    box.onchange = () => { chosen[box.checked ? 'add' : 'delete'](key); draw(); view.querySelector('#ind-' + key)?.focus({ preventScroll: true }); };
    const start = step ? [mark(issued[step.state]), el('span', 'sub', [step.text, step.to && clock(step.to)].filter(Boolean).join(' · '))] : last ? [mark(issued[last.state]), el('span', 'sub', last.text + ' · ' + clock(last.at))] : [el('span', 'sub', ['chrome', 'diag'].includes(key) ? tr('Még nem ellenőriztem.') : tr('Még nem indítottad innen.'))];
    const real = running() && step ? [el('span', 'sub', tr('Az indítás végén megnézem.'))] : now ? [mark(works[now.ok]), now.text && el('span', 'sub', now.text)] : [el('span', 'sub', key === 'diag' ? tr('Lásd lent.') : key === 'chrome' ? tr('Nem külön program, csak ellenőrzés.') : checking ? tr('Megnézem…') : tr('Még nem néztem meg.'))];
    const open = data.seen?.can[key] && button(key === 'bot' ? tr('Kezelőablak') : tr('Megnyitás'), () => void act('megnyit', { key, project }));
    if (open) { open.disabled = busy || running(); open.setAttribute('aria-label', open.textContent + ': ' + name); }
    const cell = (title, ...body) => el('div', 'cella', el('span', 'jl', title), ...body);
    return el('li', 'ind-sor', el('label', 'pipa', box, el('span', '', el('b', '', name), el('span', 'sub', about))), cell(tr('Indítás'), ...start), cell(tr('Működik?'), ...real), el('div', 'acts', open));
  }
  // The branches with their process numbers, so that one of them can be found in the Task Manager too.
  const born = t => t ? tr('{time} óta', { time: new Date(t).toLocaleString(uiLocale, { ...(new Date(t).toDateString() !== new Date().toDateString() && { month: 'short', day: 'numeric' }), hour: '2-digit', minute: '2-digit', second: '2-digit' }) }) : '';
  const line = (name, x, note, tone = '') => el('li', '', el('b', '', name), el('span', 'pid', 'PID ' + x.id), el('span', 'sub', [born(x.since), x.under > 0 && x.under + tr(' alfolyamattal'), x.port && x.port + tr('-es port')].filter(Boolean).join(' · ')), note && el('span', 'jel ' + tone, note));
  function processes() {
    const t = data.seen?.tree, many = t && t.hosts.filter(h => !h.task).length > 1;
    if (!t) return el('section', 'pane kis', el('h3', '', tr('Codex- és MCP-folyamatok')), el('p', 'sub', data.seen ? tr('A folyamatokat most nem tudtam megnézni.') : tr('Még nem néztem meg.')));
    const box = (name, list, note) => el('div', 'fa', el('h4', '', name), note, el('ul', '', list));
    return el('section', 'pane kis folyamatok', el('h3', '', tr('Codex- és MCP-folyamatok')),
      many && el('p', 'note bad', tr('Egynél több Codex van nyitva. Ez lehet szándékos, de ugyanazt a szálat vagy ugyanazokat a fájlokat ne használd kettőben egyszerre.')),
      !t.hosts.length && el('p', '', tr('Most nincs nyitott Codex.')),
      t.hosts.map(h => box([h.task ? tr('Codex, önálló feladat') : 'Codex', h.where].filter(Boolean).join(' · '), [line('Codex', h), ...h.mcp.map(m => line(m.name, m, m.twin && tr('második példány'), 'warn'))], !h.mcp.length && el('p', 'sub', tr('Nem látok hozzá tartozó MCP-t.')))),
      t.net.length > 0 && box(tr('Közös MCP-kiszolgálók'), t.net.map(m => line(m.name, m))),
      t.rest.length > 0 && box(tr('Más programhoz tartozó MCP'), t.rest.map(m => line(m.name, m, m.alone ? tr('gazda nélkül maradt') : m.where, m.alone ? 'warn' : ''))),
      el('p', 'sub', tr('Ez a folyamatokat mutatja. Azt, hogy a Serena vagy a Filesystem kapcsolata él-e, csak maga a Codex tudja kipróbálni. A panel nem állít le semmit: a második példányt a Codex kezeli, és leállítás után újat indíthat helyette.')));
  }
  function draw() {
    if (!data) { view.replaceChildren(el('header', 'hh', el('h2', '', tr('Indítás'))), el('p', problem ? 'note bad' : 'sub', problem ? problems[problem] ?? tr('Váratlan hiba történt.') : tr('Betöltés…'))); return; }
    const focus = view.contains(document.activeElement) ? document.activeElement.id : '', items = rows.map(r => r[0]).filter(k => chosen.has(k));
    const list = [...data.profiles].sort((a, b) => (order.indexOf(a.id) + 1 || 9) - (order.indexOf(b.id) + 1 || 9)), now = list.find(p => same(p.items, items));
    const seg = el('div', 'seg', list.map(p => { const b = button(labels[p.id] ?? p.label, () => { chosen = new Set(p.items); draw(); view.querySelector('#prof-' + p.id)?.focus({ preventScroll: true }); }, ''); b.id = 'prof-' + p.id; b.setAttribute('aria-pressed', p === now); b.disabled = running() || busy; return b; }));
    seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', tr('Összeállítás'));
    const where = el('select', '', new Option(tr('Teljes ') + data.folder, ''), data.projects.map(p => new Option(p, p)));
    where.id = 'ind-projekt'; where.value = project; where.disabled = running() || busy; where.onchange = () => { project = where.value; };
    const go = button([icon('launch'), running() ? tr('Indítás folyamatban') : items.length === rows.length ? tr('Mindent indíts') : tr('Kijelöltek indítása (') + items.length + ')'], () => void act('indit', { items, project }), 'btn pri nagy');
    go.id = 'ind-go'; go.disabled = running() || busy || !items.length || !data.ready;
    const halt = running() && !data.run.halt && data.run.steps.some(s => s.state === 'var') && button(tr('A többit ne indítsa'), () => void act('tobbit-ne', { id: data.run.id }));
    const look = button([icon('redo'), checking ? tr('Megnézem…') : tr('Ellenőrzés most')], () => void check()); look.id = 'ind-nez'; look.disabled = checking || running() || !data.ready;
    const bad = attention().length;
    const sum = data.run?.ended ? el('p', 'note ' + (bad ? 'bad' : 'jo'), bad ? tr('Az indítás befejeződött, de ') + bad + tr(' sort nézz meg lent.') : data.run.halt ? tr('Az indítást megállítottad. Ami már elindult, az fut tovább.') : tr('Minden rendben, amit kijelöltél.')) : null;
    sum?.setAttribute('role', 'status');
    view.replaceChildren(el('header', 'hh', el('h2', '', tr('Indítás')), el('p', '', tr('Indítani csak te tudsz innen, az ügynökök nem.'))),
      ...[!data.ready && el('p', 'note bad', problems.windows_only), !data.launcher && el('p', 'note bad', tr('A beállított indító nem található.')), problem && Object.assign(el('p', 'note bad', problems[problem] ?? tr('Váratlan hiba történt.')), { role: 'alert' })].filter(Boolean),
      el('section', 'pane kis', list.length > 0 && seg, el('div', 'foot', el('label', 'mezo', el('span', 'sub', tr('Melyik mappával nyíljon a VS Code?')), where), el('div', 'acts', halt, go)), sum),
      el('section', 'pane kis', el('div', 'top', el('span', 'sub', data.seen ? tr('A „Működik?” oszlop ekkor készült: ') + clock(data.seen.at) + tr('. Magától nem frissül.') : tr('Még nem néztem meg, mi fut.')), look), el('ul', 'ind-lista', rows.map(row)),
        el('p', 'sub', tr('Ami már fut, abból nem indul második. A panel bezárása semmit nem állít le abból, ami elindult.'))), processes());
    if (focus) view.querySelector('#' + CSS.escape(focus))?.focus({ preventScroll: true });
  }
  draw();
  return { view, load, attention };
}
