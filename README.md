<img src="panel/atlas/ikonok/atlas.svg" width="84" alt="ATLAS">

# ATLAS 2.2.29

**Munkamappa** – A külön jelölőnégyzet engedélyezi a Claude (VS Code) helyi naplóinak és az Antigravity indexének olvasását. A panel csak a kiválasztott mappához és közvetlen repóihoz kapcsolható állapotokat mutatja. A hozzáférést a Munkamappa ablakban vonhatod vissza. A Windows-ellenőrzés külön jelzi a VS Code ablakát és a DevTools MCP folyamatát. A folyamat jelenléte önmagában nem igazol kapcsolatot.

**Workspace folder** – Opt in to local Claude (VS Code) logs and the Antigravity index for activity in the selected folder and its immediate repositories. Revoke access in the folder dialog. The Windows check reports a VS Code window and a DevTools MCP process separately. Process presence does not verify connectivity.

**Agent and Tool Launcher with Approvals and Supervision**

ATLAS brings agent activity, approvals and conversations together in a local dashboard. Try the demo with sample data before connecting a project.

**[Download ATLAS 2.2.29 for Windows x64 (EXE)](https://github.com/Attys-syttA/ATLAS/releases/download/v2.2.29/ATLAS-2.2.29-Setup-x64.exe)** · [Windows release notes](https://github.com/Attys-syttA/ATLAS/releases/tag/v2.2.29) · [Source archives](https://github.com/Attys-syttA/ATLAS/releases/tag/v2.2.29)

## Install on Windows

**You do not need to install the original Codex on Crack (CoC).** The EXE installs the standalone dashboard and Node.js. The demo needs no account. Live Codex chat requires a local Codex installation and a connected thread.

**To list ATLAS in Codex**, open **Start → ATLAS → ATLAS – Codex plugins**. You need a plugin-capable Codex CLI on PATH. Choose 1 to install or update ATLAS, or 2 to include ATLAS Control Panel. Restart Codex and look under installed plugins.

**Switching from CoC?** ATLAS uses the separate `atlas` marketplace. Both generations expose the same commands. Disable the old core and panel plugins before switching. Toggling just one skill is insufficient. [Migration and rollback](INSTALL-IN-CODEX.md#migration)

> [!WARNING]
> The installer has no Windows code signature. Microsoft Defender SmartScreen may show **Windows protected your PC**. We saw this warning in Windows Sandbox. If you are unsure, choose **Don’t run**. Keep SmartScreen enabled. Check the download source and the SHA-256 on the release page before deciding whether to run the file.

<details>
<summary>Check the installer in PowerShell</summary>

Open PowerShell in the folder containing the download and run this command. It only reads the file.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\ATLAS-2.2.29-Setup-x64.exe'
```

Compare the result with the SHA-256 digest on the release page.

If the hash differs, do not run the file. A match confirms that the bytes agree with this published checksum. It does not verify the publisher.

</details>

1. Close any running copy of ATLAS. If you used the earlier test installer, uninstall it first.
2. Open `ATLAS-2.2.29-Setup-x64.exe` and choose English or Hungarian. The desktop shortcut and the separate Codex chat launcher are optional.
3. In **Start → ATLAS**, choose **ATLAS – Demo** to explore the dashboard or **ATLAS – Getting started** for the illustrated guide. Sending messages and starting tasks are disabled in the demo.
4. Keep the console window open. Type **o** and press **Enter** to reopen the dashboard, or **q** and **Enter** to stop it.

To remove ATLAS, stop it and uninstall it from Windows Settings under **Apps**. Personal settings and saved chat history stay on your computer. For the Codex plug-in, follow the [separate installation steps](#install).

<details>
<summary>Magyar telepítési útmutató és SmartScreen-figyelmeztetés</summary>

**[Windows x64 telepítő letöltése](https://github.com/Attys-syttA/ATLAS/releases/download/v2.2.29/ATLAS-2.2.29-Setup-x64.exe)**

**Az eredeti Codex on Crack (CoC) külön telepítése nem szükséges.** Az EXE telepíti az önálló panelt és a Node.js futtatókörnyezetet. A bemutató fiók nélkül is működik. Élő Codex-csevegéshez helyi Codex és csatlakoztatott szál kell.

**Ha a Codex bővítménylistájában is szeretnéd látni az ATLAS-t**, a Start menü ATLAS mappájában indítsd el az **ATLAS – Codex-bővítmények** segédet. Ehhez a bővítményeket támogató Codex CLI szükséges a PATH-on. Az 1-es választás az ATLAS-t telepíti vagy frissíti, a 2-es az ATLAS Control Panelt is. Indítsd újra a Codexet, és a telepített bővítmények között keresd az ATLAS nevet.

**Átállás CoC-ról** – Az `atlas` külön piactér. A régi és az új bővítmény azonos parancsokat használ. A váltás előtt kapcsold ki a teljes régi bővítményt és a hozzá tartozó panelbővítményt. Egyetlen készség kikapcsolása kevés. [Átállás és visszaállítás](INSTALL-IN-CODEX.md#atallas)

A regisztrált panel közvetlenül az eredeti Codex-naplót olvassa. Ha a részletes naplózás ki van kapcsolva, az összefoglalót tartalmazó vagy legalább 1 MiB-os naplóhoz helyi mutatót ment. Indításkor ellenőrzi a forrást, érvényes mutató esetén csak a folytatást dolgozza fel. Legfeljebb a legutóbbi 4096 összefoglaló helyét őrzi meg. A mutató szálanként legfeljebb 4 MiB, összesen 24 MiB. Nem tartalmazza a beszélgetés szövegét.

**A telepítőnek nincs Windows-kódaláírása.** A SmartScreen a próbán megjelenítette az „A Windows megvédte a számítógépét” figyelmeztetést. Ha bizonytalan vagy, válaszd a **Futtatás mellőzése** gombot. Hagyd bekapcsolva a védelmet. A fenti PowerShell-paranccsal ellenőrizheted a fájlt a kiadási oldalon közölt SHA-256 értékkel. Ha a lenyomat eltér, ne indítsd el. Az egyezés a fájl azonosságát mutatja, a kiadót nem hitelesíti.

1. Zárd be a futó ATLAS-t. Ha a korábbi próbaváltozatot telepítetted, előbb távolítsd el.
2. Indítsd el a letöltött EXE-t, és válaszd a magyar nyelvet. Az asztali ikon és a Codex-csevegéshez tartozó külön indító választható.
3. A **Start → ATLAS** mappában válaszd az **ATLAS – Bemutató** vagy az **ATLAS – Első lépések** indítót. A bemutató mintaadatokkal működik, fiók nélkül is kipróbálható.
4. Hagyd nyitva a parancsablakot. Az **o + Enter** újra megnyitja, a **q + Enter** leállítja a panelt.

Eltávolításhoz állítsd le a panelt, majd a Windows Gépház **Alkalmazások** részében keresd az ATLAS-t. A személyes beállítások és a mentett beszélgetések megmaradnak.

</details>

## A tour of the dashboard

Select the ATLAS logo or press F1 for illustrated help. Select a picture to enlarge it and press Esc to return. The Launch, Jobs, Inbox, Local work, Approvals, Agents and Permissions examples use sample data. For live reviews, select **Approvals** in the registered dashboard.

Az ATLAS-jelre kattintva vagy az F1 billentyűvel nyithatod meg a képes súgót. Kattints egy képre a nagyításhoz. Az Esc visszavisz a szöveghez. Az Indítás, Munkák, Postaláda, Helyi munka, Jóváhagyások, Ügynökök és Jogosultságok példái mintaadatokat mutatnak. A beküldött munkákat a regisztrált panel **Jóváhagyások** menüpontjában nézheted át.

The demo uses sample data. Select a screenshot to enlarge it.

[![Overview showing the status of each agent and the selected Codex task](https://raw.githubusercontent.com/Attys-syttA/ATLAS/main/.github/screenshots/overview.png)](https://raw.githubusercontent.com/Attys-syttA/ATLAS/main/.github/screenshots/overview.png)

| Chat | Searchable help |
| --- | --- |
| [![Chat with a selected agent and its workspace permissions](https://raw.githubusercontent.com/Attys-syttA/ATLAS/main/.github/screenshots/chat.png)](https://raw.githubusercontent.com/Attys-syttA/ATLAS/main/.github/screenshots/chat.png) | [![Help with a chapter list and shortcuts to the eleven dashboard pages](https://raw.githubusercontent.com/Attys-syttA/ATLAS/main/.github/screenshots/help.png)](https://raw.githubusercontent.com/Attys-syttA/ATLAS/main/.github/screenshots/help.png) |

## Run from an archive

Use Node.js 24.15 or later. Extract the whole archive before starting the panel.

| Windows | Other platforms | What opens |
| --- | --- | --- |
| `ATLAS.cmd` | `npm run atlas` | Choose **Workspace folder** to discover local repositories and recent Codex sessions, or **Open registered profile** for manual connections, Launch and Approvals. |
| `ATLAS-sajat.cmd` | `npm run atlas:workspace` | Temporary read-only profile. Select a folder and optionally one matching Codex log. |
| `ATLAS-elozetes.cmd` | `npm run atlas:demo` | Eleven pages with synthetic data. Sending and launching are disabled. |

Select **EN** or **HU** to switch languages. Click the ATLAS logo for searchable help.
[English guide](panel/atlas/sugo.en.md) · [Magyar súgó](panel/atlas/sugo.md).
Press **o** then Enter to reopen the dashboard or **q** then Enter to stop it.
Use the normal configuration or pass an explicit path with
`npm run atlas -- --config /path/to/panel.json`.

### Workspace discovery in the development version

The default window starts empty, regardless of earlier registrations. Enter a local absolute directory under **Workspace folder** and choose **Allow discovery**. ATLAS lists Git repositories directly inside the selected folder, skipping hidden directories. It treats the selected folder itself as a repository only if it has no visible child repositories. By default, ATLAS shows up to 24 main threads started in the past 30 days and updated in the last 168 hours (7 days), most recent first. Select Filter next to Codex thread to change the time window (1–720 hours) and the thread limit (1–100). Save refreshes the list immediately and keeps both settings across restarts. It associates threads with repositories using the working directory, commands and file changes. The browser receives repository names and activity counts without the commands or file contents. Linked and hidden folders are skipped. Discovery does not register sessions, enable launches or grant chat access. A partial-results notice covers the scan limits (200 repositories, the selected thread limit and the bounded local catalog). Use **Refresh** to rescan now. Revoke access or stop the panel to forget the folder.

Choose **Open registered profile** to stop discovery and use existing local registrations. Passing an explicit `--config` at startup opens that profile directly. Demo and single-folder launchers retain their separate behavior.

## Resuming registered sessions

The registered dashboard saves a disposable index for metadata-only Codex sessions with summaries or at least 1 MiB of data. It reads the original log directly. The index contains event metadata, counters and offsets, without chat transcripts or tool payloads. Storage is limited to 4 MiB per session and 24 MiB overall. On Windows it lives in `%LOCALAPPDATA%\ATLAS-History`, elsewhere in `~/.atlas-history`. Close the dashboard before deleting this folder. ATLAS will rebuild it. Detailed sessions, the demo and the read-only workspace do not use this index. ATLAS checks the source on restart and processes new records after the last complete one. It retains the locations of the newest 4096 summaries.

## Chat in the registered dashboard

The commands below assume a source checkout or an extracted archive. For the Windows installer, open **ATLAS – Getting started** for the bundled Node.js command.

- **ChatGPT** uses your account after you sign in and explicitly allow plan usage.
  Check the plan allowance and the extra credit setting before sending. ATLAS
  never switches this conversation to a paid API key. It keeps completed exchanges
  and summaries in local SQLite files under `~/.atlas-chatgpt`, separate from
  ChatGPT web history. Your OS account protects these files. Signing out leaves
  the conversations on disk. Delete individual conversations from Chat.
  Choose **Stop** to interrupt a reply or summary and keep your draft. Each
  request ends after 90 seconds without data or 15 minutes in total. Stopping
  may still use part of your allowance. ATLAS never resends automatically.
- **History settings** keeps 2, 4, 6, 8 or 12 recent exchanges in full.
  Summaries are optional. Review each extra request before it uses your allowance.
  Check the saved summary for mistakes. Older messages remain available locally.
- **Codex** on Windows uses the optional **ATLAS – With Codex chat** shortcut.
  From an archive, run `ATLAS.cmd --codex-chat` or `npm run atlas -- --codex-chat`.
  Only connect trusted local threads. Use `node panel/src/cli.mjs connect --workspace DIR --thread ID --details`
  to opt a session into detailed viewing. Select that thread in Chat. Sending a
  message can start work with the thread's permissions or queue it in its existing
  client. Check the billing notice. Handle interactive questions in Codex.
- **OpenAI API** starts as a local rehearsal. To enable paid requests separately,
  initialise a one-time cap in US cents with `npm run atlas -- --init-budget-cents 2000`
  (example USD 20, maximum USD 95). Set `ATLAS_OPENAI_API_KEY` only for that
  process using a secret manager, then run `npm run atlas -- --openai`. This
  mode replaces the ChatGPT card. Review the text and reservation before each
  paid send. The ledger at `~/.atlas-openai/budget.sqlite` covers only this
  installation. Other clients, taxes and price changes are outside the local cap.
  A text-only request is limited to 64 KiB with up to 1,024 output tokens.
  ATLAS reserves USD 2.21696 for Astra or USD 0.55424 for Sol per request.
  With a budget in whole cents, you need at least USD 2.22 or USD 0.56 respectively.
  The reservation covers 272,000 input tokens at the standard short rate.
  Verified usage replaces it with the actual metered amount at the built-in rates.
  If a request cannot be reconciled, its reservation stays in place. Check
  [current pricing](https://developers.openai.com/api/docs/pricing/) before use.

The demo and temporary workspace cannot send live messages, launch tasks or save decisions. The demo
illustrates the separate mail, local model and companion services. These
services and their private configuration are outside this distribution.

## Compatibility and provenance

ATLAS keeps the commands and configuration paths. Since 2.2.10, the marketplace is `atlas`. The distribution is maintained by Attys.

Coordinate configured models from Codex for planning, implementation, and review.

ATLAS builds on Ethan Rogers's original
[Codex on Crack](https://github.com/ethanplusai/codex-on-crack), formerly
**Astra Flash Orchestrator**. We developed it further for our Windows-based
Codex setup and the way we plan, delegate, and review work. The upstream base
is [2.2.2+codex.20261002 (commit `9dee6ca`)](https://github.com/ethanplusai/codex-on-crack/commit/9dee6ca9aaa73e0008123eff872871e88b94a12a).
The [MIT license and copyright notice](LICENSE) from the original project
are preserved. ATLAS is maintained separately from upstream. See the
[source inventory](#sources-and-attribution).

This source tree contains Core `2.2.29` and optional Panel
`0.6.6`.

> Run subagents through Opus 5.5.

> Have Opus plan this and Flash implement it. Bring the result back for review.

> Help me choose which of my models should work on this project.

You describe the work. The skills find the supported route in your setup, agree
on the plan with you, and carry the assignment through implementation and review.
You don't have to explain the CLI or your subscription in every prompt.

[Install](INSTALL-IN-CODEX.md) · [Upgrade](docs/UPGRADING.md) ·
[Workflow](docs/WORKFLOW.md) · [Panel](plugins/codex-on-crack-panel/README.md) ·
[OpenCode / legacy installer](INSTALL-IN-OPENCODE.md)

ATLAS is distributed from a reviewed export of the canonical development
repository. Fixes are made in the development source and included in a later
reviewed export. The GitHub CI configuration checks Windows and Ubuntu, the
panel build, legacy tests, package integrity and dependency security.
See [Contributing](CONTRIBUTING.md) for what the checks cover.

## One conversation, different models

Your selected **Codex model** keeps the conversation, coordinates the work, and
uses the host's available tools. It can delegate to a compatible native worker,
including a model configured through Codex Router.

**Opus 5.5** or explicitly selected **Sonnet 5.5** can implement a whole
assignment through your authenticated Claude Code client. Claude can also plan
and review the build while Codex dispatches a native worker, such as **DeepSeek
V4.1 Flash**, for implementation. Codex returns worker results and host-tool
evidence to the lead.

That means you can use Claude for a build and still ask the Codex host to check
it in the browser, use available computer tools, or generate an image. External
Claude sessions do not directly inherit Codex tools or replace the model selected
in your composer. The host performs those steps.

| Arrangement | Who does what |
| --- | --- |
| Codex host + native worker | The host scopes and reviews; a compatible configured worker implements. |
| Codex host + Opus | Opus implements through Claude Code; Codex coordinates and validates. |
| Codex host + Opus + native worker | Opus plans and reviews; Codex handles dispatch and tool requests; the worker implements. |
| Just the current model | Small tasks and explicit solo work stay in the current conversation. |

Model choice is yours. Recommendations use your configured roles, preferences,
and declared capabilities. The package doesn't benchmark every model or silently
substitute another model or billing route. The Claude adapter defaults to
`claude-opus-5-5` and also supports an explicit `claude-sonnet-5-5` request.
Set `lead.model` in the approved request; an optional `run --model` must match
that value. A resumed session keeps its original model. Both routes require the
official Claude Code subscription login (`apiKeySource: none`), and reject a
different served model, API route, retry, or fallback. See the
[external lead guide](plugins/codex-on-crack/skills/crack/references/external-lead.md).

## See what is happening

After using the Windows installer, open **Start → ATLAS → ATLAS 2.2.29**.
If you installed the Codex plug-in from source, you can create an optional
[desktop shortcut](INSTALL-IN-CODEX.md#optional-windows-dashboard-shortcut).
You can also open the panel at its localhost address. The browser dashboard
has been verified in Chrome on Windows. Panel 0.6.1 also opened and refreshed
in Codex mode in the Windows ChatGPT desktop app. See the
[host support table](plugins/codex-on-crack-panel/README.md#opening-the-panel)
for the tested versions and available entry points.

Starting with Core 2.2.8 and Panel 0.6.1, the browser-based MCP panel
automatically disables Zod's runtime code generation as a security
precaution. This requires no setup. Offline replay also uses
browser-created URLs for recorded images and preserves the text in the
embedded recording. See the [security notes](SECURITY.md#zod-runtime-code-generation-jit).

The browser dashboard offers English and Hungarian. On first open, a
Hungarian browser uses Hungarian and other browsers use English. The **EN**
and **HU** controls save your choice in the panel's private local profile.
The **Theme** control offers **System**, **Light**, and **Dark** and saves the
theme for the same profile.
Changing languages keeps the current view and any unsent review feedback.
Session titles, recorded events, provider data and agent responses retain
their original text.

Use **Connect sessions** (**Munkamenet csatlakoztatása**) to find and
select local Codex sessions. Review the proposed project folder before
confirming. Select a project to see its registered work under **Overview** (**Áttekintés**),
**Review** (**Ellenőrzés**), and **Usage & routes** (**Használat és útvonalak**).

- Follow phases, agents, model handoffs, and recorded tool activity.
- See the selected session's role, model, and last recorded activity. The
  timeline shows full dates and lists the latest entries first.
- Inspect per-run timing and available input, output, and cache counters.
- Answer visual questions and leave feedback while the conversation continues.
- Keep decisions tied to the screenshot revision you actually reviewed.
- Record registered sources and export an offline replay for later inspection.

Feedback is saved for the agent to read at a natural checkpoint. Sending it does
not interrupt the conversation or count as approval. Explicit approval is a
separate action. Register the sessions and runs you want to observe; the panel
doesn't automatically read every conversation on your computer.

## Install

These steps install the optional Codex plug-in from a source checkout. The Windows dashboard installer works independently.

You need **Node.js 24.15+**, a Codex client with plugin support, and your own model
access. Native workers need a compatible configured route. Claude mode needs
the official Claude Code CLI, authenticated through your subscription.

Run the commands below from the root of the
[ATLAS checkout](https://github.com/Attys-syttA/ATLAS).
Keep the checkout in a stable folder.
[Installation guide with PowerShell commands](INSTALL-IN-CODEX.md)

```sh
codex plugin marketplace add "$PWD"
codex plugin add codex-on-crack@atlas
```

Add the panel if you want it:

```sh
codex plugin add codex-on-crack-panel@atlas
```

Start a fresh conversation:

> Help me plan this project. Check which models I have available, recommend
> who should do what, and agree on the plan with me before building.
> Connect this workspace and its runs to the ATLAS Control Panel.

The three core skills are **crack-plan** (plan and choose), **crack-setup**
(configure workers with preview and undo), and **crack** (execute and review).

For existing Astra Flash Orchestrator installations, read the
[upgrade guide](docs/UPGRADING.md) before switching policies.
Setup does not run paid model requests. Builds use the model access you authorize.

## What this repository adds

- Windows compatibility for native CLI discovery, installer paths, worktrees,
  session logs, and private storage.
- Explicit Sonnet 5.5 selection alongside the Opus 5.5 default, with the
  selected subscription route verified by the adapter.
- Protected independent reviews through Claude Code and Antigravity. Reviewers
  work from frozen evidence and can write their own Node tests for explicitly
  approved checks in an offline container.
- Panel approvals that follow the current screenshot bytes and revision.
- An English and Hungarian browser dashboard with explicit local discovery, batch
  registration, project and session labels, and missing-log recovery.

The [protected review guide](plugins/codex-on-crack/skills/crack/references/protected-review.md)
describes the provider routes, evidence limits, and check receipts.

## Sources and attribution

[T3 Code v0.1.16](https://github.com/pingdotgg/t3code/tree/64fe9a63cd58b36bf61ef950796c1a2f7fcfcbff) by T3 Tools Inc. informed the design of task handoffs, model selection and usage tracking. [MIT licence](https://github.com/pingdotgg/t3code/blob/64fe9a63cd58b36bf61ef950796c1a2f7fcfcbff/LICENSE).

The [source and license inventory](SOURCES.md) also records the owner-approved
banner, Gemini-assisted icon artwork, and exact file digests.

The current skills, orchestration, panel and documentation build on the
[upstream tree](https://github.com/ethanplusai/codex-on-crack/tree/9dee6ca9aaa73e0008123eff872871e88b94a12a).
The bundled [Astra Flash Orchestrator 1.2.0 legacy package](https://github.com/ethanplusai/codex-on-crack/tree/9dee6ca9aaa73e0008123eff872871e88b94a12a/legacy/astra-flash-orchestrator)
retains [Ethan Rogers's MIT notice](legacy/astra-flash-orchestrator/LICENSE).
[smol-toml 1.8.0](https://github.com/squirrelchat/smol-toml/tree/6d0f4774700c40ce8b5794934eb771870a9a93d3)
from Squirrel Chat et al. is vendored to parse core configuration.
Its [BSD-3-Clause license](plugins/codex-on-crack/skills/crack/scripts/lib/vendor/smol-toml/LICENSE)
ships alongside the vendored JavaScript.

### Bundled panel dependencies

The following links point to the revisions behind the published packages.
The [panel notices](panel/THIRD_PARTY_NOTICES.md) contain the full applicable
license texts and copyright notices. The [lockfile](panel/package-lock.json)
records the complete resolved dependency tree.

| Component and source revision | License | Use in the panel |
| --- | --- | --- |
| [`@cfworker/json-schema` 4.1.1](https://github.com/cfworker/cfworker/tree/5409fdc2bd144f68e8b28c61c71fcb16600000a6/packages/json-schema) | MIT | JSON Schema validator included by the MCP SDK. |
| [`@modelcontextprotocol/ext-apps` 1.7.5](https://github.com/modelcontextprotocol/ext-apps/tree/92f46a574568a3ddac7600343b7d3c4c4ed7b588) | Apache-2.0 and MIT, per the release's licensing transition | MCP App resources, client messaging and host theming. |
| [`@modelcontextprotocol/sdk` 1.32.3](https://github.com/modelcontextprotocol/typescript-sdk/tree/430ae35504035ccc309a7d199c74a12c20dd2962) | MIT | MCP server, transports and protocol schemas. |
| [`@modelcontextprotocol/core` 2.4.0](https://github.com/modelcontextprotocol/typescript-sdk/tree/951fe5603a7ec0b2dcb6a0b95d92cd86f93ad9e5/packages/core) | Apache-2.0 and MIT, per the release licensing notice | MCP protocol schemas used by the OpenAI extension. |
| [`@openai/mcp-extensions` 0.2.1](https://github.com/openai/mcp-extensions/tree/36f8b38df179144b44d157133bbc5f7c6e353ace/typescript) | Apache-2.0 | ChatGPT extension metadata, App APIs and stylesheet. |
| [`ajv` 8.20.0](https://github.com/ajv-validator/ajv/tree/0fba0b8e649909613cfce0999b149cd08f4a4987) | MIT | JSON Schema validation for the MCP server. |
| [`ajv-formats` 3.0.1](https://github.com/ajv-validator/ajv-formats/tree/1fb3fa7d967f919ff924bb34aef73a2f39ab0de3) | MIT | Standard string formats for Ajv validation. |
| [`fast-deep-equal` 3.1.3](https://github.com/epoberezkin/fast-deep-equal/tree/d807ffc5013e710deb1c63d463a03f729bcd144d) | MIT | Value equality during Ajv schema compilation. |
| [`fast-uri` 3.1.9](https://github.com/fastify/fast-uri/tree/0def70338a0fa2f12a10c83ae8eafc2139ae9a07) | BSD-3-Clause | URI parsing and resolution for Ajv. |
| [`json-schema-traverse` 1.0.0](https://github.com/epoberezkin/json-schema-traverse/tree/6b45983cd76270042cc79527da5c8972f13599ec) | MIT | Schema traversal during Ajv compilation. |
| [`zod` 4.6.7](https://github.com/colinhacks/zod/tree/b500a2ee95134f81d74da7911d7378dd2853d042) | MIT | Runtime schemas and input validation. |
| [`zod-to-json-schema` 3.25.2](https://github.com/StefanTerdell/zod-to-json-schema/tree/a001370dee3fae444371d41355a7bdc5477c519d) | ISC | Compatibility conversion from Zod schemas to JSON Schema. |

[esbuild 0.28.2](https://github.com/evanw/esbuild/tree/609683d892977362a0f99026cb74b96263d728a9)
(MIT) bundles the panel JavaScript and embedded App.
[jsdom 31.3.0](https://github.com/jsdom/jsdom/tree/9ee247c02ae693a29eff4ecd1f610b313d62790b)
(MIT) provides a DOM for panel tests. Both are development dependencies.

### Integration and design references

The public reference links below were checked on 2026-12-07 or 2026-12-08. They describe
interfaces and design precedents used by the current and legacy workflows.

| Reference | What it informed |
| --- | --- |
| [Codex Build skills](https://learn.chatgpt.com/docs/build-skills) | Skill layout, metadata and invocation. |
| [Codex Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) | Native roles, model precedence and child configuration. |
| [Codex Configuration Reference](https://learn.chatgpt.com/docs/config-file/config-reference) | User profiles and model catalog configuration. |
| [Codex Customization](https://learn.chatgpt.com/docs/customization/overview) | The roles of AGENTS instructions, skills and tools. |
| [Codex Plugins](https://learn.chatgpt.com/docs/plugins) | Codex plugin installation and marketplace conventions. |
| [Claude Code CLI reference](https://code.claude.com/docs/en/cli-reference) | Session invocation, resumption and CLI options for the external adapter. |
| [Google Antigravity ACP](https://antigravity.google/docs/cli/acp/) | The Antigravity companion protocol and session calls. |
| [Google Antigravity Hooks](https://antigravity.google/docs/hooks/) | The events and responses used by the protected review hook. |
| [Docker Engine `run` reference](https://docs.docker.com/reference/cli/docker/container/run/) | Container launch options for approved review checks. |
| [Node.js 24 filesystem link API](https://nodejs.org/download/release/v24.22.0/docs/api/fs.html#fssymlinksynctarget-path-type) | File symlinks, directory symlinks and absolute NTFS junction targets in the Windows test fixtures. |
| [Windows CreateSymbolicLinkW](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-createsymboliclinkw) | The Windows privilege and link-type distinctions used to design the fixture probe. |
| [Codex Router](https://github.com/duolahypercho/codex-router) | Provider model IDs, native routing and catalog setup. |
| [Codex Router DeepSeek route tests](https://github.com/duolahypercho/codex-router/blob/main/test/deepseek-v4-1-flash.test.mjs) | Model-ID and route examples for DeepSeek V4.1 Flash. |
| [Codex Router installation guide](https://github.com/duolahypercho/codex-router/blob/main/docs/INSTALL.md) | Local doctor checks and the separate paid smoke test. |
| [DeepSeek Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing/) | Direct DeepSeek model identifiers. |
| [OpenRouter DeepSeek V4.1 Flash](https://openrouter.ai/deepseek/deepseek-v4.1-flash) | OpenRouter's model slug and provider routing. |
| [Superpowers brainstorming](https://github.com/obra/superpowers/blob/main/skills/brainstorming/SKILL.md) | Discover and agree on the design before implementation. |
| [Superpowers writing-plans](https://github.com/obra/superpowers/blob/main/skills/writing-plans/SKILL.md) | Explicit contracts and independently reviewable steps. |
| [Superpowers subagent-driven-development](https://github.com/obra/superpowers/blob/main/skills/subagent-driven-development/SKILL.md) | Bounded worker context and separate specification and quality review. |
| [GSD Core](https://github.com/open-gsd/gsd-core) | Small plans and dependency-ordered worker waves. |
| [Compound Engineering](https://github.com/EveryInc/compound-engineering-plugin) | Record reusable lessons from completed work. |
| [oh-my-codex](https://github.com/Yeachan-Heo/oh-my-codex) | Prior art for a Codex workflow and marketplace layout. |
| [OpenCode agents](https://opencode.ai/docs/agents/) | Legacy primary and subagent definitions and model selection. |
| [OpenCode configuration](https://opencode.ai/docs/config/) | Legacy profile and project configuration locations. |
| [OpenCode models](https://opencode.ai/docs/models/) | Legacy provider and model identifiers. |
| [OpenCode CLI](https://opencode.ai/docs/cli/) | Legacy CLI usage and model lookup. |
| [OpenCode Task implementation](https://github.com/anomalyco/opencode/blob/7624c4f7b39e6696372032c7e5414f742124b139/packages/opencode/src/tool/task.ts) | Historical reference for legacy agent invocation and child-session behavior. |

[Provenance and distribution details](SOURCES.md)

## Judge the result, then the usage

Does the finished product work? Does it look right? How much repair did it need?
Those questions come before token totals.

Moving work to another provider can preserve Codex allowance while adding costs
elsewhere. Tokens are not weekly allowance, and subscription dollar estimates
are not API bills. Resumed sessions may contain cumulative counters. The panel
keeps missing information unknown rather than estimating it.

The original usage result described a particular test. It is not a universal
savings promise for this package or every model combination.
[Record your own build](docs/RECORDING.md) to see what helps your work.

## Before you use it

See [troubleshooting](docs/TROUBLESHOOTING.md) for
setup and compatibility issues. Instructions and file scopes are not an OS sandbox.
Your selected model, credentials, and permissions stay under your control.
Use one active orchestration policy per task.

[Documentation](docs/README.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) ·
[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Sources](SOURCES.md)

MIT licensed. Not affiliated with OpenAI, Anthropic, or DeepSeek.
