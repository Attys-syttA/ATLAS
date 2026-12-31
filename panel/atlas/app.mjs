import { tr, uiLocale, statusText } from './allapot.mjs';
import { headline, actionHints, active, panelFetch, el, icon, navSymbol, names, render, journal, events, status, errorText, idText } from './view.mjs';
import { statusWindow } from './csatolas.mjs';
import { mailbox } from './mail.mjs';
import { chatroom } from './cseveges.mjs';
import { rightsPage } from './jogok-lap.mjs';
import { workPage, decisionPage } from './munka-lap.mjs';
import { clock, tick, wire } from './attekintes.mjs';
import { decisionItems, visitTracker, repoGroups, reportScope, threadGroups, whole, within } from './valaszto.mjs';
import { localPage } from './helyi-lap.mjs';
import { launchPage } from './inditas-lap.mjs';
import { teamPage } from './tagok-lap.mjs';
import { threadWindow } from './szal-ablak.mjs';
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
let token = params.get('token');
const initialPage = params.get('page');
params.delete('token');
history.replaceState(null, '', location.pathname === '/control' ? '/' : location.pathname);
if (!token && params.has('ticket')) {
  try {
    const reply = await fetch('/api/entry', { method: 'POST', credentials: 'omit', redirect: 'error',
      headers: { Authorization: 'Bearer ' + params.get('ticket'), 'Content-Type': 'application/json' } });
    if (reply.ok) token = (await reply.json()).token;
  } catch { /* The normal access warning below explains how to reopen the panel. */ }
}
const appearanceKey = 'atlas.public.appearance.v1';
const defaults = { pal: 'indigo', theme: 'dark', size: 18, accent: 'a1', dens: 'wide', bg: 'network', str: 70, box: 10, icons: 'auto', menu: 'icons' };
const choices = {
  pal: [tr('Színpaletta'), { indigo: tr('Indigókék'), petrol: tr('Petrolzöld'), grafit: tr('Grafitszürke'), powershell: 'PowerShell', cmd: 'CMD' }],
  accent: [tr('Kiemelőszín'), { a1: tr('Levendulakék'), a2: tr('Türkiz'), a3: tr('Orgona'), a4: 'Lime' }],
  theme: [tr('Téma'), { dark: tr('Sötét'), light: tr('Világos') }],
  size: [tr('Betűméret'), Object.fromEntries([16, 18, 20, 22].map(n => [n, n + ' px']))],
  dens: [tr('Elrendezés'), { wide: tr('Kényelmes'), tight: tr('Sűrű') }],
  menu: [tr('Bal menü'), { icons: tr('Csak ikon'), labels: tr('Ikon és felirat') }],
  icons: [tr('Ikonsor'), { auto: tr('Automatikus'), line: tr('Vonalas'), cut: tr('Műszaki'), solid: tr('Tömör'), pixel: tr('Pixeles') }],
  bg: [tr('Háttér'), { network: tr('Hálózatos'), contour: tr('Szintvonalas'), vezerlo: tr('Vezérlőterem'), neonvaros: tr('Neonváros'), szerver: tr('Szerverek'), codemap: tr('Kódtérkép'), coderain: tr('Kódeső'), circuit: tr('Áramkör'), circuitrain: tr('Áramkör + kód'), branches: tr('Ágak'), branchrain: tr('Ágak + kód'), corridor: tr('Kódfolyosó'), plain: tr('Egyszínű') }]
};
const preview = document.documentElement.hasAttribute('data-preview');
const workspace = preview && document.documentElement.hasAttribute('data-workspace');
const registered = document.documentElement.hasAttribute('data-registered');
const actions = el('section', 'pane kis');
const controller = registered && token
  ? (await import('/assets/http-entry.mjs')).atlasControls(actions, token, async id => {
    await refresh();
    if (id && all.runs.some(run => run.id === id && run.agent === 'Codex')) {
      repoId = '';
      selectSession(id);
      selectors();
      show('home');
    }
  }) : null;
