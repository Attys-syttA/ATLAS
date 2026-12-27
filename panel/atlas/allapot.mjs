// The preview selects its language before other modules create labels.
// The main panel can still use the same files on a running, older asset server.
const root = globalThis.document?.documentElement;
const bilingual = root?.hasAttribute?.('data-preview');
if (bilingual) {
  const request = new URLSearchParams(location.search).get('lang');
  let saved;
  try { saved = localStorage.getItem('atlas.language'); } catch { /* Optional. */ }
  root.lang = (request ?? saved ?? globalThis.navigator?.language?.split('-')[0]) === 'en' ? 'en' : 'hu';
  try { localStorage.setItem('atlas.language', root.lang); } catch { /* Optional. */ }
}
const language = root?.lang === 'en' ? 'en' : 'hu';
export const uiLocale = language === 'en' ? 'en-GB' : 'hu-HU';
const catalog = bilingual ? await import('./szotar.mjs') : null;
export const tr = (key, values) => {
  const pattern = catalog ? catalog.translate(key, language, values?.n) : key;
  return values ? pattern.replace(/\{(\w+)\}/g, (token, k) => Object.hasOwn(values, k) ? String(values[k]) : token) : pattern;
};
// The short status text a user can copy or attach. No log text, no message text and no DOM here.
// Shared browser/server Responses contract. No transport, credentials or agent state.
export const apiModels = Object.freeze(['gpt-6.3-astra', 'gpt-6.2-sol']);
export const historyPairs = 6;
// The paid API keeps its separate six-exchange contract.
export const recentOptions = Object.freeze([2,4,historyPairs,8,12]);
export const cadenceOptions = Object.freeze([0,1,4]);
export const defaultContext = Object.freeze({ recent: historyPairs, cadence: 4, version: '', covered: 0, total: 0, summary: '' });
export function contextPlan({ total, covered, recent, cadence }) {
  if (!recentOptions.includes(recent) || !cadenceOptions.includes(cadence) ||
      !Number.isSafeInteger(total) || !Number.isSafeInteger(covered) || covered < 0 || total < covered) throw Error('invalid');
  const target = Math.max(0, total - recent);
  // A wider window can overlap the old summary. Rebuild only from original exchanges.
  const from = cadence && covered <= target ? covered : 0;
  const gap = target - from;
  const due = !!cadence && gap >= (from ? cadence : 1);
  const batch = due ? Math.min(gap, historyPairs) : 0;
  return { from, batch, remaining: due && gap - batch >= cadence ? gap - batch : 0,
    full: cadence ? total - from - batch : total - target, omitted: cadence ? 0 : target };
}
export const maxChars = 8000;
export const validText = s => typeof s === 'string' && s.length <= maxChars && s.trim().length > 0;
// The user's draft stays short. Assistant messages have a separate UTF-8 byte budget.
// Per ChatGPT provider operation, including the optional summary.
export const planDeadlineMs = 15 * 60_000;
export const answerBytes = 2 ** 20;
export const validAnswer = s => typeof s === 'string' && s.length <= answerBytes &&
  s.trim().length > 0 && !s.includes('\0') && s.isWellFormed() && new TextEncoder().encode(s).length <= answerBytes;
export function apiRequest(model, pairs, draft) {
  if (!apiModels.includes(model)) throw Error('invalid_request');
  return { model, input: conversationInput(pairs, draft), store: false, service_tier: 'default', max_output_tokens: 1024 };
}
export function conversationInput(pairs, draft, limit = historyPairs) {
  if (!Array.isArray(pairs) || !validText(draft)) throw Error('invalid_request');
  const input = [];
  for (const pair of pairs.slice(-limit)) {
    if (!validText(pair?.question) || !validAnswer(pair?.answer)) throw Error('invalid_history');
    const assistant = { role: 'assistant', content: pair.answer };
    if (pair.phase != null) {
      if (pair.phase !== 'final_answer') throw Error('invalid_history');
      assistant.phase = pair.phase;
    }
    input.push({ role: 'user', content: pair.question }, assistant);
  }
  input.push({ role: 'user', content: draft });
  return input;
}

// Keep the original text-only interface for the local preview and other callers.
export function apiAnswer(response) {
  return apiReply(response)?.answer ?? null;
}

export function apiReply(response) {
  if (response?.status !== 'completed' || response.error || !Array.isArray(response.output)) return null;
  const plain = [];
  let final, commentary = false;
  for (const m of response.output) {
    if (m?.type === 'reasoning') continue;
    if (m?.type !== 'message' || m.role !== 'assistant' || m.status !== 'completed' ||
        !Array.isArray(m.content) || !m.content.length ||
        !m.content.every(p => p?.type === 'output_text' && typeof p.text === 'string')) return null;
    const text = m.content.map(p => p.text).join('\n');
    if (!validAnswer(text)) return null;
    if (m.phase == null) plain.push(text);
    else if (m.phase === 'commentary') commentary = true;
    else if (m.phase === 'final_answer' && final === undefined) final = text;
    else return null;
  }
  // A preamble alone is not a completed answer. Legacy models omit phase entirely.
  if (final !== undefined) return { answer: final, phase: 'final_answer' };
  if (commentary) return null;
  const answer = plain.join('\n');
  return validAnswer(answer) ? { answer } : null;
}

