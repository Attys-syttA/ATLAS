import test from 'node:test';
import { navSymbol, agentSymbol, agents as spriteAgents, names as pages } from '../atlas/view.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { connectSession } from '../src/connect.mjs';
import { registered } from '../atlas/atlas.mjs';
import { preview } from '../atlas/bemutato.mjs';
import { workspace } from '../atlas/sajat.mjs';
import { marks, parse } from '../atlas/sugo.mjs';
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
