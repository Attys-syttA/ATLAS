import { tr, uiLocale } from './allapot.mjs';
import { panelFetch, previewNotice, el, icon } from './view.mjs';

// How an agent is called in the sentences of the panel. `m` is what the panel stores about an added agent.
export const people = {
  claude: { name: 'Claude Code', the: tr('a Claude Code'), maker: tr('az Anthropichoz'), cost: tr('A Claude-előfizetésed keretéből fogy.'), login: tr('Indítsd el egyszer a „claude” parancsot egy terminálban, és jelentkezz be.') },
  antigravity: { name: 'Antigravity', the: tr('az Antigravity'), maker: tr('a Google-höz'), cost: tr('Az Antigravity-fiókod keretéből fogy.'), login: tr('Indítsd el egyszer az „agy” parancsot egy terminálban, és jelentkezz be.'), restarts: true }
};
export function person(id, m) {
  if (Object.hasOwn(people, id)) return people[id];
  if (m?.kind === 'copilot') return { name: 'Copilot', the: tr('a Copilot'), maker: tr('a GitHubhoz'), cost: tr('A Copilot-előfizetésed keretéből fogy.'), login: tr('Nyiss egy parancsablakot, írd be: copilot login, és jelentkezz be.'), restarts: true, kind: tr('Telepített program') };
  const name = m?.name ?? id;
  return m?.remote ? { name, the: tr('a(z) ') + name, maker: tr('az Ollama felhőjébe'), cost: tr('Felhős modell, az Ollama-fiókod keretéből fogyhat.'), login: tr('Nyiss egy parancsablakot, írd be: ollama signin, és jelentkezz be.'), kind: tr('Ollama · felhős modell') } :
    { name, the: tr('a(z) ') + name, maker: tr('a helyi modellhez (a gépeden marad)'), cost: tr('A gépeden fut, előfizetésből nem fogy.'), login: '', kind: tr('Ollama · helyi modell'), home: true };
}
// The family of a model, read from its name only. An unknown one gets the sign of Ollama itself.
const families = [[/dolphin/, 'dolphin'], [/hermes/, 'nousresearch'], [/nemotron/, 'nvidia'], [/deepseek/, 'deepseek'], [/qwen|qwq/, 'qwen'], [/gemma/, 'gemma'], [/mi[sx]tral|codestral|devstral|magistral|ministral|pixtral|mathstral/, 'mistral'],
  [/llama/, 'meta'], [/^phi/, 'microsoft'], [/gpt-oss/, 'openai'], [/granite/, 'ibm'], [/^command|^aya/, 'cohere'], [/glm/, 'chatglm'], [/kimi/, 'kimi'], [/minimax/, 'minimax'], [/falcon/, 'tii'], [/internlm/, 'internlm'], [/exaone/, 'lg'], [/^solar/, 'upstage'],
  [/^yi\b/, 'yi'], [/^lfm/, 'liquid'], [/smollm/, 'huggingface'], [/arctic|snowflake/, 'snowflake'], [/baichuan/, 'baichuan'], [/^step/, 'stepfun']];
export function brand(m) {
  if (m?.kind === 'copilot') return 'githubcopilot';
  const name = String(m?.model ?? '').toLowerCase().split('/').at(-1);
  return families.find(([is]) => is.test(name))?.[1] ?? 'ollama';
}
export const face = (m, on = false) => { const s = el('span', 'ai ik-' + brand(m) + (on ? ' on' : ''), el('i', 'm'), el('i', 'c')); s.setAttribute('aria-hidden', 'true'); return s; };
const problems = { preview: previewNotice(),
  codex_list: tr('A Codexnek szóló engedélylista nem írható vagy sérült. A kapcsoló állása nem változott.'), codex_local: tr('Csak a gépeden futó modell kaphat munkát a Codextől.'),
  ollama_off: tr('Az Ollama most nem fut. Indítsd el, aztán nyomj Újra keresést.'), ollama: tr('Az Ollama hibát jelzett. Próbáld újra.'), model: tr('Ez a modell már nincs meg az Ollamában.'), model_kind: tr('Ez a modell nem beszélgetésre való.'),
  program: tr('Itt nem található működő Copilot parancssori program. A copilot.exe fájl vagy a mappája kell.'), member_there: tr('Ez az ügynök már hozzá van adva.'), member_many: tr('Legfeljebb tizenkét ügynök adható hozzá.'), busy: tr('Most éppen válaszol. Állítsd le, vagy várd meg.'),
  bad_store: tr('A jogosultságok fájlja nem olvasható, ezért most nem adható hozzá ügynök.'), write: tr('A változást nem sikerült elmenteni.'), denied: tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'), offline: tr('A panel kiszolgálója nem érhető el.')
};
const size = n => n === null ? '' : n >= 1e9 ? (n / 1e9).toLocaleString(uiLocale, { maximumFractionDigits: 1 }) + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB';
const button = (text, run, cls = 'btn') => { const b = el('button', cls, text); b.type = 'button'; b.onclick = run; return b; };

