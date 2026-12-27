import { tr, uiLocale } from './allapot.mjs';
import { panelFetch, previewNotice, active, el, icon, review } from './view.mjs';
import { formatted } from './cseveges.mjs';

const problems = { preview: previewNotice(), source: tr('A Codex-szálak most nem olvashatók.'), bad_marks: tr('A döntéseid fájlja nem olvasható, ezért most nem írok bele.'), write: tr('A döntést nem sikerült elmenteni.'), task: tr('Ez a munka már nem látható.'), running: tr('Ez a munka még fut.'),
  denied: tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'), offline: tr('A panel kiszolgálója nem érhető el.') };
const when = t => Number.isFinite(Date.parse(t)) ? new Date(t).toLocaleString(uiLocale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : tr('ismeretlen idő');
const span = ms => ms < 60_000 ? Math.max(1, Math.round(ms / 1000)) + tr(' mp') : ms < 3_600_000 ? Math.round(ms / 60_000) + tr(' perc') : (ms / 3_600_000).toLocaleString(uiLocale, { maximumFractionDigits: 1 }) + tr(' óra');
// The first code-like name in the request, such as COC-LANC-001 or its repeat, COC-LANC-003-R1. Otherwise its first line.
export function headline(text) {
  const code = /(?<![\p{L}\d-])\p{Lu}[\p{Lu}\d]*(?:-[\p{Lu}\d.]+)*-\d{2,}[\d.]*[A-Z]?(?:-R\d+(?:\.\d+)*[a-z]?)?(?![\p{L}\d-])/u.exec(text)?.[0] ?? '';
  const line = (text.split('\n').find(l => l.trim()) ?? '').trim(), first = code && line.startsWith(code) ? line.slice(code.length).replace(/^[\s·:–—.|-]+/, '') || line : line;
  return { code, title: first.length > 110 ? first.slice(0, 110) + '…' : first || tr('Üres kérés') };
}
export function stages(t, now = Date.now()) {
  const quiet = t.state === 'running' && now - Date.parse(t.last) > 600_000;
  const names = [...new Set(t.helpers.map(h => h.agent))], last = who => t.helpers.filter(h => h.agent === who).at(-1).outcome;
  const said = { ok: tr('lefutott'), failed: tr('hibával állt le'), unknown: tr('elindult, az eredménye nem ismert') };
  return [
    [tr('Átadva'), when(t.at), 'done'],
    [tr('Codex átvette'), tr('Saját körazonosítóval'), 'done'],
    [tr('Társügynök'), names.length ? names.map(n => (n === 'Claude' ? 'Claude Code' : n) + ': ' + said[last(n)]).join(' · ') : t.state === 'running' ? tr('Eddig nem hívott') : tr('Nem hívott'), names.length ? names.some(n => last(n) === 'failed') ? 'failed' : names.every(n => last(n) === 'ok') ? 'done' : 'queued' : 'none'],
    [tr('Eredmény'), { done: t.answer ? tr('Visszaadta ') + span(Date.parse(t.ended) - Date.parse(t.at)) + tr(' alatt') : tr('Lezárta válasz nélkül'), aborted: tr('Megszakítva'), lost: tr('Lezárás nélkül maradt'), running: quiet ? tr('Tíz perce nincs új esemény') : tr('Dolgozik rajta') }[t.state],
      t.state === 'done' && t.answer ? 'done' : t.state === 'running' ? quiet ? 'queued' : 'run' : 'failed'],
    [tr('A te döntésed'), t.decision ? (t.decision.decision === 'accepted' ? tr('Elfogadtad') : tr('Nem fogadtad el')) : t.state === 'running' ? tr('Még korai') : tr('Még nem döntöttél'), t.decision ? t.decision.decision === 'accepted' ? 'done' : 'failed' : 'queued']
  ];
}

export function workPage({ token, visible, changed = () => {} }) {
  let data = null, problem = 'loading', busy = false, timer, shown = '';
  const view = el('div', 'chat munkak');
  async function api(route, body) {
    let response, result;
    try {
      response = await panelFetch('/api/munkak/' + route, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(30000) });
      result = await response.json();
    } catch { throw 'offline'; }
    if (!response.ok) throw [401, 403].includes(response.status) && !result.error ? 'denied' : result.error ?? 'unknown';
    return result;
  }
  async function load() {
    clearTimeout(timer);
    try { data = await api('lista'); problem = ''; } catch (code) { problem = code; }
    draw();
    if (visible() && data?.tasks.some(t => t.state === 'running')) timer = setTimeout(load, 4000);
  }
  const act = (route, body) => async () => {
    if (busy) return;
    busy = true;
    try { data = await api(route, body); problem = ''; } catch (code) { problem = code; }
    busy = false;
    draw();
    if (!problem) changed();
    view.querySelector('[data-turn="' + body.turn + '"] .acts .btn')?.focus();
  };
  const button = (text, run, cls = 'btn') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };
  function card(t, open) {
    const { code, title } = headline(t.text), box = el('article', 'pane munka');
    const more = (key, name, body) => { const d = el('details', '', el('summary', '', name), el('div', 'szoveg', body)); d.dataset.key = t.turn + key; d.open = open.has(d.dataset.key); return d; };
    box.dataset.turn = t.turn;
    box.append(...[el('div', 'sh', el('div', '', el('h3', '', code || title), code && el('p', 'sub', title)),
      el('span', 'sub', tr('Küldő: '), t.sender ? el('b', '', t.sender) : tr('ismeretlen beszélgetés '), !t.sender && el('code', '', t.source.slice(0, 8)), ' → ', el('b', '', t.label))),
    el('ol', 'lanc', stages(t).map(([name, text, sign]) => el('li', 's-' + sign, icon(sign), el('span', 'stack', el('b', '', name), el('span', 'sub', text))))),
    t.access === 'full' && el('p', 'warning teljes', icon('decision'), tr('Teljes gépeléréssel, rákérdezés nélkül futott. Ezt a Codex-szál saját beállítása engedi, nem az ATLAS.')),
    (t.more > 0 || t.files > 0) && el('p', 'sub', [t.files > 0 && tr('{n} fájlmódosítási lépés volt közben.', { n: t.files }), t.more > 0 && tr('Ugyanebbe a körbe még {n} kérés érkezett.', { n: t.more })].filter(Boolean).join(' ')),
    more('k', tr('A kérés'), el('p', 'body-text', t.text)), t.answer && more('v', tr('A Codex válasza'), formatted(t.answer)),
    el('div', 'acts', t.state === 'running' ? null : t.decision ? button(tr('Döntés visszavonása'), act('dontes', { turn: t.turn, decision: null })) : [button(tr('Elfogadom'), act('dontes', { turn: t.turn, decision: 'accepted' })), button(tr('Nem fogadom el'), act('dontes', { turn: t.turn, decision: 'rejected' }))],
      t.sender ? null : button(tr('Ez a küldő a Dot'), act('kuldo', { source: t.source, name: 'Dot' }), 'lnk'))].filter(Boolean));
    return box;
  }
  function draw() {
    const key = JSON.stringify([data, problem]) + (data?.tasks.some(t => t.state === 'running') ? Math.floor(Date.now() / 60_000) : '');
    if (key === shown) return;
    shown = key;
    const open = new Set([...view.querySelectorAll('details[open]')].map(d => d.dataset.key)), tasks = data?.tasks ?? [];
    view.replaceChildren(
      el('p', 'sub', tr('Amit egy másik beszélgetésből, például a Dotból adtak át a Codexnek. Az ATLAS a Codex naplójából olvassa, innen semmi nem megy el. Csak az ATLAS-hoz csatlakoztatott szálak látszanak.')),
      ...(problem && problem !== 'loading' ? [Object.assign(el('p', 'note bad', problems[problem] ?? tr('Váratlan hiba történt.')), { role: 'alert' })] : []),
      ...(data?.missing.length ? [el('p', 'note bad', tr('Most nem olvasható: ') + data.missing.join(', '))] : []),
      ...(tasks.length ? tasks.map(t => card(t, open)) : [el('p', 'runs', problem === 'loading' ? tr('Olvasás…') : tr('Még nem érkezett átadott munka.'))]));
  }
  draw();
  return { view, load };
}

