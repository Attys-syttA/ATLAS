import { companionRuns } from './companions.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { canonicalDirectory, readVerifiedSync } from '../src/paths.mjs';
import { DEFAULT_SESSION_LABEL, fileIdentity, workspaceKey } from '../src/session-source.mjs';
import { THREAD_DEFAULTS } from '../src/preferences.mjs';
import { recentSessions } from '../src/session-catalog.mjs';
import { SessionObserver } from '../src/sessions.mjs';
import { parseHead, projectRows } from './projekt-nezet.mjs';

export function branch(root) {
  try {
    const file = path.join(root, '.git', 'HEAD');
    if (!fs.lstatSync(path.dirname(file)).isDirectory()) return null;
    const { data } = readVerifiedSync([root], file, { exact: file, singleLink: true, maxBytes: 4096 });
    return parseHead(data.toString('utf8'))?.name ?? null;
  } catch { return null; }
}

const eventKinds = new Set(['agent.created', 'agent.started', 'agent.returned', 'agent.cancelled',
  'agent.failed', 'model.observed', 'plan.updated', 'review.accepted', 'tool.started', 'tool.finished']);
const instant = value => Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;

// Keep the standard panel shape, without passing log-derived free text to the browser.
export function statusOnly(run, name) {
  const { id, agent, label, state, errors, start, last, span, counts, total, incomplete } = run;
  const events = [];
  for (const { type, at } of run.events) {
    if (!eventKinds.has(type) || !instant(at)) continue;
    const text = type.startsWith('tool.') ? 'Tool ' + type.slice(5) : type.replaceAll('.', ' · ');
    events.push({ type, at: instant(at), text });
  }
  return { id, agent, label, state, errors, start: instant(start), last: instant(last), span, counts,
    total, incomplete, events, plan: [], children: [], repos: name ? [{ name, home: true }] : [],
    historyIndex: ['unavailable', 'unreadable'].includes(state) ? undefined : run.historyIndex };
}

const id = value => 'local-' + createHash('sha256').update(value).digest('hex').slice(0, 24);
const skip = name => name.startsWith('.') || /^(node_modules|\$RECYCLE\.BIN|System Volume Information)$/i.test(name);
const inside = (root, dir) => {
  const relative = path.relative(root, dir);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep);
};

// Check lexical scope before any filesystem lookup. Never follow a junction
// or let a different directory inherit a previous grant at the same path.
function verified(dir, root) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir) || dir.includes('\0') ||
      dir.split(/[\\/]/).includes('..') || (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(dir))) return null;
  const full = path.resolve(dir);
  if (root && (!inside(root, full) || (full !== root && path.relative(root, full).split(path.sep).some(skip)))) return null;
  const real = canonicalDirectory(full);
  if (!real || workspaceKey(real) !== workspaceKey(full) || (root && !inside(root, real))) return null;
  return real;
}

function identity(folder) {
  const stat = fs.lstatSync(folder, { bigint: true });
  if (!stat.isDirectory() || !stat.ino) throw Error('directory');
  return fileIdentity(stat);
}

