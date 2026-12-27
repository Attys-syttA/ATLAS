import { tr } from './allapot.mjs';
import { el, icon } from './view.mjs';

export const folderProblems = {
  folder: tr('Ez a mappa nem található, vagy nem nyitható meg.'), folder_wide: tr('Ez túl tág: egy egész meghajtó vagy a teljes felhasználói mappád nem adható hozzá. Válassz egy mappát benne.'),
  folder_barred: tr('Ez a mappa tiltott helyen van (rendszer-, ponttal kezdődő vagy kulcsokat tartalmazó mappa), ezért nem adható hozzá.'), folder_link: tr('Ez egy hivatkozás egy másik helyre. Válaszd ki magát az eredeti mappát.'),
  folder_net: tr('Hálózati mappa most nem adható hozzá.'), folder_many: tr('Egy ügynöknek legfeljebb tíz mappa adható.')
};
// One window: find a folder, then one clear yes. Looking around grants nothing.
export function folderWindow({ api, done, title, yes, info: said }) {
  const box = el('dialog', 'allapot mappa'), head = el('h2', ''), close = el('button', 'btn', tr('Mégse')), quick = el('div', 'acts'), field = el('input'), jump = el('button', 'btn', tr('Ugrás')), up = el('button', 'btn', tr('Eggyel feljebb'));
  const here = el('code', 'asked-file'), list = el('div', 'mappa-lista'), notice = el('p', 'note bad'), info = el('p', 'note'), add = el('button', 'btn pri');
  let who = null, now = null, turn = 0, busy = false;
  for (const b of [close, jump, up, add]) b.type = 'button';
  field.type = 'text'; field.spellcheck = false; field.placeholder = tr('Vagy illeszd be a mappa útvonalát'); field.setAttribute('aria-label', tr('Mappa útvonala'));
  notice.setAttribute('role', 'alert'); here.setAttribute('role', 'status'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', tr('Almappák')); quick.setAttribute('role', 'group'); quick.setAttribute('aria-label', tr('Gyakori helyek'));
  head.id = yes ? 'mappa-cim-' + document.querySelectorAll('dialog.mappa').length : 'mappa-cim'; box.setAttribute('aria-labelledby', head.id);
  box.append(el('div', 'sh', head, close), quick, el('div', 'mappa-ut', field, jump), el('div', 'top', here, up), list, notice, info, el('div', 'foot', el('div', 'acts', add)));
  document.body.append(box);
  const say = code => { notice.hidden = !code; notice.textContent = code ? folderProblems[code] ?? { denied: tr('Nincs hozzáférés. Nyisd meg újra a panelt az indítóból az o billentyűvel.'), offline: tr('A panel kiszolgálója nem érhető el.') }[code] ?? tr('Váratlan hiba történt.') : ''; };
  const step = (name, dir, cls) => { const b = el('button', cls, icon('folder'), el('span', '', name)); b.type = 'button'; b.onclick = () => void go(dir); return b; };
  function draw() {
    const at = now?.path ?? null, short = at?.split(/[\\/]/).filter(Boolean).at(-1);
    quick.replaceChildren(...[...(now?.shortcuts ?? []), ...(now?.drives ?? [])].map(p => step(p.name, p.path, 'btn')));
    here.textContent = at ?? tr('Még nincs kiválasztott mappa'); up.hidden = !now?.parent;
    list.hidden = !at;
    list.replaceChildren(...(now?.folders.length ? now.folders.map(f => step(f.name, f.path, 'plain')) : [el('p', 'sub', tr('Nincs benne további mappa.'))]));
    const ready = Boolean(at) && !now.problem;
    add.disabled = busy || !ready; add.textContent = ready ? yes ? yes(short) : tr('„{name}” hozzáadása', { name: short }) : yes ? tr('Válassz mappát') : tr('Hozzáadás');
    info.hidden = !ready;
    info.textContent = yes ? said ?? tr('Csak azok a másolatok kerülnek ide, amelyeket te mentesz el.') : who.name + tr(' a mappa minden almappáját is olvashatja, módosítani nem tud benne semmit. Szövegfájlt, Word- és Excel-fájl szövegét és képet lát. Amit elolvas, eljut ') + who.maker + tr('. Egy képen látszó jelszót a panel nem tud kitakarni.') + (who.restarts ? tr(' A mostani beszélgetése újraindul.') : '');
    say(at && now.problem);
  }
  async function go(dir) {
    const mine = ++turn;
    try { const next = await api('bongeszo', { path: dir }); if (mine !== turn) return; now = next; field.value = next.path ?? ''; draw(); list.scrollTop = 0; }
    catch (code) { if (mine === turn) say(code); }
  }
  jump.onclick = () => { if (field.value.trim()) void go(field.value); };
  field.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); jump.onclick(); } };
  up.onclick = () => void go(now.parent);
  close.onclick = () => box.close();
  add.onclick = async () => {
    if (busy || !now?.path) return;
    busy = true; add.disabled = true;
    try { const result = await api('mappa', { agent: who.agent, path: now.path, allow: true }); busy = false; box.close(); done(result, who.agent); }
    catch (code) { busy = false; draw(); say(code); }
  };
  return target => { who = target; now = null; busy = false; field.value = ''; head.textContent = title ?? tr('Mappa hozzáadása · ') + who.name; draw(); box.showModal(); void go(null); };
}
