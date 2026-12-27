// Private local history. Only the authenticated service supplies the owner.
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { historyPairs, validText, validAnswer, answerBytes, maxChars, contextPlan, defaultContext } from './allapot.mjs';

const check = ok => { if (!ok) throw Error('invalid'); };
const current = ok => { if (!ok) throw Error('stale_chat'); };
const cursor = n => Number.isSafeInteger(n) && n >= 0;
const pageSize = 12, listSize = 40;

export function localHistory(path) {
  const db = new DatabaseSync(path);
  try {
    db.exec(`PRAGMA foreign_keys=ON;
      PRAGMA secure_delete=ON;
      PRAGMA busy_timeout=2000;
      CREATE TABLE IF NOT EXISTS chats(
        owner TEXT NOT NULL, chat TEXT NOT NULL, title TEXT NOT NULL, revision INTEGER NOT NULL,
        updated INTEGER NOT NULL, PRIMARY KEY(owner,chat)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS recent ON chats(owner,revision DESC);
      CREATE TABLE IF NOT EXISTS memory(
        owner TEXT NOT NULL, chat TEXT NOT NULL, recent INTEGER NOT NULL, cadence INTEGER NOT NULL,
        version TEXT NOT NULL, covered INTEGER NOT NULL, summary TEXT NOT NULL CHECK(length(CAST(summary AS BLOB)) <= ${3*maxChars}),
        PRIMARY KEY(owner,chat), FOREIGN KEY(owner,chat) REFERENCES chats(owner,chat) ON DELETE CASCADE
      ) STRICT;`);
    // Migrate the original 24,000-byte constraint atomically. Preserve even
    // deleted sequence numbers: revisions protect against stale tabs.
    transaction(() => {
      const old = db.prepare("SELECT sql FROM sqlite_schema WHERE name='exchanges' AND type='table'").get()?.sql;
      const migrate = old?.includes('length(CAST(answer AS BLOB)) BETWEEN 1 AND 24000)');
      if (migrate) db.exec('ALTER TABLE exchanges RENAME TO exchanges_rc4');
      db.exec(`CREATE TABLE IF NOT EXISTS exchanges(
        seq INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, chat TEXT NOT NULL,
        question TEXT NOT NULL CHECK(length(CAST(question AS BLOB)) BETWEEN 1 AND ${3*maxChars}),
        answer TEXT NOT NULL CHECK(length(CAST(answer AS BLOB)) BETWEEN 1 AND ${answerBytes}),
        FOREIGN KEY(owner,chat) REFERENCES chats(owner,chat) ON DELETE CASCADE
      ) STRICT;`);
      if (migrate) db.exec(`
        INSERT INTO exchanges(seq,owner,chat,question,answer)
          SELECT seq,owner,chat,question,answer FROM exchanges_rc4;
        UPDATE sqlite_sequence SET seq=max(seq,coalesce(
          (SELECT seq FROM sqlite_sequence WHERE name='exchanges_rc4'),0)) WHERE name='exchanges';
        DROP TABLE exchanges_rc4;`);
      // Old rows stay unphased. RC6 inserts name their columns explicitly.
      if (!db.prepare("PRAGMA table_info(exchanges)").all().some(col => col.name === 'phase')) {
        db.exec("ALTER TABLE exchanges ADD COLUMN phase TEXT CHECK(phase IS NULL OR phase='final_answer')");
      }
      db.exec(`CREATE INDEX IF NOT EXISTS timeline ON exchanges(owner,chat,seq DESC);`);
    }, true);
  } catch (e) { db.close(); throw e; }

  function transaction(fn, write = false) {
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw error;
    }
  }
  function head(owner, chat) {
    check(typeof chat === 'string' && /^[a-f0-9-]{36}$/.test(chat));
    const row = db.prepare('SELECT revision FROM chats WHERE owner=? AND chat=?').get(owner, chat);
    current(row);
    return row.revision;
  }
  function memory(owner, chat) {
    const row = db.prepare('SELECT recent,cadence,version,covered,summary FROM memory WHERE owner=? AND chat=?').get(owner,chat);
    const { total } = db.prepare('SELECT count(*) AS total FROM exchanges WHERE owner=? AND chat=?').get(owner,chat);
    const state = { ...defaultContext, ...row, total };
    if (state.covered && !validText(state.summary)) throw Error('storage');
    contextPlan(state);
    return state;
  }
  function config(owner, chat, settings) {
    const state = chat ? memory(owner,chat) : defaultContext;
    if (settings === undefined) return { ...state, recent: historyPairs, cadence: 0 };
    check(settings && typeof settings === 'object' && Object.keys(settings).every(k => ['recent','cadence','version'].includes(k)));
    current(state.version === settings.version);
    const result = { ...state, recent: settings.recent, cadence: settings.cadence };
    contextPlan(result);
    return result;
  }
  function save(owner, chat, { recent, cadence, version, covered, summary }) {
    db.prepare(`INSERT INTO memory(owner,chat,recent,cadence,version,covered,summary) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(owner,chat) DO UPDATE SET recent=excluded.recent,cadence=excluded.cadence,
      version=excluded.version,covered=excluded.covered,summary=excluded.summary`)
      .run(owner,chat,recent,cadence,version,covered,summary);
  }
  function page(owner, chat, before, limit) {
    const rows = db.prepare(`SELECT seq,question,answer,phase FROM exchanges WHERE owner=? AND chat=?
      AND seq<? ORDER BY seq DESC LIMIT ?`).all(owner, chat, before || Number.MAX_SAFE_INTEGER, limit + 1);
    const more = rows.length > limit;
    if (more) rows.pop();
    for (const row of rows) {
      if (!validText(row.question) || !validAnswer(row.answer)) throw Error('storage');
      if (row.phase === null) delete row.phase;
    }
    return { pairs: rows.reverse(), before: more ? rows[0].seq : 0 };
  }
  return {
    list(owner, { before = 0 }) {
      check(cursor(before));
      const items = db.prepare(`SELECT chat,title,revision,updated FROM chats WHERE owner=? AND revision<?
        ORDER BY revision DESC LIMIT ?`).all(owner, before || Number.MAX_SAFE_INTEGER, listSize + 1);
      const more = items.length > listSize;
      if (more) items.pop();
      return { items, before: more ? items.at(-1).revision : 0 };
    },
    read(owner, { chat, before = 0, revision }) {
      check(cursor(before));
      return transaction(() => {
        const latest = head(owner, chat);
        if (before) current(latest === revision);
        return { chat, revision: latest, memory: memory(owner,chat), ...page(owner, chat, before, pageSize) };
      });
    },
    context(owner, chat, revision, settings, summarizing = false) {
      return transaction(() => {
        if (chat !== '' || revision !== 0) current(head(owner, chat) === revision);
        const state = config(owner, chat, settings);
        const { from, batch, full } = contextPlan(state);
        const summary = from ? state.summary : '';
        if (summarizing) {
          check(batch > 0);
          const pairs = db.prepare(`SELECT question,answer FROM exchanges WHERE owner=? AND chat=?
            ORDER BY seq LIMIT ? OFFSET ?`).all(owner,chat,batch,from);
          check(pairs.length === batch && pairs.every(p => validText(p.question) && validAnswer(p.answer)));
          return { pairs, summary };
        }
        if (batch) throw Error('summary_required');
        const pairs = full ? page(owner, chat, 0, full).pairs : [];
        current(pairs.length === full && (!full || pairs.at(-1).seq === revision));
        return { pairs, summary };
      });
    },
    remember(owner, chat, revision, settings, summary) {
      check(validText(summary) && summary.isWellFormed() && !summary.includes('\0'));
      return transaction(() => {
        current(head(owner,chat) === revision);
        const state = config(owner,chat,settings);
        const { from, batch } = contextPlan(state);
        check(batch > 0);
        const next = { ...state, version: randomUUID(), covered: from + batch, summary };
        save(owner,chat,next);
        return next;
      }, true);
    },
    append(owner, chat, revision, question, answer, settings, phase = null) {
      check(phase === null || phase === 'final_answer');
      check(validText(question) && validAnswer(answer) && question.isWellFormed() && answer.isWellFormed() && !question.includes('\0') && !answer.includes('\0'));
      return transaction(() => {
        const updated = Date.now();
        if (chat === '' && revision === 0) {
          chat = randomUUID();
          const title = Array.from(question.trim().replace(/\s+/gu, ' ')).slice(0, 64).join('');
          db.prepare('INSERT INTO chats VALUES(?,?,?,0,?)').run(owner, chat, title, updated);
        } else current(head(owner, chat) === revision);
        if (settings !== undefined) save(owner, chat, config(owner,chat,settings));
        const { lastInsertRowid: seq } = db.prepare('INSERT INTO exchanges(owner,chat,question,answer,phase) VALUES(?,?,?,?,?)')
          .run(owner, chat, question, answer, phase);
        db.prepare('UPDATE chats SET revision=?,updated=? WHERE owner=? AND chat=?').run(seq, updated, owner, chat);
        return { chat, revision: seq, answer };
      }, true);
    },
    remove(owner, { chat, revision, confirm }) {
      check(confirm === true && cursor(revision) && revision > 0 && typeof chat === 'string');
      current(db.prepare('DELETE FROM chats WHERE owner=? AND chat=? AND revision=?').run(owner, chat, revision).changes === 1);
      return { removed: true };
    },
    close() { db.close(); }
  };
}
