import test from 'node:test';
import { decisionItems, visitTracker } from '../atlas/valaszto.mjs';
import { actionHints, navSymbol, agentSymbol, agents as spriteAgents, names as pages } from '../atlas/view.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { connectSession } from '../src/connect.mjs';
import { registered } from '../atlas/atlas.mjs';
import { preview } from '../atlas/bemutato.mjs';
import { workspace } from '../atlas/sajat.mjs';
import { chapterHints, marks, parse } from '../atlas/sugo.mjs';
import { translate } from '../atlas/szotar.mjs';
import { publicFiles } from '../atlas/felulet.mjs';

function folder(t) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-test-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

function request(web, route, { token = web.token, method = 'GET', language = 'en-US,en;q=0.9' } = {}) {
  return fetch(web.origin + route, { method, headers: {
    Origin: web.origin, Authorization: 'Bearer ' + token, 'Accept-Language': language, 'Content-Type': 'application/json',
  } });
}

test('live ATLAS and legacy bookmarks open the same dashboard without sample data', async t => {
  const root = folder(t);
  const dir = path.join(root, 'work');
  const config = path.join(root, 'panel.json');
  fs.mkdirSync(dir);
  fs.mkdirSync(path.join(root, 'state'));
  fs.writeFileSync(config, JSON.stringify({
    schemaVersion: 1, stateDir: path.join(root, 'state'), launch: { enabled: false },
    workspaces: [{ id: 'alpha', label: 'Alpha', root: dir }],
  }));
  const web = await registered(config);
  t.after(web.close);
  assert.match(await (await request(web, '/')).text(), /data-registered/);
  assert.match(await (await request(web, '/control')).text(), /data-registered/);
  for (const route of ['/api/atlas', '/api/state']) {
    assert.equal((await request(web, route, { token: 'wrong' })).status, 401);
  }
  const result = await (await request(web, '/api/atlas')).json();
  assert.deepEqual(result.projects.map(p => p.id), ['alpha']);
  assert.deepEqual(result.reports, []);
  const core = await (await request(web, '/api/state')).json();
  assert.equal(core.workspaces[0].id, 'alpha');
  assert.equal(core.launchEnabled, false);
  assert.equal((await request(web, '/api/launch', { method: 'POST', token: 'wrong' })).status, 401);
});

test('a registered session reaches the live overview without exposing the source path', async t => {
  const root = folder(t), configPath = path.join(root, 'panel.json');
  const dir = path.join(root, 'work'), file = path.join(root, 'example.jsonl');
  fs.mkdirSync(dir);
  const row = (type, payload) => JSON.stringify({ type, payload, timestamp: '2026-10-02T00:00:00Z' }) + '\n';
  fs.writeFileSync(file, row('session_meta', { id: 'test-thread', cwd: dir, source: 'cli' }) +
    row('event_msg', { type: 'task_started' }) + row('compacted', { message: 'Older summary' }));
  connectSession({ workspace: dir, file, configPath, details: false, label: 'Test session' });
  const historyDir = path.join(root, 'history');
  const web = await registered(configPath, { historyDir });
  t.after(web.close);
  const response = await request(web, '/api/atlas');
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.projects[0].runs[0].label, 'Test session');
  assert.equal(data.projects[0].runs[0].repos[0].name, data.repos[0].name);
  assert.ok(!JSON.stringify(data).includes('example.jsonl'));
  assert.equal(data.projects[0].runs[0].historyIndex.retained, 1);
  assert.equal(fs.readdirSync(historyDir).filter(name => name.endsWith('.idx')).length, 1);
  fs.appendFileSync(file, row('compacted', { message: 'New summary' }));
  const reopened = await registered(configPath, { historyDir });
  t.after(reopened.close);
  const updated = await (await request(reopened, '/api/atlas')).json();
  assert.equal(updated.projects[0].runs[0].historyIndex.retained, 2);
  assert.doesNotMatch(JSON.stringify(updated), /Older summary|New summary|example\.jsonl/);
});

