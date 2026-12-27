import { planDeadlineMs, defaultContext, contextPlan, recentOptions, cadenceOptions, tr, uiLocale, appended, transcript, apiModels, apiRequest, apiAnswer, historyPairs, validText, validAnswer, maxChars } from './allapot.mjs';
import { billingNote, panelFetch, previewNotice, el, icon } from './view.mjs';
import { showEnd } from './csatolas.mjs';
import { person } from './tagok-lap.mjs';

const failures = { preview: previewNotice(),
  stale_chat: tr('A beszélgetés máshol megváltozott. Nyisd meg újra a mentett beszélgetésekből. Az üzenet nem ment el.'),
  restore: tr('A mentett munkamenet nem tölthető be. Az új üzenet nem ment el. Próbáld újra, vagy kezdj új beszélgetést.'),
  model_empty: tr('A modell háromszor is üres választ adott. Próbáld rövidebben, vagy kezdj vele új beszélgetést.'), model_error: tr('Az Ollama háromszor is hibát jelzett ennél a kérdésnél. A pontos ok a panel parancsablakában látszik. Próbáld újra, vagy kezdj vele új beszélgetést.'),
  ollama_off: tr('Az Ollama nem fut. Indítsd el, és küldd el újra a kérdést.'), model: tr('Ez a modell már nincs meg az Ollamában.'),
  start: tr('Nem sikerült elindítani. Az üzeneted nem ment el.'), auth: tr('Nincs bejelentkezve.'), limit: tr('A szolgáltató most nem fogad több kérést. Lehet, hogy elfogyott a kereted. Próbáld később.'),
  timeout: tr('Nem készült el időben a válasz, ezért leállítottam. Nem küldtem újra.'), stopped: tr('Leállítottad.'), version: tr('Az Antigravity telepített változata nem illik ehhez a panelhez.'),
  tools: tr('Eszközt akart használni, ezért leállítottam. Ez a felület csak beszélgetésre való.'), blocked: tr('Eszközt akart használni. Letiltottam, és így nem adott választ. Hogy mit, azt a Jogosultságok oldal naplójában látod.'),
  gate: tr('A munkarepó olvasása be van kapcsolva, de az ATLAS olvasókapuja nem indult el. Leállítottam. Kikapcsolva újra tudsz beszélgetni vele.'),
  lost: tr('A beszélgetés fonala megszakadt nála. A következő üzenettel újraindul, és az eddigi üzeneteket szövegként kapja meg.'), closed: tr('A panel leállt, mielőtt a válasz elkészült. Nem küldtem újra.'), agent: tr('Hibával állt le, vagy nem adott választ. Nem küldtem újra.')
};
const refusals = { changed: tr('Az eredeti fájl közben megváltozott, ezért semmit nem írtam. Vesd el ezt a javaslatot, és kérd újra az ügynöktől a mostani tartalomból.'), other: tr('A csomag időközben más lett, mint amit láttál. Nézd át újra.'), state: tr('Ez a csomag már nem ebben az állapotban van. Nézd meg újra.'), back: tr('Az átvezetés közben elakadt, ezért mindent visszaállítottam. Az eredeti változatlan, a javaslat megvan. Lehet, hogy egy fájl nyitva van egy másik programban.'), hand: tr('Az átvezetés félbeszakadt, és egy fájl közben megváltozott. Nem írtam felül semmit. Nézd meg lent, melyik az.'), locked: tr('Egy másik átvezetés éppen fut. Próbáld újra egy kicsit később.'), store: tr('A csomag sérültnek látszik, ezért nem vezettem át semmit.'), gone: tr('Ez a csomag már nincs meg.'), repo: tr('Ez a repó most nem érhető el. Válassz másikat.'), empty: tr('Az üzenet még üres.'), too_long: tr('Az üzenet túl hosszú. Legfeljebb 32 000 karakter lehet.'), busy: tr('Még az előző kérdésen dolgozik.'), missing: tr('Ez az ügynök nincs telepítve ezen a gépen.'),
  asked: tr('Ez a kérés már lejárt. Az ügynök újra kérheti.'), conversation: tr('Ez a beszélgetés már nem található vagy nem olvasható.'), app: tr('Nem sikerült megnyitni a Claude alkalmazásban. A beszélgetés itt változatlanul megvan.'),
  full: tr('Ez a beszélgetés betelt. Kezdj újat.'), denied: tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'),
  offline: tr('A panel kiszolgálója nem érhető el. A szöveged megmaradt. Ha újra megnyomod a Küldést, ugyanaz az üzenet nem megy el kétszer.') };
