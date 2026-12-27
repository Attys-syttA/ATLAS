import { tr } from './allapot.mjs';
// Shared by the server and the page. No file access and no DOM here.
const HEAD = /^Tárgy: ([^\n]{1,120})\n\n([\s\S]+)$/;
const clean = text => text.replace(/\r\n?/g, '\n').trim();

// The v1 format has no subject field, so it travels as the first line of the text.
export function subject(title, text) {
  const head = title.replace(/\s+/g, ' ').trim().slice(0, 120);
  return (head ? 'Tárgy: ' + head + '\n\n' : '') + clean(text);
}
export function parseSubject(full) {
  const found = HEAD.exec(full);
  if (found) return { title: found[1], text: found[2] };
  const line = full.trim().split('\n')[0];
  return { title: line.length > 80 ? line.slice(0, 79) + '…' : line, text: full };
}

export const MAIL_OWNER = 'atlas-user';
const slash = folder => folder.includes('\\') ? '\\' : '/';
export function instruction({ id, recipient, replyTo = MAIL_OWNER }, folder, work) {
  const file = kind => folder + slash(folder) + 'gui-' + kind + '-' + id + '.json';
  const shape = { version: 1, type: 'response', in_reply_to: id, sender: recipient, recipient: replyTo, text: tr('Ide írd a válaszodat.') };
  return [tr('Kézi CoC-üzenet ') + recipient + tr(' részére. ') + (work ? tr('Kérlek, olvasd el ezt a levelet:') : tr('Kérlek, csak ezt az egy fájlt olvasd el:')), file('keres'),
    tr('A fájl text mezője az üzenetem.') + (work ? tr(' A benne kért munkát jóváhagyom, kizárólag az ott leírt körben. Az ehhez szükséges mappákat és fájlokat létrehozhatod.') : ''),
    (work ? tr('Ha kész vagy, vagy kérdésed van, a válaszodhoz egyetlen új') : tr('Ha visszaírsz, egyetlen új')) + tr(' UTF-8 JSON fájlt hozz létre (ne írd felül, ha létezik):'), file('valasz'),
    tr('Szerkezete: ') + JSON.stringify(shape),
    tr('Ne figyeld automatikusan a mappát, ') + (work ? tr('a postaláda más fájljaihoz ne nyúlj, és a levélben nem szereplő műveletet külön jóváhagyás nélkül ne végezz.') :
      tr('más fájlt ne módosíts, és külső műveletet külön jóváhagyás nélkül ne végezz. Ha a levél munkát is kér, azt most csak írd meg, ne kezdd el.'))].join('\n');
}
// A generated handover text pasted back into the panel instead of the agent's chat.
export const looksLikeInstruction = text => /(?:Kézi CoC-üzenet (?:Dot|Claude) részére|Manual ATLAS message for (?:Dot|Claude)\.)/.test(text) &&
  /gui-(?:keres|valasz)-[0-9a-f-]{36}\.json/.test(text);

// A mark is what the user did in this browser. It is never evidence about the agent.
export function stage(mark = {}) {
  if (mark.closed) return 'closed';
  if (mark.reply) return 'reply';
  return mark.handed ? 'handed' : 'saved';
}
export const waiting = (letters, marks) => letters.filter(l => ['saved', 'reply'].includes(stage(marks[l.id])));