// Separate from the marks on delegated work. Text is fetched only for the selected report.
const suggestion = tr('Elfogadom, folytassuk a következő egyeztetett lépéssel.');
const cocTemplate = suggestion + tr(' Használd az ATLAS-t (CoC) és mindkét társügynököt. Továbbra is headless dolgozz, és ha elkészült, aktiváld is.');
const replyStatus = {
  question: tr('Válaszra váró kérdés'), desktop: tr('Válaszadás a Codexben'),
  submitted: tr('A válasz átvételre vár. Ne küldd el újra.'),
  received: tr('Az ATLAS átvette a választ. A kérdés lezárult.'),
  answered: tr('A Codexben válaszoltál. A kérdés lezárult.'),
  conflict: tr('Eltérő válasz is érkezett. Az első döntés maradt érvényben.'),
  unverified: tr('A választ nem sikerült ellenőrizni. Nézd meg a beszélgetést.'),
  waiting: tr('Lezárt kör'), sending: tr('Küldés folyamatban'), sent: tr('A Codex átvette a választ, az új kör elindult.'),
  queued: tr('A Codex sorba állította az üzenetet. Az indulás még nincs igazolva. Ha nem indul el, nézd meg a sort a megnyitott Codex-szálban. Ne küldd el újra.'),
  pause: tr('Megálltunk. Nem indult új kör.'), done: tr('A következő kör befejeződött.'),
  failed: tr('A következő kör hibával zárult.'), interactive: tr('A folytatáshoz nyisd meg a Codexet.'),
  unknown: tr('A kézbesítés bizonytalan. Ellenőrizd a szálat a Codexben.')
};
const replyProblem = { preview: previewNotice(),
  sensitive: tr('A szöveg titkos kulcsra hasonlító adatot tartalmaz. Távolítsd el küldés előtt.'),
  invalid: tr('Ellenőrizd a válasz hosszát és tartalmát.'),
  questionClosed: tr('A kérdés már nem fogad választ. Ellenőrizd a friss állapotot.'),
  files: tr('A csatolmány nem megfelelő. Ellenőrizd a típusát, méretét és a szöveg kódolását.'),
  image: tr('A képet nem sikerült ellenőrizni. Távolítsd el, vagy válassz másikat.'),
  too_long: tr('A válasz túl nagy. Válassz kisebb képet.'),
  stale: tr('A beszélgetés megváltozott. A régi jelentésre már nem küldhetsz választ.'),
  duplicate: tr('Ehhez a jelentéshez már érkezett döntés.'), cli: tr('Nem érhető el a Codex program.'),
  scope: tr('A szál vagy a munkamappa nem igazolható. Folytasd a Codexben.'),
  policy: tr('A hozzáférés eltér a korábbi körtől. Folytasd a Codexben.'),
  initialize: tr('A Codex nem indult el. Az üzenetet nem küldtem el.'),
  resume: tr('A Codex nem tudta megnyitni ezt a szálat. Az üzenetet nem küldtem el.'),
  metadata: tr('A megnyitott szál adatai nem ellenőrizhetők. Az üzenetet nem küldtem el.'),
  history: tr('A legutóbbi kör nem ellenőrizhető. Az üzenetet nem küldtem el.'),
  queueUnavailable: tr('A nyitott beszélgetés üzenetsora nem érhető el. Az üzenetet nem küldtem el.'),
  queueBusy: tr('Már van üzenet a Codex sorában. A mostani választ nem küldtem el.'),
  uncertain: replyStatus.unknown, protocol: tr('A Codex válasza nem értelmezhető. Ellenőrizd a beszélgetést.'),
  offline: tr('A kapcsolat megszakadt. Ellenőrizd a szálat, mielőtt újra küldesz.'),
  interactive: replyStatus.interactive, store: tr('A döntés nem rögzíthető.'), timeout: tr('A Codex nem válaszolt időben.')
};
export function selectedReport(rows, previous, singleThread) {
  // Never pick a different conversation when a report is superseded or disappears.
  if (previous) return rows.find(r => r.thread === previous.thread && r.revision === previous.revision);
  return singleThread && rows.length === 1 ? rows[0] : undefined;
}