let watchingCompanions = false, manual = false, folder = '', limited = false, revoked = false;
function folderPrompt() {
  const box = el('dialog', 'folder-dialog'), title = el('h2', '', tr('Munkamappa'));
  title.id = 'folder-title';
  box.setAttribute('aria-labelledby', title.id);
  const input = el('input', ''), error = el('p', 'warning');
  input.id = 'folder-path';
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  error.setAttribute('role', 'alert');
  const allow = el('button', 'btn pri', tr('Felderítés engedélyezése'));
  const close = el('button', 'btn', tr('Mégse'));
  const forget = el('button', 'btn', tr('Hozzáférés visszavonása'));
  const profile = el('button', 'btn', tr('Regisztrált profil megnyitása'));
  const extra = el('input', '');
  extra.type = 'checkbox';
  extra.checked = watchingCompanions;
  input.addEventListener('input', () => { extra.checked = false; }, {once:true});
  extra.id = 'companion-access';
  const inspect = el('button', 'btn', tr('VS Code és DevTools ellenőrzése'));
  const output = el('p', 'sub');
  output.setAttribute('role','status');
  inspect.onclick = async () => {
    inspect.disabled = true;
    output.textContent = tr('Betöltés…');
    try {
      const response = await panelFetch('/api/desktop-status', {method:'POST', credentials:'omit', redirect:'error',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8000)});
      const status = response.ok && (await response.json()).status;
      if (!status) throw Error();
      output.textContent = [status.editor ? tr('Van VS Code-ablak.') : tr('Nem látható VS Code-ablak.'),
        status.devtools ? tr('Fut DevTools MCP folyamat. A kapcsolat nem igazolt.') : tr('Nem észlelhető DevTools MCP folyamat.')].join(' ');
    } catch { output.textContent = tr('Nem ellenőrizhető'); }
    finally { inspect.disabled = false; }
  };
  const row = el('div', 'folder-actions', allow, close);
  box.append(title, el('p', 'sub', tr('A panel csak a kiválasztott mappát és közvetlen repóit figyeli. Az időablakot és a szálak számát a Codex-szál melletti Szűrő gombbal állíthatod be. A helyi naplók alapján kapcsolja őket a repókhoz.')),
    el('label', '', tr('A munkamappa teljes elérési útja'), input),
    el('label','companion-opt',extra,tr('A Claude (VS Code) és az Antigravity helyi munkameneteinek figyelése is')),
    el('p','sub',tr('A panel a helyi naplókat és az Antigravity indexét olvassa. Csak az engedélyezett mappához tartozó állapotokat mutatja. A hozzáférés a mappa bezárásáig él.')),
    row, error, inspect, output);
  if (folder || manual) box.append(forget);
  if (!manual) box.append(el('hr', ''), el('p', 'sub', tr('Kézi csatlakoztatáshoz, indításhoz és jóváhagyáshoz külön megnyithatod a helyi regisztrációkat. Ez lezárja a mappa figyelését.')), profile);
  close.onclick = () => box.close();
  box.onclose = () => box.remove();
  async function apply(data) {
    if (allow.disabled) return;
    if (data.folder !== null && controller.hasDraft()) { error.textContent = tr('Előbb mentsd vagy töröld a piszkozatot.'); return; }
    allow.disabled = profile.disabled = forget.disabled = close.disabled = true;
    box.oncancel = event => event.preventDefault();
    try {
      const reply = await panelFetch('/api/folder', { method: 'POST', credentials: 'omit', redirect: 'error',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(data), signal: AbortSignal.timeout(10000) });
      if (!reply.ok) throw Error();
      box.close();
      clearData();
      await refresh();
    } catch {
      error.textContent = tr('A beállítás nem sikerült. Ellenőrizd a mappa eredeti, teljes útvonalát és a hozzáférést.');
      allow.disabled = profile.disabled = forget.disabled = close.disabled = false;
      box.oncancel = null;
    }
  }
  allow.onclick = () => apply({ folder: input.value.trim(), companions: extra.checked });
  input.onkeydown = event => { if (event.key === 'Enter') allow.click(); };
  forget.onclick = () => apply({ folder: null });
  profile.onclick = () => apply({ manual: true });
  document.body.append(box);
  box.showModal();
  input.focus();
}
if (controller) {
  const folders = el('button', 'btn', tr('Munkamappa'));
  folders.id = 'folder-access';
  folders.onclick = folderPrompt;
  const connect = el('button', 'btn', tr('Munkamenet csatlakoztatása'));
  connect.id = 'connect-session';
  connect.hidden = true;
  connect.onclick = () => controller.connect(connect);
  $('language').before(folders, connect);
}
function clearData() {
  generation++;
  manual = false;
  folder = '';
  limited = revoked = false;
  projects = repos = [];
  reports = null;
  all = whole([]);
  repoId = '';
  selectSession('');
  last = null;
  if (controller) $('connect-session').hidden = true;
  controller?.display(null);
  reset();
  selectors();
  draw(true);
}
function accessHint() {
  const choose = el('button', 'btn', tr('Munkamappa'));
  choose.onclick = folderPrompt;
  return el('section', 'pane', el('h2', '', folder ? tr('Csak olvasás') : tr('Válassz munkamappát')),
    el('p', '', folder ? tr('Az indítás és a jóváhagyás a regisztrált profilban érhető el.') :
      tr('Engedélyezd egy mappa figyelését, vagy nyisd meg a regisztrált profilt.')), el('div', '', choose));
}
const offline = page => registered
  ? ['work', 'posta', 'local', 'agents', 'rights'].includes(page)
  : workspace && ['launch', 'chat', 'local', 'agents', 'rights', 'decision'].includes(page);
const look = preview ? { ...defaults, pal: 'petrol', accent: 'a3', icons: 'line', bg: 'szerver', str: 90, box: 19 } : { ...defaults };
if (preview) {
  document.title = registered ? 'ATLAS 2.2.29' : workspace ? tr('ATLAS 2.2.29 · Saját mappa') : tr('ATLAS 2.2.29 · Kétnyelvű előnézet');
  const version = document.querySelector('.brand small');
  if (version && !registered) version.textContent = version.textContent.split(' · ')[0] + ' · ' + tr('Előnézet');
  // Translate only static shell text, before user content enters the DOM.
  for (const element of document.querySelectorAll('.bar label, #refresh, #look, #settings label, #heading, #close, #reset')) {
    const node = element.firstChild;
    if (node?.nodeType === Node.TEXT_NODE) node.data = node.data.replace(/\S.*\S/u, tr);
  }
  for (const element of document.querySelectorAll('.rail[aria-label], #help')) {
    element.setAttribute('aria-label', tr(element.getAttribute('aria-label')));
  }
  const toggle = $('language');
  const next = document.documentElement.lang === 'en' ? 'hu' : 'en';
  toggle.hidden = !token;
  toggle.lang = next;
  toggle.textContent = next.toUpperCase();
  toggle.setAttribute('aria-label', next === 'en' ? 'English' : 'Magyar');
  const edited = new Set();
  document.addEventListener('input', ({ target }) => {
    if (target.matches('textarea, input[type=text]') && !target.closest('.atlas-actions, .local-session-dialog, .folder-dialog')) {
      if (target.value) edited.add(target); else edited.delete(target);
    }
  });
  toggle.onclick = () => {
    if (!token) return;
    if (controller?.hasDraft() || [...edited, ...document.querySelectorAll('textarea')].some(node => node.value)
      || document.querySelector('.csatolmanyok:not([hidden]),input[type=file]:not([hidden])')) {
      alert(tr('A nyelvváltás előtt mentsd vagy töröld a piszkozatot és a csatolmányokat.'));
      return;
    }
    const fragment = new URLSearchParams({ token, page: state.page });
    location.replace('/?lang=' + next + '#' + fragment);
  };
}
try {
  const saved = JSON.parse(localStorage.getItem(appearanceKey));
  for (const [k, [, options]] of Object.entries(choices)) {
    if (typeof saved?.[k] === typeof defaults[k] && Object.hasOwn(options, saved[k])) look[k] = saved[k];
  }
  if (Number.isInteger(saved?.str) && saved.str >= 10 && saved.str <= 100) look.str = saved.str;
  if (Number.isInteger(saved?.box) && saved.box >= 0 && saved.box <= 60) look.box = saved.box;
} catch { /* Optional local preferences. */ }
// Every palette brings its own icon set, unless the user has chosen one.
function dressNav() {
  const set = look.icons !== 'auto' ? look.icons : { petrol: 'cut', grafit: 'solid', powershell: 'cut', cmd: 'pixel' }[look.pal] ?? 'line';
  document.documentElement.dataset.set = set;
  for (const use of document.querySelectorAll('.at use')) {
    const { name } = use.dataset;
    use.setAttribute('href', navSymbol(set, name));
  }
}
function navIcon(name) {
  const svg = icon('');
  svg.setAttribute('class', 'at');
  svg.firstChild.dataset.name = name;
  return svg;
}
function apply(save = true) {
  const root = document.documentElement;
  for (const k of Object.keys(choices)) root.dataset[k] = look[k];
  root.style.fontSize = look.size + 'px';
  placeHeader();
  root.style.setProperty('--ill', look.str / 100);
  root.style.setProperty('--box', 100 - look.box + '%');
  for (const b of $('options').querySelectorAll('button')) {
    const { key, value } = b.dataset;
    b.setAttribute('aria-pressed', String(look[key]) === value);
    if (key === 'accent') b.textContent = ({
      petrol: { a1: tr('Türkiz'), a2: tr('Levendula'), a3: tr('Homok'), a4: tr('Rózsa') },
      grafit: { a1: tr('Cián'), a2: tr('Rózsa'), a3: tr('Ezüst'), a4: 'Lime' },
      powershell: look.theme === 'light' ? { a1: tr('Kék'), a2: tr('Cián'), a3: tr('Bíbor'), a4: tr('Fekete') } : { a1: tr('Sárga'), a2: tr('Cián'), a3: tr('Bíbor'), a4: tr('Fehér') },
      cmd: { a1: look.theme === 'light' ? tr('Fekete') : tr('Fehér'), a2: tr('Zöld'), a3: look.theme === 'light' ? tr('Barna') : tr('Sárga'), a4: tr('Cián') }
    }[look.pal] ?? choices.accent[1])[value];
  }
  dressNav();
  $('intensity').value = look.str;
  $('intensity').disabled = look.bg === 'plain';
  $('percent').value = look.bg === 'plain' ? tr('nincs grafika') : look.str + '%';
  $('boxes').value = look.box;
  $('boxes').disabled = look.bg === 'plain';
  $('boxper').value = look.bg === 'plain' ? tr('nincs grafika') : look.box + '%';
  if (save) {
    try { localStorage.setItem(appearanceKey, JSON.stringify(look)); } catch {}
  }
}
for (const [key, [label, options]] of Object.entries(choices)) {
  const group = el('div', 'seg');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  for (const [value, text] of Object.entries(options)) {
    const b = el('button', key === 'accent' ? 'acc-' + value : '', text);
    Object.assign(b.dataset, { key, value });
    b.onclick = () => { look[key] = key === 'size' ? Number(value) : value; apply(); };
    group.append(b);
  }
  $('options').append(el('section', 'opt-' + key, el('h3', '', label), group));
}
apply(false);
const appearance = $('look');
appearance.setAttribute('aria-label', appearance.textContent);
appearance.setAttribute('aria-haspopup', 'dialog');
appearance.replaceChildren(icon('look'));
$('refresh').prepend(icon('redo'));
$('look').onclick = () => $('settings').showModal();
$('close').onclick = () => $('settings').close();
$('intensity').oninput = e => { look.str = Number(e.target.value); apply(); };
$('boxes').oninput = e => { look.box = Number(e.target.value); apply(); };
$('reset').onclick = () => { Object.assign(look, defaults); apply(); };

