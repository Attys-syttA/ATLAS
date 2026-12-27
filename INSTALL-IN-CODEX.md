# Install the ATLAS plugins

You need Node.js 24.15+, a Codex client with plugin support, and your own model
access. For external Opus or Sonnet sessions, install the official Claude Code
client and sign in with your subscription. On Windows, the doctor looks for a
native `claude.exe` on PATH. Native workers require a compatible configured
model route.

<a id="atallas"></a>
## Átállás a régi CoC-ról

**Az eredeti Codex on Crack (CoC) külön telepítése nem szükséges.** Az EXE telepíti az önálló panelt és a Node.js futtatókörnyezetet. A bemutató fiók nélkül is működik. Élő Codex-csevegéshez helyi Codex és csatlakoztatott szál kell.

**Ha a Codex bővítménylistájában is szeretnéd látni az ATLAS-t**, a Start menü ATLAS mappájában indítsd el az **ATLAS – Codex-bővítmények** segédet. Ehhez a bővítményeket támogató Codex CLI szükséges a PATH-on. Az 1-es választás az ATLAS-t telepíti vagy frissíti, a 2-es az ATLAS Control Panelt is. Indítsd újra a Codexet, és a telepített bővítmények között keresd az ATLAS nevet.

1. Fejezd be a futó munkát. A `codex plugin marketplace list` és a `codex plugin list` kimenetéből jegyezd fel a régi forrásmappát és verziókat. Őrizd meg a mappát, a beállításokat és a panel adatait.
2. A Codex Bővítmények beállításainál kapcsold ki a korábbi Codex on Crack bővítményt és a régi panelbővítményt, ha van. A Készségek melletti kapcsoló csak az adott készséget érinti. A régi piacteret hagyd meg.
3. A Start menü segédjében válaszd az 1-es vagy a 2-es lehetőséget. Kibontott csomagból a gyökérmappában a `node panel/atlas/install-plugins.mjs` paranccsal indíthatod a segédet. A bővítményekhez Node.js 24.15+ legyen a PATH-on. A Windows-panel saját Node.js-e csak a panel és a segéd indítását biztosítja.
4. Indítsd újra a Codexet. Az új piactér `atlas`, a két név **ATLAS** és **ATLAS Control Panel**. A másodikhoz az `atlas-panel` MCP-kiszolgáló tartozik. A `codex plugin list -m atlas` parancsban a megőrzött technikai nevek végén `@atlas` szerepel. Új beszélgetésben ellenőrizd a készségeket.
5. Visszaállításhoz kapcsold ki az új bővítményeket, majd engedélyezd a régi példányokat és indítsd újra a Codexet. A Windows-program eltávolítása előtt távolítsd el a hozzá kapcsolt bővítményeket a Codexben. A segéd másik mappára mutató `atlas` piacteret nem ír felül.

<a id="migration"></a>
## Switching from CoC

**You do not need to install the original Codex on Crack (CoC).** The EXE installs the standalone dashboard and Node.js. The demo needs no account. Live Codex chat requires a local Codex installation and a connected thread.

**To list ATLAS in Codex**, open **Start → ATLAS → ATLAS – Codex plugins**. You need a plugin-capable Codex CLI on PATH. Choose 1 to install or update ATLAS, or 2 to include ATLAS Control Panel. Restart Codex and look under installed plugins.

1. Finish active work. Record the sources and versions from `codex plugin marketplace list` and `codex plugin list`. Keep your old folder, configuration and panel data.
2. In Codex plugin settings, disable the entire previous core and panel plugins. A skill switch affects only that skill. Keep the old marketplace registered.
3. Use the Start menu helper or run `node panel/atlas/install-plugins.mjs` from the extracted package. The plugins require Node.js 24.15+ on PATH. The bundled Windows runtime starts the standalone dashboard and helper only.
4. Restart Codex. Check **ATLAS** and, if selected, **ATLAS Control Panel** (MCP server `atlas-panel`). The technical names in `codex plugin list -m atlas` end in `@atlas`. Test the skills in a fresh conversation.
5. To roll back, disable the new plugins, re-enable the previous ones and restart Codex. Remove the linked plugins in Codex before uninstalling their Windows source. The helper will stop if `atlas` already points elsewhere.

## Install the plugins on a fresh profile