// The short status text a user can copy or attach. No log text, no message text and no DOM here.
export const loading = r => (r.errors ?? []).some(e => e.includes('Loading earlier'));
const kinds = { 'agent.started': tr('új kör indult'), 'agent.returned': tr('a kör véget ért'), 'agent.cancelled': tr('a kör megszakadt'), 'agent.failed': tr('a kör hibával állt le'),
  'tool.started': tr('eszközhasználat indult'), 'tool.finished': tr('eszközhasználat véget ért'), 'plan.updated': tr('a terv frissült') };
export const FRESH = 15_000;
const when = t => new Date(t).toLocaleString(uiLocale, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const line = text => String(text).replace(/\s+/g, ' ').trim().slice(0, 120);

// `source` describes the panel's own reading: when it last succeeded and why the latest one failed.
export function statusText(run, source, { now = Date.now(), label, errorText = e => e } = {}) {
  const current = !source.problem && Number.isFinite(source.readAt) && now - source.readAt <= FRESH;
  const waits = current && run && loading(run);
  const known = current && run && !waits;
  const missing = !current ? tr('nem ellenőrizhető') : waits ? tr('még tölt, nem ismert') : tr('nem ismert');
  const event = known && run.last && Number.isFinite(Date.parse(run.last)) ? run.last : null;
  const kind = event && run.events?.[0]?.at === event ? kinds[run.events[0].type] : null;
  const faults = known ? [...run.errors.map(errorText), run.failure].filter(Boolean) : [];
  const skipped = (source.notes ?? []).filter(n => n.kind === 'skipped').map(n => tr('kimaradt, mert nem olvasható: ') + line(n.label));
  const fault = source.problem ? source.problem : !current ? tr('még nem ellenőrizhető, nincs friss olvasás') :
    [...faults, ...skipped].map(line).join(' · ') || (waits ? tr('még nem ellenőrizhető, a napló betöltése tart') : 'nincs');
  return [tr('CoC-állapot'),
    (current ? tr('A panel ekkor olvasta: ') : tr('Az utolsó sikeres olvasás: ')) + (Number.isFinite(source.readAt) ? when(source.readAt) : tr('még nem volt')),
    ...(run ? [tr('Szál: ') + line(run.label),
      tr('Codex-szálazonosító: ') + (current && run.thread ? run.thread : tr('nem igazolt')),
      tr('Állapot: ') + (known ? label(run) : missing),
      tr('Modell: ') + (known ? run.model ? line(run.model) : tr('nem ismert') : missing),
      tr('Utolsó Codex-esemény: ') + (event ? when(event) + (kind ? ', ' + kind : '') : missing)] : [tr('Szál: nincs kiválasztva')]),
    tr('Panelhiba: ') + fault].join('\n');
}
// Adds to the end. The text already written is returned unchanged in front of it.
export const appended = (draft, text) => draft.trim() ? draft.replace(/\s+$/, '') + '\n\n' + text : text;

// Plain text of a chat, in its own order. `picked` limits it to some messages. Every gap is named, so a cut answer never looks whole.
export function transcript({ name, messages, picked, why = () => '' }) {
  const day = t => new Date(t).toLocaleDateString(uiLocale), clock = t => new Date(t).toLocaleTimeString(uiLocale, { hour: '2-digit', minute: '2-digit' });
  const rows = messages.filter(m => !picked || picked.has(m.id));
  if (!rows.length) return '';
  const parts = rows.map(m => {
    if (m.from === 'note') return '[' + clock(m.at) + ' · ' + m.text + ']';
    const state = m.from === 'user' ? '' : m.state === 'working' ? tr('[A válasz a másoláskor még készült.]') : m.state === 'failed' ? '[' + (m.text ? tr('A válasz nem teljes. ') : '') + why(m) + ']' : '';
    return (m.from === 'user' ? tr('Én') : name) + ' · ' + clock(m.at) + '\n' + [m.text.trim(), state].filter(Boolean).join('\n');
  });
  return tr('Beszélgetés: ') + name + ' · ' + day(rows[0].at) + (picked ? tr(' · kijelölt üzenetek') : '') + '\n\n' + parts.join('\n\n') + '\n';
}

// The messages of a Codex thread that the user picked, ready to be put under a message.
export function excerpt({ id, label, total }, rows) {
  const at = t => Number.isFinite(Date.parse(t)) ? new Date(t).toLocaleString(uiLocale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : tr('ismeretlen idő');
  return [tr('Részlet egy Codex-szálból'), tr('Szál: ') + line(label), tr('Codex-szálazonosító: ') + id, tr('Kiválasztva: {n} üzenet, összesen {total} van', { n: rows.length, total }),
    ...rows.map(m => '\n[' + at(m.at) + ' · ' + (m.from === 'user' ? tr('Én a Codexnek') : m.from === 'handed' ? tr('Átadott kérés a Codexnek') : m.note ? tr('Codex, közbenső jegyzet') : 'Codex') + ']\n' + m.text), tr('\n[A részlet vége]')].join('\n');
}