// What the panel knows about its own latest reading, for the status text.
const reading = { readAt: null, problem: tr('még nem ellenőrizhető, az első olvasás tart'), notes: [] };
const codexRuns = () => all.runs.filter(r => r.agent === 'Codex').map(r => ({ key: r.id, run: r }))
  .sort((a, b) => (Date.parse(b.run.last) || 0) - (Date.parse(a.run.last) || 0));
const openStatus = statusWindow({
  threads: () => codexRuns().map(({ key, run }) => ({ key, name: run.label + ' · ' + idText(run) })),
  async read(key) {
    await refresh();
    const run = key && codexRuns().find(r => r.key === key)?.run;
    return { gone: Boolean(key && !run), text: statusText(run || null, reading, { label: r => status(r, false), errorText }) };
  }
});
const attach = into => openStatus(undefined, into);
const mail = mailbox({ token: () => token, changed: () => draw(), attach });
const codexThread = threadWindow({ token: () => token, changed: () => { void talk.load(); void admin.load(); } });
const talk = chatroom({ token: () => token, changed: () => draw(), visible: () => state.page === 'chat', attach, codexThread });
const admin = rightsPage({ token: () => token, changed: () => void talk.load(), loaded: () => draw() });
const show = page => { state.page = page; reset(); $('scroll').scrollTop = 0; draw(true); };
const talkTo = agent => { talk.select(agent); show('chat'); };
const team = teamPage({ token: () => token, talkTo, changed: async () => { await talk.load(); void admin.load(); draw(); } });
const unseen = visitTracker();
const jobs = workPage({ token: () => token, visible: () => state.page === 'work', changed: () => void refresh() });
const decisions = decisionPage({ token: () => token, refresh: () => refresh() });
let reports;
const files = localPage({ token: () => token, team: () => show('agents'), changed: () => draw() });
const starter = launchPage({ token: () => token, visible: () => state.page === 'launch', changed: () => draw() });
const compactPages = { work: jobs, posta: mail, chat: talk, local: files, rights: admin };
const pages = { launch: starter.view, decision: decisions.view };
for (const [key, section] of Object.entries(compactPages)) pages[key] = section.view;
// The header stays beside the fixed corner. A narrow window has no room for that, there it scrolls with the page.
function placeHeader() {
  const app = document.querySelector('.app'), bar = $('pagebar'), rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const wide = app.clientWidth > 55 * rem;
  if (wide === (bar.parentElement === app)) return;
  const { activeElement: focus } = document;
  if (wide) document.querySelector('.corner').after(bar, $('connection'));
  else { $('scroll').prepend(bar); bar.append($('connection')); }
  if (bar.contains(focus)) focus.focus({ preventScroll: true });
}
function pageHeader(page) {
  const bar = $('pagebar');
  if (bar.dataset.page === page) return;
  bar.dataset.page = page;
  const section = compactPages[page];
  bar.classList.toggle('compact', Boolean(section));
  $('pageTitle').textContent = page === 'home' ? tr('Ügynökök állapota') : names[page];
  if (section === mail && !workspace) {
    $('pageHeading').append(mail.summary);
    $('refresh').before(mail.compose);
  } else {
    mail.summary.remove();
    mail.compose.remove();
  }
}
const state = { page: preview && Object.hasOwn(names, initialPage) ? initialPage : 'home', agent: tr('Mind'), query: '', stale: false, picked: 'Codex' };
let projects = [], repos = [], all = whole([]), repoId = '', sessionId = '', pinnedThread, last, generation = 0, timer;
const hints = { launch: tr('Programok és eszközök indítása'), home: tr('Az ügynökök állapota'), work: tr('A kiadott munkák követése'), posta: tr('Levelek és válaszok'),
  chat: tr('Beszélgetés az ügynökökkel'), local: tr('Fájlok feldolgozása helyi modellel'), decision: tr('Jelentések, kérdések és válaszok'), gauge: tr('Felhasznált tokenek és keretek'),
  agents: tr('A csapat tagjai'), rights: tr('Ki mit olvashat és írhat'), log: tr('Minden esemény időrendben') };