test('launcher tickets expire upon first use and cannot read state directly', async t => {
  const web = await preview();
  t.after(web.close);
  const link = new URL(web.launchURL());
  assert.ok(!link.href.includes(web.token));
  const token = new URLSearchParams(link.hash.slice(1)).get('ticket');
  assert.equal((await request(web, '/api/state', { token })).status, 401);
  const exchange = () => request(web, '/api/entry', { method: 'POST', token });
  assert.equal((await (await exchange()).json()).token, web.token);
  assert.equal((await exchange()).status, 401);
});

test('release profiles isolate controls, user files and mail', async t => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, 'example.md'), 'not served');
  for (const web of [await workspace(dir), await preview()]) {
    t.after(web.close);
    assert.equal((await request(web, '/control')).status, 404);
    assert.equal((await request(web, '/example.md')).status, 404);
    assert.equal((await request(web, '/api/launch', { method: 'POST' })).status, 403);
    assert.equal((await request(web, '/api/atlas')).status, 403);
    const state = await (await request(web, '/api/state')).json();
    if (state.projects[0].id === 'selected') {
      assert.deepEqual((await (await request(web, '/api/posta/list')).json()).letters, []);
    } else {
      assert.equal(state.projects[0].id, 'demo');
      assert.equal(state.repos[0].branch, 'main');
      assert.notEqual(state.repos[0].name, (await (await request(web, '/api/state', { language: 'hu' })).json()).repos[0].name);
    }
  }
  assert.deepEqual(fs.readdirSync(dir), ['example.md']);
});

test('the public header keeps the edition, appearance and help together outside the scroll area', () => {
  const html = fs.readFileSync(new URL('../atlas/index.html', import.meta.url), 'utf8');
  const corner = html.slice(html.indexOf('<div class="corner">'), html.indexOf('<header id="pagebar">'));
  assert.match(corner, /<span id="edition">Control Panel<\/span>/);
  assert.doesNotMatch(corner, /Private/);
  for (const id of ['look', 'help', 'pageTitle', 'pageSum', 'pagebar', 'connection']) {
    assert.equal(html.split('id="' + id + '"').length, 2, id);
  }
  assert.match(corner, /id="look"/);
  assert.match(corner, /id="help"[^>]+aria-keyshortcuts="F1"/);
  assert.ok(html.indexOf('id="pagebar"') < html.indexOf('id="scroll"'));
});