// Only examine visible children of the grant.
// Also support granting one repository directly. Never follow a gitdir file.
function repositories(root) {
  const list = [];
  let limited = false;
  function add(dir, name) {
    try {
      if (verified(dir, root) !== dir) return;
      const git = fs.lstatSync(path.join(dir, '.git'), { throwIfNoEntry: false });
      if (git?.isDirectory() || git?.isFile()) {
        list.push({ dir, name, branch: git.isDirectory() ? branch(dir) : null });
      }
    } catch { limited = true; }
  }
  const children = fs.readdirSync(root, { withFileTypes: true });
  for (const entry of children) {
    if (!entry.isDirectory() || skip(entry.name) || !/^[^\\/:*?"<>|\0-\x1f]{1,120}$/.test(entry.name) || /[. ]$/.test(entry.name)) continue;
    add(path.join(root, entry.name), entry.name);
  }
  // A workspace can itself be versioned. Only use it as a standalone repo
  // if it does not serve as a container for other repositories.
  if (!list.length) add(root, path.basename(root));
  list.sort((a, b) => a.name.localeCompare(b.name, 'hu'));
  return { list: list.slice(0, 200), limited: limited || list.length > 200 };
}

const plain = t => t.replace(/file:\/\/\/[^\s"']+/g, u => { try { return decodeURIComponent(u.slice(process.platform === 'win32' ? 8 : 7)); } catch { return u; } }).replace(/[\\/]+/g, '/');
const quote = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Finds the names of the repositories in a command: as a full path, or as a relative one if the thread runs in their folder.
function mentions(root, names) {
  if (!names.length) return () => [];
  const any = [...names].sort((a, b) => b.length - a.length).map(quote).join('|'), base = quote(plain(root).replace(/\/$/, ''));
  const full = new RegExp(`(?<![\\w.-])${base}/(${any})(?![\\w.-])`, 'gi');
  const near = new RegExp(`(?:^|[\\s"'\`=(,;\\[{])(?:\\./)?(${any})(?=/[\\w.*-])|(?:\\s-C|\\b(?:cd|Set-Location|Push-Location|Join-Path)(?:\\s+-\\w+)*(?:\\s+[$\\w]+)?)\\s+["'\`]?(?:\\./)?(${any})(?![\\w.-])`, 'gi');
  const key = name => process.platform === 'win32' ? name.toLowerCase() : name;
  const proper = new Map(names.map(n => [key(n), n]));
  return (text, inRoot) => {
    const t = plain(text);
    return [...new Set([...t.matchAll(full), ...(inRoot ? t.matchAll(near) : [])].map(m => proper.get(key(m[1] ?? m[2]))).filter(Boolean))];
  };
}
const said = x => typeof x === 'string' ? x : x ? JSON.stringify(x) : '';
// The part of a log entry that names what Codex did. The output of a command and the contents of a file are never looked at.
function touched(e) {
  const p = e?.payload, i = p?.item;
  if (!p) return '';
  if (e?.type === 'response_item') return p?.type === 'custom_tool_call' ? said(p.input) : p?.type === 'function_call' ? said(p.arguments) : p?.type === 'local_shell_call' ? said(p.action) : '';
  if (p?.type === 'mcp_tool_call_end') return said(p.invocation?.arguments);
  if (p?.type !== 'item_completed') return '';
  if (i?.type === 'CommandExecution') return said(i.cwd) + ' ' + (Array.isArray(i.command) ? i.command.join(' ') : said(i.command));
  return i?.type === 'FileChange' ? (Array.isArray(i.changes) ? i.changes.map(c => said(c?.path)) : Object.keys(i.changes ?? {})).join(' ') : '';
}

// The existing verified tail supplies complete records. Only counters and
// timestamps for names from the current grant survive the callback.
function trackPlaces(find, near) {
  const places = new Map();
  return {
    places,
    record(event) {
      const input = touched(event);
      if (!input) return;
      for (const name of find(input, near)) {
        places.set(name, { name, calls: (places.get(name)?.calls ?? 0) + 1, last: instant(event.timestamp) });
      }
    }
  };
}

export function discovery(folder, env = process.env, companions = false) {
  const root = verified(folder);
  if (!root || root === path.parse(root).root) throw Error('folder');
  const pin = identity(root), observer = new SessionObserver(env);
  let companionTime = 0, companionRows = [], companionFilter;
  let live = true, inventory, find, checkedAt = 0;
  function current() {
    try { return live && verified(root) === root && identity(root) === pin; }
    catch { return false; }
  }
  async function snapshot(refresh = false, filter = THREAD_DEFAULTS) {
    if (!current()) throw Error('revoked');
    // Avoid repeating the directory listing on every activity tick. Revalidate each
    // listed directory before returning a cached name, even between scans.
    if (refresh || !inventory || Date.now() - checkedAt >= 10000 ||
        inventory.list.some(repo => verified(repo.dir, root) !== repo.dir)) {
      const next = repositories(root);
      if (!inventory || next.list.length !== inventory.list.length ||
          next.list.some((r, i) => r.dir !== inventory.list[i].dir)) {
        find = mentions(root, next.list.filter(r => r.dir !== root).map(r => r.name));
        observer.tails.clear();
      }
      inventory = next;
      checkedAt = Date.now();
    }
    const { list, limited } = inventory;
    if (!current()) throw Error('revoked');
    const { rows, coverage } = await recentSessions(env, cwd => verified(cwd, root), current, filter.hours);
    if (!current()) throw Error('revoked');
    const workspaces = new Map(), sessions = [], owners = new Map(), seen = new Set();
    const ambiguous = new Set();
    for (const { id } of rows) {
      if (seen.has(id)) ambiguous.add(id);
      seen.add(id);
    }
    for (const row of rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
      const dir = verified(row.cwd, root);
      if (!dir || ambiguous.has(row.id)) continue;
      const key = id(dir), session = id(row.id);
      workspaces.set(key, { id: key, label: path.basename(dir), root: dir });
      sessions.push({ id: session, workspace: key, file: row.file, details: false,
        label: DEFAULT_SESSION_LABEL, pinnedId: row.id, pinnedFile: row.fileIdentity,
        track: () => trackPlaces(find, workspaceKey(dir) === workspaceKey(root)) });
      owners.set(session, list.find(repo => inside(repo.dir, dir))?.name);
    }
    const entries = sessions.slice(0, filter.count);
    const spaces = [...new Set(entries.map(entry => workspaces.get(entry.workspace)))];
    const runs = await observer.snapshot(entries, spaces, () => new Date());
    if (!current() || [...spaces.map(w => w.root), ...list.map(r => r.dir)].some(d => verified(d, root) !== d)) throw Error('changed');
    const readable = runs.filter(r => !observer.tails.get(r.id)?.tail.error);
    const projects = projectRows({ workspaces: spaces, runs: readable,
      reviews: [], workspaceRoutes: Object.fromEntries(spaces.map(w => [w.id, []])) },
      { hiddenSessions: {}, sessionLabels: {}, workspaceLabels: {} }, observer.tails);
    for (const project of projects) project.runs = project.runs.map(run => {
      const home = owners.get(run.id), result = statusOnly(run, home);
      const places = observer.tails.get(run.id)?.tracker?.places;
      if (places) {
        if (home && places.has(home)) Object.assign(result.repos[0], places.get(home));
        result.repos.push(...[...places.values()].filter(r => r.name !== home)
          .sort((a, b) => b.calls - a.calls || a.name.localeCompare(b.name, 'hu')));
      }
      return result;
    });
    if (companions) {
      if (refresh || companionFilter !== filter || Date.now()-companionTime >= 10000) {
        companionRows = companionRuns(root,list,env,filter,verified,id);
        companionTime = Date.now();
        companionFilter = filter;
      }
      if (!current()) throw Error('revoked');
      const visible = companionRows.filter(run => run.repos.every(r => list.some(p =>
        p.name === r.name && verified(p.dir,root) === p.dir)));
      if (visible.length) projects.push({id:id('observers:'+root),label:path.basename(root),runs:visible,reviews:[]});
    }
    return { projects, reports: [], repos: list.map(({ name, branch }) => ({ name, branch })),
      limited: limited || !!coverage.reason || !!coverage.skipped || !!ambiguous.size || readable.length !== sessions.length,
      folder: path.basename(root), companions };
  }
  return { snapshot, close() { live = false; observer.tails.clear(); } };
}