for (const [page, label] of Object.entries(names)) {
  const b = el('button', '', navIcon(page), el('span', 'lbl', label));
  Object.assign(b.dataset, { page, tip: label, sub: hints[page] ?? '' });
  $('nav').append(el('li', '', b));
}
dressNav();
// The embedded session controller has its own translations and action vocabulary.
const controllerHints = new Map([
  [uiLocale === 'en-GB' ? 'Available sessions' : 'Elérhető munkamenetek', tr('Böngészés a helyi beszélgetésekben')],
  [uiLocale === 'en-GB' ? 'Find by UUID' : 'Keresés UUID szerint', tr('Azonosító megadása kereséshez')],
  [uiLocale === 'en-GB' ? 'Find by JSONL file' : 'Keresés JSONL-fájl szerint', tr('Naplófájl útvonalának megadása')],
  [uiLocale === 'en-GB' ? 'Search available sessions' : 'Elérhető munkamenetek keresése', tr('Szűrt beszélgetések listázása')],
  [uiLocale === 'en-GB' ? 'Confirm connection' : 'Csatlakoztatás jóváhagyása', tr('Kijelölt beszélgetések csatlakoztatása')],
  [uiLocale === 'en-GB' ? 'Confirm reconnection' : 'Újracsatlakoztatás jóváhagyása', tr('Korábbi kapcsolat helyreállítása')],
  [uiLocale === 'en-GB' ? 'Check source' : 'Forrás ellenőrzése', tr('Napló egyezésének vizsgálata')],
  [uiLocale === 'en-GB' ? 'Next page' : 'Következő oldal', tr('További találatok megjelenítése')],
  [uiLocale === 'en-GB' ? 'Previous page' : 'Előző oldal', tr('Korábbi találatok megjelenítése')],
  [uiLocale === 'en-GB' ? 'Review selection' : 'Kijelölés ellenőrzése', tr('Kiválasztott kapcsolatok áttekintése')],
  [uiLocale === 'en-GB' ? 'Save name' : 'Név mentése', tr('Új név rögzítése')],
  [uiLocale === 'en-GB' ? 'Confirm' : 'Megerősítés', tr('Kiválasztott művelet végrehajtása')],
  [uiLocale === 'en-GB' ? 'Back' : 'Vissza', tr('Visszatérés a találatokhoz')],
  [uiLocale === 'en-GB' ? 'Cancel' : 'Megszakítás', tr('Művelet megszakítása megerősítés nélkül')],
  [uiLocale === 'en-GB' ? 'Launch…' : 'Indítás…', tr('Indítási beállítások áttekintése')],
  [uiLocale === 'en-GB' ? 'Resume…' : 'Folytatás…', tr('Folytatási beállítások áttekintése')],
  [uiLocale === 'en-GB' ? 'Start run' : 'Futás indítása', tr('Új munkafolyamat megkezdése')],
  [uiLocale === 'en-GB' ? 'Resume run' : 'Futás folytatása', tr('Folytatás új futási mappában')],
  [uiLocale === 'en-GB' ? 'Stop run' : 'Futás leállítása', tr('Aktív futás megszakítása')],
  [uiLocale === 'en-GB' ? 'Send message' : 'Üzenet küldése', tr('Üzenet továbbítása a beszélgetésbe')],
  [uiLocale === 'en-GB' ? 'Request changes' : 'Módosítás kérése', tr('Javítási kérés rögzítése')],
  [uiLocale === 'en-GB' ? 'Send feedback' : 'Visszajelzés mentése', tr('Vélemény rögzítése döntés nélkül')],
  [uiLocale === 'en-GB' ? 'Approve' : 'Jóváhagyás', tr('Kijelölt változat elfogadása')],
  [uiLocale === 'en-GB' ? 'Check connection' : 'Kapcsolat ellenőrzése', tr('Kapcsolat újbóli tesztelése')],
]);
// Match controls with changing captions by their action, never by a user-supplied name.
const optionHints = {
  pal: tr('A panel színeinek beállítása'), accent: tr('Kiemelések színének kiválasztása'),
  theme: tr('Világos vagy sötét felület'), size: tr('Szöveg méretének beállítása'),
  dens: tr('Elemek közötti távolság beállítása'), menu: tr('Menüfeliratok megjelenítése vagy elrejtése'),
  icons: tr('Menüikonok stílusának kiválasztása'), bg: tr('A háttérkép kiválasztása')
};
function buttonHint(b) {
  const d = b.dataset;
  if (b.closest('#nav')) return b.querySelector('.lbl')?.offsetWidth > 1 ? d.sub : d.tip;
  if (d.tip !== undefined) return d.tip;
  if (b.matches('summary')) return b.parentElement.open ? tr('Részletek elrejtése a nézetből') : tr('Tartalom megjelenítése alább');
  if (b.closest('#options')) return optionHints[d.key];
  if (b.id === 'language') return b.lang === 'en' ? tr('Váltás angol nyelvre') : tr('Váltás magyar nyelvre');
  if (b.id === 'look') return actionHints.get(tr('Kinézet'));
  if (b.id === 'toggle') return $('journal').hidden ? tr('Legutóbbi események megjelenítése') : tr('Naplósáv összecsukása alul');
  if (b.id === 'ind-go') return tr('Kijelölt programok indítása');
  if (b.id.startsWith('prof-')) return tr('Programcsoport kijelölése indításhoz');
  if (d.pick) return tr('Ügynök részleteinek megjelenítése');
  if (d.agent) return tr('Beszélgetés megnyitása a partnerrel');
  if (d.talk) return tr('Beszélgetés a kiválasztott ügynökkel');
  if (d.status) return tr('Állapotösszegzés előnézetének megnyitása');
  if (b.matches('.mail[data-id], .pgrid .plain')) return tr('Levél tartalmának megtekintése');
  if (b.matches('.past-list .mini')) return tr('Törlési szándék megerősítése');
  if (b.matches('.past-list .plain')) return tr('Mentett beszélgetés folytatása');
  if (b.matches('.kidob')) return tr('Feldolgozandó fájl kiválasztása');
  if (b.closest('.lapok')) return tr('Dokumentum előnézetének megnyitása');
  if (b.closest('.mappa') && b.querySelector('svg')) return tr('Belépés a kiválasztott mappába');
  if (b.matches('.mappa .pri')) return tr('Kijelölt mappa használata');
  const on = b.getAttribute('aria-checked') === 'true';
  if (d.find) return on ? tr('Eredeti érték megtartása') : tr('Érzékeny adat elrejtése');
  if (d.codex) return on ? tr('Feladatkiosztás tiltása a Codexnek') : tr('Feladatkiosztás engedélyezése a Codexnek');
  if (d.write) return on ? tr('Munkapéldány írásának letiltása') : tr('Munkapéldány írásának engedélyezése');
  if (d.right) return on ? tr('Olvasási engedély visszavonása') : tr('Olvasási engedély beállítása');
  if (b.closest('.past') && b.textContent === tr('Megnyitom')) return tr('Beszélgetés átadása Claude-nak');
  if (b.closest('.javaslat') && b.textContent === tr('Elvetés')) return tr('Elvetési szándék megerősítése');
  if (b.matches('.javaslat button') && b.textContent === tr('Lezárás')) return tr('Javaslat kezelésének befejezése');
  if (b.closest('.thread-dialog') && b.textContent === tr('Alapértékek visszaállítása')) return tr('Eredeti szűrőértékek betöltése');
  if (b.matches('.copy button')) return tr('Szálazonosító másolása vágólapra');
  if (b.matches('.local-session-dialog .primary') && b.textContent === tr('Kész')) return tr('Visszatérés a panelhez');
  if (b.matches('.local-session-dialog button') && b.textContent === '×') return tr('Visszatérés a panelhez');
  if (b.matches('.question-item')) return tr('Kérdés részleteinek megnyitása');
  if (b.matches('.project-heading')) return tr('Projekt futásainak megjelenítése');
  if (b.matches('.load-events')) return tr('Korábbi események betöltése');
  if (b.matches('.tree-toggle')) return tr('Lezárt futások láthatóságának váltása');
  if (b.matches('.token-trigger')) return tr('Tokenhasználat részleteinek megtekintése');
  if (b.matches('.phase-track button')) return tr('Munkaszakasz részleteinek megtekintése');
  if (b.matches('.atlas-actions .toggle button')) return tr('Megjelenített elemek szűrése');
  if (d.key?.startsWith('discuss-')) return tr('Üzenet ellenőrzése küldés előtt');
  if (d.key?.startsWith('run-')) return tr('Futás részleteinek megjelenítése');
  if (b.matches('.atlas-actions .button.primary.small') && /^(?:\d+\. változat|Approve revision)/.test(b.textContent)) return tr('Kijelölt változat elfogadása');
  if (b.closest('.atlas-confirm') && b.textContent === (uiLocale === 'en-GB' ? 'Cancel' : 'Megszakítás')) return tr('Visszalépés változtatás nélkül');
  if (b.closest('.atlas-actions, .atlas-confirm, .local-session-dialog')) {
    const hint = controllerHints.get(b.textContent.trim());
    if (hint) return hint;
  }
  const label = b.textContent.trim();
  return actionHints.get(label) || (d.page && hints[d.page]) || (!label && actionHints.get(b.getAttribute('aria-label')));
}
// One shared bubble for navigation, dynamic controls and annotated values.
const tip = $('tip');
const tipTargets = 'button, [role="button"], summary, [data-tip], [data-clip]';
let tipTimer, tipTarget;
const watchTipTarget = new MutationObserver(() => {
  if (!tipTarget?.isConnected) hideTip();
});
function hideTip() {
  watchTipTarget.disconnect();
  clearTimeout(tipTimer);
  tipTarget = null;
  tip.hidden = true;
}
function showTip(target, wait) {
  hideTip();
  tipTarget = target;
  tipTimer = setTimeout(() => {
    if (!target.isConnected || !target.getClientRects().length) return hideTip();
    const label = target.hasAttribute('data-clip') ? (target.scrollWidth > target.clientWidth ? target.textContent : '') : buttonHint(target);
    if (!label) return hideTip();
    const ids = target.getAttribute('aria-describedby');
    const descriptions = ids ? ids.split(/\s+/).map(id => $(id)?.textContent) : [target.dataset.sub !== label && target.dataset.sub];
    const version = target.id === 'help' && target.querySelector('small')?.textContent;
    tip.replaceChildren(el('b', '', label),
      ...[...descriptions, version, target.id === 'help' && tr('Súgó megnyitása · F1')].filter(Boolean).map(text => el('span', '', text)));
    // A modal lives above the page, including its fixed-position children.
    const host = target.closest('dialog[open]') || document.body;
    if (tip.parentElement !== host) host.append(tip);
    tip.hidden = false;
    watchTipTarget.observe(document.body, { childList: true, subtree: true });
    const at = target.getBoundingClientRect();
    const width = tip.offsetWidth, height = tip.offsetHeight;
    const left = at.left - width - 12, right = at.right + 12;
    const fitsRight = right + width <= innerWidth - 6;
    const useLeft = left >= 6 && (!fitsRight || at.left + at.right > innerWidth);
    const beside = useLeft || fitsRight;
    // Keep the adjacent toolbar controls readable.
    const inline = beside && !target.closest('.bar');
    tip.classList.toggle('left', inline && useLeft);
    tip.classList.toggle('below', !inline);
    const centered = Math.max(6, Math.min(innerWidth - width - 6, (at.left + at.right - width) / 2));
    tip.style.left = (useLeft ? left : fitsRight ? right : centered) + 'px';
    const top = inline ? at.top + (at.height - height) / 2 :
      at.bottom + 8 + height <= innerHeight - 6 ? at.bottom + 8 : at.top - height - 8;
    tip.style.top = Math.max(6, Math.min(innerHeight - height - 6, top)) + 'px';
  }, wait);
}
document.addEventListener('pointerover', e => {
  const target = e.target.closest(tipTargets);
  if (target && e.pointerType !== 'touch' && !e.buttons && target !== tipTarget)
    showTip(target, target.closest('.rail') ? 180 : 350);
});
document.addEventListener('pointerout', e => {
  if (tipTarget?.contains(e.target) && e.relatedTarget?.closest?.(tipTargets) !== tipTarget) hideTip();
});
document.addEventListener('focusin', e => {
  if (e.target.matches(tipTargets) && e.target.matches(':focus-visible')) showTip(e.target, 0);
});
document.addEventListener('focusout', hideTip);
document.addEventListener('pointerdown', hideTip, true);
document.addEventListener('click', hideTip, true);
document.addEventListener('scroll', hideTip, true);
document.addEventListener('close', hideTip, true);
window.addEventListener('resize', hideTip);
window.addEventListener('blur', hideTip);
window.addEventListener('resize', placeHeader);
document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
// A list that the user has open now is not rebuilt under his hand. It is renewed when he leaves it.
function choose(select, groups, value) {
  const now = JSON.stringify(groups);
  if (select.dataset.now !== now && (!groups.length || document.activeElement !== select || select.value !== value || !select.options.length)) {
    select.dataset.now = now;
    select.replaceChildren(...groups.flatMap(({ label, options }) => {
      const rows = options.map(o => new Option(o.label, o.id));
      return label ? [Object.assign(el('optgroup', '', ...rows), { label })] : rows;
    }));
  }
  select.disabled = !groups.length;
  select.value = value;
  select.dataset.tip = select.selectedOptions[0]?.text ?? '';
}
// Why the project state is unreadable. The mailbox and the chat do not depend on it.
const sources = { config_missing: tr('nincs beállítófájl'), config_invalid: tr('a beállítófájl hibás'), state_invalid: tr('az állapotmappa nem megfelelő'),
  display_unreadable: tr('a láthatósági beállítás nem olvasható'), changed: tr('a beállítás olvasás közben megváltozott') };