test('both help files and all browser assets ship with the core version and icon', () => {
  const read = file => fs.readFileSync(new URL('../atlas/' + file, import.meta.url), 'utf8');
  const headings = file => [...read(file).matchAll(/^## .+?\{#([\w-]+)\}/gm)].map(m => m[1]);
  assert.equal(headings('sugo.en.md').length, 21);
  assert.ok(headings('sugo.md').includes('codexben'));
  assert.deepEqual(headings('sugo.md'), headings('sugo.en.md'));
  assert.ok(read('index.html').includes('<small>' + read('../../VERSION').trim() + '</small>'));
  assert.equal(read('ikonok/atlas.svg'), read('../src/ui/icon.svg'));
  for (const asset of publicFiles()) assert.ok(read(asset).length > 0, asset);
});

test('illustrated help covers public modes and ships complete image pairs', async t => {
  const web = await preview();
  t.after(web.close);
  const sizes = await (await request(web, '/sugo-kepek.json')).json();
  const names = Object.keys(sizes).sort();
  assert.ok(names.includes('tervkigyo') && names.includes('bovitmenyek'));
  assert.equal(translate('olvasta', 'en'), 'read');
  const files = [];
  for (const lang of ['hu', 'en']) {
    const guide = await (await request(web, lang === 'hu' ? '/sugo.md' : '/sugo.en.md')).text();
    assert.doesNotMatch(guide, /ATLAS Private|atlas-private|private-addons|47832/i);
    assert.match(guide, /ATLAS Control Panel/);
    assert.match(guide, /T3 Code/);
    const chapters = parse(guide).flatMap(g => g.sections);
    const pictures = chapters.flatMap(s => s.blocks).filter(b => b.kind === 'fig').map(b => b.name);
    assert.deepEqual(pictures, marks(guide).pictures);
    assert.deepEqual(pictures.sort(), names);
    for (const link of marks(guide).links) assert.ok(chapters.some(c => c.id === link), link);
    for (const name of names) {
      const file = 'sugo-kepek/' + name + '.' + lang + '.webp';
      files.push(file);
      assert.ok(sizes[name][lang].every(n => Number.isInteger(n) && n > 0));
      const response = await request(web, '/' + file);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /^image\/webp/);
      const data = Buffer.from(await response.arrayBuffer());
      assert.equal(data.toString('ascii', 8, 12), 'WEBP');
      assert.doesNotMatch(data.toString('latin1'), /EXIF|XMP /);
    }
  }
  assert.deepEqual(publicFiles().filter(f => f.startsWith('sugo-kepek/')).sort(), files.sort());
  assert.equal((await request(web, '/sugo-kepek/unknown.hu.webp')).status, 404);
});

test('guide comments preserve boundaries and hide annotations from both readers', () => {
  const guide = '# Súgó\r\n## Help {#home}\r\nA<!-- note -->B\r\n<!-- [[hidden]]\n{{hidden}} -->\n'
    + '[[Menü]]<!-- one --><!-- two -->[Help](#home) {{verzió}}\n<!-- unfinished\n## Next {#next}';
  assert.equal(parse(guide)[0].sections[0].blocks[0].text, 'A B');
  assert.equal(parse(guide)[0].sections[1].id, 'next');
  const found = marks(guide);
  assert.deepEqual(found.labels, ['Menü']);
  assert.deepEqual(found.links, ['home']);
  assert.deepEqual(found.live, ['verzió']);
  assert.deepEqual(marks('[<!-- split -->[label]]').labels, []);
  assert.deepEqual(parse('<!-- comment -->'), []);
  assert.deepEqual(marks('<!--\n![skip](chat)\n-->\n![show](home)<!-- note -->').pictures, ['home']);
});

test('each theme resolves to local SVG symbols and unknown keys have fixed fallbacks', () => {
  const html = fs.readFileSync(new URL('../atlas/index.html', import.meta.url), 'utf8');
  for (const set of ['line', 'cut', 'solid', 'pixel']) {
    for (const page of [...Object.keys(pages), 'logo']) {
      const expected = '#at-' + (page === 'logo' && set !== 'pixel' ? 'line' : set) + '-' + page;
      assert.equal(navSymbol(set, page), expected);
      assert.ok(html.includes('id="' + expected.slice(1) + '"'), expected);
    }
  }
  assert.equal(navSymbol('unknown', 'home'), '#at-line-home');
  assert.equal(navSymbol('pixel', 'constructor'), '#at-pixel-logo');
  const spriteIds = [...html.matchAll(/id="(ik-[^"]+)"/g)].map(m => '#' + m[1]);
  assert.deepEqual(spriteIds.sort(), spriteAgents.map(agentSymbol).sort());
  for (const agent of spriteAgents) {
    assert.equal(agentSymbol(agent), '#ik-' + agent.toLowerCase());
    assert.ok(html.includes('id="' + agentSymbol(agent).slice(1) + '"'));
  }
  assert.equal(agentSymbol('other'), null);
});

test('folder discovery is explicit, bounded by cwd, read only and revocable', async t => {
  const base = folder(t), root = path.join(base, 'work'), other = root + '-sibling';
  const repo = path.join(root, 'project'), empty = path.join(root, 'empty');
  const home = path.join(base, 'home'), config = path.join(base, 'panel.json');
  for (const dir of [root, repo, empty, other, path.join(root, '.hidden'), path.join(root, 'group', 'nested'), path.join(repo, 'nested')]) fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
  const doc = JSON.stringify({ schemaVersion: 1, stateDir: path.join(base, 'state'),
    workspaces: [{ id: 'outside', root: other, label: 'OTHER_PROFILE' }] });
  fs.writeFileSync(config, doc);
  const env = { CODEX_HOME: home, LOCALAPPDATA: base, CRACK_PANEL_CONFIG: config };
  const day = new Date().toISOString().slice(0, 10);
  function seed(n, cwd, source = 'cli') {
    const id = '11111111-2222-4333-8444-' + String(n).padStart(12, '0');
    const dir = path.join(home, 'sessions', ...day.split('-'));
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, 'rollout-' + day + 'T09-00-00-' + id + '.jsonl');
    const row = (type, payload) => JSON.stringify({ timestamp: day + 'T09:00:00Z', type, payload }) + '\n';
    fs.writeFileSync(file, row('session_meta', { id, cwd, source, instructions: 'x'.repeat(48000) }) +
      row('event_msg', { type: 'user_message', message: 'BODY_MUST_NOT_LEAK' }) +
      row('event_msg', { type: 'task_started' }));
    fs.appendFileSync(path.join(home, 'session_index.jsonl'), JSON.stringify({ id, thread_name: 'Title-' + n }) + '\n');
    return file;
  }
  seed(1, repo);
  seed(2, other);
  seed(3, repo, 'exec');
  const link = path.join(root, 'external');
  fs.symlinkSync(other, link, 'junction');
  seed(4, link);
  const old = seed(5, repo);
  fs.utimesSync(old, new Date(0), new Date(0));
  const week = seed(30, repo);
  const recent = new Date(Date.now() - 150 * 3600000);
  fs.utimesSync(week, recent, recent);
  const web = await registered(undefined, { env, plan: null });
  t.after(web.close);
  const view = async () => (await request(web, '/api/atlas')).json();
  const post = (body, origin = web.origin, route = '/api/folder') => fetch(web.origin + route, { method: 'POST',
    headers: { Origin: origin, Authorization: 'Bearer ' + web.token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body) });
  assert.deepEqual((await view()).projects, []);
  assert.equal((await request(web, '/api/state')).status, 403);
  assert.equal((await request(web, '/api/folder', { method: 'POST', token: 'bad' })).status, 401);
  assert.equal((await post({ folder: root }, 'https://example.invalid')).status, 403);
  for (const value of [link, '', '.', path.parse(base).root, root + path.sep + '..', null]) {
    const res = await post({ folder: value });
    assert.equal(res.status, value === null ? 200 : 400);
  }
  assert.equal((await post({ folder: root })).status, 200);
  let data = await view();
  assert.deepEqual(data.repos.map(r => r.name).sort(), ['empty', 'project']);
  const runs = data.projects.flatMap(p => p.runs);
  assert.equal(runs.length, 2);
  assert.equal(runs[0].label, 'Title-1');
  assert.equal(runs[1].label, 'Title-30');
  const route = '/api/thread-filter';
  const save = values => post(values, web.origin, route);
  const settings = async w => (await request(w, route)).json();
  assert.deepEqual((await settings(web)).defaults, { hours: 168, count: 24 });
  assert.equal((await post({ hours: 1, count: 1 }, 'https://example.invalid', route)).status, 403);
  for (const [hours, count] of [[0, 1], [1, 0], [721, 1], [1, 101], [1.5, 1], ['2', 1], [null, 1], [1, 2.5]]) {
    assert.equal((await save({ hours, count })).status, 400);
  }
  assert.equal((await save({ hours: 1, count: 1, folder: other })).status, 400);
  assert.equal((await save({ hours: 48, count: 24 })).status, 200);
  assert.equal((await view()).projects.flatMap(p => p.runs).length, 1);
  assert.equal(runs[0].repos[0].name, 'project');
  assert.doesNotMatch(JSON.stringify(data), /OTHER_PROFILE|BODY_MUST_NOT_LEAK|\.jsonl|Title-[2345]\b/);
  assert.ok(!JSON.stringify(data).includes(JSON.stringify(base).slice(1,-1)));
  const common = seed(6, root);
  const event = (type, payload) => JSON.stringify({ type, timestamp: day + 'T09:05:00Z', payload }) + '\n';
  fs.appendFileSync(common, event('response_item', { type: 'function_call', name: 'exec_command',
    arguments: JSON.stringify({ cmd: 'git -C project status', note: 'COMMAND_MUST_NOT_LEAK' }) }) +
    event('response_item', { type: 'function_call_output', output: 'empty/readme.md' }) +
    event('event_msg', { type: 'user_message', message: 'empty/readme.md' }));
  const places = async () => (await view()).projects.flatMap(p => p.runs).find(r => r.label === 'Title-6').repos;
  assert.deepEqual((await places()).map(r => [r.name, r.calls]), [['project', 1]]);
  assert.doesNotMatch(JSON.stringify(await view()), /COMMAND_MUST_NOT_LEAK/);
  const change = event('event_msg', { type: 'item_completed', item: { type: 'FileChange',
    changes: [{ path: path.join(empty, 'a.md') }, { path: path.join(other, 'b.md') }] } });
  fs.appendFileSync(common, change.trimEnd());
  assert.equal((await places()).length, 1);
  fs.appendFileSync(common, '\n');
  assert.deepEqual((await places()).map(r => [r.name, r.calls]), [['empty', 1], ['project', 1]]);
  // A repeated poll must not count the same command or modification twice.
  assert.deepEqual((await places()).map(r => r.calls), [1, 1]);
  const oldLink = path.join(root, 'replacement');
  fs.mkdirSync(oldLink);
  seed(7, oldLink);
  assert.equal((await view()).projects.flatMap(p => p.runs).length, 3);
  fs.renameSync(oldLink, oldLink + '-original');
  fs.symlinkSync(other, oldLink, 'junction');
  data = await view();
  assert.equal(data.projects.flatMap(p => p.runs).length, 2);
  assert.equal((await post({ folder: empty })).status, 200);
  assert.deepEqual((await view()).repos.map(r => r.name), ['empty']);
  assert.deepEqual((await view()).projects, []);
  assert.equal((await post({ folder: null })).status, 200);
  assert.deepEqual((await view()).repos, []);
  assert.equal(fs.existsSync(path.join(base, 'state')), false);
  assert.equal((await post({ folder: root })).status, 200);
  for (let n = 8; n < 35; n++) {
    if (n === 30) continue;
    const file = seed(n, repo);
    const time = new Date(Date.now() - (50 - n) * 1000);
    fs.utimesSync(file, time, time);
  }
  const many = await view();
  assert.equal(many.limited, true);
  assert.equal(many.projects.flatMap(p => p.runs).length, 24);
  assert.equal((await save({ hours: 1, count: 1 })).status, 200);
  assert.equal((await view()).projects.flatMap(p => p.runs).length, 1);
  const reopened = await registered(undefined, { env, plan: null });
  t.after(reopened.close);
  assert.equal((await settings(reopened)).count, 1);
  assert.equal((await settings(reopened)).hours, 1);
  assert.deepEqual((await (await request(reopened, '/api/atlas')).json()).projects, []);
  assert.equal((await save({ hours: 720, count: 100 })).status, 200);
  assert.equal((await view()).projects.flatMap(p => p.runs).length, 29);
  assert.equal(many.projects.flatMap(p => p.runs).some(r => r.label === 'Title-8'), false);
  fs.renameSync(root, root + '-old');
  fs.mkdirSync(root);
  assert.equal((await view()).revoked, true);
  assert.deepEqual((await view()).projects, []);
  assert.equal(fs.readFileSync(config, 'utf8'), doc);
  assert.equal((await post({ manual: true })).status, 200);
  assert.equal((await view()).projects[0].label, 'OTHER_PROFILE');
  assert.equal((await request(web, '/api/state')).status, 200);
  assert.equal((await post({ folder: null })).status, 200);
  assert.equal((await request(web, '/api/state')).status, 403);
});