// Decode only local raster files. The very same pixels are previewed and sent.
// No clipboard polling, external URL, filename or persistent browser storage.
async function screenshotPreview(file, limit) {
  const max = limit.bytes / 1024 / 1024;
  if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw tr('Nem támogatott fájltípus.');
  if (file.size > limit.bytes) throw tr('A kép legfeljebb ') + max + tr(' MiB lehet.');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const head = String.fromCharCode(...bytes);
  const signature = head.startsWith('\x89PNG\r\n\x1a\n') ? 'image/png' : head.startsWith('\xff\xd8\xff') ? 'image/jpeg'
    : head.startsWith('RIFF') && head.endsWith('WEBP') ? 'image/webp' : '';
  if (signature !== file.type) throw tr('A fájl tartalma nem egyezik a kép típusával.');
  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap, canvas = el('canvas');
  try {
    if (width > limit.side || height > limit.side || width * height > limit.pixels)
      throw tr('A kép túl nagy felbontású. Vágd körbe a fontos részt.');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
  } finally { bitmap.close(); }
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob || blob.size > limit.bytes) throw tr('A kép PNG-ként túl nagy. A határ ') + max + ' MiB.';
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', tr('A csatolt kép előnézete'));
  return { preview: canvas, data: { type: 'image', url }, bytes: blob.size, label: width + ' × ' + height + ' px · ' + Math.ceil(blob.size / 1024) + ' KiB' };
}

