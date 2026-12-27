import { tr, uiLocale, loading } from './allapot.mjs';
// The overview: three agents side by side, the chosen one below them, then one shared timeline.
// Everything here is arranged from the same reading as the other pages. Nothing is estimated.
import { active, agents, detail, el, events, filters, go, icon, logo, mailCard, names, progress, row, runDetails, status, statusButton, steps, sub } from './view.mjs';
import { face, person } from './tagok-lap.mjs';
import { jobText } from './helyi-lap.mjs';
import { repoText, threadName } from './valaszto.mjs';

const generic = {
  'agent.created': tr('Létrejött'), 'agent.started': tr('Elindult'), 'agent.returned': tr('Visszatért'), 'agent.cancelled': tr('Megszakítva'),
  'agent.failed': tr('Hibával leállt'), 'model.observed': tr('Modell azonosítva'), 'plan.updated': tr('Terv frissült'), 'review.accepted': tr('Bírálat elfogadva')
};
const codex = { 'agent.created': tr('Munkamenet létrejött'), 'agent.started': tr('Új kör indult'), 'agent.returned': tr('Kör lezárva'), 'agent.cancelled': tr('Kör megszakítva') };
const labels = { 'Shell command': tr('Parancs'), 'File change': tr('Fájlmódosítás'), 'File edit': tr('Fájlszerkesztés'), 'Tool batch': tr('Eszközcsomag'), Tool: tr('Eszköz'), exec: tr('Eszközcsomag'), exec_command: tr('Parancs'), wait: tr('Várakozás a parancsra'), apply_patch: tr('Fájlszerkesztés') };
const named = name => labels[name] ?? name.replace(/^Tool (?=\S)/, tr('Eszköz: ')).replace(/^Activity (?=\S)/, tr('Művelet: '));
// A message can be long. The overview shows its beginning, the event log all that was recorded.
const short = text => { const line = text.trim().split(/\r?\n/)[0].trim(); return line.length > 100 ? line.slice(0, 99).trimEnd() + '…' : line; };
// The recorded texts are fixed English forms. A form that is not known stays exactly as recorded.
export function eventText({ type, text, source }) {
  if (text === type.replaceAll('.', ' · ')) return (source === 'Codex' && codex[type]) || generic[type] || text;
  if (type === 'activity.reported') return { 'User message recorded': tr('Üzenetet kapott'), 'Assistant message recorded': tr('Üzenetet írt') }[text] ?? tr('Üzenet · ') + short(text);
  if (!/^tool\.(started|finished)$/.test(type)) return text;
  const plain = /^(.+) (started|finished|failed)$/.exec(text);
  if (plain) return named(plain[1]) + { started: tr(' · elindult'), finished: tr(' · befejeződött'), failed: tr(' · hibázott') }[plain[2]];
  const full = /^(.+): (\S+?)(?: \(exit (-?\d+)\))?$/.exec(text);
  if (!full) return text;
  const [, name, state, code] = full;
  if (code !== undefined && code !== '0') return named(name) + tr(' · hibakód: ') + code;
  const word = { recorded: code === '0' ? tr('lefutott') : tr('rögzítve'), completed: tr('befejeződött'), failed: tr('hibázott'), declined: tr('elutasítva') };
  return named(name) + ' · ' + (Object.hasOwn(word, state) ? word[state] : state);
}
const at = t => Date.parse(t ?? '');
export const lastOf = r => [r.last, r.end, r.start].find(t => Number.isFinite(at(t))) ?? null;
// The run a card speaks about: a running one first, then one still loading, since its time is not known yet,
// otherwise the one with the latest record.
export function leading(runs, stale) {
  return [...runs].sort((a, b) => active(b, stale) - active(a, stale) || loading(b) - loading(a) || (at(lastOf(b)) || 0) - (at(lastOf(a)) || 0))[0] ?? null;
}
export function ago(time, now = Date.now()) {
  const minutes = Math.floor((now - at(time)) / 60000);
  if (!Number.isFinite(minutes)) return tr('időpont ismeretlen');
  if (minutes < 1) return tr('most'); // A clock a little ahead counts as now as well.
  if (minutes < 60) return minutes + tr(' perce');
  if (minutes < 48 * 60) return Math.floor(minutes / 60) + tr(' órája');
  return Math.floor(minutes / 1440) + tr(' napja');
}
export function length(ms) {
  if (!Number.isFinite(ms)) return tr('Ismeretlen');
  const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return h ? h + tr(' óra ') + m + tr(' perc') : m ? m + tr(' perc ') + s % 60 + tr(' mp') : s + tr(' mp');
}
// A finished tool call makes its own start redundant, and the same step in a row is one line with a count.
// The event log keeps every record.
export function timeline(list, limit = 30) {
  const seen = new Set(), rows = [];
  for (const e of list) {
    if (e.type === 'tool.started' && seen.has(e.run)) continue;
    seen.add(e.run);
    const text = eventText(e), prev = rows.at(-1);
    if (prev && prev.run === e.run && prev.text === text) { prev.count++; continue; }
    if (rows.length === limit) break;
    rows.push({ at: e.at, source: e.source, run: e.run, text, count: 1 });
  }
  return rows;
}
export function clock(time, now = new Date()) {
  const d = new Date(time);
  const hour = d.toLocaleTimeString(uiLocale, { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? hour : d.toLocaleDateString(uiLocale, { month: '2-digit', day: '2-digit' }) + ' ' + hour;
}
export function tokens(runs) {
  const read = runs.map(r => r.total).filter(t => Number.isFinite(t?.inputTokens) && Number.isFinite(t?.outputTokens));
  return read.length ? { sum: read.reduce((n, t) => n + t.inputTokens + t.outputTokens, 0), partial: read.length < runs.length || runs.some(r => r.incomplete) } : null;
}
// Only the texts of elapsed time change between two readings. The page itself is not rebuilt for them.
export function tick(root) {
  for (const node of root.querySelectorAll('[data-ago]')) {
    const text = ago(node.dataset.ago);
    if (node.textContent !== text) node.textContent = text;
  }
}
function since(time, cls = 'sub') {
  const node = el('span', cls, ago(time));
  if (time) { node.dataset.ago = time; node.dataset.tip = new Date(time).toLocaleString(uiLocale); }
  return node;
}
const latest = r => r.events[0] && !loading(r) ? eventText({ ...r.events[0], source: r.agent }) : null;
function stateText(r, stale) {
  const on = active(r, stale);
  return el('span', on ? 'st st-running' : r.state === 'failed' || r.failure ? 'st st-failed' : 'st',
    icon(on ? 'run' : r.state === 'failed' || r.failure ? 'failed' : ['completed', 'approved'].includes(r.state) ? 'done' : 'queued'), status(r, stale));
}
function agentCard(agent, runs, stale, picked) {
  const r = leading(runs, stale), live = runs.filter(x => active(x, stale)).length;
  const b = el('button', 'ag' + (picked ? ' on' : ''), el('span', 'tile', logo(agent, live > 0)),
    el('span', 'agh', el('b', '', agent), r && !loading(r) && since(lastOf(r))), // While it loads, an earlier time would look current.
    r ? stateText(r, stale) : el('span', 'st', icon('none'), stale ? tr('Nem ellenőrizhető') : tr('Nincs futás')),
    el('span', 'agt', r ? latest(r) ?? r.task ?? r.label : tr('Nincs ismert futás a kiválasztott körben.')),
    live > 1 && el('span', 'sub', tr('{n} futás aktív', { n: live })));
  b.type = 'button';
  b.id = 'ag-' + agent;
  b.dataset.pick = agent;
  if (agent === 'Codex' && r) b.dataset.session = r.id;
  b.setAttribute('aria-pressed', String(picked));
  return b;
}
const pair = (name, ...value) => el('div', 'fact', el('dt', '', name), el('dd', '', ...value));
function chosen(agent, runs, stale, availability) {
  const r = leading(runs, stale);
  const program = agent === 'Antigravity' && sub(tr('Helyi program · '), { 'available-unverified': tr('megtalálható'), unavailable: tr('nem található') }[availability] ?? tr('ismeretlen'), tr('. Ez önmagában nem igazol bírálatot.'));
  if (!r) return el('section', 'agd', el('h3', '', agent), sub(stale ? tr('Az állapot most nem elérhető. Az utolsó ismert adatban nem volt futás.') : tr('Nincs ismert futás a kiválasztott körben.')), program);
  const used = r.agent === 'Codex' && tokens([r]), change = latest(r);
  const approval = agent === 'Codex' && go('decision', tr('Jóváhagyások ehhez a szálhoz'), 'btn');
  if (approval) approval.dataset.session = r.id;
  const details = detail('fo-' + r.id, tr('Részletek'), runDetails(r, stale, { overview: true }));
  if (approval) details.firstChild.dataset.session = r.id;
  return el('section', 'agd',
    el('div', 'agm', el('div', 'agn', logo(agent, active(r, stale)), el('b', '', agent), stateText(r, stale)), el('h3', '', threadName(r)),
      r.agent === 'Codex' && r.repos !== undefined && el('p', '', el('span', 'sub', tr('Repó ')), loading(r) ? tr('Még tölt, nem ismert') : repoText(r)),
      r.task && !r.label.includes(r.task) && el('p', '', el('span', 'sub', tr('Feladat ')), r.task),
      el('p', '', el('span', 'sub', tr('Legutóbbi változás ')), loading(r) ? tr('Még tölt, nem ismert') : change ? el('b', '', change) : tr('Nincs rögzített esemény'), !loading(r) && change && ' ', !loading(r) && change && since(r.events[0].at)),
      r.failure && el('p', 'error', r.failure),
      r.plan.length ? el('div', 'agp',
        el('b', '', r.planScope === 'current' ? (active(r, stale) ? tr('Aktuális terv') : tr('Legutóbbi terv')) : tr('Munkaterv'),
          r.planSource === 'CoC' && ' · ATLAS', ' · ', progress(r)),
        r.planRevision > 1 && sub(tr('Frissítve · ') + tr('{n}. változat', { n: r.planRevision })),
        steps(r, stale)) : agent === 'Codex' && sub(stale || r.errors?.length || !r.thread && r.claimed
          ? tr('A terv forrása most nem ellenőrizhető.') : r.counts?.total ? progress(r) : tr('Nincs rögzített munkaterv.')),
      runs.length > 1 && sub(tr('Még {n} futás a lenti listában.', { n: runs.length - 1 })), program, approval),
    el('div', 'ags', el('dl', '',
      r.agent === 'Codex' ? pair(tr('Munkamenet, szünetekkel'), loading(r) ? tr('Még tölt, nem ismert') : length(r.span)) :
        r.live ? pair(tr('Mióta dolgozik?'), since(r.start, '')) : r.start && r.end ? pair(tr('Futás hossza'), length(at(r.end) - at(r.start))) : pair(tr('Kezdés'), r.start ? new Date(r.start).toLocaleString(uiLocale) : tr('Ismeretlen')),
      pair(tr('Modell'), r.model ?? tr('Ismeretlen')),
      r.agent === 'Codex' && pair(tr('Tokenek, bemenet + kimenet'), loading(r) ? tr('Még tölt, nem ismert') : used ? used.sum.toLocaleString(uiLocale) + (used.partial ? tr(' (részleges)') : '') : tr('Nincs adat')))),
    r.agent === 'Codex' && statusButton(r),
    details);
}
function shared(runs) {
  const rows = timeline(events(runs)), names = new Map(runs.map(r => [r.id, r])), four = rows.some(e => e.source === 'Ollama');
  return el('section', four ? 'ido negy' : 'ido', el('div', 'sh', el('h2', '', tr('Közös időrend')), go('log', tr('Teljes napló'))),
    rows.length ? Object.assign(el('ol', '', rows.map(e => {
      const dot = el('span', 'sav', el('i'));
      dot.dataset.n = e.source === 'Ollama' ? 3 : agents.indexOf(e.source);
      dot.setAttribute('aria-hidden', 'true');
      return el('li', '', el('time', '', clock(e.at)), dot, logo(e.source, false, names.get(e.run)?.model),
        el('div', '', el('span', '', e.text, e.count > 1 && el('b', 'szor', ' ×' + e.count)), sub(e.source === 'Ollama' ? names.get(e.run)?.model ?? 'Ollama' : e.source, ' · ', names.get(e.run)?.label ?? e.run)));
    })), { tabIndex: 0, ariaLabel: tr('Legutóbbi események') }) : sub(tr('Nincs megjeleníthető esemény.')));
}
function spent(runs) {
  const own = tokens(runs.filter(r => r.agent === 'Codex'));
  return el('section', 'left', el('div', 'sh', el('h2', '', tr('Fogyasztás')), go('gauge', tr('Részletek'))),
    agents.map(a => el('div', 'fogy', logo(a, false), el('b', '', a),
      a === 'Codex' && own ? el('span', '', own.sum.toLocaleString(uiLocale) + tr(' token')) : el('span', 'sub', tr('nincs mérés')))),
    sub((own ? tr('Közvetlen bemenet és kimenet, gyorsítótár nélkül') + (own.partial ? tr(', részleges mérés. ') : '. ') : '') + tr('Előfizetési keret: nincs hiteles mérés.')));
}
// At most four cards side by side, and rows as even as possible: 5 is 3 + 2, 7 is 4 + 3.
export function rowSizes(n, most = 4) {
  const rows = Math.ceil(n / most);
  return Array.from({ length: rows }, (_, i) => Math.floor(n / rows) + (i < n % rows ? 1 : 0));
}
export function arranged(cards) {
  let at = 0;
  return el('div', 'ags3', rowSizes(cards.length).map(size => {
    const row = el('div', 'agsor', cards.slice(at, at += size));
    row.dataset.n = size;
    return row;
  }));
}
// The way from a card in an upper row to the details below: down, along the gap between two rows, then down between
// the cards of the next row. `rows` holds the boxes of the cards as { left, right, top, bottom }, row by row.
export function cable(rows, row, x, end) {
  const points = [[x, Math.max(...rows[row].map(c => c.bottom))]];
  for (let i = row + 1; i < rows.length; i++) {
    const cards = [...rows[i]].sort((a, b) => a.left - b.left), above = Math.max(...rows[i - 1].map(c => c.bottom)), top = Math.min(...cards.map(c => c.top));
    const gaps = cards.slice(1).map((c, n) => (cards[n].right + c.left) / 2);
    const next = gaps.length ? gaps.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a) : cards[0].left - 7;
    const y = (above + top) / 2;
    points.push([x, y], [next, y]);
    x = next;
  }
  return [...points, [x, end]];
}
// The same corners, rounded.
export function drawn(points, r = 7) {
  const at = p => p.map(n => Math.round(n * 10) / 10).join(' '), toward = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = Math.min(r, d / 2) / d; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  return 'M' + at(points[0]) + points.slice(1, -1).map((p, i) => ' L' + at(toward(p, points[i])) + ' Q' + at(p) + ' ' + at(toward(p, points[i + 2]))).join('') + ' L' + at(points.at(-1));
}
// Measured after every drawing and resizing, because the rows depend on the width.
export function wire(root) {
  const field = root.querySelector('.ags3'), on = field?.querySelector('.ag.on'), goal = root.querySelector('.agd');
  field?.querySelector('.kabel')?.remove();
  if (!on || !goal) return;
  const zero = field.getBoundingClientRect(), rows = [];
  for (const card of field.querySelectorAll('.ag')) {
    const b = card.getBoundingClientRect(), box = { left: b.left - zero.left, right: b.right - zero.left, top: b.top - zero.top, bottom: b.bottom - zero.top, on: card === on };
    const row = rows.find(r => Math.abs(r[0].top - box.top) < 4);
    if (row) row.push(box); else rows.push([box]);
  }
  const row = rows.findIndex(r => r.some(c => c.on)), last = row === rows.length - 1;
  on.classList.toggle('utolso', last);
  if (last || !zero.width) return;
  const me = rows[row].find(c => c.on), end = goal.getBoundingClientRect().top - zero.top, tile = on.querySelector('.tile').getBoundingClientRect();
  const points = cable(rows, row, tile.width ? tile.left + tile.width / 2 - zero.left : (me.left + me.right) / 2, end - 8), [x] = points.at(-1);
  const make = (name, set) => { const n = document.createElementNS('http://www.w3.org/2000/svg', name); for (const [k, v] of Object.entries(set)) n.setAttribute(k, v); return n; };
  const svg = make('svg', { class: 'kabel', 'aria-hidden': 'true', width: zero.width, height: Math.max(end, 1) });
  svg.append(make('path', { d: drawn(points) }), make('circle', { cx: points[0][0], cy: points[0][1], r: 4 }), make('path', { class: 'hegy', d: `M${x - 10} ${end + .5} L${x} ${end - 10} L${x + 10} ${end + .5} Z` }));
  field.append(svg);
}
// An added agent takes part in the chat only, so its card speaks about that and claims nothing more.
const spoke = a => a.messages.findLast(m => m.from !== 'note');
function chatState(a) {
  if (!a.available) return el('span', 'st', icon('none'), tr('Nem található'));
  if (a.local?.stage === 'fut') return el('span', 'st st-running', icon('run'), tr('Dolgozik'));
  if (a.local?.stage === 'kesz' && !a.busy) return el('span', 'st warning', icon('queued'), tr('Rád vár'));
  return a.asks?.length ? el('span', 'st', icon('queued'), tr('Engedélyt kér')) : a.busy ? el('span', 'st st-running', icon('run'), tr('Válaszol')) : el('span', 'st', icon('queued'), a.messages.length ? tr('Nem dolgozik') : tr('Még nem beszéltetek'));
}
function memberCard([id, a], picked, jobs, stale) {
  // The newer one of the chat and the work for Codex gives the time and the words.
  const last = spoke(a), who = person(id, a.member), job = leading(jobs, stale), said = last && new Date(last.at).toISOString(), did = job && lastOf(job), own = a.local && jobText(a.local), work = !own && !a.busy && did && (active(job, stale) || !said || at(did) > at(said)), time = own ? new Date(a.local.ended ?? a.local.started).toISOString() : work ? did : said;
  const b = el('button', 'ag' + (picked ? ' on' : ''), el('span', 'tile', face(a.member, a.busy || a.local?.stage === 'fut' || Boolean(job && active(job, stale)))), el('span', 'agh', el('b', '', who.name), time && since(time)), work ? stateText(job, stale) : chatState(a), el('span', 'agt', own || (work ? latest(job) ?? job.label : who.kind)));
  b.type = 'button'; b.id = 'ag-' + id; b.dataset.pick = id;
  b.setAttribute('aria-pressed', String(picked));
  return b;
}
// Measured by Ollama after the latest answer in the chat.
export const onCard = ({ size, vram }) => { const gb = n => (n / 1e9).toLocaleString(uiLocale, { maximumFractionDigits: 1 }) + ' GB'; return vram >= size ? tr('teljes egészében (') + gb(size) + ')' : vram ? Math.floor(vram / size * 100) + tr('%-a (') + gb(vram) + tr(' a ') + gb(size) + tr('-ból), a többi lassabban, a processzoron') : tr('semennyi, a processzor számol'); };
function chosenMember([id, a], jobs, stale) {
  const who = person(id, a.member), last = spoke(a), open = el('button', 'btn', icon('chat'), tr('Csevegés megnyitása')), reach = [a.read && (a.repo?.name ?? tr('a projekt')), a.thread && tr('Codex-szál: ') + a.thread, ...(a.folders ?? [])].filter(Boolean);
  open.type = 'button'; open.dataset.talk = id;
  return el('section', 'agd', el('div', 'agm', el('div', 'agn', face(a.member, a.busy || a.local?.stage === 'fut'), el('b', '', who.name), chatState(a)), el('h3', '', who.kind),
    a.local && jobText(a.local) && el('p', '', el('b', '', jobText(a.local)), ' ', go('local', tr('Megnyitás'))),
    el('p', '', el('span', 'sub', tr('Amit kap, eljut ')), who.maker), el('p', '', el('span', 'sub', tr('Mit olvashat? ')), a.member.tools === false ? tr('Semmit. Ez a modell nem tud fájlt megnyitni, csak a neki küldött szöveggel dolgozik.') : reach.length ? reach.join(' · ') : tr('Még semmit. A Jogosultságok oldalon engedélyezheted.')),
    a.member.kind === 'ollama' && !a.member.remote && el('p', '', el('span', 'sub', tr('Munka a Codextől: ')), a.codex ? tr('kaphat. Ott csak azt látja, amit a Codex ad neki.') : tr('nem kaphat. Az Ügynökök oldalon kapcsolhatod be.'))),
  el('div', 'ags', el('dl', '', pair(tr('Üzenetek ebben a beszélgetésben'), String(a.messages.filter(m => m.from !== 'note').length)), pair(tr('Legutóbbi üzenet'), last ? new Date(last.at).toLocaleString(uiLocale) : tr('Még nem volt')), pair(tr('Modell'), a.model ?? a.member.model ?? tr('Még nem ismert')), a.placed && pair(tr('A videókártyán fut'), onCard(a.placed)), jobs.length > 0 && pair(tr('A Codexnek végzett munkák'), String(jobs.length))), el('div', 'acts', open)),
  jobs.length > 0 && el('div', 'agj', [...jobs].sort((x, y) => at(lastOf(y)) - at(lastOf(x))).slice(0, 5).map(r => row(r, stale, 'tag-'))));
}
export function home(data, state, head, waiting, filtered, extra) {
  const { runs } = data, { stale } = state, jobs = m => runs.filter(r => r.agent === 'Ollama' && r.model === m.model), members = Object.entries(state.members ?? {}).filter(([, a]) => a.member);
  const member = members.find(([id]) => id === state.picked), picked = member || agents.includes(state.picked) ? state.picked : 'Codex';
  const of = agent => runs.filter(r => r.agent === agent);
  const outside = go('decision', tr('Összes jóváhagyás megnyitása szűrés nélkül'));
  outside.dataset.allDecisions = '';
  return el('div', 'home', head, arranged([...agents.map(a => agentCard(a, of(a), stale, a === picked)), ...members.map(m => memberCard(m, m[0] === picked, jobs(m[1].member), stale))]),
    member ? chosenMember(member, jobs(member[1].member), stale) : chosen(picked, of(picked), stale, data.availability),
    shared(runs),
    el('aside', 'rcol', state.mail && mailCard(state.mail), el('section', waiting.length || state.outside ? 'ask hot' : 'ask', el('h2', '', tr('Jelentések és jóváhagyások')),
      waiting.some(item => item.report) ? sub(tr('A lezárt köröknél is jelezhetsz vissza.')) : null,
      el('b', '', waiting.length ? tr('{n} teendő', { n: waiting.length }) : state.outside ? tr('A kijelölésben nincs függő döntés') : tr('Nincs függő döntés')),
      waiting.slice(0, 3).map(r => sub(r.title)), go('decision', tr('Jelentések és ellenőrzések')),
      state.outside ? [sub(tr('{n} teendő a szűrésen kívül', { n: state.outside })), outside] : []),
      (state.todo ?? []).map(({ page, count }) => el('section', 'ask hot', el('h2', '', names[page]),
        el('b', '', tr('{n} teendő', { n: count })), go(page, tr('Megnyitás')))), spent(runs)),
    el('section', 'runs', el('h2', '', tr('Futások')), filters(state, false, extra), filtered.length ? filtered.map(r => row(r, stale, 'run-')) : sub(tr('Nincs találat.'))));
}