test('review badges acknowledge only visible items, independently of outstanding work', () => {
  const count = visitTracker();
  const review = { id: 'r', revision: 1, state: 'ready_for_review', title: 'Review' };
  const question = { thread: 't', turn: '1', revision: 'v', state: 'desktop', label: 'Ask' };
  const items = decisionItems([review, { ...review, state: 'approved' }], [
    question, { ...question, turn: '2', state: 'question' }, { ...question, state: 'answered' },
    { ...question, state: 'pause' }, { ...question, state: 'received' }
  ]);
  assert.deepEqual(items.map(item => item.title), ['Review', 'Ask', 'Ask']);
  const reports = ['waiting', 'interactive', 'unknown', 'failed', 'pause', 'done', 'queued', 'sent'].map(state => ({ state }));
  assert.equal(decisionItems([], reports).length, 4);
  const keys = items.map(item => item.key);
  assert.equal(count('decision', keys), 3);
  assert.equal(count('decision', keys, keys.slice(0, 1)), 2);
  assert.equal(count('decision', keys, keys), 0);
  assert.equal(count('decision', keys), 0);
  assert.equal(count('decision', decisionItems([{ ...review, revision: 2 }], [question]).map(item => item.key)), 1);
  assert.equal(count('posta', ['saved'], ['saved']), 0);
  assert.equal(count('posta', ['reply']), 1);
  assert.equal(count('work', ['task'], ['task']), 0);
  assert.equal(count('work', []), 0);
  assert.equal(count('work', ['task']), 1);
});