Use an extracted release from [ATLAS](https://github.com/Attys-syttA/ATLAS)
or a checkout in a stable folder. From its root on macOS or Linux:

```sh
codex plugin marketplace add "$PWD"
codex plugin add codex-on-crack@atlas
```

From the checkout root in Windows PowerShell:

```powershell
codex plugin marketplace add (Get-Location).Path
codex plugin add codex-on-crack@atlas
```

Add the optional activity and review panel:

```sh
codex plugin add codex-on-crack-panel@atlas
```

These commands register the local package in your Codex installation. They do not
make paid model requests or configure provider credentials. Start a fresh chat
after installing so the skills load.

## Choose models

Select your host model in the Codex composer. In a new chat, ask:

> Help me set up Codex on Crack. Check my configured models and routes,
> recommend a worker, and show me the setup changes before applying them.

Setup preserves the selected host, effort, provider configuration, credentials,
and unrelated roles. A compatible role in local metadata is not proof of a
successful request to that provider.

If you already use Astra Flash Orchestrator, follow the
[upgrade guide](docs/UPGRADING.md). Use one orchestration policy for a task;
setup does not silently replace a legacy policy.

## Start a project

> Help me plan this feature. Recommend who should do what, define acceptance
> checks, and agree on the plan with me before building.

Or request a supported arrangement directly:

> Run subagents through Opus 5.5.

To observe the build, ask to connect the workspace and its runs to the panel.
Follow [opening the panel](plugins/codex-on-crack-panel/README.md#opening-the-panel)
for browser setup and native client support. In VS Code, use the browser flow
when the extension does not expose a panel entrypoint. See
[recording and replay](docs/RECORDING.md).

For an authorized independent reviewer, see the
[protected review guide](plugins/codex-on-crack/skills/crack/references/protected-review.md).

## Update

Keep the currently registered package in place until the replacement works.
For a versioned package, preview and follow the
[update and rollback procedure](docs/UPGRADING.md#switch-the-existing-codex-installation).
Start a fresh conversation after installing. Restart an active client when it
needs to reload changed agent files.

## Terminal setup

```sh
node plugins/codex-on-crack/skills/crack/scripts/setup.mjs scan
node plugins/codex-on-crack/skills/crack/scripts/setup.mjs plan --roles /absolute/path/to/draft.toml
node plugins/codex-on-crack/skills/crack/scripts/setup.mjs apply --roles /absolute/path/to/draft.toml
node plugins/codex-on-crack/skills/crack/scripts/doctor.mjs
```

Use `--profile` consistently if configuring a named profile. Generated roles and
configuration live under `$CODEX_HOME/agents/` and `$CODEX_HOME/crack/`;
setup receipts live under `$CODEX_HOME/crack-backups/`.

## Undo worker setup

```sh
node plugins/codex-on-crack/skills/crack/scripts/setup.mjs undo --receipt /absolute/path/to/receipt.json
node plugins/codex-on-crack/skills/crack/scripts/setup.mjs undo --receipt /absolute/path/to/receipt.json --apply
```

Undo previews first and refuses to overwrite later edits. Reverse newer
transactions before older ones. Keep receipts. Removing a plugin and undoing
worker setup are separate actions; plugin removal does not restore roles or
policy changes.

## Optional Windows Dashboard shortcut

From a verified ATLAS package, run the shortcut helper with a stable,
user-owned directory and a .lnk path. The shortcut is separate from the
installed Codex plugins. Use a distinct shortcut, runtime store and panel
configuration for testing. Example in PowerShell:

~~~powershell
$panelStore = Join-Path $env:LOCALAPPDATA 'CodexOnCrack/PanelDashboard'
$shortcut = Join-Path ([Environment]::GetFolderPath('Desktop')) 'ATLAS Dashboard.lnk'
./scripts/panel-shortcut.ps1 -InstallDirectory $panelStore -ShortcutPath $shortcut
~~~

Use **-PanelConfig** to name an existing configuration when the default is
inappropriate. The shortcut stages a copy of the exact verified panel runtime
outside the plugin cache. It uses the current user's default browser and the
existing panel profile. If Windows blocks script execution, the hidden shortcut
may close before it can show an error. Check the effective PowerShell execution
policy and use the standalone browser workflow if the policy prevents the
shortcut from starting. Run the same helper from a verified older
package that supports the shortcut to select that version again. Keep the
existing profile and the earlier release store available during rollback.
