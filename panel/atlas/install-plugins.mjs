// Optional, explicitly requested by the person at the keyboard. Never run on panel startup.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { name: market, plugins } = JSON.parse(fs.readFileSync(path.join(root, '.agents/plugins/marketplace.json'), 'utf8'));
const [core, panel] = plugins.map(entry => entry.name);
const conflict = message('Másik piactérről már aktív egy azonos bővítmény. Kapcsold ki a teljes régi bővítményt a Codexben. Lásd az INSTALL-IN-CODEX.md útmutatót.',
  'A matching plugin is active from another marketplace. Disable the old plugin in Codex first. See INSTALL-IN-CODEX.md.');
const canonical = dir => fs.realpathSync.native(path.resolve(dir));
function message(hu, en) { return hu + '\n' + en; }
const mismatch = message('Az atlas piactér másik mappát használ. A forrást nem cseréltem le. Lásd az Első lépéseket.',
  'The atlas marketplace already uses another folder. Its source was left in place. See Getting started.');

function cli(...args) {
  const cmd = process.platform === 'win32' ? 'codex.exe' : 'codex';
  const file = (process.env.PATH ?? '').split(path.delimiter).filter(path.isAbsolute)
    .map(dir => path.join(dir, cmd)).find(name => fs.statSync(name, { throwIfNoEntry: false })?.isFile());
  if (!file) throw Error(message('A Codex CLI nem található a PATH-on. Telepítsd a bővítményeket támogató Codex CLI-t.',
    'Install a plugin-capable Codex CLI and make it available on PATH.'));
  const output = execFileSync(file, ['plugin', ...args], { cwd: root, windowsHide: true,
    timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  if (args.includes('--json')) return JSON.parse(output);
}

export function installPlugins(includePanel, run = cli) {
  let sources;
  const list = () => {
    const { marketplaces } = run('marketplace', 'list', '--json');
    if (!Array.isArray(marketplaces) || marketplaces.some(item => typeof item?.name !== 'string')) throw Error();
    sources = marketplaces.filter(item => item.name !== market && item.root);
    const found = marketplaces.filter(item => item.name === market);
    if (!found.length) return false;
    if (found.length !== 1 || typeof found[0].root !== 'string' || !path.isAbsolute(found[0].root)
      || !fs.existsSync(found[0].root) || canonical(found[0].root) !== canonical(root)) throw Error(mismatch);
    return true;
  };
  const registered = list();
  // Scope each query to registered local sources. Global discovery may wait for a remote catalogue.
  for (const source of sources) {
    if (!/^[\w.-]+$/.test(source.name) || source.name.startsWith('-')) throw Error();
    const { installed } = run('list', '-m', source.name, '--json');
    if (!Array.isArray(installed)) throw Error();
    if (installed.some(p => p.installed && p.enabled !== false && [core, panel].some(name =>
      p.pluginId === name + '@' + source.name))) throw Error(conflict);
  }
  if (!registered) {
    run('marketplace', 'add', root);
    if (!list()) throw Error();
  }
  for (const name of includePanel ? [core, panel] : [core]) {
    const id = name + '@' + market;
    const plugin = JSON.parse(fs.readFileSync(path.join(root, 'plugins', name, '.codex-plugin/plugin.json'), 'utf8'));
    const added = run('add', id, '--json');
    if (added.pluginId !== id || added.version !== plugin.version) throw Error();
    const { installed } = run('list', '-m', market, '--json');
    if (!installed.some(p => p.pluginId === id && p.version === plugin.version && p.installed && p.enabled
      && p.source?.source === 'local' && canonical(p.source.path) === canonical(path.join(root, 'plugins', name)))) throw Error();
    console.log(plugin.interface.displayName, plugin.version, 'OK');
  }
}

if (import.meta.main) {
  const reader = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log(message('A Windows-panel önállóan működik. Az eredeti CoC telepítése nem szükséges.',
      'The dashboard works independently. You do not need to install the original CoC.'));
    console.log(message('1  ATLAS telepítése vagy frissítése a Codexben\n2  ATLAS és ATLAS Control Panel telepítése vagy frissítése',
      '1  Install or update ATLAS in Codex\n2  Install or update ATLAS and ATLAS Control Panel'));
    const choice = (await reader.question('1 / 2 / Enter = kilépés, cancel > ')).trim();
    if (choice === '1' || choice === '2') {
      installPlugins(choice === '2');
      console.log(message('Indítsd újra a Codexet. Keresd az ATLAS-t a telepített bővítmények között.',
        'Restart Codex and look for ATLAS under installed plugins.'));
    }
  } catch (error) {
    console.error(error.message === conflict || error.message === mismatch || error.message?.startsWith('A Codex CLI nem') ? error.message :
      message('A telepítés nem igazolható. Ellenőrizd a Codex bővítménylistáját és a CLI verzióját.',
        'Installation could not be verified. Check the installed plugin list and the Codex CLI version.'));
    process.exitCode = 1;
  } finally {
    if (process.stdin.isTTY) await reader.question('Enter ');
    reader.close();
  }
}
