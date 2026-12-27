import { tr, uiLocale, appended } from './allapot.mjs';
import { panelFetch, previewNotice, el, icon } from './view.mjs';
import { instruction, stage, waiting } from './level.mjs';
import { showEnd } from './csatolas.mjs';

const marksKey = 'atlas.public.posta.v1', draftKey = 'atlas.public.piszkozat.v1';
const errors = { preview: previewNotice(),
  no_folder: tr('A postaláda mappája nem található.'), bad_folder: tr('A postaláda mappája nem biztonságos, ezért nem használom.'),
  bad_file: tr('A fájl nem szabályos levél.'), bad_request: tr('A fájl nem szabályos levél.'), missing_request: tr('Ez a levél már nincs a postaládában.'),
  missing_letter: tr('Ez a levél már nincs a postaládában.'), too_large: tr('A fájl túl nagy.'), encoding: tr('A fájl szövegkódolása hibás.'),
  json: tr('A fájl sérült vagy hiányos.'), empty: tr('Az üzenet még üres.'), too_long: tr('A levél túl hosszú. Legfeljebb 1600 karakter lehet.'),
  write: tr('A levelet nem sikerült menteni. A szöveged megmaradt.'),
  uncertain: tr('Nem biztos, hogy a mentés sikerült. A szöveged megmaradt. A Mentés gomb újra ugyanazt a levelet ellenőrzi, nem készít másikat.'),
  exists: tr('Ezt a levelet korábban más szöveggel már elmentetted. Nyomd meg újra a Mentést, és a mostani szöveg új levél lesz.'),
  denied: tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'),
  offline: tr('A panel kiszolgálója nem érhető el. A szöveged megmaradt.')
};
const mismatch = { format: tr('nem szabályos válasz'), id: tr('másik levélhez tartozik'), sender: tr('nem a címzett nevében íródott'),
  recipient: tr('nem neked szól'), text: tr('üres vagy túl hosszú a szövege'), json: tr('sérült vagy hiányos'), too_large: tr('túl nagy'),
  encoding: tr('hibás a szövegkódolása'), bad_file: tr('nem szabályos fájl') };
const say = code => errors[code] ?? tr('Váratlan hiba történt. Semmit nem ismételtem meg.');
const clock = at => {
  const d = new Date(at);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(uiLocale, { hour: '2-digit', minute: '2-digit' }) :
    d.toLocaleDateString(uiLocale, { month: 'short', day: 'numeric' });
};
const stored = (area, key, fallback) => {
  try {
    const value = JSON.parse(area.getItem(key));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
  } catch { return fallback; }
};
const keep = (area, key, value) => { try { area.setItem(key, JSON.stringify(value)); } catch { /* Marks stay in memory. */ } };
function button(text, run, cls = 'btn') {
  const b = el('button', cls, text);
  b.type = 'button';
  b.onclick = run;
  return b;
}
const note = (text, bad) => { const p = el('p', bad ? 'note bad' : 'note', text); p.setAttribute('role', bad ? 'alert' : 'status'); return p; };
const to = name => name === 'Dot' ? tr('a Dotnak') : tr('Claude-nak');