// Adding and taking away. `changed(agent)` runs after the server has answered.
export function teamPage({ token, changed, talkTo }) {
  let asking = null, problem = '', busy = false, found = null, looking = false, turn = 0;
  async function api(route, body, ms = 30000) {
    let response, result;
    try {
      response = await panelFetch('/api/jogok/' + route, { method: body ? 'POST' : 'GET', cache: 'no-store', credentials: 'omit', redirect: 'error',
        headers: { Authorization: 'Bearer ' + token(), ...(body && { 'Content-Type': 'application/json' }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(ms) });
      result = await response.json();
    } catch { throw 'offline'; }
    if (!response.ok) throw [401, 403].includes(response.status) && !result.error ? 'denied' : result.error ?? 'unknown';
    return result;
  }
  const say = code => problems[code] ?? tr('Váratlan hiba történt.');
  const box = el('dialog', 'allapot tag'), head = el('h2', '', tr('Ügynök hozzáadása')), notice = el('p', 'note bad'), body = el('div', 'stack tag-lista'), filter = el('input');
  head.id = 'tag-cim'; box.setAttribute('aria-labelledby', head.id); notice.setAttribute('role', 'alert'); notice.hidden = true;
  filter.type = 'search'; filter.placeholder = tr('Szűrés a modellek nevére'); filter.setAttribute('aria-label', filter.placeholder);
  const typed = el('input');
  typed.type = 'text'; typed.spellcheck = false; typed.placeholder = tr('Például C:\\Program Files\\GitHub Copilot\\copilot.exe'); typed.setAttribute('aria-label', tr('A Copilot program helye'));
  const again = button(tr('Újra keresés'), () => void look());
  box.append(el('div', 'sh', head, el('div', 'acts', again, button(tr('Bezárás'), () => box.close()))), notice, body);
  document.body.append(box);
  let present = new Set();
  const warn = code => { notice.hidden = !code; notice.textContent = code ? say(code) : ''; };
  async function add(what, b) {
    if (busy) return;
    busy = true; b.disabled = true; b.textContent = tr('Hozzáadás…'); warn('');
    try { await api('ugynok-be', what, 60000); busy = false; box.close(); problem = ''; await changed(); }
    catch (code) { busy = false; b.disabled = false; b.textContent = tr('Hozzáadás'); warn(code); }
  }
  const there = kind => [...present].some(m => m === kind);
  const line = (name, info, what, key) => {
    const b = button(there(key) ? tr('Már a csapatban') : tr('Hozzáadás'), () => void add(what, b)); b.disabled = there(key); b.setAttribute('aria-label', (there(key) ? tr('Már a csapatban: ') : tr('Hozzáadás: ')) + name);
    return el('li', 'tag-sor kepes', face(what, true), el('div', '', el('b', '', name), el('p', 'sub', info)), b);
  };
  function models() {
    const o = found.ollama, wanted = filter.value.trim().toLowerCase(), rows = o.models.filter(m => m.name.toLowerCase().includes(wanted));
    return rows.length ? el('ul', 'tag-modellek', rows.map(m => line(m.name, [m.remote ? tr('Felhős modell: amit kap, elhagyja a gépedet') : tr('Helyi'), m.params, !m.remote && m.size ? size(m.size) : '', m.tools === true ? tr('tud fájlt olvasni') : m.tools === false ? tr('fájlt nem tud olvasni') : ''].filter(Boolean).join(' · '), { kind: 'ollama', model: m.name }, 'ollama:' + m.name))) :
      el('p', 'sub', o.models.length ? tr('Nincs ilyen nevű modell.') : tr('Az Ollamában nincs beszélgetésre való modell.'));
  }
  function fill() {
    again.disabled = looking;
    if (!found) return body.replaceChildren(el('p', 'sub', looking ? tr('Keresem, mi van a gépeden…') : ''));
    const c = found.copilot, slot = el('div', '', models());
    filter.oninput = () => slot.replaceChildren(models());
    const own = button(tr('Ezt add hozzá'), () => { if (typed.value.trim()) void add({ kind: 'copilot', path: typed.value }, own); });
    body.replaceChildren(
      el('section', 'stack', el('h3', '', 'GitHub Copilot'), c.path ? el('ul', '', line('Copilot', tr('Megtalálva: ') + c.path + tr(' · amit kap, eljut a GitHubhoz'), { kind: 'copilot' }, 'copilot')) :
        el('div', 'stack', el('p', 'sub', tr('A parancssori Copilot nincs a szokásos helyén. Ez nem ugyanaz, mint a VS Code Copilot-bővítménye. Ha máshová telepítetted, add meg a helyét.')), el('div', 'mappa-ut', typed, own))),
      el('section', 'stack', el('h3', '', tr('Ollama-modellek') + (found.ollama.problem ? '' : ' · ' + found.ollama.models.length)), found.ollama.problem ? el('p', 'note bad', say(found.ollama.problem)) : el('div', 'stack', found.ollama.models.length > 6 && filter, slot)));
  }
  async function look() {
    const mine = ++turn;
    looking = true; warn(''); fill();
    try { const next = await api('kereses'); if (mine !== turn) return; found = next; } catch (code) { if (mine === turn) warn(code); }
    if (mine === turn) { looking = false; fill(); }
  }
  async function leave(id) {
    if (busy) return;
    busy = true; problem = '';
    try { await api('ugynok-ki', { agent: id }); asking = null; } catch (code) { problem = code; }
    busy = false;
    await changed();
  }
  async function work(id, allow) {
    if (busy) return;
    busy = true; problem = '';
    try { await api('codex', { agent: id, allow }); } catch (code) { problem = code; }
    busy = false;
    await changed();
    document.querySelector('[data-codex="' + id + '"]')?.focus();
  }
  // The part of the Ügynökök page that belongs to the added agents. It is built anew with the page.
  function section(agents, redraw) {
    const added = Object.entries(agents ?? {}).filter(([, a]) => a.member);
    const open = button([icon('agents'), tr('Ügynök hozzáadása')], () => { present = new Set(added.map(([, a]) => a.member.kind === 'copilot' ? 'copilot' : 'ollama:' + a.member.model)); filter.value = ''; found = null; box.showModal(); void look(); }, 'btn pri');
    open.id = 'tag-hozzaad';
    return el('section', 'runs csapat', el('div', 'top', el('div', '', el('h2', '', tr('Hozzáadott ügynökök')), el('p', 'sub', tr('A Csevegésben beszélhetsz velük. A gépeden futó modelleknek a Codex is adhat apróbb munkát, ha bekapcsolod.'))), open),
      problem && Object.assign(el('p', 'note bad', say(problem)), { role: 'alert' }),
      added.length ? el('ul', '', added.map(([id, a]) => {
        const who = person(id, a.member), go = button(tr('Beszélgetés'), () => talkTo(id)), off = button(tr('Leválasztás'), () => { asking = id; problem = ''; redraw(); document.querySelector('.csapat .ask-on .pri')?.focus(); });
        go.setAttribute('aria-label', tr('Beszélgetés: ') + who.name); off.setAttribute('aria-label', tr('Leválasztás: ') + who.name); off.dataset.leave = id; off.disabled = a.busy;
        const works = a.member.kind === 'ollama' && !a.member.remote, sw = works && button([el('i', 'knob'), tr('A Codex adhat neki munkát')], () => void work(id, !a.codex), 'switch');
        if (sw) { sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', a.codex); sw.setAttribute('aria-label', who.name + tr(': a Codex adhat neki munkát')); sw.dataset.codex = id; }
        return el('li', 'tag-sor kepes', face(a.member, a.busy), el('div', '', el('b', '', who.name), el('p', 'sub', who.kind + (a.member.tools === false ? tr(' · fájlt nem tud olvasni') : '') + (a.available ? '' : tr(' · most nem található ezen a gépen')) + (works ? '' : tr(' · a Codextől nem kaphat munkát'))), sw), el('div', 'acts', go, off),
          asking === id && el('div', 'ask-on next hot', el('div', '', el('b', '', tr('Leválasztod: ') + who.name + '?'), el('p', '', tr('Kikerül a panelből, és minden engedélye megszűnik. A program és a modell a gépeden marad, a beszélgetéseitek is: ha újra hozzáadod, visszajönnek.'))),
            el('div', 'acts', button(tr('Igen, leválasztom'), () => void leave(id), 'btn pri'), button(tr('Mégse'), () => { asking = null; redraw(); }))));
      })) : el('p', 'sub', tr('Még nincs. Copilotot vagy egy Ollama-modellt adhatsz a csapathoz.')));
  }
  return { section };
}