function reset() {
  state.query = '';
  state.agent = tr('Mind');
  if (pages[state.page]) return; // A project problem must not scroll a letter or a chat.
  $('scroll').scrollTop = $('journal').scrollTop = 0;
}
// These two pages keep their own elements. A project refresh must not rebuild a letter being written.
function own(content) {
  if (registered && ['launch', 'decision'].includes(state.page)) {
    if (!manual && controller) {
      controller.display(null);
      $('view').replaceChildren(accessHint());
      return [];
    }
    const projectId = repoId ? repos.find(repo => repoId === 'repo:' + repo.name)?.id
      : sessionId ? projects.find(project => project.runs.some(run => run.id === sessionId))?.id : null;
    if (!controller || state.stale || (repoId || sessionId) && !projectId) {
      controller?.display(null);
      $('view').replaceChildren(el('section', 'pane', el('p', 'warning', tr('Nincs friss adat'))));
      return [];
    }
    if (!actions.isConnected) $('view').replaceChildren(actions);
    controller.display({ page: state.page, title: names[state.page], projectId, sessionId,
      runIds: sessionId ? content.runs.map(run => run.id) : null });
    return events(content.runs, state.own);
  }
  controller?.display(null);
  if (offline(state.page)) {
    if (registered) {
      $('view').replaceChildren(el('section', 'pane', el('h2', '', names[state.page]),
        el('p', '', tr('Ehhez az oldalhoz nincs csatlakoztatott szolgáltatás.'))));
      return [];
    }
    $('view').replaceChildren(el('section', 'pane', el('h2', '', names[state.page]),
      el('p', '', state.page === 'decision'
        ? tr('Ebben az előnézetben a jóváhagyások ki vannak kapcsolva. A napló állapotát az Áttekintésen láthatod.')
        : tr('Ehhez az oldalhoz nincs csatlakoztatott szolgáltatás.')),
      el('p', 'sub', tr('A munkamappa csak olvasható. A programindítás és a küldés ki van kapcsolva.'))));
    return [];
  }
  const page = pages[state.page];
  if (page && !page.isConnected) {
    $('view').replaceChildren(page);
    if (page === talk.view) talk.shown();
    if (page === admin.view) void admin.load();
    if (page === files.view) void files.load();
    if (page === starter.view) void starter.load();
    if (page === jobs.view) void jobs.load();
  }
  return page && events(content.runs, state.own);
}
function draw(fresh = false) {
  const { activeElement: focus } = document;
  const scroll = $('scroll').scrollTop, offset = $('journal').scrollTop, line = $('view').querySelector('.ido ol')?.scrollTop ?? 0;
  const caret = focus.id === 'query' && [focus.selectionStart, focus.selectionEnd];
  const key = focus.closest('details')?.dataset.key;
  const open = new Set([...$('view').querySelectorAll('details[open]')].map(d => d.dataset.key));
  const content = within(all, repoId, sessionId);
  const { rows: scoped, target } = reportScope(content.runs, reports, sessionId, pinnedThread);
  if (!workspace && state.page === 'decision') decisions.update(scoped, content.reviews, state.stale || reports === null,
    JSON.stringify([repoId, sessionId, pinnedThread]), !!sessionId, target);
  state.mail = registered ? null : mail.state();
  state.local = files.job();
  // A model may be busy with a file of the user while nobody chats with it.
  state.members = Object.fromEntries(Object.entries(talk.agents()).map(([id, a]) => [id, state.local && a.member?.kind === 'ollama' && a.member.model === state.local.model ? { ...a, local: state.local } : a]));
  state.own = admin.events(state.members);
  state.team = !workspace && state.page === 'agents' ? team.section(state.members, () => draw()) : null;
  document.documentElement.dataset.page = state.page;
  pageHeader(state.page);
  const shown = own(content);
  // A previous round needs no answer while a new one is already running.
  const running = new Set(all.runs.filter(r => r.agent === 'Codex' && active(r, false)).map(r => r.id));
  const actionable = rows => rows?.filter(r => r.state !== 'waiting' || !running.has(r.key));
  const decisionsHere = decisionItems(content.reviews, actionable(scoped));
  const pending = content === all ? decisionsHere : decisionItems(all.reviews, actionable(reportScope(all.runs, reports).rows));
  state.decisions = decisionsHere;
  state.outside = pending.length - decisionsHere.length;
  const alerts = {
    decision: pending.map(item => item.key),
    posta: (state.mail?.waiting ?? []).map(l => l.id + ':' + l.stage),
    work: state.pendingWork ?? [],
    launch: starter.attention(),
    local: ['kesz', 'hiba'].includes(state.local?.stage) ? [state.local.id] : [],
    chat: Object.entries(talk.agents()).flatMap(([name, a]) => [
      ...(a.asks ?? []).map(q => JSON.stringify([name, 'ask', q.id])),
      ...(a.busy ? [] : (a.drafts ?? []).filter(d => d.state !== 'kesz').map(d => JSON.stringify([name, 'draft', d.id, d.hash])))
    ])
  };
  alerts.chat.push(...talk.unread().map(name => 'message:' + name));
  state.todo = ['work', 'chat', 'local', 'launch'].filter(page => alerts[page].length && !offline(page))
    .map(page => ({ page, count: alerts[page].length }));
  for (const b of $('nav').querySelectorAll('button')) {
    if (b.dataset.page === state.page) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
    b.querySelector('.cnt')?.remove();
    const page = b.dataset.page;
    if (!Object.hasOwn(alerts, page) || offline(page)) continue;
    const visible = page === 'decision' ? decisionsHere.map(item => item.key) : alerts[page];
    const n = unseen(page, alerts[page], state.page === page && !document.hidden && (page !== 'decision' || !state.stale) ? visible : []);
    if (n) b.append(el('i', 'cnt hot', n));
  }
  const showData = projects.length || (state.page === 'home' && (state.todo.length || alerts.posta.length));
  const log = shown ?? (showData ? render($('view'), content, state) : []);
  if (!showData && !pages[state.page]) $('view').replaceChildren(el('p', 'runs', tr('Nincs megjeleníthető Codex-munka.')));
  if (registered && state.page === 'home' && !projects.length && !state.stale && controller && !manual) {
    $('view').replaceChildren(folder ? el('section', 'pane', el('p', '', tr('Nincs friss Codex-szál ebben a mappában.'))) : accessHint());
  }
  $('pageSum').textContent = showData && !shown ? headline(content, state) : '';
  if (manual && state.page === 'home' && !projects.length && !state.stale) {
    $('view').replaceChildren(el('section', 'pane', el('h2', '', tr('Munkamenet csatlakoztatása')),
      el('p', '', tr('A Munkamenet csatlakoztatása gombbal választhatsz helyi Codex-beszélgetést.'))));
  }
  if (!registered && workspace && state.page === 'home' && repos.length) {
    $('view').prepend(el('section', 'pane kis', el('h2', '', repos[0].name),
      el('p', 'sub', repos[0].branch ? tr('Git-ág · ') + repos[0].branch : tr('Nincs olvasható helyi Git-ág.')),
      el('p', '', tr('A munkamappa csak olvasható. A programindítás és a küldés ki van kapcsolva.')),
      el('p', 'sub', all.runs.length ? tr('A kiválasztott Codex-napló állapotát az Áttekintésen követheted. Az üzenetek szövege rejtve marad. Bezáráskor a profil törlődik.') :
        tr('Az ideiglenes profil bezáráskor törlődik. A korábbi levelek és beszélgetések nem töltődnek be.'))));
  }
  const details = [...$('view').querySelectorAll('details')];
  if (!pages[state.page]) for (const d of details) d.open = fresh ? d.dataset.key === 'card-Codex' : open.has(d.dataset.key);
  const branch = repos.find(r => 'repo:' + r.name === repoId)?.branch;
  $('scope').textContent = projects.length || repos.length ? (repoId ? $('project').dataset.tip + (branch ? tr(' · ág: ') + branch : '') : tr('Minden repó')) + ' · ' +
    (sessionId ? $('session').dataset.tip + tr(' és kapcsolt futásai') : tr('minden szál')) : '';
  $('toggle').replaceChildren(icon('log'), el('b', '', tr('Eseménynapló')), el('span', 'sub', tr('{n} esemény', { n: log.length })),
    $('journal').hidden ? '⌃' : '⌄');
  $('journal').replaceChildren(...journal(log));
  if (!fresh && !focus.isConnected) {
    const next = key ? details.find(d => d.dataset.key === key)?.firstChild :
      focus.id ? $(focus.id) : $('view').querySelector('[data-page="' + focus.dataset.page + '"]');
    (next ?? $('refresh')).focus({ preventScroll: true });
    if (caret) next?.setSelectionRange(...caret);
  }
  wire($('view'));
  $('scroll').scrollTop = scroll;
  if (line && !fresh) { const next = $('view').querySelector('.ido ol'); if (next) next.scrollTop = line; }
  $('journal').scrollTop = offset;
}

