import { el, navSymbol } from './view.mjs';

// The help of the panel. The words are in sugo.md and are read again at every opening. The pages, icons, options and the
// version come from the panel itself, so a new page or option appears here without touching this file.

const inlineMark = /\[\[(.+?)\]\]|\(\((.+?)\)\)|\*\*(.+?)\*\*|`(.+?)`|\[([^\]]+)\]\(#([\w-]+)\)|\{\{(.+?)\}\}/g;
// Comments are guide syntax, not an HTML filter. Render the remaining text as text nodes.
function guideText(text) {
  const parts = [];
  let from = 0;
  for (;;) {
    const start = text.indexOf('<!--', from);
    if (start < 0) { parts.push(text.slice(from)); break; }
    parts.push(text.slice(from, start));
    const end = text.indexOf('-->', start + 4);
    // An unfinished comment is literal text, never discard subsequent sections.
    if (end < 0) { parts.push(text.slice(start)); break; }
    // Keep words and Markdown delimiters on opposite sides separate.
    parts.push(text.slice(start, end).includes('\n') ? '\n' : ' ');
    from = end + 3;
  }
  return parts.join('');
}
// Pure text in, plain objects out. The test reads the same structure.
export function parse(text) {
  const groups = [];
  let section, block;
  const add = b => { block = b; section?.blocks.push(b); };
  for (const raw of guideText(text).split(/\r?\n/)) {
    const line = raw.trim();
    let m;
    if (!line) { block = null; continue; }
    if ((m = /^# (.+)$/.exec(line))) { groups.push({ title: m[1], sections: [] }); section = block = null; }
    else if ((m = /^## (.+?)\s*\{#([\w-]+)\}$/.exec(line))) { section = { title: m[1], id: m[2], blocks: [] }; block = null; if (!groups.length) groups.push({ title: '', sections: [] }); groups.at(-1).sections.push(section); }
    else if ((m = /^### (.+)$/.exec(line))) { add({ kind: 'h', text: m[1] }); block = null; }
    else if ((m = /^\? (.+)$/.exec(line))) add({ kind: 'q', text: m[1], body: [] });
    else if (block?.kind === 'q') block.body.push(line);
    else if ((m = /^>(!?)\s*(.+)$/.exec(line))) block?.kind === (m[1] ? 'warn' : 'note') ? block.text += ' ' + m[2] : add({ kind: m[1] ? 'warn' : 'note', text: m[2] });
    else if ((m = /^(?:(-)|\d+\.) (.+)$/.exec(line))) { const kind = m[1] ? 'ul' : 'ol'; if (block?.kind !== kind) add({ kind, items: [] }); block.items.push(m[2]); }
    else if ((m = /^!\[(.+)\]\(([a-z-]+)\)$/.exec(line))) { add({ kind: 'fig', text: m[1], name: m[2] }); block = null; }
    else if (/^\|.*\|$/.test(line)) { if (block?.kind !== 'table') add({ kind: 'table', rows: [] }); block.rows.push(line.slice(1, -1).split('|').map(c => c.trim())); }
    else if ((m = /^\{\{(.+)\}\}$/.exec(line))) { add({ kind: 'live', name: m[1] }); block = null; }
    else if (block?.kind === 'p') block.text += ' ' + line;
    else add({ kind: 'p', text: line });
  }
  return groups;
}
// Every marked part of a text: labels of the panel, links and live values.
export function marks(text) {
  const source = guideText(text);
  const found = { labels: [], links: [], live: [], pictures: [] };
  for (const [, label, , , , , link, live] of source.matchAll(inlineMark)) {
    if (label) found.labels.push(label); if (link) found.links.push(link); if (live) found.live.push(live);
  }
  for (const [, name] of source.matchAll(/^[ \t]*!\[.+\]\(([a-z-]+)\)[ \t]*$/gm)) found.pictures.push(name);
  return found;
}
export const liveNames = ['oldalak', 'választék', 'csúszka', 'verzió', 'név'];
// Accents do not matter in the search. The length stays the same, so the places of the hits are right.
export const plain = s => [...s].map(c => { const p = c.normalize('NFD')[0].toLowerCase(); return p.length === c.length ? p : c; }).join('');

// The guide can use a different language from the panel.
export const chapterHints = {
  mire: ['Miben segít a panel?', 'What the panel does'],
  kezdes: ['Az első munkamenet indítása', 'Start your first session'],
  kepernyo: ['Mi hol található?', 'Find your way around'],
  szavak: ['Gyakori kifejezések jelentése', 'Understand common terms'],
  codexben: ['Bővítmények beállítása a Codexben', 'Configure plugins in Codex'],
  launch: ['Programok kiválasztása és indítása', 'Choose and launch programs'],
  home: ['Ügynökök állapotának követése', 'Track agent activity'],
  work: ['Kiadott feladatok nyomon követése', 'Track assigned tasks'],
  posta: ['Levelezés a társügynökökkel', 'Exchange letters with agents'],
  chat: ['Üzenetváltás és fájlmegosztás', 'Send messages and files'],
  local: ['Dokumentumok feldolgozása helyben', 'Process documents locally'],
  decision: ['Hogyan válaszolhatsz a Codexnek?', 'Respond to Codex requests'],
  gauge: ['Keretek és tokenhasználat értelmezése', 'Understand limits and usage'],
  agents: ['Csapattagok hozzáadása és leválasztása', 'Add and remove agents'],
  rights: ['Hozzáférések megadása és visszavonása', 'Grant and revoke access'],
  log: ['Korábbi események visszakeresése', 'Find earlier events'],
  look: ['A felület testreszabása', 'Customize the interface'],
  gyik: ['Gyakori problémák megoldása', 'Solve common problems'],
  billentyuk: ['Gyorsbillentyűk és használatuk', 'Learn keyboard shortcuts'],
  adatok: ['Adattárolás és hozzáférés', 'Understand local data storage'],
  ujdonsagok: ['A legutóbbi változások áttekintése', 'Review the latest changes'],
};

function help() {
  const root = document.documentElement, $ = s => document.querySelector(s), seenKey = 'atlas.public.sugo.v1';
  let english = false, request = 0, headings = new Map(), pictures = {};
  const pickText = (hu, en) => english ? en : hu;
  const langKey = seenKey + '.language.' + root.lang;
  const pageButton = id => $('#nav button[data-page="' + CSS.escape(id) + '"]');
  const pages = () => [...document.querySelectorAll('#nav button[data-page]')].map(b => ({ id: b.dataset.page, name: b.dataset.tip, about: b.dataset.sub }));
  function sign(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), use = document.createElementNS(svg.namespaceURI, 'use');
    // The menu changes the icon set of every .at image, so these follow it too.
    // A page without a drawing in the present set gets the sign of ATLAS.
    if (!document.getElementById(navSymbol(root.dataset.set, name).slice(1))) name = 'logo';
    use.dataset.name = name;
    use.setAttribute('href', navSymbol(root.dataset.set, name));
    svg.setAttribute('class', 'at'); svg.setAttribute('aria-hidden', 'true'); svg.append(use);
    return svg;
  }
  const button = (text, run, cls = 'btn') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };
  function chapterButton(id, text, cls = 'lnk') {
    const b = button(text, () => go(id, true), cls);
    b.dataset.tip = pickText(...(chapterHints[id] ?? ['Ugrás a fejezethez', 'Jump to chapter']));
    return b;
  }
  // One group of the settings window, with the present choice standing out.
  const options = key => el('span', 'sugo-valasztek', [...document.querySelectorAll('#options button[data-key="' + CSS.escape(key) + '"]')].map(b => {
    const now = b.getAttribute('aria-pressed') === 'true';
    return el('span', now ? 'most' : '', b.textContent, now && el('span', 'sugo-rejtett', pickText(' (most ez)', ' (current)')));
  }));
  const live = {
    oldalak: () => el('ul', 'sugo-oldalak', pages().map(p => el('li', '', chapterButton(p.id, [sign(p.id), el('span', '', el('b', '', headings.get(p.id) ?? p.name), el('span', 'sub', (english ? 'en' : 'hu') === root.lang ? p.about : p.name))], '')))),
    választék: key => key ? options(key) : el('table', '', el('tbody', '', [...new Set([...document.querySelectorAll('#options button[data-key]')].map(b => b.dataset.key))].map(k =>
      el('tr', '', el('th', '', $('#options button[data-key="' + CSS.escape(k) + '"]').closest('[role=group]').getAttribute('aria-label')), el('td', '', options(k)))))),
    csúszka: id => { const r = document.getElementById(id); return r ? r.min + pickText(' és ', ' to ') + r.max + pickText('% között, most ', '%, current ') + r.value + '%' : ''; },
    verzió: () => $('.brand small')?.textContent ?? '',
    név: () => $('#atlas-name')?.textContent ?? 'ATLAS'
  };
  const value = name => { const [key, ...rest] = name.split(' '); return Object.hasOwn(live, key) ? live[key](rest.join(' ')) : ''; };
  // Text nodes only: nothing in sugo.md can become markup or a script.
  function inline(text) {
    const out = [];
    let at = 0;
    for (const m of text.matchAll(inlineMark)) {
      out.push(text.slice(at, m.index)); at = m.index + m[0].length;
      out.push(m[1] ? el('b', 'sugo-gomb', m[1]) : m[2] ? el('kbd', '', m[2]) : m[3] ? el('b', '', inline(m[3])) : m[4] ? el('code', '', m[4]) : m[5] ? chapterButton(m[6], m[5]) : value(m[7]));
    }
    return [...out, text.slice(at)].filter(Boolean);
  }
  // A picture of the panel in the language of the help. Its size is known beforehand, so the text does not jump while it loads.
  // Pictures without an entry in sugo-kepek.json are left out, the sentences are whole without them.
  function figure({ name, text }) {
    const sizes = Object.hasOwn(pictures, name) && pictures[name], lang = english && sizes?.en ? 'en' : 'hu', size = sizes?.[lang];
    if (!size) return null;
    const image = () => Object.assign(el('img'), { width: size[0], height: size[1], src: '/sugo-kepek/' + name + '.' + lang + '.webp', alt: '', decoding: 'async' });
    const small = image(), open = button([small, el('span', 'sugo-rejtett', pickText('Nagyítás: ', 'Enlarge: ') + text)], () => {
      const near = el('dialog', 'sugo-kep-nagy', el('figure', '', image(), el('figcaption', '', text)), button(pickText('Bezárás', 'Close'), () => near.close(), 'btn pri'));
      near.lang = box.lang; near.setAttribute('aria-label', text);
      near.querySelector('button').dataset.tip = pickText('Visszatérés a súgóhoz', 'Return to help');
      near.onclick = e => { if (e.target.localName !== 'button') near.close(); };
      near.onclose = () => { near.remove(); open.focus({ preventScroll: true }); };
      document.body.append(near); near.showModal();
    }, 'sugo-kep-gomb'), shape = el('figure', 'sugo-kep', open, el('figcaption', 'sub', text));
    open.dataset.tip = pickText('Kép megtekintése nagyban', 'View larger image');
    small.loading = 'lazy'; small.onerror = () => shape.remove();
    return shape;
  }
  const shapes = {
    fig: figure,
    h: b => el('h4', '', inline(b.text)), p: b => el('p', '', inline(b.text)), note: b => el('p', 'sugo-jegyzet', inline(b.text)), warn: b => el('p', 'sugo-jegyzet figyelj', inline(b.text)),
    ul: b => el('ul', '', b.items.map(t => el('li', '', inline(t)))), ol: b => el('ol', '', b.items.map(t => el('li', '', inline(t)))),
    q: b => el('details', '', el('summary', '', inline(b.text)), el('p', '', inline(b.body.join(' ')))), live: b => value(b.name),
    table: ({ rows: [head, ...rows] }) => el('div', 'sugo-tabla', el('table', '', el('thead', '', el('tr', '', head.map(c => el('th', '', inline(c))))), el('tbody', '', rows.map(r => el('tr', '', r.map(c => el('td', '', inline(c))))))))
  };
  const box = el('dialog', 'sugo'), title = el('h2'), search = el('input'), nav = el('nav', 'sugo-tartalom'), pick = el('select'), text = el('div', 'sugo-szoveg'), none = el('p', 'sub'), fail = el('p', 'note bad');
  const print = button('', async () => {
    const all = [...text.querySelectorAll('details')], open = all.map(d => d.open);
    for (const d of all) d.open = true;
    const sheet = el('div', '', el('h1', '', pickText('ATLAS súgó', 'ATLAS Help')), el('p', '', [live.név(), live.verzió()].filter(Boolean).join(' · ')), [...text.querySelectorAll('article')].map(a => { const c = a.cloneNode(true); c.hidden = false; c.removeAttribute('id'); return c; }));
    all.forEach((d, i) => { d.open = open[i]; });
    // The pictures further down have not been needed until now.
    const images = [...sheet.querySelectorAll('img')];
    for (const i of images) i.loading = 'eager';
    print.disabled = true;
    await Promise.race([Promise.allSettled(images.map(i => i.decode())), new Promise(done => setTimeout(done, 8000))]);
    print.disabled = false;
    if (!box.open) return;
    sheet.lang = box.lang; sheet.id = 'sugo-lap'; document.body.append(sheet); root.classList.add('sugo-nyomtat');
    window.addEventListener('afterprint', () => { sheet.remove(); root.classList.remove('sugo-nyomtat'); }, { once: true });
    window.print();
  });
  box.id = 'sugo'; title.id = 'sugo-cim'; box.setAttribute('aria-labelledby', title.id);
  search.type = 'search'; search.autocomplete = 'off';
  const language = el('select', 'sugo-nyelv', new Option('Magyar', 'hu'), new Option('English', 'en'));
  language.setAttribute('aria-label', 'Nyelv / Language');
  language.onchange = () => void show(shown, language.value);
  const close = button('', () => box.close(), 'btn pri');
  box.onclose = () => { request++; };
  function translate() {
    box.lang = language.value = english ? 'en' : 'hu';
    title.textContent = pickText('Súgó', 'Help');
    print.dataset.tip = pickText('Nyomtatás vagy PDF mentése', 'Print or save PDF');
    close.dataset.tip = pickText('Visszatérés a panelhez', 'Return to panel');
    print.textContent = pickText('Nyomtatás / PDF', 'Print / PDF');
    close.textContent = pickText('Bezárás', 'Close');
    search.placeholder = pickText('Keresés a súgóban', 'Search help');
    search.setAttribute('aria-label', search.placeholder);
    nav.setAttribute('aria-label', pickText('A súgó fejezetei', 'Help chapters'));
    pick.setAttribute('aria-label', pickText('Fejezet', 'Chapter'));
  }
  none.setAttribute('role', 'status'); fail.setAttribute('role', 'alert'); fail.hidden = none.hidden = true;
  text.tabIndex = -1;
  box.append(el('header', 'sugo-fej', title, language, search, el('div', 'acts', print, close)), el('div', 'sugo-test', nav, pick, text));
  document.body.append(box);

  let source = '', shown = '';
  const articles = () => [...text.querySelectorAll('article:not([hidden])')];
  function current(id) {
    shown = id; pick.value = id;
    for (const b of nav.querySelectorAll('button')) { if (b.dataset.id === id) { b.setAttribute('aria-current', 'true'); b.scrollIntoView({ block: 'nearest' }); } else b.removeAttribute('aria-current'); }
  }
  let held = 0;
  function go(id, focus) {
    if (search.value) { search.value = ''; find(); }
    const a = document.getElementById('sugo-' + id) ?? text.querySelector('article');
    if (!a) return;
    held = Date.now() + 250; // The last chapters cannot reach the top, so the chosen one is kept for a moment.
    text.scrollTop = a.offsetTop - 4;
    current(a.dataset.id);
    if (focus) a.querySelector('h3').focus({ preventScroll: true });
  }
  text.onscroll = () => {
    if (Date.now() < held) return;
    const list = articles(), end = text.scrollTop + text.clientHeight >= text.scrollHeight - 2;
    const a = end ? list.at(-1) : list.findLast(x => x.offsetTop <= text.scrollTop + 60) ?? list[0];
    if (a && a.dataset.id !== shown) current(a.dataset.id);
  };
  function find() {
    const words = plain(search.value.trim()), hits = [];
    for (const a of text.querySelectorAll('article')) {
      const walk = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
      let any = !words;
      for (let n; words && (n = walk.nextNode());) for (let i = -1, s = plain(n.data); (i = s.indexOf(words, i + 1)) >= 0;) { const r = new Range(); r.setStart(n, i); r.setEnd(n, i + words.length); hits.push(r); any = true; }
      a.hidden = !any;
      for (const d of a.querySelectorAll('details')) d.open = Boolean(words) && plain(d.textContent).includes(words);
      nav.querySelector('[data-id="' + a.dataset.id + '"]').hidden = !any;
    }
    for (const g of nav.querySelectorAll('div')) g.hidden = !g.querySelector('button:not([hidden])');
    for (const o of pick.options) o.hidden = o.disabled = document.getElementById('sugo-' + o.value).hidden;
    if (globalThis.CSS?.highlights) { CSS.highlights.delete('sugo'); if (hits.length) CSS.highlights.set('sugo', new Highlight(...hits)); }
    none.hidden = !words; none.textContent = hits.length ? hits.length + pickText(' találat', hits.length === 1 ? ' match' : ' matches') : pickText('Nincs találat. Próbáld rövidebb szóval.', 'No matches. Try a shorter word.');
    text.scrollTop = 0; const [first] = articles(); if (first) current(first.dataset.id);
  }
  search.oninput = find;
  // Enter goes to the first hit.
  search.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); articles()[0]?.querySelector('h3').focus(); } };
  pick.onchange = () => go(pick.value, true);
  function build() {
    const workspace = root.hasAttribute('data-workspace');
    const preview = workspace || root.hasAttribute('data-preview');
    const registered = root.hasAttribute('data-registered');
    const launcher = registered ? 'ATLAS.cmd' : workspace ? 'ATLAS-sajat.cmd' : 'ATLAS-elozetes.cmd';
    const guide = preview ? source.replaceAll('ATLAS-panel-inditas.cmd', launcher) : source;
    const groups = parse(guide), known = new Set(groups.flatMap(g => g.sections.map(s => s.id))), missing = pages().filter(p => !known.has(p.id));
    // A page that nobody has described yet is still here, with the sentence of its bubble.
    if (missing.length) {
      const own = groups.find(g => g.sections.some(s => pageButton(s.id))) ?? groups[groups.push({ title: 'Oldalak', sections: [] }) - 1];
      own.sections.push(...missing.map(p => ({ id: p.id, title: p.name, blocks: [{ kind: 'p', text: p.about ? p.about + '.' : '' }, { kind: 'note', text: 'Ehhez az oldalhoz még nem készült részletes leírás.' }].filter(b => b.text) })));
    }
    headings = new Map(groups.flatMap(g => g.sections.map(s => [s.id, s.title])));
    if (preview) {
      const first = groups[0]?.sections[0];
      first?.blocks.unshift({ kind: 'note', text: registered ? pickText(
        'Az ' + launcher + ' indítása után a Munkamappa gombbal engedélyezheted a felderítést. Kézi csatlakoztatáshoz válaszd a Regisztrált profil megnyitása gombot. Az Indítás menüpontban indíthatod az engedélyezett feladatokat, a Jóváhagyásoknál nézheted át a beküldött munkát. A Csevegésben a ChatGPT-fiókoddal is írhatsz. A külön szolgáltatást igénylő oldalak a bemutatóban próbálhatók ki.',
        'After starting ' + launcher + ', choose Workspace folder to allow discovery. Choose Open registered profile to connect a session manually. Select Launch to start enabled tasks or Approvals to review submissions. Chat supports signing in with your ChatGPT account. Pages that require separate services are illustrated in the demo.') : workspace ? pickText(
        'Az ATLAS-sajat.cmd indítása után add meg a munkamappa teljes útját. A név és a Codex-napló megadása választható. Enterrel kihagyhatod őket. A napló munkamappájának egyeznie kell a kiválasztott mappával. A profil csak olvasható, bezáráskor törlődik. A teljes panel alább ismertetett küldési és indítási lehetőségei itt ki vannak kapcsolva.',
        'Start ATLAS-sajat.cmd and enter the full workspace path. Press Enter to skip the optional name or Codex log. The log must belong to this workspace. The profile is read-only and is removed when you close the launcher. Sending and launching programs, described below for the full panel, are disabled here.') : pickText(
        'Az ATLAS-elozetes.cmd mintaadatokkal indul. A felső EN vagy HU gombbal válthatsz nyelvet, ha nincs megkezdett üzeneted vagy csatolmányod. A súgó a teljes panelt ismerteti. Itt a küldés, az indítás és az adatok módosítása ki van kapcsolva.',
        'ATLAS-elozetes.cmd starts the preview with sample data. Use EN or HU at the top to switch languages after clearing drafts and attachments. The guide describes the full panel. Sending, launching programs and changing data are disabled here.') });
    }
    nav.replaceChildren(...groups.map(g => el('div', '', el('b', 'sub', g.title), g.sections.map(s => { const b = chapterButton(s.id, [pageButton(s.id) && sign(s.id), el('span', '', s.title)], ''); b.dataset.id = s.id; return b; }))));
    pick.replaceChildren(...groups.map(g => Object.assign(el('optgroup', '', g.sections.map(s => new Option(s.title, s.id))), { label: g.title })));
    text.replaceChildren(fail, none, ...groups.flatMap(g => g.sections.map(s => {
      const h = el('h3', '', pageButton(s.id) && sign(s.id), s.title), a = el('article', '', h, s.blocks.map(b => shapes[b.kind](b)).filter(Boolean));
      const target = pageButton(s.id) ?? (s.id === 'look' && $('#look'));
      if (target) {
        const open = button(pickText('Megnyitás', 'Open'), () => { box.close(); target.click(); });
        open.dataset.tip = pickText('Ugrás a bemutatott oldalra', 'Visit the described page');
        h.append(open);
      }
      h.tabIndex = -1; a.id = 'sugo-' + s.id; a.dataset.id = s.id;
      return a;
    })));
  }
  async function show(id, lang) {
    const turn = ++request;
    if (!lang) {
      try { lang = localStorage.getItem(langKey); } catch { /* Optional. */ }
      lang ??= root.lang === 'en' ? 'en' : 'hu';
    }
    let next = '';
    try { const r = await fetch(lang === 'en' ? '/sugo.en.md' : '/sugo.md', { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(5000) }); if (r.ok) next = await r.text(); } catch { /* The last text stays. */ }
    try { const r = await fetch('/sugo-kepek.json', { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(5000) }); if (r.ok) pictures = await r.json(); } catch { /* The words are enough. */ }
    if (turn !== request) return;
    if (next) {
      source = next;
      english = lang === 'en';
      try { localStorage.setItem(langKey, lang); } catch { /* Optional. */ }
    }
    translate();
    fail.hidden = Boolean(next);
    fail.textContent = next ? '' : pickText('A kért súgó most nem olvasható.', 'The requested guide could not be loaded.');
    search.value = ''; build(); find();
    if (!box.open) box.showModal();
    // The first opening starts at the beginning, the later ones at the page that the user is looking at.
    let first = false;
    try { first = !localStorage.getItem(seenKey); localStorage.setItem(seenKey, '1'); } catch { /* Not needed. */ }
    go(id ?? (first ? 'mire' : root.dataset.page), !id || document.activeElement !== language);
    if (!next) text.scrollTop = 0;
  }
  $('#help').addEventListener('click', () => void show());
  document.addEventListener('keydown', e => {
    if (e.key !== 'F1' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    if (e.repeat || box.open) return;
    const other = document.querySelector('dialog[open]');
    void show(other?.id === 'settings' ? 'look' : root.dataset.page);
  });
}
if (globalThis.document) help();