export function decisionPage({ token, refresh }) {
  const title = el('h2', '', tr('Jóváhagyások')), older = el('div', 'runs'), card = el('section', 'runs dontes'),
    select = el('select', ''), picker = el('label', 'stack', tr('Kérdések és jelentések'), select),
    body = el('div', 'dontes-tartalom'), notice = el('p', 'sub');
  notice.setAttribute('role', 'status');
  const recipient = el('div', 'javaslat');
  card.append(recipient, picker, notice, body);
  const view = el('div', 'chat', el('header', 'top', el('div', 'hh', title)), card, older);
  const drafts = new Map(), questionDrafts = new Map();
  let selected, follow, rows = [], scope, offline, busy = false, generation = 0, lastReviews, lastOptions, locked = false, emptyMessage;
  const id = r => r.thread + '/' + r.revision;
  const target = ({ thread, turn, revision }) => ({ thread, turn, revision });
  const button = (label, action, primary = false) => {
    const b = el('button', primary ? 'btn pri' : 'btn', label);
    b.type = 'button'; b.onclick = action; return b;
  };
  async function post(name, data) {
    const response = await panelFetch('/api/dontes/' + name, { method: 'POST', cache: 'no-store', credentials: 'omit',
      redirect: 'error', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data), signal: AbortSignal.timeout(105000) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }
  function current(r) { return !offline && rows.some(x => id(x) === id(r) && x.state === 'waiting'); }
  function attachment(report, target, enabled, update) {
    // Keep the attachment local to this exact report. Changing recipients drops it.
    const limit = report.screenshot, multi = !!limit?.count, items = [];
    let preparing = false, problem = '';
    const file = el('input'), list = el('div', 'csatolmanyok'), info = el('small', 'sub');
    file.type = 'file'; file.hidden = true; file.multiple = multi;
    file.accept = 'image/png,image/jpeg,image/webp' + (multi ? ',.md,.txt' : '');
    const choose = button(multi ? tr('Fájlok csatolása') : tr('Képernyőkép csatolása'), () => file.click());
    const skip = button(tr('Hibás fájlok kihagyása'), () => { problem = ''; render(); choose.focus(); });
    const attach = el('div', 'stack', file, el('div', 'acts', choose, skip, info), list);
    info.setAttribute('role', 'status');
    function render() {
      choose.disabled = preparing || (multi && items.length >= limit.count);
      if (!multi) choose.textContent = items.length ? tr('Kép cseréje') : tr('Képernyőkép csatolása');
      skip.hidden = !problem || preparing;
      list.hidden = !items.length;
      list.replaceChildren(...items.map((item, index) => {
        const remove = button(tr('Eltávolítás'), () => {
          if (preparing || !enabled()) return;
          items.splice(index, 1); render(); choose.focus();
        });
        remove.disabled = preparing;
        remove.setAttribute('aria-label', tr('Eltávolítás · ') + item.name);
        return el('div', 'kep-elonezet', el('b', '', item.name), item.preview, el('small', 'sub', item.label), remove);
      }));
      info.className = problem ? 'warning' : 'sub';
      info.textContent = preparing ? tr('Előnézet készül…') : problem || (multi
        ? items.length + '/' + limit.count + tr(' · PNG, JPEG, WebP, MD, TXT · Összesen ') + limit.bytes / 1048576 +
          tr(' MiB, ebből szöveg ') + limit.textBytes / 1024 + tr(' KiB. Kép beillesztése Ctrl + V-vel.') +
          (items.length ? tr(' A fájlnevek itt maradnak. Szálváltáskor a csatolmányok törlődnek.') : '')
        : tr('Egy PNG-, JPEG- vagy WebP-kép. A válaszmezőben a Ctrl + V is működik.'));
      update();
    }
    async function prepare(files) {
      if (preparing || !enabled() || !files.length) return;
      preparing = true; problem = ''; render();
      const errors = [];
      if (files.length > (multi ? limit.count - items.length : 1)) {
        errors.push(multi ? tr('Legfeljebb ') + limit.count + tr(' fájl lehet. Az új kijelölést nem adtam hozzá.') : tr('Egyszerre egy képet csatolhatsz.'));
      } else for (const f of files) {
        try {
          const type = multi && /\.(md|txt)$/i.exec(f.name)?.[1].toLowerCase();
          let item;
          if (type) {
            const used = items.reduce((n, it) => n + (it.data.type === 'image' ? 0 : it.bytes), 0);
            if (used + f.size > limit.textBytes) throw tr('A szövegfájlok együtt túl nagyok.');
            let text;
            try { text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer()); }
            catch { throw tr('UTF-8 kódolású fájlt válassz.'); }
            if (!text.trim() || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(text))
              throw tr('Üres fájl vagy tiltott vezérlőjel.');
            const preview = el('pre', '', text);
            preview.tabIndex = 0;
            item = { preview, data: { type, text }, bytes: f.size, label: type.toUpperCase() + ' · ' + f.size + tr(' bájt') };
          } else item = await screenshotPreview(f, limit);
          if (!enabled()) { preparing = false; return; }
          if (!multi) items.length = 0;
          if (items.reduce((n, it) => n + it.bytes, item.bytes) > limit.bytes) throw tr('Túl nagy az összméret.');
          items.push({ ...item, name: f.name });
        } catch (e) { errors.push(f.name + ' – ' + (typeof e === 'string' ? e : tr('A fájl nem olvasható.'))); }
      }
      problem = errors.join(' · '); preparing = false;
      if (attach.isConnected) render();
    }
    if (limit) {
      file.onchange = () => { void prepare([...file.files]); file.value = ''; };
      target.onpaste = event => {
        if (!event.clipboardData?.files.length) return;
        event.preventDefault();
        void prepare([...event.clipboardData.files]);
      };
    }
    return { attach, render, get present() { return !!items.length; }, get preparing() { return preparing; },
      get payload() { return !items.length ? {} : multi ? { files: items.map(it => it.data) } : { image: items[0].data.url }; },
      get blocked() { return preparing || !!problem; } };
  }
  function decisionSummary(report) {
    const source = report.source === 'panel' ? tr('ATLAS-panel') : 'Codex';
    const rows = report.choices ? report.questions.map((q,i) =>
      el('div', 'stack', el('span', 'sub', q.title), el('b', '', report.choices[i] === null ?
        tr('Saját szöveges válasz átvéve') : q.options[report.choices[i]]))) :
      [el('p', 'sub', tr('A saját szöveges válasz a Codexben olvasható.'))];
    return el('div', 'javaslat dontes-nyugta', el('strong', '', tr('Rögzített válasz · ') + source), ...rows,
      report.attached && el('b', '', tr('Csatolmányok átvéve')),
      report.state === 'conflict' && el('p', 'warning', tr('Ha módosítanád, írd meg a beszélgetésben.')));
  }
  function showQuestion(r, report, request) {
    // The listener can connect between the list snapshot and the authenticated read.
    selected = { ...r, state: report.state };
    if (['submitted','received','answered','conflict'].includes(report.state)) questionDrafts.delete(id(r));
    notice.textContent = replyStatus[report.state];
    body.append(el('h3', '', tr('Kérdés munka közben')), el('small', 'sub', r.label + ' · ' + r.thread.slice(-8)));
    if (report.source) body.append(decisionSummary(report));
    if (['submitted','received','answered','conflict','unverified'].includes(report.state)) return;
    if (report.state !== 'question') {
      body.append(...report.questions.map(q => el('p', '', q.title)),
        el('p', 'sub', report.code ? tr('A panel most nem fogad választ. A beszélgetésben a kérdésnél látható kóddal válaszolhatsz.') :
          tr('Ha az ATLAS csatlakozik, itt is választhatsz. Addig a Codexben tudsz válaszolni.')));
      return;
    }
    const choices = report.questions.map(() => null);
    const draft = questionDrafts.get(id(r)) ?? [];
    const complete = () => !picture?.blocked && choices.every(n => Number.isInteger(n) || n?.text?.trim());
    let sending = false;
    const group = el('div', 'stack');
    const picture = report.screenshot && attachment(report, group,
      () => !sending && request === generation && !offline && !locked,
      () => { submit.disabled = !complete(); });
    const submit = button(tr('Válasz elküldése'), async () => {
      if (sending || request !== generation || offline || !complete() ||
          !rows.some(x => id(x) === id(r) && x.question && x.turn === r.turn)) return;
      sending = true;
      const controls = [...body.querySelectorAll('button,input,textarea')];
      for (const control of controls) control.disabled = true;
      notice.textContent = tr('Válasz átadása…');
      try {
        const result = await post('valasz', { ...target(r), action: 'answer', choices, ...picture?.payload });
        questionDrafts.delete(id(r));
        if (request === generation) showReceipt(replyStatus[result.state]);
      } catch (e) {
        if (request === generation) {
          if (['sensitive','invalid','image','files','too_long'].includes(e.message)) {
            sending = false;
            for (const control of controls) control.disabled = false;
            notice.textContent = replyProblem[e.message];
            body.querySelector('.sajat-valasz:not([hidden]) textarea')?.focus();
            return;
          }
          showReceipt(replyProblem[e.message] ?? tr('Az átvétel még nem igazolt. Ellenőrizd a kérdés állapotát.'));
          body.append(button(tr('Állapot ellenőrzése'), () => open(r)));
        }
      } finally { void refresh(); }
    }, true);
    function showReceipt(text) {
      body.replaceChildren();
      notice.textContent = text;
    }
    submit.disabled = true;
    report.questions.forEach((q, i) => {
      const field = el('fieldset', 'kerdes', el('legend', '', q.title));
      const custom = el('div', 'stack sajat-valasz');
      custom.hidden = true;
      q.options.forEach((option, n) => {
        const radio = el('input');
        radio.type = 'radio'; radio.name = 'answer-' + i;
        radio.onchange = () => {
          custom.hidden = true;
          draft[i] = undefined;
          choices[i] = n;
          submit.disabled = !complete();
        };
        field.append(el('label', '', radio, el('span', '', report.code && el('code', 'sub', report.code + '-' + (n+1) + ' · '), option)));
      });
      if (report.textLimit) {
        const area = el('textarea'), count = el('small', 'sub');
        area.placeholder = tr('Írd le, hogyan folytassuk…');
        area.rows = 3; area.maxLength = report.textLimit;
        area.setAttribute('aria-label', tr('Saját válasz · ') + q.title);
        area.value = draft[i] ?? '';
        area.oninput = () => {
          choices[i] = { text: area.value };
          draft[i] = area.value;
          questionDrafts.set(id(r), draft);
          count.textContent = area.value.length + ' / ' + report.textLimit;
          submit.disabled = !complete();
        };
        area.onkeydown = e => {
          if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
          e.preventDefault();
          if (!e.repeat && !submit.disabled) submit.click();
        };
        const write = button(tr('Saját válasz'), () => {
          for (const radio of field.querySelectorAll('input')) radio.checked = false;
          custom.hidden = false;
          area.oninput();
          area.focus();
        });
        custom.append(area, el('div', 'acts', el('small', 'sub', tr('Enter – küldés · Shift + Enter – új sor')), count));
        field.append(el('div', 'acts', write), custom);
        if (draft[i] !== undefined) { custom.hidden = false; area.oninput(); }
      }
      group.append(field);
    });
    body.append(group);
    if (picture) { picture.render(); group.append(picture.attach); }
    body.append(el('p', 'sub', report.textLimit ? tr('A válasz a futó körbe kerül. Jelszót vagy titkos adatot ne írj ide.') +
      (report.code ? tr(' A kóddal a Codexben is válaszolhatsz.') : '') :
      report.code ? tr('Válassz itt, vagy írd be a válasz kódját a Codexben. Elég az egyik helyen válaszolni.') :
      tr('A válasz a mostani munkához kerül. Saját szöveget a Codexben írhatsz. Csak az egyik helyen válaszolj.')),
      el('div', 'acts', submit));
  }
  async function open(r) {
    const request = ++generation;
    locked = false;
    selected = r;
    body.replaceChildren();
    select.value = r ? id(r) : '';
    notice.textContent = offline ? tr('A friss adatok nem elérhetők.') : r ? tr('Jelentés betöltése…') :
      rows.length ? tr('Válaszd ki a kérdést vagy a jelentést.') : emptyMessage;
    if (!r || offline) return;
    if (r.delivery) {
      notice.textContent = r.label + ' · ' + replyStatus[r.state];
      return;
    }
    let report;
    try { report = await post('olvas', target(r)); }
    catch (e) {
      if (request === generation) {
        notice.textContent = replyProblem[e.message] ?? replyProblem.offline;
        body.append(button(tr('Újraolvasás'), () => open(r)));
      }
      return;
    }
    if (request !== generation) return;
    if (report.questions) return showQuestion(r, report, request);
    if (report.decision) body.append(decisionSummary(report.decision));
    notice.textContent = r.fromQueue ? tr('A Codex feldolgozta a sorba állított üzenetedet. A válasz alább olvasható.') : '';
    const status = el('b', 'sub', replyStatus[report.state]);
    const answer = el('div', 'szoveg jelentes', formatted(report.answer));
    answer.tabIndex = 0;
    body.append(el('div', 'acts', el('h3', '', r.label), status),
      el('small', 'sub', tr('Codex-szál · ') + r.thread + ' · ' + new Date(r.at).toLocaleString(uiLocale)), answer);
    if (report.truncated) body.append(el('p', 'warning', tr('A jelentés túl hosszú. A teljes szöveget a Codexben olvashatod.')));
    if (report.state !== 'waiting' || !current(r)) return;
    const input = el('textarea', '');
    input.rows = 3; input.maxLength = 8000; input.placeholder = tr('Írd meg a válaszod, vagy a Tab billentyűvel vedd át a javaslatot.');
    input.value = drafts.get(id(r)) ?? '';
    const destination = el('b', '', r.label + ' · ' + r.thread.slice(-8));
    const edit = el('label', 'stack', el('b', '', tr('Válasz a Codexnek')), input);
    const message = el('p', 'sub'); message.setAttribute('role', 'status');
    const picture = attachment(report, input,
      () => !busy && !input.readOnly && !locked && request === generation && current(r), () => input.oninput());
    async function act(action, text) {
      if (busy || locked || picture.preparing || input.readOnly || request !== generation || !current(r) ||
          (action === 'send' && (!r.canSend || !text?.trim() || picture.blocked || (picture.present && !input.value.trim())))) return;
      busy = true;
      select.disabled = true; input.readOnly = true;
      const controls = [...body.querySelectorAll('button')];
      controls.forEach(b => b.disabled = true);
      message.textContent = action === 'pause' ? tr('Rögzítés…') : tr('A beszélgetés ellenőrzése és küldés…');
      try {
        const result = await post('valasz', { ...target(r), action, text, ...(action === 'send' && picture.payload) });
        drafts.delete(id(r));
        if (request === generation) {
          notice.textContent = replyStatus[result.state];
          follow = ['sent', 'queued'].includes(result.state) ? { ...r, state: result.state } : undefined;
          body.replaceChildren();
          selected = result.state === 'pause' ? r : undefined;
        }
      } catch (e) {
        message.textContent = replyProblem[e.message] ?? replyProblem.offline;
        if (Object.hasOwn(replyProblem, e.message) && !['duplicate','uncertain','stale','offline'].includes(e.message) && current(r)) {
          input.readOnly = false;
          controls.forEach(b => b.disabled = false);
          input.oninput();
        }
      } finally {
        busy = false; select.disabled = false;
        void refresh();
      }
    }
    const send = button(tr('Küldés'), () => act('send', input.value), true);
    const accept = button(tr('Elfogadom és folytassuk'), () => act('send', suggestion), true);
    const fill = text => { input.value = text; input.oninput(); input.focus(); };
    const template = button(tr('ATLAS-sablon beillesztése'), () => { if (!input.value) fill(cocTemplate); });
    input.oninput = () => {
      if (input.value) drafts.set(id(r), input.value); else drafts.delete(id(r));
      send.hidden = !input.value && !picture.present; send.disabled = picture.blocked || !input.value.trim();
      accept.hidden = !!input.value || !!picture.present || picture.blocked;
      template.hidden = !!input.value;
    };
    input.onkeydown = e => {
      if (busy || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.repeat && e.key === 'Enter') { e.preventDefault(); return; }
      if (e.key === 'Tab' && !input.value) { e.preventDefault(); fill(suggestion); }
      if (e.key === 'Enter') { e.preventDefault(); if (!send.disabled) send.click(); }
    };
    if (report.screenshot) picture.render(); else input.oninput();
    if (r.canSend) {
      body.append(el('div', 'javaslat', el('b', '', tr('Válaszsablon')), el('p', '', suggestion), el('div', 'acts', template)),
        edit, el('small', 'sub', tr('Tab – javaslat átvétele   •   Enter – küldés   •   Shift + Enter – új sor')),
        ...(report.screenshot ? [picture.attach] : []),
        el('p', 'sub', tr('A válasz ebbe a beszélgetésbe kerül: '), destination),
        el('p', 'sub', tr('A küldés új kört indít. Ha a szálat egy másik Codex-ablak kezeli, az üzenet a szál várólistájára kerül.')),
        ...(r.full ? [el('p', 'warning', tr('A korábbi kör teljes gépeléréssel futott.'))] : []));
    } else body.append(el('p', 'sub', tr('A folytatáshoz nyisd meg ezt a beszélgetést a Codexben.')));
    body.append(el('div', 'acts', r.canSend && [accept, send,
      button(tr('Módosítást kérek'), () => input.value ? input.focus() : fill(tr('Módosítást kérek. ')))],
      button(tr('Egyelőre álljunk meg'), () => act('pause'))), message);
  }
  select.onchange = () => { follow = undefined; void open(rows.find(r => id(r) === select.value)); };
  function update(items, reviews, stale, filter, singleThread = false, run) {
    const key = JSON.stringify(reviews);
    if (key !== lastReviews) {
      lastReviews = key;
      older.replaceChildren(el('h3', '', tr('Egyéb ellenőrzések')), ...(reviews.length ? reviews.map(review) : [el('p', 'sub', tr('Nincs más ellenőrzés.'))]));
    }
    card.hidden = items === undefined && !stale;
    offline = stale;
    const working = run && active(run, stale);
    rows = working ? (items ?? []).filter(r => r.state !== 'waiting') : items ?? [];
    emptyMessage = tr('Nincs lezárt Codex-kör a kijelölésben.');
    recipient.hidden = !singleThread;
    if (singleThread) {
      const label = run ? run.label + ' · ' + run.thread.slice(-8) : tr('A kiválasztott szál nem igazolható.');
      recipient.replaceChildren(el('b', '', tr('Címzett')), el('p', '', label));
      if (!run) emptyMessage = tr('Válaszd ki újra a beszélgetést a felső szálválasztóban.');
      if (working) emptyMessage = tr('A Codex még dolgozik. A jelentés itt jelenik meg, amikor elkészül.');
    }
    const options = JSON.stringify([rows, filter, stale]);
    if (lastOptions !== options) {
      lastOptions = options;
      select.replaceChildren(new Option(tr('Válassz kérdést vagy jelentést…'), ''), ...rows.map(r => new Option(r.label + ' · ' + r.thread.slice(-8) + ' · ' + new Date(r.at).toLocaleString(uiLocale) + ' · ' + replyStatus[r.state], id(r))));
      picker.hidden = singleThread || !rows.length;
    }
    if (busy && scope === filter) return;
    if (scope !== filter) follow = undefined;
    // The HTTP response may have been lost. Only a matching server receipt can confirm it.
    if (!follow && selected && scope === filter) {
      const saved = rows.find(r => id(r) === id(selected));
      if (saved && ['sent', 'queued', 'done'].includes(saved.state)) {
        drafts.delete(id(saved));
        follow = saved;
        selected = undefined;
        generation++;
        body.replaceChildren();
      }
    }
    if (follow) {
      const next = rows.find(r => r.thread === follow.thread && r.turn !== follow.turn);
      if (!next) {
        const receipt = rows.find(r => id(r) === id(follow))?.state ?? follow.state;
        notice.textContent = offline ? replyProblem.offline : follow.label + ' · ' + (replyStatus[receipt] ?? replyStatus.unknown);
        select.value = '';
        return;
      }
      follow = undefined;
      void open(next);
      return;
    }
    if (selected && scope === filter && drafts.has(id(selected)) && !current(selected)) {
      const receipt = rows.find(r => id(r) === id(selected))?.state;
      notice.textContent = stale ? replyProblem.offline : replyStatus[receipt] ?? replyProblem.stale;
      locked = true;
      for (const b of body.querySelectorAll('button')) b.disabled = true;
      select.value = '';
      return;
    }
    const next = selectedReport(rows, scope === filter ? selected : undefined, singleThread) ??
      (singleThread && rows.length === 1 && (selected?.question || rows[0].question) && selected?.thread === rows[0].thread ? rows[0] : undefined);
    scope = filter;
    if (!selected || !next || id(selected) !== id(next) || selected.state !== next.state || stale || locked) void open(next);
    select.value = next ? id(next) : '';
  }
  // Changing the global selection while this page is hidden invalidates pending reads too.
  function clearSelection() {
    generation++;
    selected = follow = scope = undefined;
    body.replaceChildren();
  }
  return { view, update, clearSelection };
}
