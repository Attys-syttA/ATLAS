import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './helpers.mjs';
import { findNativeProgram } from '../plugins/codex-on-crack/skills/crack/scripts/lib/external-lead.mjs';

const PLUGIN = path.join(ROOT, 'plugins', 'codex-on-crack');
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const SKILL_NAMES = ['crack', 'crack-plan', 'crack-setup'];

function codexBinary() {
  const candidates = [process.env.CODEX_BIN, '/Applications/ChatGPT.app/Contents/Resources/codex'];
  const onPath = findNativeProgram('codex');
  if (onPath) candidates.splice(1, 0, onPath);
  return candidates.find((candidate) => candidate && fs.existsSync(candidate)) ?? null;
}

test('manifest, marketplace, package.json, and VERSION agree', () => {
  const manifest = readJson(path.join(PLUGIN, '.codex-plugin', 'plugin.json'));
  const marketplace = readJson(path.join(ROOT, '.agents', 'plugins', 'marketplace.json'));
  const version = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
  assert.equal(manifest.name, 'codex-on-crack');
  assert.equal(manifest.version, version);
  assert.equal(readJson(path.join(ROOT, 'package.json')).version, version);
  assert.equal(manifest.skills, './skills/');
  assert.ok(fs.existsSync(path.join(PLUGIN, 'skills', 'crack', 'SKILL.md')));
  assert.equal(manifest.interface.displayName, 'ATLAS');
  assert.ok(manifest.interface.defaultPrompt.length >= 1);
  const [entry] = marketplace.plugins;
  assert.equal(marketplace.name, 'atlas');
  assert.equal(entry.name, 'codex-on-crack');
  assert.equal(entry.source.source, 'local');
  assert.equal(path.resolve(ROOT, entry.source.path), PLUGIN);
});

test('Codex installs the plugin from the local marketplace into a scratch CODEX_HOME', (t) => {
  const codex = codexBinary();
  if (!codex) {
    t.skip('No codex binary found; set CODEX_BIN to run this end-to-end check.');
    return;
  }
  const codexHome = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'crack-e2e-')));
  t.after(() => fs.rmSync(codexHome, { recursive: true, force: true }));
  fs.writeFileSync(path.join(codexHome, 'config.toml'), 'model = "gpt-6-astra"\n');
  const env = { ...process.env, CODEX_HOME: codexHome };
  const runCodex = (...args) => spawnSync(codex, args, { encoding: 'utf8', env, cwd: codexHome, timeout: 120_000 });
  const added = runCodex('plugin', 'marketplace', 'add', ROOT);
  assert.equal(added.status, 0, `${added.stdout}\n${added.stderr}`);
  const installed = runCodex('plugin', 'add', 'codex-on-crack@atlas');
  assert.equal(installed.status, 0, `${installed.stdout}\n${installed.stderr}`);
  const installedSkills = fs.readdirSync(codexHome, { recursive: true })
    .filter((file) => /skills[\\/][^\\/]+[\\/]SKILL\.md$/.test(file))
    .map((file) => path.basename(path.dirname(file)));
  assert.deepEqual([...new Set(installedSkills)].sort(), [...SKILL_NAMES].sort(),
    'the installed plugin cache contains exactly the two pilot skills');
  const config = fs.readFileSync(path.join(codexHome, 'config.toml'), 'utf8');
  assert.match(config, /codex-on-crack/);
});

test('ATLAS listings and every skill ship the canonical ATLAS icon and complete settings', () => {
  const market = readJson(path.join(ROOT, '.agents/plugins/marketplace.json'));
  assert.equal(market.name, 'atlas');
  assert.equal(market.interface.displayName, 'ATLAS');
  const icon = fs.readFileSync(path.join(ROOT, 'panel/atlas/ikonok/atlas.svg'));
  const titles = ['ATLAS', 'ATLAS Control Panel'];
  assert.equal(market.plugins.length, titles.length);
  for (const [i, entry] of market.plugins.entries()) {
    const dir = path.join(ROOT, entry.source.path);
    const plugin = readJson(path.join(dir, '.codex-plugin/plugin.json'));
    const ui = plugin.interface;
    assert.equal(plugin.name, entry.name);
    assert.equal(ui.displayName, titles[i]);
    assert.equal(ui.developerName, 'Attys');
    assert.equal(plugin.author.name, ui.developerName);
    assert.equal(ui.websiteURL, plugin.homepage);
    assert.equal(ui.category, 'Developer Tools');
    assert.equal(ui.category, entry.category);
    assert.ok(ui.shortDescription.length > 0 && ui.shortDescription.length <= 30);
    assert.ok(ui.longDescription && ui.defaultPrompt.length && plugin.version);
    for (const file of [ui.composerIcon, ui.logo]) assert.deepEqual(fs.readFileSync(path.join(dir, file)), icon);
    for (const skill of fs.readdirSync(path.join(dir, 'skills'))) {
      const base = path.join(dir, 'skills', skill);
      const yaml = fs.readFileSync(path.join(base, 'agents/openai.yaml'), 'utf8');
      assert.match(yaml, /display_name: "ATLAS/);
      for (const key of ['icon_small', 'icon_large']) {
        const file = new RegExp(key + ': "([^"]+)"').exec(yaml)[1];
        assert.deepEqual(fs.readFileSync(path.join(base, file)), icon);
      }
    }
  }
});

test('registration stops before changing an active legacy profile or a foreign atlas source', async () => {
  const { installPlugins } = await import('../panel/atlas/install-plugins.mjs');
  for (const foreign of [true, false]) {
    const calls = [];
    assert.throws(() => installPlugins(true, (...args) => {
      calls.push(args);
      return args[0] === 'marketplace' ? { marketplaces: foreign ? [{ name: 'atlas', root: os.tmpdir() }] : [{ name: 'legacy', root: os.tmpdir() }] }
        : { installed: [{ pluginId: 'codex-on-crack-panel@legacy', enabled: true, installed: true }] };
    }), foreign ? /another folder/ : /another marketplace/);
    assert.ok(calls.every(args => args.includes('list')));
  }
});
