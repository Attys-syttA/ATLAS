import { tr, uiLocale } from './allapot.mjs';
import { panelFetch, previewNotice, el, icon } from './view.mjs';
import { person } from './tagok-lap.mjs';
import { folderProblems, folderWindow } from './mappa-ablak.mjs';

// Only what this panel really enforces gets a switch. The others are listed with the place that decides.
const people = [
  { maker: 'Anthropic', rows: [
    { id: 'claude', name: 'Claude Code', where: tr('Az ATLAS csevegője'), managed: true },
    { name: 'Claude', where: tr('A Claude alkalmazás'), note: tr('A Claude alkalmazásban csatolt mappák döntenek. Ott, ahol engedted, írni is tud.') }] },
  { maker: 'Google', rows: [{ id: 'antigravity', name: 'Antigravity', where: tr('Az ATLAS csevegője'), managed: true }] },
  { maker: 'OpenAI', rows: [
    { id: 'codex', name: 'Codex', where: tr('A Codex alkalmazás'), looks: true, note: tr('A Codex saját jóváhagyási és elkülönítési beállítása dönt.') },
    { name: 'ChatGPT', where: tr('A ChatGPT alkalmazás'), note: tr('A ChatGPT saját beállításai döntenek. Az ATLAS-ba még nincs bekötve.') },
    { name: 'Dot', where: tr('A Dot profilja'), note: tr('A Dot profiljában az egyéni szabályok és a számítógép-hozzáférés dönt.') }] }
];
const problems = { preview: previewNotice(), ...folderProblems, bad_store: tr('A jogosultságok fájlja nem olvasható, ezért most minden olvasás ki van kapcsolva.'), source: tr('A Codex-szálak listája most nem olvasható.'), write_read: tr('Írni csak az tud, aki a munkarepót olvashatja is. Előbb azt kapcsold be.'), write: tr('A változást nem sikerült elmenteni. Nézd meg a kapcsoló állását, és próbáld újra.'),
  denied: tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'), offline: tr('A panel kiszolgálója nem érhető el. A beállítás nem változott.') };
const names = { claude: 'Claude Code', antigravity: 'Antigravity', codex: 'Codex', admin: tr('Te') };
const actions = { 'ügynök be': tr('hozzáadtad ezt az ügynököt'), 'ügynök ki': tr('leválasztottad ezt az ügynököt'), lista: tr('mappát nézett'), olvas: tr('olvasta'), keres: tr('keresett itt'), 'olvasás be': tr('bekapcsoltad az olvasást'), 'olvasás ki': tr('kikapcsoltad az olvasást'),
  szal: tr('Codex-szálat olvasott'), 'szál be': tr('megosztottad ezt a Codex-szálat'), 'szál ki': tr('visszavontad ezt a Codex-szálat'),
  'helyi munka': tr('helyi fájlmunkát indítottál'), 'indítás': tr('elindítottad ezeket'), 'helyi mentés': tr('elmentetted ezt a másolatot'),
  'lát': tr('megnézte a panel állapotát'), 'codex lát be': tr('engedted, hogy a Codex lássa a panel állapotát'), 'codex lát ki': tr('visszavontad, hogy a Codex lássa a panel állapotát'),
  'codex be': tr('engedted, hogy a Codex munkát adjon neki'), 'codex ki': tr('visszavontad, hogy a Codex munkát adjon neki'),
  'írás be': tr('engedted, hogy a munkapéldányába írjon'), 'írás ki': tr('kikapcsoltad az írást'), ir: tr('a munkapéldányába írta'), cserel: tr('a munkapéldányában módosította'), 'átvezetés': tr('átvezetted ezeket a módosításokat'), 'visszavonás': tr('visszavontad ezeket a módosításokat'), 'csomag ki': tr('elvetetted vagy lezártad ezt a csomagot'), 'munkarepó': tr('ezt választottad munkarepónak'), 'mappa be': tr('hozzáadtad ezt a mappát'), 'mappa ki': tr('visszavontad ezt a mappát'),
  kerelem: tr('külön engedéllyel olvasta'), 'fájl be': tr('engedted ezt a fájlt'), 'fájl ki': tr('visszavontad ezt a fájlt'), 'fájl nem': tr('nem engedted ezt a fájlt'),
  'munka elfogadva': tr('elfogadtad ezt a munkát'), 'munka elutasítva': tr('nem fogadtad el ezt a munkát'), 'munka döntés törölve': tr('visszavontad a döntést erről a munkáról'), 'küldő neve': tr('elnevezted a küldőt') };
// One line of the log in words. The name of the acting one stands in front of it.
const told = (x, nameOf) => x.who === 'admin' ? (actions[x.action] ?? '') + ': ' + [x.what, x.action === 'ügynök be' ? '' : nameOf(x.agent)].filter(Boolean).join(' → ') + (x.instead ? tr(' (e helyett: ') + x.instead + ')' : '') :
          (x.ok === false ? x.action === 'eszköz' ? tr('nem engedett eszköz: ') : tr('elutasítva: ') : (actions[x.action] ?? tr('kért')) + ': ') + String(x.what ?? '');
// The same log and the chats, in the form of the events that Codex's side records. No message is quoted here, only that it happened.
export function ownEvents(log, agents, nameOf) {
  const group = { claude: 'Claude', antigravity: 'Antigravity', codex: 'Codex' }, source = id => group[id] ?? nameOf(id) ?? tr('Ismeretlen');
  const said = m => m.from === 'user' ? tr('Üzenetet kapott tőled') : { done: tr('Válaszolt neked'), failed: m.reason === 'stopped' ? tr('Leállítottad a válaszát') : tr('Nem tudott válaszolni') }[m.state];
  return [...log.filter(x => x.at).map((x, n) => { const text = told(x, nameOf).trim(); return { at: x.at, source: x.who === 'admin' ? tr('Te') : source(x.who), run: x.who === 'admin' ? tr('Beállítás') : x.who === 'codex' ? tr('ATLAS-kapu') : tr('Csevegés'), type: 'panel.log', text: text[0].toUpperCase() + text.slice(1) }; }),
    ...Object.entries(agents).flatMap(([id, a]) => (a.messages ?? []).filter(m => m.from !== 'note' && said(m) && Number.isFinite(new Date(m.at).getTime())).map(m => ({ at: new Date(m.at).toISOString(), source: source(id), run: tr('Csevegés'), type: 'panel.chat', text: said(m) })))];
}
const when = t => Number.isFinite(Date.parse(t)) ? new Date(t).toLocaleString(uiLocale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';

export function rightsPage({ token, changed, loaded = () => {} }) {
  let data = null, problem = 'loading', asking = '', busy = false;
  async function api(route, body) {
    let response, result;
    try {
      response = await panelFetch('/api/jogok/' + route, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(10000) });
      result = await response.json();
    } catch { throw 'offline'; }
    if (!response.ok) throw [401, 403].includes(response.status) && !result.error ? 'denied' : result.error ?? 'unknown';
    return result;
  }
  async function load() {
    const before = JSON.stringify(data?.log);
    try { data = await api('state'); problem = data.problem ?? ''; } catch (code) { problem = code; }
    draw();
    if (JSON.stringify(data?.log) !== before) loaded();
  }
  async function set(agent, read) {
    if (busy) return;
    busy = true;
    let failed = '';
    try { data = await api('set', { agent, read }); } catch (code) { failed = code; }
    if (failed) await load();
    problem = failed || (data?.problem ?? '');
    busy = false; asking = '';
    draw(); changed();
    view.querySelector('[data-right="' + agent + '"]')?.focus();
  }
  async function revoke(agent, route, body) {
    if (busy) return;
    busy = true;
    let failed = '';
    try { data = await api(route, { agent, ...body }); } catch (code) { failed = code; }
    busy = false;
    if (failed) { await load(); problem = failed; }
    draw(); changed();
    view.querySelector('[data-right="' + agent + '"]')?.focus();
  }
  const choose = folderWindow({ api, done: (result, agent) => { data = result; problem = data.problem ?? ''; draw(); changed(); view.querySelector('[data-add="' + agent + '"]')?.focus(); } });
  const button = (text, run, cls = 'btn') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };
  const cell = (label, ...body) => el('div', 'jc', el('span', 'jl', label), ...body);
  const fixed = (sign, text, cls) => el('span', 'mark-line ' + cls, icon(sign), text);
  const nameOf = id => names[id] ?? (data?.agents[id]?.member ? person(id, data.agents[id].member).name : id && id !== 'admin' ? String(id).slice(0, 60) : undefined);
  function row(p) {
    const who = p.managed && person(p.id, data?.agents[p.id]?.member);
    const head = el('div', 'jn', el('b', '', p.name), el('span', 'sub', p.where));
    if (p.looks) {
      const on = data?.codexSees === true, known = Boolean(data) && !['loading', 'offline', 'denied'].includes(problem);
      const s = button([el('i', 'knob'), known ? on ? tr('Bekapcsolva') : tr('Kikapcsolva') : tr('Nem ismert')], () => { if (on) void revoke(p.id, 'codex-lat', { agent: undefined, allow: false }); else { asking = p.id; draw(); view.querySelector('.ask-on .pri')?.focus(); } }, 'switch');
      s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', on); s.setAttribute('aria-label', tr('Codex: a panel állapotának olvasása')); s.dataset.right = p.id; s.disabled = !known;
      return el('div', 'jr managed', head, cell(tr('A panel állapotának olvasása'), s, el('span', 'sub', tr('Írni, dönteni ezzel sem tud.'))), el('div', 'jszal', el('span', 'sub', p.note)),
        asking === p.id && el('div', 'ask-on next hot', el('div', '', el('b', '', tr('Láthassa a Codex a panel állapotát?')),
          el('p', '', tr('Ezt látja: melyik társügynök dolgozik vagy dolgozott, az átadott munkák címe, állapota és a döntésed, a repók, az águk, és hogy melyik szál hol dolgozott. Ezt nem: a csevegéseid, a postaláda, a jogosultságok, a fájlok tartalma. Amit megkérdez, eljut az OpenAI-hoz. Egyszer be is kell kötni a Codexbe: Codex-bekotes.cmd a panel mappájában.'))),
          el('div', 'acts', button(tr('Igen, bekapcsolom'), () => { asking = ''; void revoke(p.id, 'codex-lat', { agent: undefined, allow: true }); }, 'btn pri'), button(tr('Mégse'), () => { asking = ''; draw(); }))));
    }
    if (!p.managed) return el('div', 'jr', head, el('p', 'jw sub', p.note));
    const on = data?.agents[p.id]?.read === true, known = Boolean(data) && !['loading', 'offline', 'denied'].includes(problem);
    const s = button([el('i', 'knob'), known ? on ? tr('Bekapcsolva') : tr('Kikapcsolva') : tr('Nem ismert')], () => { if (on) void set(p.id, false); else { asking = p.id; draw(); view.querySelector('.ask-on .pri')?.focus(); } }, 'switch');
    s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', on); s.setAttribute('aria-label', p.name + tr(': munkarepó olvasása')); s.dataset.right = p.id; s.disabled = !known;
    const repo = known && el('span', 'sub', tr('Most: ') + (data.agents[p.id]?.repo ?? data?.own ?? tr('Alapértelmezett repó')));
    const writes = data?.agents[p.id]?.write === true, w = button([el('i', 'knob'), known ? writes ? tr('Munkapéldányba') : tr('Kikapcsolva') : tr('Nem ismert')], () => { if (writes) void revoke(p.id, 'iras', { allow: false }); else { asking = 'ir-' + p.id; draw(); view.querySelector('.ask-on .pri')?.focus(); } }, 'switch');
    w.setAttribute('role', 'switch'); w.setAttribute('aria-checked', writes); w.setAttribute('aria-label', p.name + tr(': fájl módosítása')); w.dataset.write = p.id; w.disabled = !known || !on;
    const rows = [head, cell(tr('Beszélgetés'), fixed('check', tr('Igen'), 'good')), cell(tr('Munkarepó olvasása'), s, repo), cell(tr('Fájl módosítása'), w, el('span', 'sub', on ? tr('Az eredetibe csak te vezetheted át.') : tr('Előbb az olvasás kell.'))), cell(tr('Parancs futtatása'), fixed('x', tr('Tiltva'), 'sub'))];
    const given = data?.agents[p.id]?.threads ?? [];
    rows.push(el('div', 'jszal', el('span', 'jl', tr('Codex-szál, amit magától olvashat')), given.length ? given.map(t => { const b = button(tr('Engedély visszavonása'), () => revoke(p.id, 'szal', { thread: t.id, allow: false }), 'btn'); b.setAttribute('aria-label', tr('Visszavonás: ') + t.label);
      return el('div', 'top', el('span', '', el('b', '', t.label), ' ', el('span', 'sub', t.id)), b); }) : el('span', 'sub', known ? tr('Egy sem. A Csevegésben, a Codex-szál gombnál tudsz egyet megosztani.') : tr('Nem ismert'))));
    const folders = data?.agents[p.id]?.folders ?? [], more = button([icon('folder'), tr('Mappa hozzáadása')], () => choose({ agent: p.id, name: p.name, maker: who.maker, restarts: who.restarts }));
    more.dataset.add = p.id; more.disabled = !known; more.setAttribute('aria-label', tr('Mappa hozzáadása: ') + p.name);
    rows.push(el('div', 'jszal', el('span', 'jl', tr('További mappák, csak olvasásra')), folders.length ? folders.map(f => { const b = button(tr('Engedély visszavonása'), () => revoke(p.id, 'mappa', { path: f.path, allow: false }), 'btn'); b.setAttribute('aria-label', tr('Visszavonás: ') + f.path);
      return el('div', 'top', el('span', '', el('b', '', f.name), ' ', el('code', 'asked-file', f.path)), b); }) : el('span', 'sub', known ? tr('Egy sem.') : tr('Nem ismert')), el('div', 'acts', more)));
    const files = data?.agents[p.id]?.files ?? [];
    if (files.length) rows.push(el('div', 'jszal', el('span', 'jl', tr('Külső fájlok, amiket kérésre engedtél, mindegyiket egy beszélgetésben')), files.map(f => { const b = button(tr('Engedély visszavonása'), () => revoke(p.id, 'fajl', { conversation: f.conversation, file: f.file }), 'btn'); b.setAttribute('aria-label', tr('Visszavonás: ') + f.file);
      return el('div', 'top', el('code', 'asked-file', f.file), b); })));
    if (asking === 'ir-' + p.id) rows.push(el('div', 'ask-on next hot', el('div', '', el('b', '', tr('Írhasson ') + who.the + tr(' a saját munkapéldányába?')),
      el('p', '', tr('Az eredeti fájlok nem változnak. A javaslatát a Csevegésben látod, és csak a te kattintásodra kerül át a munkarepóba. Törölni, parancsot futtatni és Gitet használni ezzel sem tud.') + (who.restarts ? tr(' A mostani beszélgetése újraindul.') : ''))),
      el('div', 'acts', button(tr('Igen, bekapcsolom'), () => { asking = ''; void revoke(p.id, 'iras', { allow: true }); }, 'btn pri'), button(tr('Mégse'), () => { asking = ''; draw(); }))));
    if (asking === p.id) rows.push(el('div', 'ask-on next hot', el('div', '', el('b', '', tr('Olvashassa ') + who.the + tr(' a munkarepót? Most ez: ') + (data?.agents[p.id]?.repo ?? data?.own ?? tr('Alapértelmezett repó'))),
      el('p', '', tr('Amit elolvas, eljut ') + who.maker + (who.home ? '.' : tr(', és több fogy a keretedből.')) + (who.restarts ? tr(' A mostani beszélgetése újraindul.') : ''))),
      el('div', 'acts', button(tr('Igen, bekapcsolom'), () => set(p.id, true), 'btn pri'), button(tr('Mégse'), () => { asking = ''; draw(); }))));
    return el('div', 'jr managed', rows);
  }
  const added = () => Object.entries(data?.agents ?? {}).filter(([, a]) => a.member).map(([id, a]) => { const who = person(id, a.member); return { id, name: who.name, where: who.kind, managed: a.member.tools !== false, note: tr('Ez a modell nem kezel eszközöket, ezért nem kaphat olvasási jogot.') }; });
  const view = el('div', 'chat jogok');
  function draw() {
    const log = data?.log ?? [], bad = problem && problem !== 'loading';
    const open = view.querySelector('details')?.open;
    const what = el('details', '', el('summary', '', tr('Mit láthat egy ügynök?')), el('div', 'body',
      el('p', '', tr('A Csevegésben kijelölt munkarepót vagy a beállított alapértelmezett repót és a hozzáadott mappákat olvashatja. Más fájlokhoz egyenként kell engedélyt kérnie. A hozzáférést az ATLAS minden kérésnél ellenőrzi.')),
      el('p', '', tr('Kimarad: minden ponttal kezdődő mappa és fájl (például a .local, benne a postaláda), a node_modules, és ami a neve alapján kulcsot vagy jelszót tartalmaz. A szövegben felismert kulcsokat a panel kitakarja, de nem ismerhet fel mindent. Képet csak a hozzáadott mappákból lát, és azon semmit nem tudunk kitakarni.'))));
    what.open = Boolean(open);
    view.replaceChildren(
      ...(bad ? [Object.assign(el('p', 'note bad', problems[problem] ?? tr('Váratlan hiba történt.')), { role: 'alert' })] : []),
      ...[...people, ...(added().length ? [{ maker: tr('Hozzáadott ügynökök'), rows: added() }] : [])].map(g => el('section', 'runs', el('h3', '', g.maker), g.rows.map(row))),
      el('section', 'runs', what),
      el('section', 'runs', el('h3', '', tr('Mit olvastak, és mit állítottál?')), log.length ? el('ul', 'jlog', log.map(x => el('li', x.ok === false ? 'warning' : '',
        el('span', 'sub', when(x.at)), el('span', '', el('b', '', nameOf(x.who) ?? tr('Ismeretlen')), ' ', told(x, nameOf))))) : el('p', 'sub', tr('Még nincs bejegyzés.'))));
  }
  draw();
  if (!document.documentElement?.hasAttribute?.('data-workspace')) void load();
  return { view, load, events: agents => ownEvents(data?.log ?? [], agents, nameOf) };
}
