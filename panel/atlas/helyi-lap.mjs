import { tr, uiLocale } from './allapot.mjs';
import { panelFetch, previewNotice, el, icon } from './view.mjs';
import { folderProblems, folderWindow } from './mappa-ablak.mjs';

const problems = { preview: previewNotice(), ...folderProblems, denied: tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'), offline: tr('A panel kiszolgálója nem érhető el.'),
  file_kind: tr('Ezt a fájltípust nem ismerem. Jó: txt, md, csv, tsv, log, json, docx, xlsx.'), file_old: tr('Ez régi vagy más formátum. Mentsd el docx vagy xlsx fájlként, és azt add meg.'), file_pdf: tr('PDF-et még nem tudok feldolgozni. Ha megvan Wordben vagy szövegként, azt add meg.'),
  file_locked: tr('Ez a fájl jelszóval védett, vagy régi formátumú. Mentsd el jelszó nélküli docx vagy xlsx fájlként.'), file_broken: tr('Ez a fájl sérültnek látszik, nem tudtam elolvasni.'), file_empty: tr('Ebben a fájlban nincs szöveg.'), file_long: tr('Ez túl nagy. Legfeljebb 8 MB, illetve nagyjából 300 ezer karakter fér bele. Bontsd kisebb részekre.'), too_long: tr('Ez túl nagy. Legfeljebb 8 MB fér bele.'),
  model_local: tr('Itt csak a gépeden futó modell használható.'), model: tr('Ez a modell most nincs meg az Ollamában.'), model_kind: tr('Ez a modell nem tud szöveget írni.'), ollama_off: tr('Az Ollama most nem fut. Indítsd el, aztán próbáld újra.'), ollama: tr('Az Ollama hibát jelzett, ezért nem készült eredmény.'), slow: tr('A modell túl lassan válaszolt, ezért nem készült eredmény.'), answer: tr('A modell egy résznél nem adott használható választ. Nem hagytam ki csendben, ezért nem készült másolat. Próbáld másik modellel.'),
  no_files: tr('Jelölj ki legalább egy fájlt.'), many_files: tr('Egyszerre legfeljebb húsz fájl dolgozható fel.'), gone_file: tr('Az egyik kijelölt fájl már nincs a mappában. Válaszd ki újra a mappát.'), file_changed: tr('Az egyik eredeti fájl megváltozott, vagy éppen meg van nyitva más programban. Nem mentettem semmit. Zárd be, és indítsd újra a keresést.'),
  own_long: tr('Ez a szöveg egyben nem fér bele a modellbe. Adj meg rövidebbet.'), own_cut: tr('A válasz nem fért ki, félbeszakadt. Kérj rövidebbet, vagy adj meg kevesebb szöveget.'), busy: tr('Már fut egy munka.'), gone: tr('Ez a munka már nincs meg.'), not_there: tr('Ezt így, betű szerint nem találom a szövegben.'),
  name: tr('Ez a fájlnév nem jó. Betű, szám, szóköz, pont, kötőjel lehet benne, és .txt, .md, .csv, .tsv, .log vagy .json a vége.'), name_leak: tr('A fájlnévben is van olyan adat, amit a szövegben takarunk. Adj semleges nevet.'), exists: tr('Ilyen nevű fájl már van ott. Nem írom felül, adj másik nevet.'), write: tr('A fájlt nem sikerült elmenteni.') };
const notes = { word: tr('Wordből csak a szöveg jön át: formázás, szerző és korrektúrában törölt szöveg nem.'), excel: tr('Excelből CSV készül: értékek, képlet és formázás nélkül.'), hidden: tr('Van benne rejtett munkalap is, azt is feldolgoztam.'), comments: tr('A cellamegjegyzések kimaradtak a másolatból.'), pictures: tr('Van benne kép vagy ábra. Az nem kerül a másolatba.') };
const types = ['SZEMÉLY', 'SZERVEZET', 'CÍM', 'SZÜLETÉSI ADAT', 'AZONOSÍTÓ', 'EGYÉB'], source = { szabály: tr('szabály találta'), modell: tr('a modell találta'), te: tr('te adtad hozzá') };
const span = ms => ms < 60_000 ? Math.max(1, Math.round(ms / 1000)) + tr(' mp') : Math.round(ms / 60_000) + tr(' perc');