test('button hints explain actions and chapters in three or four words', () => {
  const check = (caption, hint) => {
    assert.notEqual(hint, caption);
    assert.ok([3, 4].includes(hint.trim().split(/\s+/).length), hint);
  };
  const labels = new Set();
  for (const [label, hint] of actionHints) {
    check(label, hint);
    const translated = translate(label, 'en');
    assert.ok(!labels.has(translated), translated);
    labels.add(translated);
    assert.notEqual(translate(hint, 'en'), hint);
    check(translated, translate(hint, 'en'));
  }
  for (const label of ['Módosítást kérek', 'Egyelőre álljunk meg', 'Fájlok csatolása', 'Jóváhagyások ehhez a szálhoz']) {
    assert.ok(actionHints.has(label), label);
  }
  for (const [index, lang] of ['hu', 'en'].entries()) {
    const file = new URL(lang === 'hu' ? '../atlas/sugo.md' : '../atlas/sugo.en.md', import.meta.url);
    for (const chapter of parse(fs.readFileSync(file, 'utf8')).flatMap(group => group.sections)) {
      check(chapter.title, chapterHints[chapter.id][index]);
    }
  }
});

test('optional local observers respect grants, revocation and filtering without exposing conversations', async t => {
  const { DatabaseSync } = await import('node:sqlite');
  const { pathToFileURL } = await import('node:url');
  const { discovery } = await import('../atlas/discovery.mjs');
  const { whole, within } = await import('../atlas/valaszto.mjs');
  const home=folder(t), root=path.join(home,'allowed'), repo=path.join(root,'demo');
  const env={HOME:home,USERPROFILE:home,CODEX_HOME:path.join(home,'codex'),CLAUDE_CONFIG_DIR:path.join(home,'.claude')};
  const claude=path.join(env.CLAUDE_CONFIG_DIR,'projects',repo.replace(/[^a-z0-9]/gi,'-'));
  const ag=path.join(home,'.gemini','antigravity');
  for (const dir of [path.join(repo,'.git'),claude,ag,env.CODEX_HOME]) fs.mkdirSync(dir,{recursive:true});
  const uuid=n=>'10000000-2222-4333-8444-00000000000'+n;
  const now=new Date().toISOString();
  for (const n of [1,2,3,4]) {
    const row={sessionId:uuid(n),cwd:n===2?home:repo,entrypoint:'claude-vscode',isSidechain:n===3,
      timestamp:now,type:'user',message:{content:'SECRET'}};
    fs.writeFileSync(path.join(claude,uuid(n)+'.jsonl'),JSON.stringify(row)+(n===4?'':'\n'));
  }
  const db=new DatabaseSync(path.join(ag,'conversation_summaries.db'));
  db.exec('CREATE TABLE conversation_summaries(conversation_id TEXT, last_modified_time TEXT, status TEXT, workspace_uris TEXT, parent_conversation_id TEXT,nesting_depth INTEGER, non_top_level INTEGER,title TEXT)');
  const add=db.prepare('INSERT INTO conversation_summaries VALUES (?,?,?,?,?,0,0,?)');
  for (const n of [5,6,7,8]) add.run(uuid(n),now,'RUNNING',JSON.stringify((n===6?[home]:n===7?[repo,home]:[repo]).map(x=>pathToFileURL(x).href)),n===8?uuid(5):'','SECRET');
  db.close();
  const off=discovery(root,env), on=discovery(root,env,true);
  t.after(()=>{off.close();on.close();});
  assert.equal(whole((await off.snapshot()).projects).runs.length,0);
  const data=await on.snapshot(), all=whole(data.projects);
  assert.deepEqual(all.runs.map(r=>r.agent).sort(),['Antigravity','Claude']);
  assert.equal(within(all,'repo:demo').runs.length,2);
  assert.equal(within(all,'repo:other').runs.length,0);
  assert.equal(within(all,'repo:demo','unrelated').runs.length,0);
  for(const text of ['SECRET',home,uuid(1),uuid(5)]) assert.ok(!JSON.stringify(data).includes(text));
  on.close();
  await assert.rejects(on.snapshot(),/revoked/);
});