// Keep the filter by its selector. The server owns the bounds and remembered
// values, so a change of loopback port does not reset them.
function attachThreadFilter() {
  const label = $('session').parentElement;
  const trigger = el('button', 'btn', icon('filter'), tr('Szűrő'));
  trigger.type = 'button';
  trigger.id = 'thread-filter';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.setAttribute('aria-label', tr('Codex-szálak szűrése'));
  const wrap = el('div', 'thread-pick');
  label.before(wrap);
  wrap.append(label, trigger);
  async function settings(values) {
    const response = await panelFetch('/api/thread-filter', {
      method: values ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
      headers: { Authorization: 'Bearer ' + token, ...(values && { 'Content-Type': 'application/json' }) },
      body: values && JSON.stringify(values), signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw Error();
    return response.json();
  }
  trigger.onclick = async () => {
    trigger.disabled = true;
    let data;
    try { data = await settings(); }
    catch { message(tr('A szűrő nem érhető el.'), true); return; }
    finally { trigger.disabled = false; }
    const box = el('dialog', 'thread-dialog'), title = el('h2', '', tr('Codex-szálak szűrése'));
    title.id = 'thread-filter-title';
    box.setAttribute('aria-labelledby', title.id);
    const error = el('p', 'warning');
    error.setAttribute('role', 'alert');
    const inputs = {};
    function field(key, text) {
      const input = el('input', '');
      inputs[key] = input;
      Object.assign(input, { id: 'filter-' + key, type: 'number', required: true,
        min: '1', max: String(data.bounds[key]), step: '1', value: String(data[key]) });
      return el('label', '', text + ' (1–' + input.max + ')', input);
    }
    const save = el('button', 'btn pri', tr('Mentés')), cancel = el('button', 'btn', tr('Mégse'));
    const resetFilter = el('button', 'thread-filter', tr('Alapértékek visszaállítása'));
    cancel.type = resetFilter.type = 'button';
    const form = el('form', '', title, el('p', 'sub', tr('A szűrő az utolsó 30 napban indult főszálakra vonatkozik. A regisztrált profil listáját nem módosítja.')),
      field('hours', tr('Utolsó aktivitás óta eltelt órák')), field('count', tr('Főszálak maximális száma')),
      resetFilter, error, el('div', 'filter-actions', save, cancel));
    resetFilter.onclick = () => {
      for (const [key, input] of Object.entries(inputs)) input.value = data.defaults[key];
    };
    cancel.onclick = () => box.close();
    box.onclose = () => box.remove();
    form.onsubmit = async event => {
      event.preventDefault();
      if (save.disabled) return;
      save.disabled = cancel.disabled = resetFilter.disabled = true;
      box.oncancel = e => e.preventDefault();
      try {
        await settings({ hours: inputs.hours.valueAsNumber, count: inputs.count.valueAsNumber });
        box.close();
        await refresh();
      } catch {
        error.textContent = tr('A szűrő mentése nem sikerült.');
        save.disabled = cancel.disabled = resetFilter.disabled = false;
        box.oncancel = null;
      }
    };
    box.append(form);
    document.body.append(box);
    box.showModal();
  };
}
if (registered) attachThreadFilter();
function selectors() {
  choose($('project'), projects.length || repos.length ? repoGroups(all, repos) : [], repoId);
  choose($('session'), projects.length ? threadGroups(all, repoId, clock) : [], sessionId);
}
function switchScope() {
  reset();
  selectors();
  draw(true);
  void refresh();
}
function selectSession(id) {
  decisions.clearSelection();
  sessionId = id;
  pinnedThread = id ? all.runs.find(r => r.agent === 'Codex' && r.id === id)?.thread : undefined;
  if (id) state.picked = 'Codex';
}
$('project').onchange = e => { repoId = e.target.value; selectSession(''); switchScope(); };
$('session').onchange = e => { selectSession(e.target.value); switchScope(); };
for (const id of ['project', 'session']) $(id).onblur = () => selectors();
$('toggle').onclick = () => {
  $('journal').hidden = !$('journal').hidden;
  $('toggle').setAttribute('aria-expanded', !$('journal').hidden);
  draw();
};
document.addEventListener('click', event => {
  const copy = event.target.closest('button[data-status]');
  if (copy) return openStatus(copy.dataset.status);
  const pick = event.target.closest('button[data-pick]');
  const talking = event.target.closest('button[data-talk]');
  if (talking) return talkTo(talking.dataset.talk);
  const source = state.page === 'home' && event.target.closest('[data-session]');
  if (source && source.dataset.session !== sessionId) {
    selectSession(source.dataset.session);
    selectors();
    if (source.matches('summary')) {
      // Apply the native disclosure before redrawing the filtered list.
      event.preventDefault();
      source.parentElement.open = true;
      return draw();
    }
  }
  if (pick) { state.picked = pick.dataset.pick; return draw(); }
  const button = event.target.closest('button[data-page]');
  if (!button) return;
  if (button.hasAttribute('data-all-decisions')) {
    repoId = '';
    selectSession('');
    selectors();
  }
  state.page = button.dataset.page;
  reset();
  $('scroll').scrollTop = 0;
  draw(true);
  if (!button.isConnected) $('nav').querySelector('[aria-current]').focus();
});
$('view').oninput = e => {
  if (['query', 'agent'].includes(e.target.id)) {
    state[e.target.id] = e.target.value;
    draw();
  }
};
function message(text, error = false) {
  $('connection').textContent = text;
  $('connection').className = error ? 'warning' : 'sub';
}
async function refresh(rescan = false) {
  clearTimeout(timer);
  const current = ++generation;
  try {
    const response = await panelFetch(registered ? '/api/atlas' : '/api/state', { cache: 'no-store', credentials: 'omit', redirect: 'error',
      headers: token ? { Authorization: 'Bearer ' + token, ...(rescan && registered && { 'X-Atlas-Refresh': '1' }) } : {}, signal: AbortSignal.timeout(10000) });
    if (current !== generation) return;
    if ([401, 403].includes(response.status)) {
      const { reason = 'unexpected' } = await response.json().catch(() => ({}));
      if (current !== generation) return;
      state.stale = true;
      projects = repos = [];
      reports = null;
      all = whole(projects);
      repoId = '';
      selectSession('');
      last = null;
      reset();
      selectors();
      draw(true);
      if (response.status === 401) token = null;
      reading.problem = token ? tr('az Áttekintés adatai nem olvashatók: ') + (sources[reason] ?? tr('ismeretlen ok')) + ' (' + reason + ')' : tr('nincs hozzáférés, a panelt újra kell nyitni');
      message(token ? tr('Az Áttekintés adatai most nem olvashatók: ') + (sources[reason] ?? tr('ismeretlen ok')) + ' (' + reason + tr('). A Postaláda és a Csevegés ettől működik.') :
        tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'), true);
      return;
    }
    if (!response.ok) throw Error();
    const result = await response.json();
    if (current !== generation) return;
    if (!Array.isArray(result.projects)) throw Error();
    const newFolder = result.folder ?? '';
    const scopeChanged = registered && (newFolder !== folder || manual !== !!result.manual);
    if (scopeChanged) clearData();
    folder = newFolder;
    watchingCompanions = !!result.companions;
    manual = !!result.manual;
    if (controller) $('connect-session').hidden = !manual;
    limited = !!result.limited;
    revoked = !!result.revoked;
    const work = result.pendingWork ?? [];
    const workChanged = JSON.stringify(work) !== JSON.stringify(state.pendingWork);
    state.pendingWork = work;
    const changed = workChanged || scopeChanged || state.stale || !last || JSON.stringify([projects, repos, reports]) !== JSON.stringify([result.projects, result.repos ?? [], result.reports]);
    reports = result.reports;
    state.stale = false;
    last = new Date().toLocaleTimeString(uiLocale);
    Object.assign(reading, { readAt: Date.now(), problem: null, notes: Array.isArray(result.notes) ? result.notes : [] });
    const first = !projects.length;
    projects = result.projects;
    repos = result.repos ?? [];
    if (first && !registered && workspace && repos.length) repoId = 'repo:' + repos[0].name;
    all = whole(projects);
    // A repository or a thread that is not there any more cannot stay chosen.
    const has = (groups, id) => groups.some(g => g.options.some(o => o.id === id)), lost = !has(repoGroups(all, repos), repoId);
    if (lost) repoId = '';
    const gone = lost || !has(threadGroups(all, repoId, clock), sessionId), removed = first || gone;
    if (gone) selectSession('');
    if (removed) reset();
    const mounted = actions.isConnected;
    if (changed) { selectors(); draw(removed); }
    if (mounted && actions.isConnected) void controller.refresh();
    if (!workspace && state.page === 'log') void admin.load();
    tick($('view'));
    message((revoked ? tr('A mappa már nem érhető el. Engedélyezd újra. ') : '') +
      (folder ? folder + (watchingCompanions ? ' · Claude + Antigravity' : '') + ' · ' + tr('Csak olvasás') + ' · ' : '') +
      (limited ? tr('A lista részleges. ') : '') +
      (gone ? tr('A kijelölés megszűnt. ') : '') + (registered ? tr('ATLAS 2.2.29 · Frissítve ') : workspace ? tr('ATLAS 2.2.29 · Saját mappa · Csak olvasás · ') : preview ? tr('ATLAS 2.2.29 · Plus mag · Mintaadatok · Küldés és indítás kikapcsolva · ') : tr('Projektadatok: csak olvasás · Frissítve ')) + last +
      (Array.isArray(result.notes) ? result.notes : []).filter(n => n.kind === 'skipped').map(n => tr(' · Kimaradt, mert nem olvasható: ') + n.label).join(''));
  } catch {
    if (current !== generation) return;
    state.stale = true;
    if (folder) clearData();
    reading.problem = tr('a panel kiszolgálója nem érhető el');
    draw();
    message(tr('Kapcsolathiba · ') + (last ? tr('Elavult adatok · Utolsó sikeres frissítés ') + last : tr('Nincs friss adat')), true);
  } finally {
    if (current === generation && token) timer = setTimeout(refresh, 2500);
  }
}
$('refresh').onclick = () => {
  // Only a manual refresh should also reload the active page's own data.
  if (!offline(state.page)) void compactPages[state.page]?.load();
  void refresh(true);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (state.page === 'chat' && !offline('chat')) talk.shown();
  draw();
});
new ResizeObserver(() => wire($('view'))).observe($('view'));
document.fonts?.ready.then(() => wire($('view')));
message(tr('Kapcsolódás…'));
if (!workspace) void files.load();
void refresh();
