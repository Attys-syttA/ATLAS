import { tr, uiLocale } from './allapot.mjs';
// The two choices above every page: the repository, and a Codex thread in it. Only what the readings say is arranged here.
// A repository is chosen by its own name. Other folders and threads without a proven repository have their own places.
const at = t => Date.parse(t ?? '') || 0;
const codex = r => r.agent === 'Codex';
// A local session key can be reused. A report must also belong to the verified thread.
export function reportScope(runs, reports, session, pinnedThread) {
  const targets = new Map(runs.filter(r => codex(r) && r.thread &&
    (!session || (r.id === session && r.thread === pinnedThread))).map(r => [r.id, r]));
  return {
    target: targets.get(session),
    rows: reports?.filter(r => targets.has(r.key) && targets.get(r.key).thread === r.thread)
  };
}
const UNNAMED = 'Codex session';
// The latest first. What still runs has the latest record by itself; a run without any time comes last.
export const newest = runs => [...runs].sort((a, b) => (at(b.last) || at(b.end) || at(b.start)) - (at(a.last) || at(a.end) || at(a.start)));
export const threadName = r => r.label === UNNAMED ? tr('Névtelen szál') : r.label;

// Every registered folder together. A run that could belong to more folders is there only once.
export function whole(projects) {
  const once = lists => [...new Map(lists.flat().map(x => [x.id, x])).values()];
  return { runs: once(projects.map(p => p.runs)), reviews: once(projects.map(p => p.reviews ?? [])), availability: projects.map(p => p.availability).find(a => a === 'available-unverified') ?? projects[0]?.availability };
}
const belongs = (r, key) => key === '' || (key === 'nincs' ? !r.place && Array.isArray(r.repos) && !r.repos.length : key.startsWith('mas:') ? r.place === key.slice(4) : (r.repos ?? []).some(x => 'repo:' + x.name === key));
// The chosen threads with everything that they started. A running helper whose thread is not sure stays visible
// wherever it may belong, because its card says that it is not sure.
export function within(all, key, session = '') {
  if (!key && !session) return all;
  const ids = new Set(all.runs.filter(r => (codex(r) || (!session && r.standalone)) && belongs(r, key) && (!session || r.id === session)).map(r => r.id));
  for (let n = -1; n !== ids.size;) {
    n = ids.size;
    for (const r of all.runs) if (ids.has(r.parent) || (r.loose && r.maybe && (!r.maybe.length || r.maybe.some(id => ids.has(id))))) ids.add(r.id);
  }
  return { ...all, runs: all.runs.filter(r => ids.has(r.id)), reviews: all.reviews.filter(r => ids.has(r.run)) };
}
// The repositories in the order of the latest Codex work in them, then the other folders, then those without a known thread.
export function repoGroups(all, repos) {
  const threads = all.runs.filter(codex), count = n => tr('{n} szál', { n }), rows = key => threads.filter(r => belongs(r, key));
  const last = name => Math.max(0, ...threads.flatMap(r => (r.repos ?? []).filter(x => x.name === name).map(x => at(x.last ?? r.last))));
  const used = repos.filter(r => rows('repo:' + r.name).length).sort((a, b) => last(b.name) - last(a.name) || a.name.localeCompare(b.name, uiLocale)), free = repos.filter(r => !used.includes(r));
  const others = [...new Set(threads.map(r => r.place).filter(Boolean))].sort((a, b) => a.localeCompare(b, uiLocale)), none = rows('nincs').length;
  return [
    { label: '', options: [{ id: '', label: tr('Minden repó') }] },
    { label: tr('Itt dolgozott a Codex'), options: used.map(r => ({ id: 'repo:' + r.name, label: r.name + ' · ' + count(rows('repo:' + r.name).length) })) },
    { label: tr('Máshol'), options: [...others.map(o => ({ id: 'mas:' + o, label: o + tr(' mappa · ') + count(rows('mas:' + o).length) })), ...(none ? [{ id: 'nincs', label: tr('Nem köthető repóhoz · ') + count(none) }] : [])] },
    { label: tr('Nincs hozzá ismert Codex-szál'), options: free.map(r => ({ id: 'repo:' + r.name, label: r.name })) }
  ].filter(g => g.options.length);
}
export const mainly = (r, name) => { const list = r.repos ?? [], own = list.find(x => x.name === name); return own.home || (!list.some(x => x.home) && own.calls === Math.max(...list.map(x => x.calls))); };
export function threadGroups(all, key, when) {
  const list = all.runs.filter(r => codex(r) && belongs(r, key)).sort((a, b) => at(b.last) - at(a.last)), name = key.startsWith('repo:') && key.slice(5);
  const text = r => threadName(r) + (r.last ? ' · ' + when(r.last) : ''), option = r => ({ id: r.id, label: text(r) + (list.some(x => x !== r && text(x) === text(r)) ? ' · ' + (r.thread ?? r.claimed ?? r.id).slice(-6) : '') });
  const first = { label: '', options: [{ id: '', label: tr('Minden szál') }] };
  if (!name) return [first, { label: '', options: list.map(option) }];
  return [first, { label: tr('Leginkább itt dolgozott'), options: list.filter(r => mainly(r, name)).map(option) }, { label: tr('Ezt a repót is érintette'), options: list.filter(r => !mainly(r, name)).map(option) }].filter(g => g.options.length);
}
// What the page says about the repositories of one thread. The number is how many of its commands or changes named it.
export function repoText(r) {
  if (r.place && !r.repos?.length) return r.place + tr(' mappa');
  if (!r.repos) return tr('Most nem ellenőrizhető');
  return (r.place ? [r.place + tr(' mappa')] : []).concat(r.repos.map(x => x.name + (x.calls ? ' (' + tr('{n} művelet', { n: x.calls }) + ')' : ''))).join(', ') || tr('Nem köthető repóhoz');
}

// The sidebar tracks visits, the overview tracks unresolved items. Never persist their contents.
export function decisionItems(reviews, rows) {
  const reportStates = ['question', 'desktop', 'unverified', 'waiting', 'interactive', 'unknown', 'failed'];
  return [
    ...reviews.filter(r => r.state === 'ready_for_review').map(r => ({
      key: JSON.stringify(['review', r.id, r.revision]), title: r.title
    })),
    ...(rows ?? []).filter(r => reportStates.includes(r.state)).map(r => ({
      key: JSON.stringify(['report', r.thread, r.turn, r.revision, r.state]), title: r.label,
      report: r.state === 'waiting'
    }))
  ];
}

export function visitTracker() {
  const seen = new Map();
  return (page, keys, visible = []) => {
    const current = new Set(keys);
    const read = new Set(visible);
    for (const key of seen.get(page) ?? []) if (current.has(key)) read.add(key);
    seen.set(page, read);
    return [...current].filter(key => !read.has(key)).length;
  };
}
