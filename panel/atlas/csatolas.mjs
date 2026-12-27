import { tr } from './allapot.mjs';
import { el } from './view.mjs';

// After the window closes: show the end of the field, where the text was added.
export const showEnd = area => setTimeout(() => {
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
  area.scrollTop = area.scrollHeight;
});

// One window for the three buttons: choose a thread, read and edit the text, then copy or attach it.
// It has no way to send. The caller only receives text to put into a field.
export function statusWindow({ threads, read }) {
  const box = el('dialog', 'allapot'), pick = el('select'), text = el('textarea'), notice = el('p', 'note'), action = el('button', 'btn pri'), again = el('button', 'btn', tr('Újraolvasás'));
  const close = el('button', 'btn', tr('Bezárás')), head = el('h2', '', tr('Állapot'));
  let turn = 0, target = null, shown = '';
  for (const b of [action, again, close]) b.type = 'button';
  text.rows = 9; notice.setAttribute('role', 'status');
  head.id = 'allapot-cim'; box.setAttribute('aria-labelledby', head.id);
  box.append(el('div', 'sh', head, close), el('label', 'fld', el('span', 'lb', tr('Codex-szál')), pick),
    el('label', 'fld', el('span', 'lb', tr('Ez a szöveg kerül át. Átírhatod.')), text), notice, el('div', 'foot', el('span', 'sub', tr('Innen semmi nem megy el magától.')), el('div', 'acts', again, action)));
  document.body.append(box);
  const say = (message, bad) => { notice.hidden = !message; notice.className = bad ? 'note bad' : 'note'; notice.textContent = message; };
  function options(wanted) {
    const rows = threads();
    pick.replaceChildren(...rows.map(r => new Option(r.name, r.key)), new Option(tr('Csak a panel állapota'), ''));
    pick.value = rows.some(r => r.key === wanted) ? wanted : wanted === '' ? '' : rows[0]?.key ?? '';
  }
  async function fill() {
    const mine = ++turn, key = pick.value;
    action.disabled = true; text.value = ''; text.placeholder = tr('Olvasás…'); say('');
    const result = await read(key);
    if (mine !== turn) return;
    options(result.gone ? '' : key);
    text.value = shown = result.text;
    if (result.gone) say(tr('Ez a szál most nem látható a panelen. A szöveg csak a panel állapotát tartalmazza.'), true);
    action.disabled = false;
  }
  pick.onchange = fill;
  again.onclick = fill;
  close.onclick = () => box.close();
  box.onclose = () => { turn++; target = null; };
  action.onclick = async () => {
    const value = text.value.trim();
    if (!value) return say(tr('A szöveg üres.'), true);
    if (target) {
      const problem = target.insert(value);
      return problem ? say(problem, true) : box.close();
    }
    try { await navigator.clipboard.writeText(value); say(tr('Kimásolva. Illeszd be oda, ahová szánod.')); }
    catch { text.focus(); text.select(); say(tr('A böngésző nem engedte a másolást. A szöveg ki van jelölve, másold ki kézzel.'), true); }
  };
  // `into` is null for copying, or { label, insert(text) } where insert returns a problem or ''.
  return function open(key, into = null) {
    target = into;
    head.textContent = into ? tr('Állapot csatolása') : tr('Állapot másolása');
    action.textContent = into?.label ?? tr('Másolás');
    action.dataset.tip = into ? tr('Összegzés beillesztése a piszkozatba') : tr('Állapotösszegzés másolása vágólapra');
    options(key);
    box.showModal();
    void fill();
  };
}