// What the other pages say about a job that runs here.
export const jobText = j => j.stage === 'fut' ? j.kind === 'sajat' ? tr('Helyi munka · saját feladat') : tr('Helyi munka · {pass}. kör, {done}/{total} rész kész', { pass: j.round, done: j.done, total: j.total }) : j.stage === 'kesz' ? tr('Helyi munka · kész, rád vár az átnézés') : j.stage === 'hiba' ? tr('Helyi munka · hibával leállt') : '';
export function localPage({ token, team, changed = () => {} }) {
  let data = null, problem = '', busy = false, timer, kind = 'csomag', file = null, dir = null, chosen = new Set(), tab = 0, model = '', task = '', name = '', nameOf = '', extra = '', extraType = 'SZEMÉLY', seen = false;
  let culprit = '';
  const view = el('div', 'chat helyi');
  async function api(route, body) {
    let response, result;
    try {
      response = await panelFetch('/api/helyi/' + route, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error', headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60_000) });
      result = await response.json();
    } catch { throw 'offline'; }
    culprit = response.ok ? '' : result.file ?? '';
    if (!response.ok) throw [401, 403].includes(response.status) && !result.error ? 'denied' : result.error ?? 'unknown';
    return result;
  }
  async function load() {
    clearTimeout(timer);
    const told = JSON.stringify([data?.job?.id, data?.job?.stage, data?.job?.done, data?.job?.round]);
    try { const next = await api('allapot'), same = JSON.stringify(next) === JSON.stringify(data); data = next; if (['offline', 'denied'].includes(problem)) problem = ''; if (!same || !view.firstChild) draw(); } catch (code) { problem = code; draw(); }
    const j = data?.job;
    if (j?.stage === 'fut') { timer = setTimeout(load, 1500); alive(j); }
    if (JSON.stringify([j?.id, j?.stage, j?.done, j?.round]) !== told) changed();
  }
  // A sign of life between two steps: how long it has been working, and on what.
  let step = '', since = 0;
  function alive(j) {
    const now = [j.id, j.done, j.round].join();
    if (now !== step) { step = now; since = Date.now(); }
    const p = view.querySelector('#helyi-elet');
    if (p) p.textContent = tr('Eddig ') + span(Date.now() - j.started) + '. ' + (j.kind === 'sajat' ? '' : j.done + ' / ' + j.total + tr(' rész kész, a mostanin ') + span(Date.now() - since) + tr(' óta dolgozik.')) + (j.live ? tr(' Eddig ') + j.live.toLocaleString(uiLocale) + tr(' karaktert írt hozzá.') : '');
  }
  async function act(route, body, focus) {
    if (busy) return false;
    busy = true; problem = '';
    let good = true;
    try { data = await api(route, body); } catch (code) { problem = code; good = false; }
    busy = false; draw(); changed();
    if (focus) view.querySelector(focus)?.focus({ preventScroll: true });
    if (data?.job?.stage === 'fut') { clearTimeout(timer); timer = setTimeout(load, 1200); }
    return good;
  }
  let folders;
  const choose = target => (folders ??= folderWindow({ title: tr('Hova kerüljenek a kész másolatok?'), yes: n => tr('Ide kerüljenek: „') + n + '”', api: (route, body) => route === 'bongeszo' ? api(route, body) : api('mappa', { path: body.path }), done: result => { data = result; draw(); } }))(target);
  let source2;
  const chooseSource = () => (source2 ??= folderWindow({ title: tr('Melyik mappában vannak a dokumentumok?'), yes: n => tr('Ez a mappa: „') + n + '”', info: tr('Csak ennek a mappának a fájljait nézem, az almappákat nem. Ide kerül majd a leltár, a másolatoknak pedig új almappa készül.'),
    api: (route, body) => route === 'bongeszo' ? api(route, body) : api('tartalom', { path: body.path }), done: result => { dir = result; chosen = new Set(result.files.map(f => f.name)); problem = ''; draw(); view.querySelector('.fajlok input')?.focus(); } }))({ name: '' });
  const button = (text, run, cls = 'btn') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };
  const label = (text, node) => el('label', 'mezo', el('span', 'sub', text), node);
  const input = (value, set, name) => { const i = el('input'); i.type = 'text'; i.value = value; i.spellcheck = false; i.autocomplete = 'off'; i.oninput = () => set(i.value); if (name) i.setAttribute('aria-label', name); return i; };
  const select = (list, value, set, name) => { const s = el('select', '', list.map(m => new Option(list === types ? tr(m) : m, m))); s.value = value; s.onchange = () => set(s.value); if (name) s.setAttribute('aria-label', name); return s; };
  async function start() {
    if (!file || busy) return;
    if (file.size > 8 * 1024 * 1024) { problem = 'file_long'; return draw(); }
    const bytes = new Uint8Array(await file.arrayBuffer());
    let raw = '';
    for (let i = 0; i < bytes.length; i += 32_768) raw += String.fromCharCode(...bytes.subarray(i, i + 32_768));
    seen = false; extra = '';
    if (await act('indit', { kind, name: file.name, data: btoa(raw), model, ...(kind === 'sajat' && { task }) })) { file = null; draw(); }
  }
  function form() {
    const models = data?.models ?? [];
    if (!models.length) return el('section', 'pane kis', el('h3', '', tr('Előbb kell egy helyi modell')), el('p', '', tr('Adj hozzá egyet az Ügynökök oldalon. Ide csak a gépeden futó Ollama-modell jó, felhős nem.')), el('div', 'acts', button(tr('Ügynökök megnyitása'), team, 'btn pri')));
    if (!models.includes(model)) model = models[0];
    const pick = el('input'); pick.type = 'file'; pick.accept = '.txt,.md,.csv,.tsv,.log,.json,.docx,.xlsx'; pick.id = 'helyi-fajl'; pick.className = 'rejtett'; pick.setAttribute('aria-label', tr('Fájl kiválasztása'));
    pick.onchange = () => { file = pick.files[0] ?? null; problem = ''; draw(); view.querySelector('.kidob')?.focus(); };
    const drop = button([icon('folder'), el('span', '', file ? file.name : tr('Húzd ide a fájlt, vagy kattints a kiválasztáshoz'))], () => pick.click(), 'kidob' + (file ? tr(' van') : ''));
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('fole'); }; drop.ondragleave = () => drop.classList.remove('fole');
    drop.ondrop = e => { e.preventDefault(); file = e.dataTransfer.files[0] ?? null; problem = ''; draw(); };
    const kinds = el('div', 'seg', [['csomag', tr('Mappa, kitalált adatokkal')], ['anonim', tr('Egy fájl, jelölésekkel')], ['sajat', tr('Saját feladat')]].map(([k, t]) => { const b = button(t, () => { kind = k; draw(); view.querySelector('[data-kind=' + k + ']').focus(); }, ''); b.dataset.kind = k; b.setAttribute('aria-pressed', kind === k); return b; }));
    kinds.setAttribute('role', 'group'); kinds.setAttribute('aria-label', tr('Mi készüljön?'));
    if (kind === 'csomag') {
      const go = button(tr('Személyes adatok keresése'), () => { seen = false; extra = ''; tab = 0; void act('csomag', { path: dir.folder, files: [...chosen], model }); }, 'btn pri'), size = n => n < 1e6 ? Math.max(1, Math.round(n / 1000)) + ' KB' : (n / 1e6).toLocaleString(uiLocale, { maximumFractionDigits: 1 }) + ' MB';
      go.disabled = busy || !dir || !chosen.size;
      const row = f => { const box = el('input'); box.type = 'checkbox'; box.checked = chosen.has(f.name); box.onchange = () => { chosen[box.checked ? 'add' : 'delete'](f.name); go.disabled = busy || !chosen.size; }; return el('li', '', el('label', 'pipa', box, el('span', '', f.name, ' ', el('span', 'sub', size(f.size))))); };
      return el('section', 'pane kis', kinds, el('p', 'sub', tr('Word, Excel és szöveges fájlok egyszerre. A személyes adatok helyére ugyanolyan hosszú, kitalált adat kerül, minden fájlban ugyanaz. A formátum megmarad, az eredeti nem változik.')),
        el('div', 'top', dir ? el('code', 'asked-file', dir.folder) : el('span', '', tr('Még nincs kiválasztott mappa')), button([icon('folder'), dir ? tr('Másik mappa') : tr('Mappa kiválasztása')], chooseSource, dir ? 'btn' : 'btn pri')),
        dir && (dir.files.length ? el('ul', 'fajlok', dir.files.map(row)) : el('p', 'note bad', tr('Ebben a mappában nincs feldolgozható fájl.'))), dir?.others.length > 0 && el('p', 'sub', tr('Ezeket nem tudom feldolgozni: ') + dir.others.map(f => f.name).join(', ')),
        el('div', 'foot', label(tr('Modell'), select(models, model, v => { model = v; })), el('div', 'acts', go)));
    }
    const area = el('textarea'), go = button(kind === 'anonim' ? tr('Érzékeny adatok keresése') : tr('Indítás'), () => void start(), 'btn pri');
    area.value = task; area.rows = 3; area.maxLength = 4000; area.placeholder = tr('Például: Írj belőle egyoldalas összefoglalót.'); area.oninput = () => { task = area.value; go.disabled = busy || !file || !task.trim(); };
    go.disabled = busy || !file || (kind === 'sajat' && !task.trim());
    return el('section', 'pane kis', kinds, pick, drop, el('p', 'sub', tr('txt, md, csv, json, docx vagy xlsx. Az eredeti fájl nem változik.')), kind === 'sajat' && label(tr('Mit csináljon a modell a fájllal?'), area),
      kind === 'sajat' && el('p', 'note', tr('Ez nem anonimizál. Ha a fájlban érzékeny adat van, az eredményben is maradhat.')), el('div', 'foot', label(tr('Modell'), select(models, model, v => { model = v; })), el('div', 'acts', go)));
  }
  function running(j) {
    const bar = el('progress'); bar.max = j.total; bar.value = j.done; bar.setAttribute('aria-label', tr('Haladás'));
    return el('section', 'pane kis', el('h3', '', j.kind !== 'sajat' ? j.round === 2 ? tr('Második kör: maradt-e valami?') : tr('Első kör: érzékeny adatok keresése') : tr('A modell dolgozik')), el('p', 'sub', j.name + ' · ' + j.model), j.kind !== 'sajat' && bar, Object.assign(el('p', ''), { id: 'helyi-elet' }), el('p', 'sub', tr('Nyugodtan válts oldalra. A panelt ne zárd be, mert akkor a munka elvész.')), el('div', 'acts', button(tr('Leállítás'), () => void act('leallit', { id: j.id }))));
  }
  function finds(j) {
    const on = j.finds.filter(f => f.on), row = f => {
      const b = button([el('i', 'knob'), el('span', 'ertek', f.value)], () => void act('jelol', { id: j.id, find: f.id, on: !f.on }, '[data-find="' + f.id + '"]'), 'switch');
      b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', f.on); b.dataset.find = f.id;
      return el('li', f.on ? '' : 'ki', b, el('span', 'sub', f.on ? (f.count ? (j.kind === 'csomag' ? '→ ' : '') + f.label : tr('egy hosszabb találat része')) + (f.count > 1 ? ' · ' + f.count + tr(' helyen') : '') : tr('a szövegben marad'), ' · ', source[f.source]));
    };
    const add = button(j.kind === 'csomag' ? tr('Ezt is cseréld le') : tr('Ezt is takard ki'), () => { if (extra.trim()) void act('hozzaad', { id: j.id, text: extra, type: extraType }).then(ok => { if (ok) { extra = ''; draw(); } }); }), field = input(extra, v => { extra = v; }, tr('További kitakarandó szöveg'));
    field.placeholder = tr('Kimaradt valami? Írd ide, vagy jelöld ki a szövegben'); field.id = 'helyi-extra'; field.onkeydown = e => { if (e.key === 'Enter') add.onclick(); };
    return el('section', 'pane kis talalat', el('h3', '', (j.kind === 'csomag' ? tr('Amit kicserélek (') : tr('Amit kitakartam (')) + on.length + ')'), el('p', 'sub', tr('Amit kikapcsolsz, az eredeti alakjában kerül a másolatba.')), j.finds.length ? el('ul', '', [...j.finds].sort((a, b) => types.indexOf(a.type) - types.indexOf(b.type) || a.id - b.id).map(row)) : el('p', '', tr('Semmit nem talált. Ezt különösen nézd meg.')),
      el('div', 'potlas', field, select(types, extraType, v => { extraType = v; }, tr('Milyen adat?')), add),
      j.missed.length > 0 && el('div', 'note bad', el('b', '', tr('Ezeket nézd meg külön')), el('p', '', tr('A modell ezeket is jelezte, de így, betű szerint nem álltak a szövegben, ezért nem tudtam velük mit kezdeni:')), el('ul', '', j.missed.map(m => el('li', '', m)))));
  }
  const tail = (j, save, box) => el('div', 'foot', el('label', 'pipa', box, el('span', '', tr('Átolvastam, mehet'))), el('div', 'acts', button(tr('Eldobás'), () => void act('eldob', { id: j.id })), save));
  function report(j) {
    const r = j.report, bad = r.wrong + r.form + r.changed + r.left.length + r.problems.length;
    return [el('section', 'pane kis', el('h3', '', bad ? tr('Elkészült, de nézd át') : tr('Elkészült, az ellenőrzés rendben')), el('p', bad ? 'note bad' : 'note jo', tr('A program újra megnyitotta a másolatokat, és összevetette az eredetivel: ') + tr('{n} fájl', { n: r.files }) + ', ' + r.replaced + tr(' elvégzett csere, ') + r.wrong + tr(' sikertelen, ') + r.form + tr(' eltérő hosszú, ') + r.changed + tr(' nem tervezett változás, ') + r.left.length + tr(' bennmaradt ismert adat.')),
      bad > 0 && el('ul', '', [...r.problems, ...r.left].map(t => el('li', '', t))), el('p', '', el('b', '', tr('Másolatok: ')), el('code', '', j.saved)), el('p', '', el('b', '', tr('Leltár: ')), el('code', '', r.list)),
      el('p', 'note', tr('A leltárból visszakereshetők az eredeti adatok, ezért ne add tovább. A másolatok mappáját adhatod oda a többi ügynöknek, az eredetiek mappáját ne.')), el('div', 'acts', button(tr('Új munka'), () => { dir = null; void act('eldob', { id: j.id }); }, 'btn pri')))];
  }
  function bundle(j) {
    if (nameOf !== j.id) { nameOf = j.id; seen = false; }
    tab = Math.min(tab, j.docs.length - 1);
    const d = j.docs[tab], tabs = el('div', 'acts lapok', j.docs.map((x, n) => { const b = button([x.name, el('span', 'sub', ' ' + x.count)], () => { tab = n; draw(); view.querySelector('.lapok [aria-pressed=true]')?.focus(); }); b.setAttribute('aria-pressed', n === tab); return b; })), box = el('input'), save = button(tr('Másolatok és leltár mentése'), () => void act('csomag-ment', { id: j.id, seen }), 'btn pri');
    tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', tr('Dokumentumok'));
    box.type = 'checkbox'; box.checked = seen; box.id = 'helyi-lattam'; box.onchange = () => { seen = box.checked; save.disabled = busy || !seen; }; save.disabled = busy || !seen;
    const remarks = { pictures: tr('Kép van benne. Változatlanul marad, a rajta látható adatot nem nézem.'), embedded: tr('Beágyazott objektum van benne. Változatlanul marad, a tartalmát nem nézem.'), author: tr('A fájl tulajdonságaiból a szerző neve kikerül.') };
    return [el('div', 'helyi-ket', el('section', 'pane kis', el('h3', '', tr('A másolatok')), el('p', 'sub', j.model + ' · ' + span(j.ended - j.started) + tr(' · vidd az egeret egy kiemelt részre, és látod az eredetit')), tabs, ...d.notes.map(n => el('p', n === 'author' ? 'sub' : 'note bad', remarks[n])), textOf(d.parts)), finds(j)),
      el('section', 'pane kis mentes', el('p', 'note', tr('A kitalált adat valódinak látszik, ezért ami kimaradt, nem tűnik ki a szövegből. Keresd azt, ami nincs kiemelve, de személyről szól.')), el('p', 'sub', tr('A másolatok az „anonimizalt” almappába, a leltár az eredetiek mellé kerül: ') + j.folder), tail(j, save, box))];
  }
  function textOf(parts) {
    const text = el('div', 'elonezet', parts.map(p => { if (!p.label) return p.text; const m = el('mark', '', p.label); if (p.old) m.dataset.tip = tr('Eredeti: ') + p.old; return m; }));
    text.tabIndex = 0; text.setAttribute('role', 'region'); text.setAttribute('aria-label', tr('A másolat szövege'));
    text.onmouseup = text.onkeyup = () => { const s = String(getSelection()).trim(), f = view.querySelector('#helyi-extra'); if (f && s && s.length <= 300 && !s.includes('[')) { extra = s; f.value = s; } };
    return text;
  }
  function result(j) {
    if (j.kind === 'csomag') return j.stage === 'mentve' ? report(j) : bundle(j);
    if (nameOf !== j.id) { nameOf = j.id; name = j.suggested; seen = false; }
    const text = textOf(j.parts);
    const saved = j.stage === 'mentve', box = el('input'), save = button(tr('Másolat mentése'), () => void act('ment', { id: j.id, name, seen }), 'btn pri');
    box.type = 'checkbox'; box.checked = seen; box.id = 'helyi-lattam'; box.onchange = () => { seen = box.checked; save.disabled = busy || !seen || !data.folder; }; save.disabled = busy || !seen || !data.folder;
    return [el('div', j.kind === 'anonim' && !saved ? 'helyi-ket' : '', el('section', 'pane kis', el('h3', '', j.kind === 'anonim' ? tr('A másolat') : tr('Az eredmény')), el('p', 'sub', j.name + ' · ' + j.model + ' · ' + span(j.ended - j.started)), ...j.notes.map(n => el('p', 'sub', notes[n])), text), j.kind === 'anonim' && !saved && finds(j)),
      saved ? el('section', 'pane kis', el('p', 'note jo', el('b', '', tr('Elmentve: ')), el('code', '', j.saved)), el('p', 'sub', tr('Ezt már odaadhatod a többi ügynöknek. A Claude Code-nak és az Antigravitynek a Jogosultságok oldalon add hozzá ezt a mappát.')), el('div', 'acts', button(tr('Új munka'), () => void act('eldob', { id: j.id }), 'btn pri'))) :
        el('section', 'pane kis mentes', j.kind === 'anonim' && el('p', 'note', tr('A helyi modell is hagyhat ki adatot, és egy történetből név nélkül is kiderülhet, kiről szól. Olvasd át, mielőtt továbbadod.')),
          el('div', 'mezok', label(tr('Fájlnév'), input(name, v => { name = v; })), el('div', 'mezo', el('span', 'sub', tr('Mappa')), el('div', 'acts', data.folder ? el('code', '', data.folder) : el('span', '', tr('Még nincs kiválasztva')), button(data.folder ? tr('Másik mappa') : tr('Mappa kiválasztása'), () => choose({ name: '' }))))),
          el('div', 'foot', el('label', 'pipa', box, el('span', '', tr('Átolvastam, mehet'))), el('div', 'acts', button(tr('Eldobás'), () => void act('eldob', { id: j.id })), save)))];
  }
  function draw() {
    const j = data?.job, keep = view.querySelector('.elonezet')?.scrollTop ?? 0, list = view.querySelector('.talalat ul')?.scrollTop ?? 0, was = view.dataset.job;
    const failed = j && ['hiba', 'leallitva'].includes(j.stage);
    view.replaceChildren(el('p', 'sub', tr('A panel a fájlodat csak a gépeden futó modellnek adja oda, se a Codexnek, se más felhős ügynöknek nem. Új fájl csak akkor készül, ha jóváhagyod. Az eredetit olyan mappában tartsd, amelyet a többi ügynök nem olvas.')),
      ...(problem ? [Object.assign(el('p', 'note bad', (culprit ? culprit + ': ' : '') + (problems[problem] ?? tr('Váratlan hiba történt.'))), { role: 'alert' })] : []),
      ...(failed ? [el('div', 'note bad', el('p', '', j.stage === 'leallitva' ? tr('Leállítottad. Nem készült fájl.') : problems[j.problem] ?? tr('Váratlan hiba történt. Nem készült fájl.')))] : []),
      ...(!data ? [el('p', 'runs', problem ? '' : tr('Olvasás…'))] : j?.stage === 'fut' ? [running(j)] : j && !failed ? result(j).filter(Boolean) : [form()]));
    if (j?.stage === 'fut') alive(j);
    view.dataset.job = j?.id ?? '';
    if (was && was === view.dataset.job) { const e = view.querySelector('.elonezet'), l = view.querySelector('.talalat ul'); if (e) e.scrollTop = keep; if (l) l.scrollTop = list; }
  }
  draw();
  return { view, load, job: () => data?.job ?? null };
}
