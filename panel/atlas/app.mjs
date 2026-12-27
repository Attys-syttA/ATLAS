import { tr, uiLocale, statusText } from './allapot.mjs';
import { panelFetch, el, icon, navSymbol, names, render, journal, events, status, errorText, idText } from './view.mjs';
import { statusWindow } from './csatolas.mjs';
import { mailbox } from './mail.mjs';
import { chatroom } from './cseveges.mjs';
import { rightsPage } from './jogok-lap.mjs';
import { workPage, decisionPage } from './munka-lap.mjs';
import { clock, tick, wire } from './attekintes.mjs';
import { repoGroups, reportScope, threadGroups, whole, within } from './valaszto.mjs';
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
if (controller) {
  const connect = el('button', 'btn', tr('Munkamenet csatlakoztatása'));
  connect.id = 'connect-session';
  connect.onclick = () => controller.connect(connect);
  $('language').before(connect);
}
const offline = page => registered
  ? ['work', 'posta', 'local', 'agents', 'rights'].includes(page)
  : workspace && ['launch', 'chat', 'local', 'agents', 'rights', 'decision'].includes(page);
const look = preview ? { ...defaults, pal: 'petrol', accent: 'a3', icons: 'line', bg: 'szerver', str: 90, box: 19 } : { ...defaults };
if (preview) {
  document.title = registered ? 'ATLAS 2.2.12' : workspace ? tr('ATLAS 2.2.12 · Saját mappa') : tr('ATLAS 2.2.12 · Kétnyelvű előnézet');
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
  toggle.title = toggle.getAttribute('aria-label');
  const edited = new Set();
  document.addEventListener('input', ({ target }) => {
    if (target.matches('textarea, input[type=text]') && !target.closest('.atlas-actions, .local-session-dialog')) {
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
$('look').prepend(icon('look'));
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
const jobs = workPage({ token: () => token, visible: () => state.page === 'work' });
const decisions = decisionPage({ token: () => token, refresh: () => refresh() });
let reports;
const files = localPage({ token: () => token, team: () => show('agents'), changed: () => draw() });
const starter = launchPage({ token: () => token, visible: () => state.page === 'launch', changed: () => draw() });
const compactPages = { work: jobs, posta: mail, chat: talk, local: files, rights: admin };
const pages = { launch: starter.view, decision: decisions.view };
for (const [key, section] of Object.entries(compactPages)) pages[key] = section.view;
function pageHeader(page) {
  const bar = $('pagebar');
  if (bar.dataset.page === page) return;
  bar.dataset.page = page;
  const section = compactPages[page];
  bar.classList.toggle('compact', Boolean(section));
  $('pageHeading').hidden = !section;
  $('pageTitle').textContent = section ? names[page] : '';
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
// The names of the icons appear in a bubble beside the menu. It stands outside of the menu, which would cut it off.
const rail = document.querySelector('.rail'), tip = $('tip');
let tipTimer;
function hideTip() { clearTimeout(tipTimer); tip.hidden = true; }
function showTip(b, wait) {
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => {
    const name = b.querySelector('.lbl');
    if (!b.isConnected || name?.offsetWidth > 1) return hideTip(); // The label itself is visible.
    const version = b.querySelector('small')?.textContent;
    const ids = b.getAttribute('aria-describedby');
    const descriptions = ids ? ids.split(/\s+/).map(id => $(id)?.textContent) : [b.dataset.sub];
    tip.replaceChildren(el('b', '', b.dataset.tip),
      ...[...descriptions, version, b.id === 'help' && tr('Súgó megnyitása · F1')].filter(Boolean).map(text => el('span', '', text)));
    tip.hidden = false;
    const at = b.getBoundingClientRect();
    const beside = at.right + 12 + tip.offsetWidth <= innerWidth - 6;
    tip.classList.toggle('below', !beside);
    tip.style.left = (beside ? at.right + 12 : (innerWidth - tip.offsetWidth) / 2) + 'px';
    const top = beside ? at.top + (at.height - tip.offsetHeight) / 2 : at.bottom + 8;
    tip.style.top = Math.max(6, Math.min(innerHeight - tip.offsetHeight - 6, top)) + 'px';
  }, wait);
}
rail.addEventListener('pointerover', e => { const b = e.target.closest('button'); if (b && e.pointerType !== 'touch') showTip(b, tip.hidden ? 180 : 0); });
rail.addEventListener('pointerleave', hideTip);
rail.addEventListener('focusin', e => { const b = e.target.closest('button'); if (b?.matches(':focus-visible')) showTip(b, 0); });
rail.addEventListener('focusout', hideTip);
rail.addEventListener('click', hideTip);
rail.addEventListener('scroll', hideTip);
window.addEventListener('resize', hideTip);
document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
// A list that the user has open now is not rebuilt under his hand. It is renewed when he leaves it.
function choose(select, groups, value) {
  const now = JSON.stringify(groups);
  if (select.dataset.now !== now && (document.activeElement !== select || select.value !== value || !select.options.length)) {
    select.dataset.now = now;
    select.replaceChildren(...groups.flatMap(({ label, options }) => {
      const rows = options.map(o => new Option(o.label, o.id));
      return label ? [Object.assign(el('optgroup', '', ...rows), { label })] : rows;
    }));
  }
  select.disabled = !projects.length;
  select.value = value;
  select.title = select.selectedOptions[0]?.text ?? '';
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
  state.unanswered = scoped?.filter(r => r.state === 'waiting' && Date.now() - Date.parse(r.at) < 86400000).length ?? 0;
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
  for (const b of $('nav').querySelectorAll('button')) {
    if (b.dataset.page === state.page) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
    b.querySelector('i')?.remove();
    const n = content.reviews.filter(r => r.state === 'ready_for_review').length +
      (scoped?.filter(r => r.state === 'question' || r.state === 'desktop').length ?? 0);
    if (n && b.dataset.page === 'decision') b.append(el('i', 'cnt hot', n));
    if (b.dataset.page === 'chat' && talk.unread()) b.append(el('i', 'cnt hot', talk.unread()));
    if (b.dataset.page === 'local' && state.local?.stage === 'kesz') b.append(el('i', 'cnt hot', 1));
    if (b.dataset.page === 'posta' && state.mail?.waiting.length) b.append(el('i', 'cnt hot', state.mail.waiting.length));
  }
  const log = shown ?? (projects.length ? render($('view'), content, state) : []);
  if (!projects.length && !pages[state.page]) $('view').replaceChildren(el('p', 'runs', tr('Nincs megjeleníthető Codex-munka.')));
  if (registered && state.page === 'home' && !projects.length && !state.stale) {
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
  $('scope').textContent = projects.length ? (repoId ? $('project').title + (branch ? tr(' · ág: ') + branch : '') : tr('Minden repó')) + ' · ' +
    (sessionId ? $('session').title + tr(' és kapcsolt futásai') : tr('minden szál')) : '';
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
function selectors() {
  choose($('project'), projects.length ? repoGroups(all, repos) : [], repoId);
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
async function refresh() {
  clearTimeout(timer);
  const current = ++generation;
  try {
    const response = await panelFetch(registered ? '/api/atlas' : '/api/state', { cache: 'no-store', credentials: 'omit', redirect: 'error',
      headers: token ? { Authorization: 'Bearer ' + token } : {}, signal: AbortSignal.timeout(10000) });
    if (current !== generation) return;
    if ([401, 403].includes(response.status)) {
      const { reason = 'unexpected' } = await response.json().catch(() => ({}));
      if (current !== generation) return;
      state.stale = true;
      projects = [];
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
    const changed = state.stale || !last || JSON.stringify([projects, repos, reports]) !== JSON.stringify([result.projects, result.repos ?? [], result.reports]);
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
    message((gone ? tr('A kijelölés megszűnt. ') : '') + (registered ? tr('ATLAS 2.2.12 · Frissítve ') : workspace ? tr('ATLAS 2.2.12 · Saját mappa · Csak olvasás · ') : preview ? tr('ATLAS 2.2.12 · Plus mag · Mintaadatok · Küldés és indítás kikapcsolva · ') : tr('Projektadatok: csak olvasás · Frissítve ')) + last +
      (Array.isArray(result.notes) ? result.notes : []).filter(n => n.kind === 'skipped').map(n => tr(' · Kimaradt, mert nem olvasható: ') + n.label).join(''));
  } catch {
    if (current !== generation) return;
    state.stale = true;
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
  void refresh();
};
new ResizeObserver(() => wire($('view'))).observe($('view'));
document.fonts?.ready.then(() => wire($('view')));
message(tr('Kapcsolódás…'));
if (!workspace) void files.load();
void refresh();
