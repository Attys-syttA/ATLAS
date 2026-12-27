// View preferences for the panel: harmless display choices only. They are
// never credentials, models, workspaces, roots, launch permissions, or review
// decisions, and nothing outside the view reads them.
//
// Stored as one small JSON file in the controller's private state directory,
// read through the same verified path as every other state file and replaced
// atomically (exclusive temporary file, then rename) after the state
// directory is re-checked.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PanelError, readVerifiedSync, writeExclusiveSync } from './paths.mjs';

export const PREFERENCE_VIEWS = Object.freeze(['overview', 'review', 'usage']);
export const PREFERENCE_COMPARE = Object.freeze(['side-by-side', 'overlay']);
export const DEFAULT_PREFERENCES = Object.freeze({ defaultView: 'overview', showCompletedRuns: true, compareMode: 'side-by-side' });
const VALID = {
  defaultView: (value) => PREFERENCE_VIEWS.includes(value),
  showCompletedRuns: (value) => typeof value === 'boolean',
  compareMode: (value) => PREFERENCE_COMPARE.includes(value),
};
const FILE = 'preferences.json';
const BROWSER_PREFERENCES = {
  language: { file: 'browser-preferences.json', values: ['en', 'hu'] },
  theme: { file: 'browser-theme.json', values: ['system', 'light', 'dark'] },
};
const MAX_BYTES = 4096;

// Defaults with every valid known field of `doc` applied; anything else is ignored.
export function normalizePreferences(doc) {
  const out = { ...DEFAULT_PREFERENCES };
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) return out;
  for (const [key, valid] of Object.entries(VALID)) if (Object.hasOwn(doc, key) && valid(doc[key])) out[key] = doc[key];
  return out;
}

// A requested change must name only known fields with valid values.
export function checkPreferenceSet(set) {
  if (set === null || typeof set !== 'object' || Array.isArray(set) || Object.keys(set).length === 0) {
    throw new PanelError('preferences_invalid', 'Set at least one view preference.', 400);
  }
  for (const [key, value] of Object.entries(set)) {
    if (!Object.hasOwn(VALID, key)) throw new PanelError('preferences_invalid', 'That is not a view preference.', 400);
    if (!VALID[key](value)) throw new PanelError('preferences_invalid', `The value for ${key} is not allowed.`, 400);
  }
  return set;
}

// Missing, unreadable, unsafe (symlink, oversized, not a file), or malformed
// files all read as defaults: a view preference is never worth an error.
function readDocument(stateDir, name) {
  const file = path.join(stateDir, name);
  try {
    const { data } = readVerifiedSync([stateDir], file, { exact: file, maxBytes: MAX_BYTES });
    return JSON.parse(data.toString('utf8'));
  } catch {
    return null;
  }
}

function replaceDocument(dir, name, values) {
  const tmp = path.join(dir, `.${name}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    writeExclusiveSync(tmp, `${JSON.stringify({ schemaVersion: 1, ...values })}\n`);
    fs.renameSync(tmp, path.join(dir, name));
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function readPreferences(stateDir) {
  return normalizePreferences(readDocument(stateDir, FILE));
}

export function writePreferences(controller, set) {
  checkPreferenceSet(set);
  controller.checkState();
  const dir = controller.stateDir;
  const next = { ...readPreferences(dir), ...set };
  replaceDocument(dir, FILE, next);
  return next;
}

// The browser and MCP App can write from separate processes. The browser
// owns one document per setting, so simultaneous changes cannot overwrite
// unrelated preferences and need no persistent lock.
export function readBrowserPreferences(stateDir) {
  return Object.fromEntries(Object.entries(BROWSER_PREFERENCES).map(([name, { file, values }]) => {
    const value = readDocument(stateDir, file)?.[name];
    return [name, values.includes(value) ? value : null];
  }));
}

export function writeBrowserPreference(controller, set) {
  const entries = Object.entries(set);
  if (entries.length !== 1) {
    throw new PanelError('preferences_invalid', 'Set one browser display preference at a time.', 400);
  }
  const [name, value] = entries[0];
  const setting = Object.hasOwn(BROWSER_PREFERENCES, name) ? BROWSER_PREFERENCES[name] : null;
  if (!setting?.values.includes(value)) {
    throw new PanelError('preferences_invalid', 'That browser display preference is not allowed.', 400);
  }
  const next = { [name]: value };
  controller.checkState();
  replaceDocument(controller.stateDir, setting.file, next);
  return next;
}

// Only the two display limits persist. Never store a folder grant or a thread ID.
export const THREAD_DEFAULTS = Object.freeze({ hours: 168, count: 24 });
const bounds = Object.freeze({ hours: 30 * 24, count: 100 });
const filterFile = 'thread-filter.json';
function validFilter(value) {
  return Object.entries(bounds).every(([key, max]) =>
    Number.isInteger(value?.[key]) && value[key] >= 1 && value[key] <= max);
}

export function threadFilter(directory) {
  const saved = readDocument(directory, filterFile);
  let current = saved?.schemaVersion === 1 && validFilter(saved)
    ? { hours: saved.hours, count: saved.count } : THREAD_DEFAULTS;
  return {
    get value() { return current; },
    async handle(req, send, body) {
      if (req.method === 'POST') {
        let next;
        try { next = await body(req, Object.keys(bounds)); } catch { return send(400); }
        if (!validFilter(next)) return send(400);
        try {
          // A fresh private project may not have its local settings parent yet.
          if (!fs.existsSync(directory)) {
            const parent = path.dirname(directory);
            const base = fs.existsSync(parent) ? parent : path.dirname(parent);
            if (fs.realpathSync.native(base) !== base) return send(409);
            fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
          }
          const stat = fs.lstatSync(directory);
          if (!stat.isDirectory() || stat.isSymbolicLink() ||
              (process.getuid && stat.uid !== process.getuid()) ||
              fs.realpathSync.native(directory) !== directory) return send(409);
          replaceDocument(directory, filterFile, next);
          current = Object.freeze(next);
        } catch { return send(409); }
      }
      return send(200, JSON.stringify({ ...current, defaults: THREAD_DEFAULTS, bounds }));
    }
  };
}
