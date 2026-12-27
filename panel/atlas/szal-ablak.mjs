import { tr, uiLocale, excerpt } from './allapot.mjs';
import { panelFetch, previewNotice, el } from './view.mjs';

const problems = { preview: previewNotice(), source: tr('A Codex-szálak listája most nem olvasható.'), thread: tr('Ez a szál már nem látható a panelen.'), unreadable: tr('Ennek a szálnak a naplója most nem olvasható.'),
  write: tr('A változást nem sikerült elmenteni.'), denied: tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'), offline: tr('A panel kiszolgálója nem érhető el.') };
const clock = t => Number.isFinite(Date.parse(t)) ? new Date(t).toLocaleString(uiLocale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

// One window with one decision: ticked, the agent reads the thread by itself; not ticked, the user picks messages.
export function threadWindow({ token, changed }) {
  const box = el('dialog', 'allapot szal'), pick = el('select'), self = el('input'), selfName = el('b'), selfInfo = el('span', 'sub'), notes = el('input'), list = el('div', 'szal-lista');
  const notice = el('p', 'note bad'), count = el('span', 'sub'), action = el('button', 'btn pri', tr('Kijelöltek az üzenetbe')), close = el('button', 'btn', tr('Bezárás')), head = el('h2', '', tr('Codex-szál'));
  const chosen = el('div', 'stack', el('div', 'top', el('span', 'lb', tr('Mit adjak át belőle?')), el('label', 'tick sub', notes, el('span', '', tr('Közbenső jegyzetek is')))), list);
  const auto = el('p', 'note', ''), foot = el('div', 'foot', count, el('div', 'acts', action));
  let target = null, thread = null, turn = 0, given = [];
  const picked = new Set();
  self.type = notes.type = 'checkbox'; action.type = close.type = 'button';
  notice.setAttribute('role', 'alert'); count.setAttribute('role', 'status'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', tr('A szál üzenetei'));
  head.id = 'szal-cim'; box.setAttribute('aria-labelledby', head.id);
  box.append(el('div', 'sh', head, close), el('label', 'fld', el('span', 'lb', tr('Melyik szál?')), pick), el('label', 'tick self', self, el('span', 'stack', selfName, selfInfo)), notice, auto, chosen, foot);
  document.body.append(box);
  async function api(route, body) {
    let response, result;
    try {
      response = await panelFetch('/api/' + route, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(20000) });
      result = await response.json();
    } catch { throw 'offline'; }
    if (!response.ok) throw [401, 403].includes(response.status) && !result.error ? 'denied' : result.error ?? 'unknown';
    return result;
  }
  const say = code => { notice.hidden = !code; notice.textContent = code ? problems[code] ?? (/ /.test(code) ? code : tr('Váratlan hiba történt.')) : ''; };
  const shared = () => given.some(t => t.id === pick.value);
  const rows = () => (thread?.messages ?? []).filter(m => picked.has(m.n));
  function counted() {
    const n = rows().length;
    count.textContent = n ? tr('{n} üzenet kijelölve', { n: n }) + ' · ' + excerpt(thread, rows()).length.toLocaleString(uiLocale) + tr(' karakter') : tr('Innen semmi nem megy el magától.');
    action.disabled = !n;
  }
  function draw(message = tr('Olvasás…')) {
    const on = shared(), other = given.find(t => t.id !== pick.value);
    self.checked = on; self.disabled = !pick.value;
    selfName.textContent = target.name + tr(' magától olvashassa ezt a szálat');
    selfInfo.textContent = tr('Az új üzeneteket is látja, amíg a pipa bent van.') + (other ? tr(' Most ezt olvassa: ') + other.label + tr('. Egyszerre csak egy szál lehet, ezért ez annak a helyére lép.') : '') + tr(' Amit elolvas, eljut ') + target.maker + '.' + (target.restarts ? tr(' A pipa átállításakor a beszélgetése újraindul.') : '');
    auto.hidden = !on; chosen.hidden = foot.hidden = on || !pick.value;
    auto.textContent = tr('Nem kell semmit bemásolnod. Kérdezz rá, például: „Nézd meg a Codex-szálat, és mondd meg, hol tart.” A parancsokat és azok kimenetét nem látja.');
    const shown = (thread?.messages ?? []).filter(m => notes.checked || !m.note);
    list.replaceChildren(...(shown.length ? shown.map(m => {
      const tick = el('input'), item = el('label', 'szal-sor' + (m.from !== 'codex' ? ' mine' : '') + (picked.has(m.n) ? ' picked' : ''), tick,
        el('span', 'stack', el('span', 'sub', el('b', '', m.from === 'user' ? tr('Te') : m.from === 'handed' ? tr('Átadott kérés') : m.note ? tr('Codex, jegyzet') : 'Codex'), ' · ' + clock(m.at)), el('span', 'szal-szoveg', m.text)));
      tick.type = 'checkbox'; tick.checked = picked.has(m.n);
      tick.onchange = () => { picked[tick.checked ? 'add' : 'delete'](m.n); item.classList.toggle('picked', tick.checked); counted(); };
      return item;
    }) : [el('p', 'sub', thread ? tr('Ebben a szálban nincs megjeleníthető üzenet.') : message)]));
    counted();
  }
  async function fill() {
    const mine = ++turn;
    thread = null; picked.clear(); say('');
    draw();
    if (!pick.value) return;
    try {
      const result = await api('szal/olvas', { thread: pick.value });
      if (mine !== turn) return;
      thread = result;
      draw();
      list.scrollTop = list.scrollHeight; // The newest message is the last one.
    } catch (code) { if (mine === turn) { draw(tr('Nem sikerült beolvasni.')); say(code); } }
  }
  pick.onchange = fill;
  notes.onchange = () => { if (!notes.checked) for (const m of thread?.messages ?? []) if (m.note) picked.delete(m.n); draw(); list.scrollTop = list.scrollHeight; };
  self.onchange = async () => {
    const allow = self.checked, agent = target.agent;
    self.disabled = true; say('');
    let failed = '';
    try { given = (await api('jogok/szal', { agent, thread: pick.value, allow })).agents[agent].threads; } catch (code) { failed = code; }
    if (target?.agent !== agent) return;
    draw(); say(failed); self.focus(); changed();
  };
  close.onclick = () => box.close();
  box.onclose = () => { turn++; target = null; };
  action.onclick = () => {
    const problem = target.insert(excerpt(thread, rows()));
    return problem ? say(problem) : box.close();
  };
  // into: { agent, name, maker, insert(text) } where insert returns a problem or ''.
  return async function open(into) {
    target = into; thread = null; picked.clear(); given = []; notes.checked = false;
    pick.replaceChildren(new Option(tr('Betöltés…'), '')); say(''); draw();
    box.showModal();
    const mine = ++turn;
    try {
      const [found, rights] = await Promise.all([api('szal/lista'), api('jogok/state')]);
      if (mine !== turn) return;
      given = rights.agents[into.agent].threads;
      const twice = t => found.threads.filter(x => x.label === t.label).length > 1;
      pick.replaceChildren(...found.threads.map(t => new Option(t.label + (twice(t) ? ' · ' + t.id : ''), t.id)));
      const start = given.find(t => found.threads.some(x => x.id === t.id))?.id;
      if (start) pick.value = start;
      if (!found.threads.length) { pick.replaceChildren(new Option(tr('Nincs látható Codex-szál'), '')); draw(); return; }
      await fill();
    } catch (code) { if (mine === turn) { pick.replaceChildren(new Option(tr('Nem olvasható'), '')); draw(); say(code); } }
  };
}