const clock = at => new Date(at).toLocaleTimeString(uiLocale, { hour: '2-digit', minute: '2-digit' });
function button(text, run, cls = 'btn') {
  const b = el('button', cls, text);
  b.type = 'button';
  b.onclick = run;
  return b;
}
// A small, text-node-only subset of Markdown. Images stay plain text. A link shows its name and its target, and opens nothing.
const inline = text => text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|(?<!!)\[[^\]\n]+\]\([^)\n]+\))/).filter(Boolean).flatMap(part => {
  if (part.startsWith('**') && part.length > 4) return [el('b', '', inline(part.slice(2, -2)))];
  if (part.startsWith('`') && part.length > 2) return [el('code', '', part.slice(1, -1))];
  const link = /^\[([^\]\n]+)\]\(([^)\n]+)\)$/.exec(part);
  return link ? [link[1] + ' ', el('code', '', link[2])] : [part];
});
const cells = line => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replaceAll('\\|', '|'));
const rule = line => line?.includes('|') && line.includes('-') && /^[\s|:-]+$/.test(line);
// Lines and tables in their order. Only a header with a rule of the same width below it makes a table.
export function blocks(lines) {
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i].trim().startsWith('|') && rule(lines[i + 1]) ? cells(lines[i]) : null;
    if (head && cells(lines[i + 1]).length === head.length) {
      const rows = [];
      for (i += 2; lines[i]?.trim().startsWith('|'); i++) rows.push(cells(lines[i]));
      i--;
      found.push({ head, rows });
    } else if (found.at(-1)?.lines) found.at(-1).lines.push(lines[i]);
    else found.push({ lines: [lines[i]] });
  }
  return found;
}
function paragraph(lines) {
  const text = lines.join('\n').trim();
  return text && el('p', 'body-text', text.split('\n').flatMap((line, n) => {
    const heading = /^#{1,6} (.+)/.exec(line);
    return [n > 0 && '\n', ...(heading ? [el('b', '', heading[1])] : inline(line.replace(/^(\s*)[-*] /, '$1• ')))].filter(Boolean);
  }));
}
export function formatted(text) {
  return text.split(/^```[^\n]*$/m).flatMap((part, i) => i % 2 ? [el('pre', '', part.replace(/^\n|\n$/g, ''))] :
    blocks(part.split('\n')).map(b => b.lines ? paragraph(b.lines) : el('div', 'tabla', el('table', '',
      el('thead', '', el('tr', '', b.head.map(c => el('th', '', inline(c))))),
      el('tbody', '', b.rows.map(r => el('tr', '', r.map(c => el('td', '', inline(c)))))))))).filter(Boolean);
}

const why = (m, who) => (failures[m.reason] ?? failures.agent) + (m.reason === 'auth' && who.login ? ' ' + who.login : '');
// Shown only when the browser refuses the clipboard: the whole text, already selected.
function byHand(value) {
  const box = el('dialog', 'allapot'), text = el('textarea');
  text.readOnly = true; text.rows = 12; text.value = value; text.setAttribute('aria-label', tr('Másolandó szöveg'));
  box.setAttribute('aria-label', tr('Másolás kézzel'));
  box.append(el('div', 'sh', el('h2', '', tr('Másolás kézzel')), button(tr('Bezárás'), () => box.close())), el('p', 'note bad', tr('A böngésző nem engedte a másolást. A szöveg ki van jelölve, nyomj Ctrl + C-t.')), text);
  box.onclose = () => box.remove();
  document.body.append(box);
  box.showModal(); text.focus(); text.select();
}
// Copies what `make` returns at the time of the click, and says so on the button itself.
function copier(label, make, cls, small, after) {
  const plain = [icon('copy'), ...(small ? [] : [label])];
  const b = button(plain, async () => {
    const value = make();
    if (!value) return;
    try { await navigator.clipboard.writeText(value); } catch { return byHand(value); }
    clearTimeout(b.back);
    b.replaceChildren(icon('check'), tr('Másolva')); b.classList.add('good');
    b.back = setTimeout(() => { b.replaceChildren(...plain); b.classList.remove('good'); after?.(); }, 1600);
  }, cls);
  if (small) { b.setAttribute('aria-label', label); }
  return b;
}

// Like replaceChildren, but it does not touch an element that already stands in its place.
function place(parent, nodes) {
  const keep = new Set(nodes);
  for (const n of [...parent.childNodes]) if (!keep.has(n)) n.remove();
  nodes.forEach((n, i) => { if (parent.childNodes[i] !== n) parent.insertBefore(n, parent.childNodes[i] ?? null); });
}

const access = a => reach(a) + (a.write ? tr(', munkapéldányba írhat') : '') + (a.folders?.length ? ' · +' + tr('{n} mappa', { n: a.folders.length }) : '');
const reach = a => a.member?.tools === false ? tr('Csak beszélgetés') : a.read ? a.thread ? tr('Munkarepó és Codex-szál: ') + a.thread : tr('Olvashatja a munkarepót') : a.thread ? tr('Codex-szál: ') + a.thread : tr('Csak beszélgetés');

// The Codex room follows the same selection and delivery receipts as Approvals.
// It never joins the companion chat store or grants another agent access.
function codexRoom(token) {
  const pick = el('select'), state = el('span', 'sub'), log = el('div', 'log'), input = el('textarea');
  const decisions = button(tr('Jóváhagyások'), () => document.querySelector('#nav button[data-page=decision]')?.click());
  const send = el('button', 'btn pri', tr('Küldés')), hint = el('span', 'sub'), warning = el('p', 'warning');
  const billing = billingNote('codex-live', token);
  const form = el('form', 'say', warning, billing, el('label', 'fld', tr('Üzenet a Codexnek'), input), el('div', 'foot', hint, send));
  const view = el('section', 'pane room codex-live', el('div', 'sh',
    el('label', 'stack', el('b', '', tr('Codex-szál')), pick, state), decisions), log, form);
  log.setAttribute('aria-label', tr('A szál üzenetei')); log.setAttribute('role', 'region');
  state.setAttribute('role', 'status'); warning.setAttribute('role', 'alert');
  input.rows = 3; input.maxLength = 8000; input.placeholder = tr('Írd ide az üzeneted.');
  send.type = 'submit';
  const drafts = new Map(), receipts = new Map();
  let selected, current, data, cursor, request, failed = false;
  const key = r => r && [r.thread, r.turn, r.revision].join('/');
  function controls() {
    const ack = receipts.get(selected), locked = ack && (ack.pending || ack.key === key(current));
    const writable = current?.state === 'waiting' && current.canSend;
    const ready = writable && !failed && data && !data.pending && !data.busy && !locked;
    input.disabled = !selected || !!ack?.pending;
    send.disabled = !ready || !input.value.trim();

    const status = locked ? ack.status : current?.state;
    state.textContent = !selected ? tr('Válassz egy Codex-szálat.') :
      failed ? tr('A szál nem olvasható. A küldés szünetel.') :
      status === 'sending' ? tr('Küldés folyamatban…') :
      status === 'queued' ? tr('Sorba állítva. Ne küldd el újra.') :
      status === 'unknown' ? tr('A kézbesítés bizonytalan. Ellenőrizd a Codexben.') :
      !data || data.pending ? tr('Frissítés…') :
      data.busy ? tr('A Codex dolgozik. A kör végén küldhetsz.') :
      status === 'sent' ? tr('A Codex átvette az üzenetet.') :
      ready ? tr('Küldhetsz új üzenetet.') : tr('A szál most csak olvasható.');
    warning.textContent = ack?.error || (ready && current.full ? tr('A korábbi kör teljes gépeléréssel futott.') : '');
    warning.hidden = !warning.textContent;
    hint.textContent = selected ? selected.slice(-8) + ' · ' + tr('Enter – küldés · Shift + Enter – új sor') : '';
  }
  function display(result) {
    if (!result.messages) return;
    const follow = !cursor || log.scrollHeight - log.clientHeight - log.scrollTop < 50;
    const offset = log.scrollTop;
    log.replaceChildren();
    if (result.clipped) log.append(el('p', 'sub', tr('Csak a legutóbbi üzenetek látszanak.')));
    for (const m of result.messages) {
      const mine = m.from === 'user';
      log.append(el('article', 'bub' + (mine ? ' mine' : ''),
        el('div', 'sub', el('b', '', mine ? tr('Te') : 'Codex'), m.note ? ' · ' + tr('Munka közben') : '', m.at ? ' · ' + clock(m.at) : ''),
        formatted(m.text)));
    }
    if (!result.messages.length) log.append(el('p', 'sub start', tr('Még nincs megjeleníthető üzenet.')));
    log.scrollTop = follow ? log.scrollHeight : offset;
  }
  async function poll() {
    if (request || !selected || !view.isConnected || document.hidden) return;
    const task = request = new AbortController();
    try {
      const response = await panelFetch('/api/szal/elo', { method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ thread: selected, cursor }), signal: AbortSignal.any([task.signal, AbortSignal.timeout(15000)]) });
      const result = await response.json();
      if (request !== task) return;
      if (!response.ok || result.id !== selected || !result.cursor || (!result.messages && result.cursor !== cursor)) throw Error();
      display(result); cursor = result.cursor; data = result; failed = false;
      current = { ...result, thread: selected, revision: cursor, state: 'waiting' };
    } catch {
      if (request !== task) return;
      failed = true; cursor = data = undefined; log.replaceChildren();
    } finally {
      if (request === task) { request = null; controls(); }
    }
  }
  async function call(path, body) {
    const response = await panelFetch('/api/codex/' + path, { method: body ? 'POST' : 'GET',
      cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(60000),
      headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }) });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    return result;
  }
  function select(id) {
    request?.abort(); request = null; cursor = current = data = undefined;
    log.replaceChildren(); failed = false; selected = id; input.value = drafts.get(id) ?? '';
    controls(); void poll();
  }
  let loading = false;
  async function show() {
    if (loading || !view.isConnected || document.hidden) return;
    loading = true;
    try {
      const entries = await call('threads');
      const list = JSON.stringify(entries);
      if (list !== pick.dataset.list) {
        pick.dataset.list = list;
        const empty = el('option', '', entries.length ? tr('Válassz egy Codex-szálat.') : tr('Nincs részletesen csatlakoztatott szál.'));
        empty.value = '';
        pick.replaceChildren(empty, ...entries.map(({ thread, label }) => {
          const option = el('option', '', label + ' · ' + thread.slice(-8));
          option.value = thread;
          return option;
        }));
        pick.value = entries.some(e => e.thread === selected) ? selected : '';
        if (selected !== pick.value) select(pick.value);
      }
      if (selected) { void billing.refreshBilling(); await poll(); }
    } catch { delete pick.dataset.list; pick.replaceChildren(); select(''); failed = true; }
    finally { loading = false; controls(); }
  }
  pick.onchange = () => { select(pick.value); if (selected) void billing.refreshBilling(); };
  input.oninput = () => {
    if (receipts.get(selected)?.error) receipts.delete(selected);
    if (input.value) drafts.set(selected, input.value); else drafts.delete(selected);
    controls();
  };
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault(); if (!e.repeat && !send.disabled) form.requestSubmit();
    }
  };
  form.onsubmit = async e => {
    e.preventDefault(); controls();
    if (send.disabled || !view.isConnected) return;
    const id = selected, text = input.value, r = current;
    const ack = { key: key(r), status: 'sending', pending: true };
    receipts.set(id, ack); controls();
    try {
      const result = await call('send', { thread: id, revision: r.revision, draft: text, billing: billing.dataset.billing });
      if (!['sent', 'queued'].includes(result.state)) throw Error();
      ack.status = result.state; drafts.delete(id);
      if (selected === id) input.value = '';
    } catch (error) {
      if (['stale','scope','policy','invalid','queueBusy','offline','cli','writer','sensitive'].includes(error.message)) {
        receipts.set(id, { error: tr('Az üzenet nem ment el. Ellenőrizd a szálat és a díjazást.') });
      } else ack.status = 'unknown';
    } finally {
      ack.pending = false;
      if (selected === id) controls();
      void show();
    }
  };
  controls();
  return { view, show };
}

export { apiRequest, apiAnswer } from './allapot.mjs';

const usd = value => (value / 1e6).toLocaleString(uiLocale, { minimumFractionDigits: 2, maximumFractionDigits: 6 }) + ' USD';

function apiPreview(req, quote) {
  return new Promise(resolve => {
    const title = quote ? tr('Fizetős API-kérés jóváhagyása') : tr('Kérés előnézete');
    const body = el('textarea');
    body.readOnly = true; body.rows = 10; body.value = JSON.stringify(req, null, 2);
    body.setAttribute('aria-label', title);
    const cancel = button(quote ? tr('Mégse') : tr('Bezárás'), () => box.close());
    const box = el('dialog', 'allapot', el('h2', '', title),
      quote && billingNote('key'),
      quote && el('strong', '', tr('Helyi keretből elérhető: {left} · Foglalás: {amount}', {
        left: usd(quote.remaining), amount: usd(quote.reserve) })),
      quote && el('p', '', tr('A foglalás a teljes modellablakra szól. A válasz után a fel nem használt rész felszabadul. Bizonytalan eredménynél a foglalás megmarad.')),
      quote && el('p', '', tr('A lenti szöveg és előzményei az OpenAI-hoz kerülnek. A jóváhagyás 60 másodpercig érvényes.')),
      body, el('div', 'foot', cancel, quote && button(tr('Jóváhagyom és elküldöm'), () => box.close('send'), 'btn pri')));
    box.setAttribute('aria-label', title);
    box.onclose = () => { box.remove(); resolve(box.returnValue === 'send'); };
    document.body.append(box); box.showModal(); cancel.focus(); body.scrollTop = 0;
  });
}

function planRoom(token, arrived) {
  const text = el('textarea'), log = el('div', 'log'), models = el('select'), accounts = el('select');
  const message = el('p', 'warning'), active = el('b'), open = el('a', 'btn pri', tr('Folytatás a ChatGPT-vel'));
  const usage = el('a', 'lnk', tr('Keretek és kreditek kezelése'));
  usage.href = 'https://chatgpt.com/settings/usage';
  for (const link of [usage, open]) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
  open.setAttribute('data-oai-siwc-button', '');
  open.hidden = true;
  message.setAttribute('role', 'alert');
  models.setAttribute('aria-label', tr('Modell'));
  accounts.setAttribute('aria-label', tr('ChatGPT-fiók'));
  text.rows = 3; text.maxLength = maxChars; text.autocomplete = 'off'; text.spellcheck = false;
  log.setAttribute('role', 'log');
  const problems = {
    stopped: tr('Leállítottad a kérést. A piszkozat megmaradt. A kérés fogyaszthatta a keretedet.'),
    idle: tr('90 másodpercig nem érkezett adat. A piszkozat megmaradt. A kérés fogyaszthatta a keretedet.'),
    deadline: tr('A kérés elérte a 15 perces időkorlátot. A piszkozat megmaradt. A kérés fogyaszthatta a keretedet.'),
    notStopped: tr('A leállítást nem sikerült megerősíteni. Várd meg a kérés eredményét. A kérés fogyaszthatta a keretedet.'),
    ineligible: tr('Ennél a fióknál vagy munkaterületen az előfizetés használata korlátozott. A panel nem vált át fizetős API-ra.'),
    unavailable: tr('A szolgáltatás átmenetileg nem érhető el. A panel nem ismétli meg a kérést.'),
    stale_chat: tr('A beszélgetés máshol megváltozott. Kattints a Frissítésre.'),
    storage: tr('A helyi előzmények nem érhetők el. Ellenőrizd a tárhelyet, majd frissíts.'),
    limit: tr('A ChatGPT-keret nem elérhető. Ellenőrizd a korlátokat. Nincs fizetős átváltás.'),
    denied: tr('A bejelentkezést elutasítottad.'),
    permission: tr('A bejelentkezéshez külön engedélyezd az előfizetés használatát is.'),
    expired: tr('A bejelentkezés lejárt. Jelentkezz be újra.'),
    models: tr('Ehhez a fiókhoz nincs elérhető modell.'),
    revoke: tr('Helyben kijelentkeztél. A távoli visszavonást ellenőrizd a ChatGPT beállításaiban.'),
    interrupted: tr('Nincs igazolt válasz. A kérés fogyaszthatta a keretedet. Nem küldtem újra.'),
    busy: tr('Egy másik művelet folyamatban van.'),
    invalid: tr('A kérés vagy a munkamenet érvénytelen. Ellenőrizd a fiókot.')
  };
  let info = {}, busy = false, timer, blocked = false;
  async function call(path, body) {
    const response = await panelFetch('/api/chatgpt/' + path, { method: body ? 'POST' : 'GET',
      redirect: 'error', credentials: 'omit', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(['send','summarize'].includes(path) ? planDeadlineMs + 30_000 : 30_000) });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    return data;
  }
  const login = button(tr('Bejelentkezés előkészítése'), () => action(async () => {
    const reply = await call('login', { account: Number(accounts.value) });
    const u = new URL(reply.url);
    if (u.origin !== 'https://auth.openai.com' || u.pathname !== '/api/accounts/authorize') throw Error('login');
    open.href = u.href; open.hidden = false;
    await sync();
  }));
  // Other ATLAS tabs share one login. Never post credentials or chat data.
  const changes = typeof window !== 'undefined' && window.BroadcastChannel
    ? new window.BroadcastChannel('atlas-plan-session') : null;
  if (changes) changes.onmessage = () => {
    if (info.session && !busy) void action(sync);
  };
  const logout = button(tr('Kijelentkezés'), () => action(async () => {
    display(await call('logout', { session: info.session }));
    changes?.postMessage('logout');
  }));
  const option = (value, label) => { const o = el('option', '', label); o.value = value; return o; };
  let memory = defaultContext, reviewing = false;
  const recent = el('select', '', recentOptions.map(n => option(String(n), String(n))));
  const cadence = el('select', '', cadenceOptions.map(n => option(String(n),
    n === 0 ? tr('Kikapcsolva') : n === 1 ? tr('Minden körben') : tr('Négy körönként'))));
  const stats = el('small', 'sub'), excerpt = el('p', 'memory-text');
  const preview = el('details', '', el('summary', '', el('span', 'btn', tr('Mentett összefoglaló'))), excerpt);
  const settingsBox = el('details', 'memory-settings', el('summary', '', el('span', 'btn', tr('Előzmények beállításai')), stats),
    el('div', 'memory-fields',
      el('label', 'stack', tr('Friss körök száma'), recent),
      el('label', 'stack', tr('Összefoglaló frissítése'), cadence)),
    el('small', 'sub', tr('Egy kör egy kérdés és válasz. A frissítésig legfeljebb három további kört küldünk teljes szöveggel. A választást küldéskor mentjük. A kivonat tévedhet, az eredeti szöveg megmarad.')), preview);
  const extra = el('p', 'warning');
  extra.setAttribute('role','status');
  const agree = button('', () => { if (reviewing && !busy) void submit(true); }, 'btn pri');
  const back = button(tr('Mégse'), () => { reviewing = false; update(); text.focus(); });
  const confirmUsage = el('div','foot', back, agree);
  const settings = () => ({ recent: Number(recent.value), cadence: Number(cadence.value), version: memory.version });
  const plan = () => contextPlan({ ...memory, ...settings() });
  recent.onchange = cadence.onchange = () => { reviewing = false; update(); };
  function loadMemory(data) {
    reviewing = false;
    memory = data ?? defaultContext;
    recent.value = String(memory.recent);
    cadence.value = String(memory.cadence);
    excerpt.textContent = memory.summary;
    preview.hidden = !memory.summary;
    preview.open = false;
  }
  function showUsage(ready) {
    const { batch, remaining, from, full, omitted } = plan();
    settingsBox.hidden = !ready || confirming;
    recent.disabled = cadence.disabled = busy || reviewing;
    const covered = batch ? from + batch : from;
    stats.textContent = batch && remaining ? tr('Még feldolgozandó körök száma: {n}', { n: batch + remaining }) :
      tr('Teljes szöveg: {n} · Kivonat: {k} · Kihagyva: {m}', { n: full, k: covered, m: omitted });
    extra.hidden = !ready || confirming || !!newer.length || (!batch && !from && full <= historyPairs);
    extra.textContent = batch ? tr('Összefoglalás: {n} régebbi kör, 1 extra ChatGPT-kérés. Többletkeretet használ, engedélyezett extra krediteknél pénzbe kerülhet.', { n: batch }) +
      ' ' + (remaining ? tr('Most csak a kivonat készül, a piszkozat megmarad.') : tr('A válasszal együtt összesen 2 kérés.')) :
      tr('A hosszabb előzmény növelheti a fogyasztást. Most nincs külön összefoglalási kérés.');
    send.hidden = reviewing || !!pending;
    stop.hidden = !pending;
    stop.disabled = !!pending?.stopping;
    stop.textContent = pending?.stopping ? tr('Leállítás…') : tr('Leállítás');
    send.textContent = batch ? tr('Kérések áttekintése') : tr('Küldés ChatGPT-keretből');
    confirmUsage.hidden = !reviewing;
    agree.textContent = remaining ? tr('Jóváhagyom az összefoglalást') : tr('Összefoglalás és küldés');
    agree.disabled = back.disabled = busy;
  }
  const chats = el('select'), drafts = new Map();
  chats.setAttribute('aria-label', tr('Mentett beszélgetések'));
  let chat = '', revision = 0, before = 0, more = 0, confirming = false, newer = [], page = 0;
  const fresh = button(tr('Új beszélgetés'), () => selectChat(''));
  const reload = button(tr('Frissítés'), () => action(sync));
  const others = button(tr('További beszélgetések'), () => action(() => list(more)));
  const clear = button(tr('Beszélgetés törlése'), () => { confirming = true; update(); cancel.focus(); });
  const cancel = button(tr('Mégse'), () => { confirming = false; update(); clear.focus(); });
  const remove = button(tr('Törlés'), () => action(async () => {
    await call('remove', { session: info.session, chat, revision, confirm: true });
    drafts.delete(chat);
    swap('', null);
    await list();
  }));
  const confirmBar = el('div', 'sh', el('b', 'warning', tr('Végleg törlöd ezt a helyi beszélgetést?')), cancel, remove);
  const older = button(tr('Korábbi üzenetek'), () => action(async () => {
    const result = await readPage(chat, before);
    newer.push(page); page = before; paint(result);
  }));
  const next = button(tr('Újabb üzenetek'), () => action(async () => {
    const cursor = newer.at(-1), result = await readPage(chat, cursor);
    if (result.revision !== revision) throw Error('stale_chat');
    newer.pop(); page = cursor; paint(result);
  }));
  const latest = button(tr('Legújabb üzenetek'), () => selectChat(chat));
  const bar = el('div', 'sh chat-history', el('label', 'stack', tr('Mentett beszélgetések'), chats), others, fresh, reload, clear, older, next, latest);
  const empty = () => el('p', 'sub start', tr('A beszélgetést ezen a gépen mentjük. A ChatGPT webes előzményei külön maradnak.'));
  const bubbles = p => [
    el('article', 'bub mine', el('b', 'sub', tr('Te')), formatted(p.question)),
    el('article', 'bub', el('b', 'sub', 'ChatGPT'), formatted(p.answer))
  ];
  function paint(result) {
    before = result?.before ?? 0;
    log.replaceChildren(...(result ? result.pairs.flatMap(bubbles) : [empty()]));
    log.scrollTop = log.scrollHeight;
  }
  function showSelection(id) {
    chats.value = id;
    chats.dataset.tip = chats.selectedOptions[0]?.textContent ?? '';
  }
  function swap(id, result) {
    loadMemory(result?.memory);
    chat = id; showSelection(id); revision = result?.revision ?? 0;
    confirming = false; newer = []; page = 0;
    text.value = drafts.get(chat) ?? '';
    paint(result);
  }
  function reset() {
    drafts.clear(); chats.replaceChildren(); more = 0; swap('', null);
  }
  const readPage = (id, cursor = 0) => call('read', { session: info.session, chat: id, before: cursor, revision });
  function selectChat(id) {
    chats.value = chat;
    return action(async () => {
      swap(id, id ? await readPage(id) : null);
      blocked = false;
    });
  }
  chats.onchange = () => selectChat(chats.value);
  async function list(cursor = 0) {
    const result = await call('list', { session: info.session, before: cursor });
    const keep = Array.from(chats.options).find(o => o.value === chat);
    if (!cursor) chats.replaceChildren(option('', tr('Új beszélgetés')));
    const seen = new Set(Array.from(chats.options, o => o.value));
    for (const item of result.items) {
      if (!seen.has(item.chat)) chats.append(option(item.chat,
        item.title + ' · ' + new Date(item.updated).toLocaleString(uiLocale, { dateStyle: 'short', timeStyle: 'short' })));
    }
    if (chat && keep && !Array.from(chats.options).some(o => o.value === chat)) chats.append(keep);
    more = result.before; showSelection(chat);
  }
  const send = button(tr('Küldés ChatGPT-keretből'), () => {
    if (busy || reviewing || send.disabled || !view.isConnected) return;
    if (plan().batch) { reviewing = true; update(); back.focus(); }
    else void submit(false);
  }, 'btn pri');
  let pending;
  const stop = button(tr('Leállítás'), async () => {
    const job = pending;
    if (!job || job.stopping) return;
    job.stopping = job.cancelled = true;
    update();
    try {
      const result = await call('stop', { session: job.session, operation: job.operation });
      if (result.stopped) return;
    } catch { /* The original request remains authoritative. */ }
    if (pending === job) {
      job.stopping = false;
      message.textContent = problems.notStopped;
      update();
    }
  }, 'btn pri');
  async function providerCall(path, body) {
    const job = pending = { session: body.session, operation: crypto.randomUUID() };
    update();
    try {
      const result = await call(path, { ...body, operation: job.operation });
      // If Stop crossed a committed summary, retain the new revision but
      // never start a second request. Completed chat answers still win.
      if (path === 'summarize') {
        loadMemory(result);
        if (job.cancelled) throw Error('stopped');
      }
      return result;
    } finally {
      pending = undefined;
      update();
    }
  }
  function submit(approved) {
    return action(async () => {
      const draft = text.value, session = info.session;
      const base = { model: models.value, chat, revision, session, confirm: true };
      if (plan().batch) {
        if (!approved || !reviewing) return;
        reviewing = false;
        message.textContent = tr('Összefoglalás folyamatban…');
        const partial = plan().remaining > 0;
        try {
          await providerCall('summarize', { ...base, settings: settings(), confirmSummary: true });
        } catch (e) {
          if (['invalid','permission','expired','stale_chat','limit','ineligible','unavailable','stopped','idle','deadline'].includes(e.message)) throw e;
          blocked = true;
          message.textContent = tr('Az összefoglalás nem igazolt. A kérés fogyaszthatta a keretedet. A piszkozatot nem küldtem el. Frissíts a folytatáshoz.');
          return;
        }
        if (partial || plan().batch) {
          message.textContent = tr('A részösszefoglaló mentve. A piszkozatot még nem küldtem el.');
          return;
        }
        message.textContent = tr('Összefoglaló mentve. Válaszra várunk…');
      }
      const result = await providerCall('send', { ...base, settings: settings(), draft });
      message.textContent = '';
      if (!view.isConnected || document.hidden) arrived('chatgpt-plan');
      drafts.delete(chat); text.value = '';
      if (result.unsaved) {
        log.append(...bubbles({ question: draft, answer: result.answer }));
        log.scrollTop = log.scrollHeight;
        blocked = true;
        message.textContent = tr('Megérkezett a válasz, de a kör nem menthető. Másold ki, mielőtt továbblépsz. A kérés fogyaszthatta a keretedet.');
        return;
      }
      const last = { question: draft, answer: result.answer };
      swap(result.chat, { ...result, pairs: [last] });
      try { await list(); swap(chat, await readPage(chat)); }
      catch { blocked = true; message.textContent = tr('A válasz mentve. A lista frissítése nem sikerült. Kattints a Frissítésre.'); }
    }, true);
  }
  function update() {
    const ready = !!info.session;
    login.hidden = accounts.hidden = ready || !!info.pending || !info.accounts;
    login.disabled = accounts.disabled = busy || !info.accounts;
    logout.hidden = !ready && !info.pending;
    logout.textContent = info.pending ? tr('Mégse') : tr('Kijelentkezés');
    logout.disabled = busy || reviewing;
    showUsage(ready);
    bar.hidden = !ready || confirming || reviewing;
    confirmBar.hidden = !ready || !confirming;
    models.hidden = !ready;
    clear.hidden = !chat;
    others.hidden = !more;
    older.hidden = !before;
    next.hidden = !newer.length;
    latest.hidden = newer.length < 2;
    for (const control of [clear, cancel, remove, fresh, reload, others, older, next, latest, chats]) control.disabled = busy;
    clear.disabled ||= blocked;
    remove.disabled ||= blocked;
    fresh.disabled ||= !chat;
    models.disabled = text.disabled = !ready || busy || blocked || confirming || reviewing || !!newer.length;
    send.disabled = text.disabled || !validText(text.value) || !models.value;
    active.textContent = ready ? tr('ChatGPT-fiók #{n}', { n: info.account }) :
      info.pending ? tr('Várakozás a böngészős jóváhagyásra…') : tr('ChatGPT-fiók');
  }
  function display(next) {
    clearTimeout(timer);
    if (next.session !== info.session) reset();
    info = next;
    blocked = ['expired', 'invalid', 'permission', 'ineligible'].includes(info.error);
    if (!info.pending) { open.hidden = true; open.removeAttribute('href'); }
    const previous = models.value;
    models.replaceChildren(...info.models.map(m => option(m.slug, m.name)));
    if (info.models.some(m => m.slug === previous)) models.value = previous;
    accounts.replaceChildren(...info.accounts.map(n => option(n, tr('ChatGPT-fiók #{n}', { n }))), option(0, tr('Új fiók')));
    message.textContent = info.error ? problems[info.error] ?? tr('Sikertelen bejelentkezés. Próbáld újra.') : '';
    if (info.pending) timer = setTimeout(() => void action(sync), 1500);
    update();
  }
  async function sync() {
    reviewing = false;
    display(await call('status'));
    if (!info.session || blocked) return;
    await list();
    if (chat) {
      try { swap(chat, await readPage(chat)); }
      catch (err) {
        if (err.message !== 'stale_chat') throw err;
        // Don't silently move a draft into another conversation.
        if (text.value) { blocked = true; throw err; }
        swap('', null); await list();
        message.textContent = tr('A beszélgetést máshol törölték. Új beszélgetést nyitottunk.');
      }
    }
  }
  async function action(fn, sending = false) {
    if (busy) return;
    busy = true; clearTimeout(timer); message.textContent = ''; update();
    try { await fn(); }
    catch (e) {
      if (!sending || ['expired','invalid','permission','stale_chat','storage','ineligible'].includes(e.message)) blocked = true;
      if (['invalid','permission','expired'].includes(e.message)) reset();
      message.textContent = problems[e.message] ?? (sending ? problems.interrupted : tr('A fiókos mód nem érhető el. A normál ATLAS-indítóval nyisd meg a panelt.'));
    } finally { busy = false; update(); }
  }
  text.oninput = () => {
    if (text.value) drafts.set(chat, text.value); else drafts.delete(chat);
    update();
  };
  text.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.repeat) { e.preventDefault(); send.click(); }
  };
  reset(); update();
  const view = el('section', 'pane room plan-chat', el('div', 'stack',
    el('div', 'sh', active, accounts, login, open, models, logout), bar, confirmBar),
    log, el('div', 'say', message, billingNote('plan'),
      settingsBox, extra, confirmUsage, el('label', 'fld', tr('Üzenet a ChatGPT-nek'), text),
      el('div', 'foot', usage, send, stop)));
  return { view, show: () => action(sync) };
}

function apiRoom(token, arrived) {
  async function local(route, data) {
    const response = await panelFetch('/api/openai/' + route, {
      method: data ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
      headers: { Authorization: 'Bearer ' + token(), ...(data && { 'Content-Type': 'application/json' }) },
      ...(data && { body: JSON.stringify(data) }), signal: AbortSignal.timeout(route === 'send' ? 100000 : 8000)
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    return result;
  }
  const paidNote = billingNote('key');
  const offline = { pairs: [], draft: '' }, online = { pairs: [], draft: '' };
  let room = offline, budget, busy = false, uncertain = false;
  const model = el('select', '', apiModels.map(name => el('option', '', name)));
  const input = el('textarea'), log = el('div', 'log'), note = el('span', 'sub');
  const label = el('span'), status = el('strong'), message = el('span', 'warning');
  input.rows = 3; input.maxLength = maxChars; input.autocomplete = 'off'; input.spellcheck = false;
  log.setAttribute('role', 'log'); note.setAttribute('role', 'status'); message.setAttribute('role', 'alert');
  const request = () => apiRequest(model.value, room.pairs, input.value);
  const inspect = button(tr('Kérés előnézete'), () => apiPreview(request()));
  function paint() {
    log.replaceChildren();
    if (!room.pairs.length) log.append(el('div', 'start', el('b', '', tr('Külön API-beszélgetés')),
      el('p', '', room === online ? tr('Minden küldés külön jóváhagyást kér. A helyi keret az ATLAS költését követi. A lap újratöltése törli az itteni előzményeket.') :
        tr('Helyi próba mintaválasszal. A ChatGPT és a Codex előzményei nem kerülnek ide. A lap újratöltése törli a próbát.'))));
    for (const pair of room.pairs) {
      log.append(el('section', 'api-pair', el('article', 'bub mine', el('b', 'sub', tr('Te')), el('p', 'body-text', pair.question)),
        el('article', 'bub', el('b', 'sub', room === offline ? tr('Mintaválasz') + ' · ' + pair.model : pair.model + ' · ' + usd(pair.amount)),
          el('p', 'body-text', pair.answer))));
    }
    log.scrollTop = log.scrollHeight;
  }
  const toggle = button('', () => {
    room.draft = input.value;
    room = room === online ? offline : online;
    input.value = room.draft;
    message.textContent = room === online && uncertain ? tr('A kézbesítés bizonytalan. Ellenőrizd az API fogyasztását. Ne küldd újra.') : ''; paint(); update(); input.focus();
  });
  const run = button('', async () => {
    if (busy || (room === online && uncertain)) return;
    const req = request();
    let answer, amount, phase, sending = false;
    message.textContent = ''; busy = true; update();
    try {
      if (room === online) {
        const pairs = room.pairs.map(({ question, answer, phase }) => ({ question, answer, phase }));
        const quote = await local('quote', { model: req.model, pairs, draft: input.value });
        budget = { remaining: quote.remaining, held: quote.held };
        if (JSON.stringify(quote.request) !== JSON.stringify(req)) throw Error('input');
        if (!await apiPreview(req, quote)) return;
        sending = true;
        const reply = await local('send', { id: quote.id, confirm: true });
        if (!validAnswer(reply.answer)) throw Error('uncertain');
        ({ answer, amount, phase } = reply);
        budget = { remaining: reply.remaining, held: reply.held };
      } else {
        answer = apiAnswer({ status: 'completed', output: [{ type: 'message', role: 'assistant', status: 'completed',
          content: [{ type: 'output_text', text: tr('A kérés összeállt. A szöveged ezen a lapon maradt.') }] }] });
      }
      if (!answer) return;
      if (!view.isConnected || document.hidden) arrived('openai-api');
      if (room.pairs.length === historyPairs) room.pairs.shift();
      room.pairs.push({ question: req.input.at(-1).content, answer, phase, model: req.model, amount });
      input.value = room.draft = ''; paint();
    } catch (e) {
      uncertain = sending && !['confirm', 'limit'].includes(e.message);
      message.textContent = uncertain ? tr('A kézbesítés bizonytalan. Ellenőrizd az API fogyasztását. Ne küldd újra.') :
        e.message === 'limit' ? tr('A helyi keret nem elég a foglaláshoz. Nem küldtem el.') :
        e.message === 'size' ? tr('A kérés túl hosszú. Rövidítsd le vagy kezdj új beszélgetést.') :
        e.message === 'confirm' ? tr('A jóváhagyás lejárt. Nem küldtem el.') :
        tr('Az API-kapcsolat nem érhető el. Ellenőrizd a helyi beállításokat.');
      try { budget = await local('status'); } catch { budget = null; }
    } finally { busy = false; update(); input.focus(); }
  }, 'btn pri');
  const clear = button('', () => {
    room.pairs.length = 0; input.value = room.draft = ''; paint(); update(); input.focus();
  });
  function update() {
    const paid = room === online;
    toggle.hidden = !budget && !paid;
    toggle.textContent = paid ? tr('Vissza a próbához') : tr('Váltás fizetős API-ra');
    label.textContent = paid ? tr('API-üzenet') : tr('Próbaüzenet');
    clear.textContent = paid ? tr('Helyi előzmények törlése') : tr('Próba törlése');
    paidNote.hidden = !paid;
    status.className = paid ? 'warning' : 'sub';
    status.textContent = !paid ? tr('Offline próba · Nincs küldés vagy díj') :
      budget ? tr('Fizetős API · Helyi maradék: {left} · Foglalva: {held}', { left: usd(budget.remaining), held: usd(budget.held) }) :
      tr('Az API-kapcsolat nem érhető el. Ellenőrizd a helyi beállításokat.');
    run.textContent = !paid ? tr('Próbakör') : busy ? tr('Folyamatban…') : tr('Küldés áttekintése');
    model.disabled = input.disabled = toggle.disabled = busy;
    inspect.disabled = busy || !validText(input.value);
    run.disabled = inspect.disabled || (paid && (!budget || uncertain));
    clear.disabled = busy || (!room.pairs.length && !input.value);
    note.textContent = tr('Korábbi körök: {n} / {max}', { n: room.pairs.length, max: historyPairs }) +
      (room.pairs.length === historyPairs ? tr(' · A következő kör a legrégebbit váltja fel.') : '');
  }
  input.oninput = update;
  input.onkeydown = e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !e.repeat) { e.preventDefault(); run.click(); }
  };
  paint(); update();
  const view = el('section', 'pane room api-rehearsal',
    el('div', 'sh', el('label', 'stack', el('b', '', 'OpenAI API'), model), status, toggle, clear),
    log, el('div', 'say', message, paidNote, el('label', 'fld', label, input), el('div', 'foot', note, inspect, run)));
  return { view, async show() {
    log.scrollTop = log.scrollHeight; input.focus();
    if (busy) return;
    if (!document.documentElement.hasAttribute('data-key-chat')) { update(); return; }
    try { budget = await local('status'); } catch { budget = null; }
    update();
  } };
}

export function chatroom({ token, changed, visible, attach, codexThread }) {
  if (document.documentElement.hasAttribute('data-registered')) return registeredRooms(token, changed);
  let data = null, problem = 'loading', selected = 'claude', timer, busy = false;
  const unread = new Set(), rooms = {};
  async function api(route, body) {
    let response, result;
    try {
      response = await panelFetch('/api/cseveges/' + route, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(route === 'app' ? 75000 : 10000) });
      result = await response.json();
    } catch { throw 'offline'; }
    if (!response.ok) throw [401, 403].includes(response.status) && !result.error ? 'denied' : result.error ?? 'unknown';
    return result;
  }
  // The repositories stand there by themselves. The list is read again whenever a choice is opened.
  let repos = null, own = '';
  async function around(body) {
    let response, result;
    try { response = await panelFetch('/api/jogok/' + (body ? 'repo' : 'repok'), { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error', headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(10000) }); result = await response.json(); } catch { throw 'offline'; }
    if (!response.ok) throw [401, 403].includes(response.status) && !result.error ? 'denied' : result.error ?? 'unknown';
    if (!body) { repos = result.repos; own = result.own; }
  }
  const running = () => Object.values(data?.agents ?? {}).some(a => a.busy);
  function take(next) {
    for (const [name, a] of Object.entries(next.agents)) if (data?.agents[name]?.busy && !a.busy && !(visible() && !document.hidden && selected === name)) unread.add(name);
    data = next; problem = '';
    for (const name of Object.keys(next.agents)) if (!rooms[name]) join(name);
    for (const name of Object.keys(rooms)) if (!next.agents[name]) { delete rooms[name]; buttons[name].b.remove(); delete buttons[name]; unread.delete(name); if (selected === name) selected = 'claude'; }
  }
  // Polls only while an answer is being written.
  async function load() {
    clearTimeout(timer);
    if (!repos) await around().catch(() => {});
    try { take(await api('state')); } catch (code) { problem = code; }
    draw(); changed();
    if (running()) timer = setTimeout(load, problem ? 2500 : 500);
  }
  function room(name) {
    const who = person(name, data?.agents[name]?.member), log = el('div', 'log'), text = el('textarea'), send = el('button', 'btn pri', tr('Küldés'));
    const notice = el('p', 'note bad'), hint = el('span', 'sub'), state = el('span', 'sub'), top = el('div', 'acts');
    const insert = extra => {
      const next = appended(text.value, extra);
      if (next.length > 32000) return tr('Ezzel túllépnéd a 32 000 karaktert. Az üzeneted nem változott, jelölj ki kevesebbet.');
      text.value = next;
      text.oninput();
      showEnd(text);
      return '';
    };
    const status = button(tr('Állapot csatolása'), () => attach({ label: tr('Csatolás az üzenethez'), insert }));
    const codex = button(tr('Codex-szál'), () => codexThread({ agent: name, name: who.name, maker: who.maker, restarts: who.restarts, insert }));
    const where = el('select'), branch = el('span', 'sub'), reads = el('span', 'sub'), spot = el('div', 'munkarepo', el('label', '', el('span', 'lb', tr('Munkarepó')), where), el('div', 'stack', branch, reads));
    const fill = () => {
      const now = data?.agents[name]?.repo, list = repos ?? [], names = [...new Set([own || now?.name, ...list.map(r => r.name), now?.name])].filter(Boolean), key = JSON.stringify(names);
      if (where.dataset.key !== key) { where.dataset.key = key; where.replaceChildren(...names.map(n => new Option(n, n))); }
      where.value = now?.name ?? '';
    };
    where.id = 'repo-' + name;
    where.onfocus = () => void around().then(fill, () => {});
    where.onchange = async () => {
      const wanted = where.value; where.disabled = true;
      try { await around({ agent: name, name: wanted }); say(''); } catch (code) { say(code); }
      await load(); text.focus();
    };
    // The proposals of this agent: every changed line is here before the button can be pressed.
    const offers = el('div', 'javaslatok'), views = new Map();
    let offered = '', looking = false, sure = '';
    async function draftApi(route, body) {
      let response, result;
      try { response = await panelFetch('/api/iras/' + route, { method: 'POST', cache: 'no-store', credentials: 'omit', redirect: 'error', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) }); result = await response.json(); } catch { throw 'offline'; }
      if (!response.ok) throw [401, 403].includes(response.status) && !result.error ? 'denied' : result.error ?? 'unknown';
      return result;
    }
    const decide = (route, v) => async () => {
      sure = ''; for (const b of offers.querySelectorAll('.btn')) b.disabled = true;
      let bad = ''; try { await draftApi(route, { id: v.id, hash: v.hash }); } catch (code) { bad = code; }
      offered = ''; views.clear(); await load(); say(bad);
    };
    function altered(c, v) {
      const box = el('details', 'valtozas', el('summary', '', el('b', '', c.rel), el('span', 'sub', (c.fresh ? tr('új fájl · ') : '') + '+' + c.added + ' / −' + c.removed + tr(' sor')), v.state === 'nyitott' && c.original === 'mas' && el('span', 'jel warn', tr('az eredeti közben megváltozott'))),
        el('div', 'kulonbseg', c.rows.map(r => el('div', { '+': 'uj', '-': 'regi', '…': 'ugras' }[r.kind] ?? '', r.kind === '…' ? '⋯' : [el('span', 'sorsz', r.line), el('span', 'jelz', r.kind), el('span', '', r.text || ' ')]))), c.cut > 0 && el('p', 'note bad', tr('A különbség túl hosszú, ') + c.cut + tr(' sor nem fért ki. Csak akkor vezesd át, ha a teljes fájlt máshol átnézted.')));
      box.dataset.key = c.rel; return box;
    }
    function offer(v) {
      const n = tr('{n} fájl', { n: v.changes.length }), stale = v.changes.some(c => c.original !== 'alap');
      const [title, info, tone] = { nyitott: [tr('Javasolt módosítások'), v.broken ? tr('Az előző átvezetés félbeszakadt, és mindent visszaállítottam. Az eredeti változatlan.') : tr('Az eredeti még nem változott. Nyisd ki a fájlokat, és nézd át, mielőtt átvezeted.'), 'hot'], kesz: [tr('Átvezetve'), tr('Az eredetiben van. Commit nem készült. Visszavonhatod, amíg senki nem dolgozott tovább a fájlokon.'), ''], folyamatban: [tr('Átvezetés folyamatban'), tr('Ha ez itt marad, indítsd újra a panelt: induláskor rendezi.'), 'hot'], kezi: [tr('Kézi egyeztetés kell'), tr('Az átvezetés félbeszakadt, és közben más is módosította: ') + v.trouble.join(', ') + tr('. Nem írtam felül semmit.'), 'hot'] }[v.state] ?? [tr('Csomag'), '', ''];
      const buttons = sure === v.id ? [el('span', '', tr('Biztosan elveted?')), button(tr('Elvetem'), decide('elvet', v), 'btn pri'), button(tr('Mégse'), () => { sure = ''; paint(); })] :
        v.state === 'nyitott' ? [button(tr('Elvetés'), () => { sure = v.id; paint(); }), Object.assign(button(tr('Átvezetem az eredetibe'), decide('atvezet', v), 'btn pri'), { disabled: stale || !v.reachable })] :
          v.state === 'kesz' ? [button(tr('Visszavonás'), decide('visszavon', v)), button(tr('Rendben, lezárom'), decide('elvet', v), 'btn pri')] : v.state === 'kezi' ? [button(tr('Lezárás'), decide('elvet', v))] : [];
      return el('section', 'javaslat ' + tone, el('div', 'top', el('div', '', el('b', '', title + ' · ' + v.repo + ' · ' + n), el('p', 'sub', info)), el('div', 'acts', buttons)), v.changes.map(c => altered(c, v)));
    }
    function paint() {
      const open = new Set([...offers.querySelectorAll('details[open]')].map(d => d.dataset.key)), top = offers.scrollTop;
      offers.replaceChildren(...[...views.values()].map(offer));
      for (const d of offers.querySelectorAll('details')) d.open = open.has(d.dataset.key);
      offers.hidden = !views.size; offers.scrollTop = top;
    }
    // Read again only when a package has changed, and not while the agent still writes on it.
    async function proposals() {
      const a = data?.agents[name], list = a?.drafts ?? [], key = JSON.stringify(list.map(d => [d.id, d.hash, d.state]));
      if (looking || a?.busy || key === offered) return;
      looking = true;
      const next = new Map();
      try { for (const d of list) next.set(d.id, await draftApi('nezet', { id: d.id })); offered = key; views.clear(); for (const [k, v] of next) views.set(k, v); paint(); } catch (code) { if (code !== 'gone') say(code); offered = key; } finally { looking = false; }
    }
    offers.setAttribute('role', 'region'); offers.setAttribute('aria-label', tr('Javasolt módosítások')); offers.tabIndex = 0; offers.hidden = true;
    const wants = el('div', 'stack wants');
    wants.setAttribute('role', 'status');
    const form = el('form', 'say', spot, wants, notice, el('label', 'fld', el('span', 'lb', tr('Üzenet neki: ') + who.name), text), el('div', 'foot', hint, el('div', 'acts', codex, status, send)));
    const view = el('section', 'pane room', el('div', 'sh', el('div', '', el('h2', '', who.name), state), top), log, offers, form);
    view.setAttribute('aria-label', tr('Beszélgetés: ') + who.name);
    log.setAttribute('role', 'log'); log.tabIndex = 0; log.setAttribute('aria-label', tr('Üzenetek'));
    text.rows = 3; text.placeholder = tr('Írd ide az üzeneted.'); send.type = 'submit'; notice.hidden = true; notice.setAttribute('role', 'alert');
    let id = '', seen = '', stick = true;
    // Follows the end unless the reader scrolled up. A detached element loses its position.
    log.onscroll = () => { if (log.isConnected) stick = log.scrollHeight - log.scrollTop - log.clientHeight < 60; };
    const follow = () => { if (stick) log.scrollTop = log.scrollHeight; };
    const say = code => { notice.hidden = !code; notice.textContent = code ? refusals[code] ?? failures[code] ?? tr('Váratlan hiba történt. Semmit nem küldtem újra.') : ''; };
    text.oninput = () => { id = ''; say(''); };
    text.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!e.repeat) form.requestSubmit(); } }; // A held Enter never sends.
    form.onsubmit = async e => {
      e.preventDefault();
      if (busy) return;
      const value = text.value;
      if (!value.trim()) return say('empty');
      busy = true;
      id ||= crypto.randomUUID(); // The same text keeps its id, so a lost answer cannot send it twice.
      try { take(await api('send', { agent: name, id, text: value })); if (text.value === value) text.value = ''; id = ''; say(''); stick = true; }
      catch (code) { say(code); }
      busy = false;
      draw(); changed();
      if (running()) { clearTimeout(timer); timer = setTimeout(load, 400); }
    };
    const act = route => async () => { try { take(await api(route, { agent: name })); say(''); if (route === 'reset') asking = null; } catch (code) { say(code); } draw(); changed(); text.focus(); };
    const stop = button(tr('Leállítás'), act('stop')), reset = button(tr('Új beszélgetés'), act('reset'));
    const link = el('button', 'btn', icon('rights'), tr('Jogosultságok'));
    link.type = 'button';
    link.dataset.page = 'rights';
    const all = () => data?.agents[name]?.messages ?? [], written = set => transcript({ name: who.name, messages: all(), picked: set, why: m => why(m, who) });
    const whole = copier(tr('Egész másolása'), () => written(), 'btn'), choose = button(tr('Több kijelölése'), () => pick(true));
    top.append(link, stop, choose, whole, reset);
    // Choosing several messages. Only finished ones can be chosen.
    const picked = new Set(), ready = m => m.from === 'user' || (m.from !== 'note' && m.state !== 'working' && Boolean(m.text)), count = el('b', '');
    let picking = false;
    const every = button(tr('Mind'), () => { for (const m of all()) if (ready(m)) picked.add(m.id); seen = ''; rooms[name].draw(); });
    const some = copier(tr('Kijelöltek másolása'), () => written(picked), 'btn pri', false);
    const bar = el('div', 'foot picks', count, el('div', 'acts', every, some, button(tr('Kész'), () => pick(false))));
    count.setAttribute('role', 'status');
    bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', tr('Üzenetek kijelölése')); bar.hidden = true;
    form.prepend(bar);
    const counted = () => { count.textContent = picked.size ? tr('{n} üzenet kijelölve', { n: picked.size }) : tr('Jelöld be a másolandó üzeneteket'); some.disabled = !picked.size; };
    function pick(on) {
      picking = on; picked.clear(); seen = '';
      rooms[name].draw();
      (on ? every : choose).focus();
    }
    // From the log of the gate, not from the words of the agent.
    const opened = { lista: 'mappa', olvas: tr('fájl'), keres: tr('keresés'), ir: tr('írás a munkapéldányba'), cserel: tr('módosítás a munkapéldányban'), szal: tr('Codex-szál'), kerelem: tr('külön engedélyezett fájl') };
    const proof = used => el('p', 'sub bizonyitek', icon(used.some(u => u.ok) ? 'check' : 'none'), el('span', '', used.length ? tr('A napló szerint: ') + [...new Set(used.map(u => (['ir', 'cserel'].includes(u.action) ? u.ok ? '' : tr('elutasítva · ') : u.ok ? tr('megnézte · ') : tr('nem kapta meg · ')) + (opened[u.action] ?? u.action) + ': ' + (u.what === '.' ? (own || tr('Alapértelmezett repó')) : u.what)))].join(' | ') : tr('A napló szerint ehhez a válaszhoz semmit nem nyitott meg.')));
    function message(m) {
      if (m.from === 'note') return el('p', 'sub system', m.text + ' · ' + clock(m.at));
      const mine = m.from === 'user';
      const wait = !mine && m.state === 'working' && !m.text && el('p', 'go', tr('Dolgozik a válaszon…'));
      const title = [el('b', '', mine ? tr('Te') : who.name), ' · ' + clock(m.at)];
      const box = picking && ready(m) && el('input');
      if (box) {
        box.type = 'checkbox'; box.checked = picked.has(m.id);
        box.onchange = () => { picked[box.checked ? 'add' : 'delete'](m.id); box.closest('.bub').classList.toggle('picked', box.checked); counted(); };
      }
      return el('article', 'bub' + (mine ? ' mine' : '') + (box?.checked ? ' picked' : ''), box ? el('label', 'sub tick', box, el('span', '', title)) : el('div', 'sub', title),
        mine ? el('p', 'body-text', m.text) : formatted(m.text), wait,
        !mine && m.state === 'failed' && el('p', m.reason === 'stopped' ? 'sub' : 'warning', (m.text ? tr('A válasz nem teljes. ') : '') + why(m, who)),
        !mine && m.used && proof(m.used),
        !picking && ready(m) && el('div', 'tools', copier(mine ? tr('Üzenet másolása') : tr('Válasz másolása'), () => m.text, 'mini', true)));
    }
    // The agent asks, only the user can say yes. The path is shown whole, the reason as the agent's own words.
    let shownAsks = '';
    const answer = (id, allow) => async e => {
      for (const b of e.target.closest('.next').querySelectorAll('.btn')) b.disabled = true;
      try { take(await api('valasz', { agent: name, id, allow })); say(''); } catch (code) { say(code); }
      draw(); changed();
    };
    function questions() {
      const list = data?.agents[name]?.asks ?? [], key = JSON.stringify(list);
      if (key === shownAsks) return;
      shownAsks = key;
      wants.replaceChildren(...list.map(q => el('div', 'next hot', el('div', '', el('b', '', who.name + tr(' ezt a fájlt szeretné elolvasni:')), el('p', '', el('code', 'asked-file', q.file)),
        q.reason && el('p', 'sub', tr('Azt írja, ezért: „') + q.reason + '”'), el('p', 'sub', tr('Csak ezt az egy fájlt, csak olvasásra, ebben a beszélgetésben. A tartalma eljut ') + who.maker + tr('. Három percig vár.'))),
      el('div', 'acts', button(tr('Engedem'), answer(q.id, true), 'btn pri'), button(tr('Nem'), answer(q.id, false))))));
      wants.hidden = !list.length;
    }
    // Saved conversations of this agent, newest first, and the way into the Claude app.
    let asking = null, shownHistory = '';
    const past = el('details', 'past'), pastTitle = el('summary'), pastBody = el('div', 'stack');
    past.append(pastTitle, pastBody); past.open = innerWidth > 900;
    const change = (route, id) => async () => {
      asking = null;
      try { take(await api(route, { agent: name, ...(id && { id }) })); say(''); if (route === 'nyit') { stick = true; picking = false; } if (route === 'app') asking = 'opened'; } catch (code) { say(code); }
      draw(); changed();
    };
    const ask = what => () => { asking = what; draw(); past.querySelector('.next .btn')?.focus(); };
    const question = (title, info, yes, run) => el('div', 'next hot', el('div', '', el('b', '', title), el('p', 'sub', info)), el('div', 'acts', button(yes, run, 'btn pri'), button(tr('Mégse'), ask(null))));
    const day = t => new Date(t).toLocaleString(uiLocale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    function history() {
      const a = data?.agents[name], rows = a?.saved ?? [], key = JSON.stringify([rows, a?.conversation, a?.busy, a?.app, a?.unsaved, asking]);
      past.hidden = !a?.saved;
      if (key === shownHistory) return;
      shownHistory = key;
      pastTitle.textContent = tr('Korábbi beszélgetések · ') + rows.length;
      const app = name === 'claude' && a?.app && (asking === 'app' ? question(tr('Megnyitod a Claude alkalmazásban?'), tr('Ott a Claude alkalmazás saját jogosultságai érvényesek, az ATLAS tiltásai nem. Ha utána itt is írsz, az külön ágon folytatódik.'), tr('Megnyitom'), change('app')) :
        el('div', 'stack', button(tr('Megnyitás a Claude alkalmazásban'), ask('app')), asking === 'opened' && el('p', 'sub', tr('Átadtam a Claude alkalmazásnak.'))));
      if (app) for (const b of app.querySelectorAll('.btn')) b.disabled = a.busy;
      pastBody.replaceChildren(...[a?.unsaved && el('p', 'note bad', tr('A mostani beszélgetést nem sikerült menteni a gépedre.')), app,
        rows.length ? el('ul', 'past-list', rows.map(c => {
          if (asking === c.id) return el('li', '', question(tr('Törlöd ezt a beszélgetést?'), name === 'claude' ? tr('Az ATLAS-ból végleg törlődik. A Claude Code saját másolata alapból 30 napig még a gépeden marad.') : tr('Az ATLAS-ból végleg törlődik.'), tr('Törlöm'), change('torol', c.id)));
          const open = button([el('b', '', c.title), el('span', 'sub', day(c.updated) + ' · ' + tr('{n} üzenet', { n: c.count }))], change('nyit', c.id), 'plain'), bin = button(icon('x'), ask(c.id), 'mini');
          open.setAttribute('aria-pressed', c.id === a.conversation); open.disabled = a.busy; bin.disabled = a.busy && c.id === a.conversation;
          bin.setAttribute('aria-label', tr('Törlés: ') + c.title);
          return el('li', '', open, bin);
        })) : el('p', 'sub', tr('Még nincs elmentett beszélgetés.'))].filter(Boolean));
    }
    return { view, text, past, draw() {
      const a = data?.agents[name], offline = problem && problem !== 'loading';
      const key = JSON.stringify(a?.messages ?? null) + problem + a?.read + picking + a?.conversation;
      state.textContent = offline ? tr('A panel kiszolgálója nem érhető el') : !a ? tr('Betöltés…') : !a.available ? tr('Nem található ezen a gépen') :
        a.stopping ? tr('Leállítás…') : a.busy ? tr('Válaszol…') : access(a) + (a.model ? ' · ' + a.model : '');
      stop.hidden = !a?.busy; stop.disabled = Boolean(a?.stopping); reset.hidden = !a?.messages.length || a.busy;
      if (!a?.messages.length) { picking = false; picked.clear(); }
      whole.hidden = choose.hidden = !a?.messages.length || picking; bar.hidden = !picking; form.classList.toggle('picking', picking); counted();
      spot.hidden = !a?.repo;
      if (a?.repo && document.activeElement !== where) fill();
      where.disabled = Boolean(a?.busy);
      branch.textContent = !a?.repo ? '' : a.repo.gone ? tr('Ez a repó most nem érhető el. Válassz másikat.') : a.repo.branch ? tr('Ág: ') + a.repo.branch : '';
      reads.textContent = a?.member?.tools === false ? tr('Fájlt ez a modell nem tud megnyitni.') : a?.write ? tr('Ezt a repót olvashatja, és a saját munkapéldányába írhat.') : a?.read ? tr('Ezt a repót most olvashatja, írni nem tud.') : tr('Olvasni most nem tudja, csak tudja, miről van szó.');
      send.disabled = !a?.available || a.busy;
      hint.textContent = a?.busy ? tr('Írhatsz tovább, küldeni a válasz után tudsz.') : tr('Enter: küldés · Shift + Enter: új sor · ') + who.cost;
      history();
      questions();
      void proposals();
      if (key === seen) return follow();
      seen = key;
      // Unchanged messages keep their elements, so a selection or a focused button survives while an answer is growing.
      const old = new Map([...log.children].filter(n => n.key).map(n => [n.key, n]));
      place(log, a?.messages.length ? a.messages.map(m => {
        const own = JSON.stringify(m.from === 'user' ? { ...m, state: '' } : m) + picking, node = old.get(own) ?? message(m), box = node.querySelector('input');
        node.key = own;
        if (box) { box.checked = picked.has(m.id); node.classList.toggle('picked', box.checked); }
        return node;
      }) : [el('div', 'stack start', el('b', '', tr('Új beszélgetés')),
        el('p', '', a?.member?.tools === false ? who.name + tr(' nem tud fájlt megnyitni, és a gépedet sem látja. Azzal dolgozik, amit ide beírsz vagy bemásolsz.') : a?.read ? who.name + tr(' olvashatja a munkarepót') + (a.folders?.length ? tr(' és ') + a.folders.length + tr(' hozzáadott mappát') : '') + tr(', de az eredetiben nem módosíthat semmit, és parancsot sem futtat.') : a?.folders?.length ? who.name + ' ' + a.folders.length + tr(' hozzáadott mappát olvashat, a projektet nem. Módosítani nem tud semmit.') : who.name + tr(' most csak beszélgetni tud: nem látja a fájljaidat. Ezt a Jogosultságok oldalon tudod átállítani.')),
        el('p', 'sub', tr('Külön beszélgetés, a Codex által kiadott munkákhoz nincs köze. Az ATLAS megőrzi a gépeden, a Korábbi beszélgetések között.')))]);
      follow();
    } };
  }
  const cards = el('aside', 'plist'), slot = el('div', 'slot'), kept = el('div', 'kept'), view = el('div', 'chat', el('div', 'pgrid', cards, slot));
  cards.setAttribute('aria-label', tr('Beszélgetőtárs'));
  const later = (name, info, link) => {
    const p = el('div', 'mail off', el('b', '', name), el('span', 'sub', info));
    if (link) { const b = el('button', 'lnk', tr('Postaláda megnyitása')); b.dataset.page = 'posta'; p.append(b); }
    return p;
  };
  const buttons = {}, dot = later('Dot', tr('Neki a Postaládából írhatsz.'), true);
  cards.append(dot, later('ChatGPT', tr('Még laborpróbán van, innen nem küld.')), kept);
  // An agent has its room and its button as long as it belongs to the team.
  function join(name) {
    rooms[name] = room(name);
    const info = el('span', 'mark-line'), b = button([el('b', '', person(name, data?.agents[name]?.member).name), info], () => { selected = name; unread.delete(name); draw(); changed(); rooms[name].text.focus(); }, 'mail');
    b.dataset.agent = name;
    buttons[name] = { b, info };
    cards.insertBefore(b, dot);
  }
  join('claude'); join('antigravity');
  function draw() {
    for (const [name, { b, info }] of Object.entries(buttons)) {
      const a = data?.agents[name];
      const [label, cls, sign] = !a ? [tr('Betöltés…'), 'sub', 'queued'] : !a.available ? [tr('Nem található'), 'warning', 'x'] : a.asks?.length ? [tr('Engedélyt kér'), 'warning', 'queued'] : a.busy ? [tr('Válaszol…'), 'go', 'run'] :
        a.drafts?.some(d => d.state !== 'kesz') ? [tr('Javaslat vár rád'), 'warning', 'queued'] : unread.has(name) ? [tr('Új válasz'), 'warning', 'queued'] : [access(a), 'sub', 'check'];
      b.setAttribute('aria-pressed', name === selected);
      if (info.dataset.label !== label) { info.dataset.label = label; info.className = 'mark-line ' + cls; info.replaceChildren(icon(sign), label); }
    }
    if (rooms[selected].view.parentNode !== slot) { slot.replaceChildren(rooms[selected].view); kept.replaceChildren(rooms[selected].past); }
    rooms[selected].draw();
  }
  draw();
  if (!document.documentElement?.hasAttribute?.('data-workspace')) void load();
  return { view, load, agents: () => data?.agents ?? {}, select(name) { if (rooms[name]) { selected = name; unread.delete(name); } }, unread: () => [...unread], shown() { unread.delete(selected); draw(); } };
}

// Registered mode has no private companion, mail or project adapters.
function registeredRooms(token, changed) {
  const unread = new Set();
  const arrived = name => { unread.add(name); changed(); };
  const cards = el('aside', 'plist'), slot = el('div', 'slot');
  const view = el('div', 'chat', el('div', 'pgrid', cards, slot));
  cards.setAttribute('aria-label', tr('Beszélgetőtárs'));
  let current, timer;
  function refresh() {
    clearTimeout(timer);
    if (!view.isConnected) return;
    void current.room.show();
    if (current.id === 'Codex') timer = setTimeout(refresh, 2500);
  }
  function add(id, title, caption, room) {
    const entry = { id, room };
    const card = button([el('b', '', title), el('span', 'sub', caption)], () => {
      if (current === entry) return;
      current = entry;
      if (unread.delete(id)) changed();
      for (const other of cards.children) other.setAttribute('aria-pressed', String(other === card));
      slot.replaceChildren(room.view);
      refresh();
    }, 'mail');
    card.dataset.agent = id;
    cards.append(card);
    if (!current) card.click();
    else card.setAttribute('aria-pressed', 'false');
  }
  const key = document.documentElement.hasAttribute('data-key-chat');
  if (!key) add('chatgpt-plan', 'ChatGPT', tr('Előfizetés · API-kulcs nélkül'), planRoom(token, arrived));
  if (document.documentElement.hasAttribute('data-codex-chat')) add('Codex', 'Codex', tr('Élő beszélgetés'), codexRoom(token));
  else cards.append(el('div', 'mail off', el('b', '', 'Codex'),
    el('span', 'sub', tr('Élő csevegéshez indítsd így: ATLAS.cmd --codex-chat'))));
  add('openai-api', 'OpenAI API', key ? tr('Külön díjazás lehetséges') : tr('Helyi próba · Küldés nélkül'), apiRoom(token, arrived));
  return { view, shown() { unread.delete(current?.id); refresh(); }, unread: () => [...unread], agents: () => ({}), load: async () => {}, select() {} };
}