export function mailbox({ token, changed, attach }) {
  let box = null, problem = 'loading', selected = '', mode = 'read', letter = null, copied = '', manual = '', busy = false;
  let notice = null, saved = null, asked = false, draftId = '';
  const marks = stored(localStorage, marksKey, {}), replies = new Map();
  const draft = { to: 'Dot', title: '', text: '', work: false, ...stored(sessionStorage, draftKey, {}) };
  const current = () => box?.letters.find(l => l.id === selected);
  const mark = (id, change) => { marks[id] = { ...marks[id], ...change }; keep(localStorage, marksKey, marks); };

  async function api(route, body) {
    let response, data;
    try {
      response = await panelFetch('/api/posta/' + route, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) },
        ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(10000) });
      data = await response.json();
    } catch { throw 'offline'; }
    if (!response.ok) throw [401, 403].includes(response.status) && !data.error ? 'denied' : data.error ?? 'unknown';
    return data;
  }

  // The composer is built once, so no list update or reply can touch the text being written.
  const form = el('form', 'write');
  const field = (label, node) => el('label', 'fld', el('span', 'lb', label), node);
  const target = el('select', '', ['Dot', 'Claude'].map(n => new Option(n, n)));
  const title = el('input'), text = el('textarea'), work = el('input'), count = el('span', 'sub'), top = el('div', 'stack');
  title.type = 'text'; title.maxLength = 120; title.placeholder = tr('Nem kötelező');
  text.rows = 9; text.placeholder = tr('Írd ide az üzeneted.');
  work.type = 'checkbox';
  target.value = draft.to === 'Claude' ? 'Claude' : 'Dot'; title.value = String(draft.title); text.value = String(draft.text); work.checked = draft.work === true;
  const save = el('button', 'btn pri', tr('Mentés a postaládába'));
  save.type = 'submit';
  const status = button(tr('Állapot csatolása'), () => attach({ label: tr('Csatolás a levélhez'), insert(extra) {
    const next = appended(text.value, extra);
    if ((title.value.trim() ? title.value.trim().length + 9 : 0) + next.trim().length > 1600) return tr('Ezzel túllépnéd az 1600 karaktert. A leveled nem változott.');
    text.value = next;
    typed();
    showEnd(text);
    return '';
  } }));
  form.append(top, el('h2', '', tr('Új levél')), el('div', 'two', field(tr('Címzett'), target), field(tr('Tárgy'), title)), field(tr('Üzenet'), text),
    el('label', 'tick', work, el('span', '', tr('Munkát is kérek benne, és jóváhagyom. E nélkül a címzett csak válaszolhat.'))),
    el('div', 'foot', el('span', 'stack', count, el('span', 'sub', tr('Jelszót és bizalmas adatot ne írj bele.'))), el('div', 'acts', status, save)));
  const length = () => (title.value.trim() ? title.value.trim().length + 9 : 0) + text.value.trim().length;
  function typed() {
    asked = false;
    Object.assign(draft, { to: target.value, title: title.value, text: text.value, work: work.checked });
    keep(sessionStorage, draftKey, draft);
    count.textContent = length() + tr(' / 1600 karakter');
    count.className = length() > 1600 ? 'error' : 'sub';
  }
  form.oninput = typed;
  typed();
  function head() {
    top.replaceChildren(...[notice && note(notice.text, notice.bad), saved && el('div', 'done',
      el('p', '', el('b', '', tr('Elmentve: ') + saved.title), el('br'), tr('A leveled a postaládában van, de a címzett még nem tud róla. Szólj {name}.', { name: to(saved.recipient) })),
      button(tr('Tovább'), () => open(saved.id), 'btn pri'))].filter(Boolean));
  }
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    if (!text.value.trim() || length() > 1600) { notice = { text: say(text.value.trim() ? 'too_long' : 'empty'), bad: true }; return head(); }
    busy = save.disabled = true;
    // One id per letter: pressing again after an uncertain answer cannot create a second file.
    draftId ||= crypto.randomUUID();
    const sent = { title: title.value, text: text.value }, needsWork = work.checked;
    try {
      const made = await api('save', { id: draftId, recipient: target.value, ...sent, confirm: asked });
      mark(made.id, { work: needsWork });
      saved = made; notice = null; draftId = ''; asked = false;
      if (title.value === sent.title && text.value === sent.text) { title.value = text.value = ''; work.checked = false; typed(); }
      await load();
    } catch (code) {
      saved = null;
      if (code === 'instruction') {
        asked = true;
        notice = { text: tr('Ez a panelből kimásolt utasításnak látszik. Azt a külön Dot- vagy Claude-beszélgetésbe kell beilleszteni, nem ide. Ha mégis el akarod menteni levélként, nyomd meg újra a Mentést.'), bad: true };
      } else {
        if (code === 'exists') draftId = '';
        notice = { text: say(code), bad: true };
      }
    }
    busy = save.disabled = false;
    head();
    text.focus();
  };

  async function load() {
    try {
      box = await api('list');
      problem = '';
      if (!current()) { selected = ''; if (mode === 'read') selected = (waiting(box.letters, marks)[0] ?? box.letters[0])?.id ?? ''; }
      for (const { id } of box.letters) if (marks[id]?.reply && !replies.has(id) && id === selected) void check(id, true);
    } catch (code) { problem = code; }
    draw();
    changed();
  }
  function open(id) {
    selected = id; mode = 'read'; notice = null; copied = manual = '';
    if (saved?.id === id) { saved = null; head(); }
    if (marks[id]?.reply && !replies.has(id)) void check(id, true);
    draw();
    view.querySelector('.read h2')?.focus();
  }
  async function check(id, quiet) {
    let result;
    try { result = await api('check', { id }); } catch (code) { result = { state: 'error', reason: code }; }
    if (result.state === 'ok') {
      replies.set(id, result);
      if (!marks[id]?.reply) mark(id, { reply: true });
    }
    if (id === selected) {
      notice = result.state === 'ok' ? (quiet ? null : { text: tr('A válasz beolvasva.') }) :
        result.state === 'missing' ? { text: marks[id]?.reply ? tr('A korábban beolvasott válaszfájl most nincs a postaládában.') : tr('Még nincs válasz. Ez nem hiba, nézd meg később újra.') } :
        result.state === 'invalid' ? { text: tr('Van válaszfájl, de nem fogadom el: ') + (mismatch[result.reason] ?? tr('hibás')) + tr('. A levél állapota nem változott.'), bad: true } :
        { text: say(result.reason), bad: true };
    }
    draw();
    changed();
  }
  async function copy(l, work) {
    if (work !== undefined) mark(l.id, { work });
    const content = instruction(l, box.folder, marks[l.id]?.work);
    notice = null; manual = '';
    try { await navigator.clipboard.writeText(content); copied = l.id; }
    catch { manual = copied = l.id; notice = { text: tr('A böngésző nem engedte a másolást. Jelöld ki és másold ki a szöveget kézzel.'), bad: true }; }
    draw();
    if (manual) { const area = view.querySelector('.handover textarea'); area?.focus(); area?.select(); }
  }
  async function agentLetter(name) {
    try { letter = await api('letter', { name }); notice = null; }
    catch (code) { letter = { name }; notice = { text: say(code), bad: true }; }
    mode = 'agent';
    draw();
  }

  const view = el('div', 'posta'), summary = el('p'), list = el('aside', 'plist'), pane = el('section', 'pane');
  pane.setAttribute('aria-label', tr('Megnyitott levél'));
  list.setAttribute('aria-label', tr('Levelezések'));
  const compose = () => { mode = 'write'; notice = null; draw(); head(); text.focus(); };
  const trial = el('p', 'note', tr('PRÓBA-POSTALÁDA · Itt semmi nem a valódi levelezésedbe kerül.'));
  const newLetter = button(tr('Új levél'), compose, 'btn pri');
  view.append(trial, el('div', 'pgrid', list, pane));

  const labels = { saved: l => [tr('Rád vár: szólj {name}', { name: to(l.recipient) }), 'warning', 'queued'], handed: () => [tr('Szóltál, válaszra vár'), 'go', 'run'],
    reply: () => [tr('Rád vár: válasz beolvasva'), 'warning', 'queued'], closed: () => [tr('Lezárva'), 'sub', 'check'] };
  function item(l) {
    const [label, cls, sign] = labels[stage(marks[l.id])](l);
    const b = button([el('span', 'sub', tr('Te → ') + l.recipient, el('span', '', clock(l.at))), el('b', '', l.title), el('span', 'mark-line ' + cls, icon(sign), label)],
      () => open(l.id), 'mail');
    b.setAttribute('aria-pressed', mode === 'read' && l.id === selected);
    b.dataset.id = l.id;
    return b;
  }
  function path(l) {
    const step = stage(marks[l.id]), at = { saved: 1, handed: 2, reply: 3, closed: 4 }[step];
    const rows = [[tr('Mentve'), clock(l.at)], [tr('Értesítés'), at === 1 ? tr('Rád vár') : marks[l.id]?.handed ? tr('Te jelölted: ') + clock(marks[l.id].handed) : tr('Nincs jelölve')],
      [tr('Válasz'), marks[l.id]?.reply ? tr('Beolvasva') : at === 2 ? tr('Várunk rá') : at === 4 ? tr('Nem érkezett') : tr('Később')], [tr('Lezárás'), at === 4 ? tr('Kész') : at === 3 ? tr('Rád vár') : tr('Később')]];
    return el('ol', 'steps', rows.map(([name, info], i) => {
      // A closed letter keeps an open mark for a step that never happened.
      const happened = i === 1 ? marks[l.id]?.handed || at !== 4 : i === 2 ? marks[l.id]?.reply : true;
      const cls = i < at && happened ? 'fin' : i !== at ? 'todo' : at === 2 ? 'cur' : 'wait';
      return el('li', cls, el('i', '', cls === 'fin' ? icon('check') : cls === 'cur' ? icon('run') : cls === 'wait' ? icon('queued') : null),
        el('span', '', name, el('small', '', info)));
    }));
  }
  const bubble = (who, at, body, mine) => el('article', mine ? 'bub mine' : 'bub', el('div', 'sub', el('b', '', who), ' · ' + clock(at)), el('p', 'body-text', body));
  function handover(l) {
    const area = el('textarea', '', instruction(l, box.folder, marks[l.id]?.work));
    area.readOnly = true; area.rows = 8;
    area.setAttribute('aria-label', tr('Az értesítő szövege'));
    const d = el('details', 'handover', el('summary', '', tr('Az értesítő szövege')), area);
    d.open = manual === l.id;
    return d;
  }
  function next(l) {
    const step = stage(marks[l.id]), name = to(l.recipient), needsWork = marks[l.id]?.work === true, who = l.recipient === 'Dot' ? tr('a Dot') : 'Claude';
    // Two plain choices, because the copied text tells the reader how far he may go.
    const choices = [button(tr('Másolás: a munkát is jóváhagyom'), () => copy(l, true), needsWork ? 'btn pri' : 'btn'), button(tr('Másolás: csak választ kérek'), () => copy(l, false), needsWork ? 'btn' : 'btn pri')];
    if (!needsWork) choices.reverse();
    const answer = button(tr('Válasz írása'), () => {
      if (!text.value.trim()) { target.value = l.recipient; title.value = ('Re: ' + l.title.replace(/^(?:Re:\s*)+/i, '')).slice(0, 120); work.checked = false; typed(); compose(); }
      else { compose(); notice = { text: tr('Van egy megkezdett leveled, azt nem írtam felül. Ha előbb elmented vagy kiüríted, a válasz tiszta lappal indul.') }; head(); }
    }, 'btn pri');
    const look = button(tr('Válasz ellenőrzése'), () => check(l.id), step === 'handed' ? 'btn pri' : 'btn');
    const close = button(tr('Lezárás'), () => { mark(l.id, { closed: true }); notice = null; draw(); changed(); });
    const parts = {
      saved: copied === l.id ? [tr('Illeszd be a külön ') + l.recipient + tr('-beszélgetésbe, ne ide'), tr('A vágólapon most csak egy rövid értesítő van: hol találja a leveledet, és mit tehet vele. Ha elküldted neki, jelöld itt.'),
        [button(tr('Elküldtem'), () => { mark(l.id, { handed: Date.now() }); copied = manual = ''; notice = null; draw(); changed(); }, 'btn pri'), button(tr('Másolás újra'), () => copy(l)), look]] :
        [tr('Szólj {name}, hogy levele van', { name }), tr('A leveled már a postaládában van, de ') + who + tr(' nem figyeli azt, a panel pedig nem tud neki üzenni. Másold ki a rövid értesítőt, és illeszd be a beszélgetésébe. A levél szövegét nem kell átmásolnod. Ha munkát is kérsz benne, azt itt hagyhatod jóvá.'),
          [...choices, look, close]],
      handed: [tr('Válaszra vársz'), tr('A panel nem figyeli magától a postaládát. Ha a címzett végzett, nézd meg a választ.'), [look, button(tr('Értesítő másolása újra'), () => copy(l)), close]],
      reply: [tr('Rád vár: olvasd el a választ'), tr('Ha kérdez vagy jóváhagyást kér, itt is válaszolhatsz. Amit kér, arról te döntesz.'), [answer, close]],
      closed: [tr('Ez a levelezés lezárult'), tr('A levelek megmaradnak a postaládában.'), [marks[l.id]?.reply && answer, button(tr('Újranyitás'), () => { mark(l.id, { closed: false }); draw(); changed(); })]]
    };
    const [heading, info, buttons] = parts[step];
    return el('div', 'next ' + (step === 'saved' || step === 'reply' ? 'hot' : ''), el('div', '', el('b', '', heading), el('p', '', info)), el('div', 'acts', buttons));
  }
  function draw() {
    const workspace = document.documentElement?.hasAttribute?.('data-workspace');
    trial.hidden = !box?.trial;
    const open = waiting(box?.letters ?? [], marks).length;
    summary.textContent = problem === 'loading' ? tr('Betöltés…') : problem ? tr('Nem elérhető') : open ? tr('{n} levél vár rád', { n: open }) : tr('Most nincs teendőd');
    const agentsOpen = list.querySelector('details')?.open, focus = document.activeElement?.dataset?.id;
    const others = box?.agents.length > 0 && el('details', '', el('summary', '', tr('Claude és a Dot levelei · ') + box.agents.length),
      el('div', 'stack', box.agents.map(a => {
        const b = button([el('span', '', a.name), el('span', 'sub', clock(a.at))], () => agentLetter(a.name), 'plain');
        b.setAttribute('aria-pressed', mode === 'agent' && letter?.name === a.name);
        return b;
      })));
    if (others) others.open = Boolean(agentsOpen);
    list.replaceChildren(...[problem && problem !== 'loading' && note(say(problem), true),
      ...(box?.letters.map(item) ?? []), box && !box.letters.length && el('p', 'sub', workspace ? tr('A postaláda üres. A küldés ki van kapcsolva.') : tr('Még nincs leveled. Az Új levél gombbal kezdheted.')),
      box?.unreadable > 0 && el('p', 'sub', tr('{n} fájl nem olvasható levélként.', { n: box.unreadable })),
      box?.hidden > 0 && el('p', 'sub', tr('{n} régebbi levél nem látszik a listában.', { n: box.hidden })), others].filter(Boolean));
    if (focus) list.querySelector('[data-id="' + focus + '"]')?.focus({ preventScroll: true });
    if (mode === 'write') { if (!form.isConnected) pane.replaceChildren(form); return; }
    if (mode === 'agent') {
      const h = el('h2', '', letter.name);
      return pane.replaceChildren(...[h, notice && note(notice.text, notice.bad), letter.text !== undefined && el('p', 'sub', tr('Csak olvasható · ') + clock(letter.at)),
        letter.text !== undefined && el('p', 'body-text letter', letter.text)].filter(Boolean));
    }
    const l = current();
    if (!l && workspace) return pane.replaceChildren();
    if (!l) return pane.replaceChildren(el('p', 'sub', problem ? '' : tr('Válassz egy levelet, vagy írj újat.')));
    const reply = replies.get(l.id), h = el('h2', '', l.title);
    h.tabIndex = -1;
    pane.replaceChildren(el('div', 'read stack', h, path(l)), el('div', 'talk', bubble(tr('Te → ') + l.recipient, l.at, l.text, true),
      reply && bubble(tr('{name} néven érkezett', { name: reply.sender }), reply.at, reply.text), handover(l)), el('div', 'stack', notice ? note(notice.text, notice.bad) : [], next(l)));
  }
  draw();
  if (!document.documentElement.hasAttribute('data-registered')) void load();
  return { view, load, summary, compose: newLetter, state: () => ({ problem, waiting: box ? waiting(box.letters, marks).map(l => ({ ...l, stage: stage(marks[l.id]) })) : [], handed: box?.letters.filter(l => stage(marks[l.id]) === 'handed').length ?? 0 }) };
}
