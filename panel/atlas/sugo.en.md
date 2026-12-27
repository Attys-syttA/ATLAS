# Getting started

## What is ATLAS? {#mire}

ATLAS brings project activity, tasks and conversations together. Select a picture in this guide to enlarge it. Press Esc to return to the text.

> The pictures use sample data. The demo cannot launch programs or send messages. My workspace is read-only. In the registered dashboard, connect a session in the toolbar and switch conversations using the Codex thread selector.

![The Overview during work: Codex is on step five, Claude is helping, and two messages are waiting in the Inbox](attekintes)

What the name stands for: **{{név}}**.

{{oldalak}}

### Do I need Codex on Crack?

You do not need to install the original Codex on Crack (CoC). The EXE installs the standalone dashboard and Node.js. The demo needs no account. Live Codex chat requires a local Codex installation and a connected thread.

See [ATLAS in Codex](#codexben) for the two optional plugins.

### Faster restarts

The registered dashboard saves a disposable index for metadata-only Codex sessions with summaries or at least 1 MiB of data. It reads the original log directly. The index contains event metadata, counters and offsets, without chat transcripts or tool payloads. Storage is limited to 4 MiB per session and 24 MiB overall. On Windows it lives in `%LOCALAPPDATA%\ATLAS-History`, elsewhere in `~/.atlas-history`. Close the dashboard before deleting this folder. ATLAS will rebuild it. Detailed sessions, the demo and the read-only workspace do not use this index.

ATLAS builds on Codex on Crack by Ethan Rogers. T3 Code by T3 Tools informed task handoffs and usage tracking.

> ATLAS runs on your computer. Only you can open its pages, and it never sends anything out on its own. You decide what an agent can access on the [Permissions](#rights) page.

## Getting started in five steps {#kezdes}

1. **Start the panel** with the `ATLAS-panel-inditas.cmd` file or the desktop shortcut. A black window opens, then the panel opens in your browser. Leave the black window open. It is the engine that runs the panel.
2. **Look around the Overview.** The cards at the top show who is working right now. Click a card to see its details below.
3. **Watch for numbers in the side menu.** A number on an icon means something there needs you: a question, a new reply, a message or work to review.
4. **Talk to an agent** on the [Chat](#chat) page. By default it cannot see any of your files.
5. **Set the look** with the [[Skin]] icon. This browser remembers your choice.

>! Do not refresh with ((F5)). It makes the tab lose its access, and you will have to open the panel again. The [[Refresh]] button is always safe, and the panel also refreshes by itself every few seconds.

### The two commands of the black window

| What to type | What happens |
| ((o)), then ((Enter)) | Opens a new browser tab with valid access |
| ((q)), then ((Enter)) | Stops the panel |

## Parts of the screen {#kepernyo}

![The main parts of the panel, numbered](kepernyo)

1. **Side menu.** Hover over an icon to see its name. The ATLAS emblem at the top opens this help.
2. **[[Repository]] and [[Codex thread]].** These two lists narrow down what you see. If something you saw a moment ago has disappeared, check here first.
3. **[[Refresh]].** Reads everything again right now.
4. **[[Skin]].** The sliders icon on the far right. Colours, text size, background. More about it here: [Appearance](#look).
5. **Status line.** Shows when the panel last refreshed. If the connection drops, this is where you will read about it.
6. **[[Event log]].** You can open it on any page to see what happened in the last few minutes.

? Why do I see the same thread under two repositories?
Because it worked in both. The panel reads this from Codex's own commands. If there is no such trace, you will find the thread under [[No repository identified]].

## Common terms {#szavak}

| Term | Meaning |
| Agent | A program that works on its own when you ask it to: Codex, Claude, Antigravity or a model you have added. |
| Companion agent | An agent that gets part of a task from another agent, usually Codex. |
| Codex thread | A conversation with Codex. It is the same conversation you open in the Codex app. |
| Turn | One request from you and the full reply to it, including the work done along the way. |
| Report | What Codex writes at the end of a turn: what was done and what comes next. |
| Repository | A project folder whose changes Git tracks. |
| Branch | One version of the project in Git. The panel only shows it. It never switches branches. |
| Working copy | A separate copy the agent is allowed to write to. Only you can carry changes over to the original. |
| Local model | An AI model that runs in Ollama on your own computer. Nothing you give it leaves your computer. |
| Token | The unit agents use to measure text. Roughly one syllable of text. |

## ATLAS in the Codex app {#codexben}

To list ATLAS in Codex, open Start → ATLAS → ATLAS – Codex plugins. You need a plugin-capable Codex CLI on PATH. Choose 1 to install or update ATLAS, or 2 to include ATLAS Control Panel. Restart Codex and look under installed plugins.

![Guide to the two plugins in the atlas marketplace](bovitmenyek)

Switching from CoC? ATLAS uses the separate `atlas` marketplace. Both generations expose the same commands. Disable the old core and panel plugins before switching. Toggling just one skill is insufficient. See INSTALL-IN-CODEX.md for migration and rollback.

### Coordinate work with ATLAS

ATLAS coordinates the work and checks the result. Use **Plan** to review how a task could be divided before deciding. Use **Setup** to choose a worker and additional roles.

![The three ATLAS skills](bovitmeny-munka)

### Review work with ATLAS Control Panel

The agent can report progress and submit evidence through the **atlas-panel** MCP server. You decide whether to accept the result. Look for **Attys** as the developer of both plugins.

![ATLAS Control Panel and the atlas-panel connection](bovitmeny-panel)

# Pages

## Launch {#launch}

> In the registered dashboard, select a launch profile, check the preview and confirm. If the button is disabled, the profile explains why. The local program launcher below is a demo.

![The demo launcher with sample data](inditas)

Starts your daily programs with one button and shows which of them are working. Only you can start programs from here. Agents cannot.

1. Choose a preset: [[Full set]], [[Basic]], [[VS Code only]] or [[Check only]]. You can also tick or untick rows one by one.
2. In the [[Which folder should VS Code open?]] list, choose the project.
3. Click [[Launch all]] or [[Launch selected]].

While programs are starting, the [[Do not launch the others]] button stops the queue. Anything that has already started keeps running.

| Column | What it shows |
| [[Launch]] | Whether the program started, and when. |
| [[Working?]] | Whether it is actually running. It does not update by itself. The [[Check now]] button checks again. |

- A program that is already running is not started a second time.
- Closing the panel does not stop anything it started.
- Further down, the [[Codex and MCP processes]] section shows when two copies of Codex are open. That may be on purpose, but do not use the same thread in both at once.

## Overview {#home}

### Workspace folder and automatic discovery

The default dashboard starts with empty selectors. Choose **Workspace folder**, enter an absolute local path, then choose **Allow discovery**. **Refresh** scans for repositories immediately. Repositories without threads are selectable too. Use **All threads** to see conversations started in the folder outside a specific repository.

ATLAS lists up to 200 repositories directly inside the selected folder. If there are none, it checks the selected folder itself. By default, ATLAS shows up to 24 main threads started in the past 30 days and updated in the last 168 hours (7 days), most recent first. Select Filter next to Codex thread to change the time window (1–720 hours) and the thread limit (1–100). Save refreshes the list immediately and keeps both settings across restarts. Commands and file changes in local logs link threads started in the shared folder to repositories. Hidden folders, links, archived sessions and subagent threads are excluded. The registered profile opens separately.

Discovery is read-only. Revoke access under **Workspace folder** or stop the panel to end the grant. **Open registered profile** stops discovery and opens previously connected sessions. Use that profile for Launch and Approvals.

The home page. At a glance you can see who is working, on what, and what is waiting for you.

In Details, **11/4096** means the panel has indexed 11 history summaries out of a capacity of 4096. Green indicates that reading has finished. When the index is full, the oldest entries drop out first. The original log stays intact.

### How to read the plan

A green tick is done, the blue sign is the current step, and an empty circle is still to come.

![In a wide window the plan runs along a single line](terv)

When it does not fit on one line, the path bends like a snake: read the second row from right to left and the third from left to right again. If you are not sure, follow the numbers.

![The same plan in a narrower space, in three rows](tervkigyo)

### Cards

Every agent has a card. Click it to show the details below: the task, the steps of the work plan, the latest change, the model and the tokens used. On the card of an added agent, the [[Open Chat]] button takes you to the conversation.

| Label | Meaning |
| [[In progress]] | Working right now. |
| [[Idle]] | The last turn has finished. That does not necessarily mean the whole task is done. |
| [[Awaiting decision]] | It is up to you whether the work continues. |
| [[Loading, status unknown]] | The panel is still reading the log. Wait a few seconds. |
| [[Started, outcome unknown]] | There is a record of the start but none of the finish. |

### Other sections

- [[Approvals for this thread]]: takes you to the questions and report of the highlighted conversation.
- [[Copy status]]: creates a short summary of the thread. You can edit it before copying. The text of the conversations is not included.
- [[Shared timeline]]: the latest steps of all agents, listed one below the other.
- [[Runs]]: a searchable, filterable list of past and current work.

>! “Ran” and “finished” mean the program stopped without an error. They do not prove that the work itself is good.

## Jobs {#work}

> Explore this page with sample data in the demo. This page cannot perform live actions in the public edition.

![A finished job. Codex called two companion agents, and only your decision is missing](munkak)

This page shows work handed to Codex from another conversation, for example from Dot. Each card follows the whole path: handed over, picked up by Codex, companion agent, result, your decision.

1. Expand the [[Request]] row to read what was asked.
2. The [[Codex reply]] row shows the result.
3. Record your decision with [[Accept]] or [[Decline]]. [[Undo decision]] resets it.

> The decision here is only your own mark. It does not send a message or start any work. To reply to Codex, use the [Approvals](#decision) page.

## Inbox {#posta}

> Explore this page with sample data in the demo. This page cannot perform live actions in the public edition.

![A saved message that Dot does not know about yet](postalada)

Messages to and from Dot and Claude, exchanged through files. This helps when the other party cannot be reached directly from the panel. The panel cannot notify them itself, so you carry the notification over.

1. [[New message]]: choose a recipient, write the message, then click [[Save to Inbox]]. A message can be at most 1600 characters long.
2. Copy the notification. [[Copy and approve work]] lets the recipient carry out what you ask. [[Copy for reply only]] allows a reply only.
3. Paste it into a separate conversation with Dot or Claude and send it. You do not need to copy the text of the message.
4. In the panel, click [[Sent]].
5. Later, [[Check for reply]] reads the reply. After that, choose [[Write reply]] or [[Close thread]].

In the [[Claude and Dot messages]] section you can read the two agents' own messages.

>! Do not put passwords or confidential data in a message. Messages stay on your computer as readable files.

## Chat {#chat}

Start **ATLAS.cmd** and select **ChatGPT** or **OpenAI API** in Chat. The demo and read-only workspace cannot send messages.

### Codex

Start **ATLAS.cmd --codex-chat** to enable the Codex card. Select a verified session connected with details enabled. See the README for the connection command. Chat shows up to 60 recent messages. Sending may start work with the thread's permissions. Do not resend a queued message. Answer interactive questions in Codex. Check billing, as another client may use a different allowance.

![A finished turn with Codex. You can send a new message](codex)

### ChatGPT

With the standard launcher, select **ChatGPT**, then **Prepare sign-in** and **Continue with ChatGPT**. Allow plan usage in the browser. Under **Manage usage and credits**, check your weekly limit. To use only your included allowance, turn off extra credit use for apps in ChatGPT. ATLAS cannot read that setting and never switches to a separate API key.

Choose **Stop** to interrupt a reply or summary and keep your draft. If you stop the summary, ATLAS will also hold back your question. Each request can run for up to 15 minutes and stops after 90 seconds without data. Interrupted requests may still count towards your allowance. ATLAS does not retry automatically.

Select a chat under **Saved conversations** to continue it, or select **New conversation**. ATLAS saves completed exchanges on this computer under your numbered account. The first question and the date of the latest reply identify the chat. After signing out or restarting, sign in with the same numbered account. Use **Earlier messages** to read older exchanges and return to the latest messages to send. **Delete conversation** requires confirmation and only deletes the local copy. ChatGPT web and Desktop history stays separate.

Open **History settings** to choose 2, 4, 6, 8 or 12 recent exchanges in full. By default the first summary is offered when the chat exceeds six exchanges, then updated every four exchanges. Up to three more exchanges are sent in full between updates. Choose **Every exchange** to keep the exact number or **Disabled** to omit older exchanges. Changes are saved with the conversation when you send.

**Review requests** shows the extra usage before you approve. A summary request sends the previous summary if applicable and up to six older exchanges to the selected ChatGPT model. Long histories may require several steps, each approved separately. **Summarise and send** requests the summary and then the reply. A summary uses additional plan allowance and can incur charges with extra credits enabled. A failed summary stops the send. Check **Saved summary** for possible errors. The full local history remains available.

![A saved conversation with ChatGPT](chatgpt)

### OpenAI API

The **OpenAI API** card lets you rehearse locally at no cost. **Preview request** shows the selected model, up to six previous exchanges and the new text. **Run locally** produces a sample reply. Nothing is sent to OpenAI. The seventh exchange replaces the first. Clearing the rehearsal or closing the page removes this history. ChatGPT and Codex conversations stay separate.

Live use requires a separate local budget and an API key configured by the operator. **Switch to paid API** opens a separate conversation. **Review before sending** shows the text and reservation. Only **Approve and send** sends it to OpenAI. The local budget cannot see other applications’ usage. Closing the tab does not reset spending. If delivery is uncertain, check API usage before taking any action. Do not resend.

### Other participants in the demo

The other cards show sample conversations. The demo sends no messages to agents.

![A conversation with Claude Code](cseveges)

### What can the agent see?

By default, only what you type here. You can give it more in these ways:

- **Working repository.** In the [[Working repository]] list, choose the project you are talking about. That alone does not let the agent read it. You have to turn that on in [Permissions](#rights).
- **Status.** [[Attach status]] adds a short summary of a Codex thread to your message.
- **Codex thread.** With the [[Codex thread]] button or its checkbox, you can let the agent read the thread on its own. You can also select a few messages and pass them on with [[Insert selection]].
- **A single outside file.** If the agent asks for one, you see the full path and its reason. Choose [[Allow]] or [[No]]. The request waits for three minutes.

Below the reply, the [[Log]] row shows what the agent actually opened.

### If the agent proposes changes

When writing is turned on, the agent writes to its own working copy. The changes appear line by line under [[Proposed changes]].

1. Open the files and review the green and red lines.
2. [[Apply to original]] writes the changes into the project. [[Discard]] throws the proposal away.
3. If you change your mind, [[Undo]] restores the original, as long as nobody has worked on the files since.

### Managing conversations

- [[Stop]] interrupts the reply. [[New conversation]] starts with a clean slate.
- Older conversations are in the [[Previous conversations]] list. From there you can continue or delete them.
- To copy one message, use its small icon. [[Copy all]] copies everything, and [[Select multiple]] lets you copy a few.
- For Claude Code, [[Open in Claude]] moves the conversation over. From then on, the Claude app's own permissions apply.

> Every message uses up part of that agent's subscription allowance. Models running on your computer do not use any subscription.

## Local work {#local}

> Explore this page with sample data in the demo. This page cannot perform live actions in the public edition.

![Review before saving. The copy is on the left, the replaced data on the right](helyi)

Process files with a model running on your computer. Here the panel never gives the file to Codex or any other cloud agent. First, you need a local model on the [Agents](#agents) page.

| Mode | When to choose it |
| [[Folder with synthetic data]] | Makes copies of several Word, Excel and text files at once. Personal data is replaced with similar made-up data, the same in every file. Formatting is kept. |
| [[One file with redactions]] | Makes a text copy of one file with markers in place of the data. |
| [[Custom task]] | A request in your own words, such as a summary. This mode does not anonymise. |

1. Choose the folder or file and the model, then start the search.
2. Review the matches. Turn off anything that should not be replaced, and add anything that was missed.
3. Read the copy all the way through, tick [[Reviewed, continue]], and save it.

>! The model can make mistakes. A story can reveal who it is about even without a name, so do not skip the read-through.

>! In folder mode, the inventory the panel creates can be used to recover the original data. Do not pass the inventory on with the copies.

Supported formats: txt, md, csv, tsv, log, json, docx, xlsx. PDF and older doc or xls files are not supported. You can switch to another page while the work runs, but do not close the panel, or the work will be lost.

## Approvals {#decision}

> In the registered dashboard, select a submission here. Inspect the evidence, send feedback or expand Approval actions to request changes or approve the revision. The example below uses sample data.

Here you reply to Codex without opening the Codex app. Two kinds of items can appear: a question during work, and a report at the end of a turn.

First, check which conversation you are replying to. The [[Codex thread]] list at the top or a card on the Overview selects it. In the [[All threads]] view, choose from the [[Questions and reports]] list.

### Question during work

1. Select an answer, or click [[Custom reply]] and type it.
2. Click [[Send reply]].
3. Wait for the confirmation. The running turn receives your answer.

You can also answer in the conversation itself with the full code shown next to the option, for example: K4Q8-2. Answering in one place is enough. If two different answers arrive, the first one stands. The panel accepts answers for up to ten minutes. After that, answer in Codex.

![Codex has stopped and is waiting for your decision](kerdes)

### Report at the end of a turn

| Button | What happens |
| [[Accept and continue]] | Immediately sends the short reply shown on the card, and the next turn starts. |
| [[Insert ATLAS template]] | Puts a longer reply in the box. It does not send it yet. |
| [[Request changes]] | Moves you to the box, where you can describe what you want done differently. |
| [[Stop for now]] | Closes the decision without starting any work. It does not stop a task that is already running. |

In an empty box, ((Tab)) copies in the suggested text. ((Enter)) sends, ((Shift + Enter)) starts a new line.

![The report, with the place for your answer below it](jelentes)

### Attachments

With [[Attach files]] you can choose up to four files in total: images (PNG, JPEG, WebP) or UTF-8 text files (.md, .txt), mixed if you like. In the reply box, ((Ctrl + V)) adds a new image to the ones you have already chosen. Older question receivers accept only one image.

Check the previews and the recipient. Images (as PNG) and text together can be at most 6 MiB, and within that, text files can total at most 64 KiB. [[Remove]] deletes only that one file. If you see an error, fix it before sending or leave out the faulty files.

The content of the images and text files reaches Codex along with your reply. File names appear only in the preview. Switching threads clears the attachments. Cover up sensitive data before sending.

### What does the confirmation mean?

| Message | What to do |
| Codex received the reply | Nothing. The new turn has started. |
| Codex queued it | Nothing, but if it does not start, check the thread in Codex. |
| Delivery is uncertain | Check the thread in Codex. **Do not send it again** until you have checked. |

> The panel does not approve permission requests for file operations. Always decide those in Codex itself.

## Usage {#gauge}

Shows how many tokens the Codex threads have used.

![The usage of two threads, one below the other](fogyasztas)

| Row | Meaning |
| [[Direct input]] | What Codex has just read for the first time. |
| [[Output]] | What Codex wrote. |
| [[Cache read]] | Text read earlier that Codex did not have to process again. |

“Partial measurement” means that not all data could be read from the log. [[Subscription limit]] shows [[Unknown]] because the providers supply no reliable data for it. The panel does not guess.

## Agents {#agents}

> Explore this page with sample data in the demo. This page cannot perform live actions in the public edition.

![Two added agents: a local model and Copilot](ugynokok)

Your team. The three main agents are at the top, and [[Added agents]] are below.

1. Click [[Add agent]]. The panel looks for GitHub Copilot and Ollama models on your computer.
2. Click [[Add]]. You can add up to twelve agents.
3. With [[Chat]] you can message the agent right away.

- A new agent has no rights at all. You can grant them on the [Permissions](#rights) page.
- [[Codex can assign work]]: available only for models running on your computer. When it is on, Codex can hand smaller tasks to the model, and the model sees only what Codex passes to it.
- [[Disconnect]]: removes the agent from the panel and revokes all of its permissions. The program stays on your computer, and your conversations with it are kept.
- [[Cloud model: anything it receives leaves your computer]]: the panel uses this label for an Ollama model that does not run on your computer.

## Permissions {#rights}

> Explore this page with sample data in the demo. This page cannot perform live actions in the public edition.

![Claude Code may read the project and write to its own working copy. It cannot run commands](jogok)

Here you decide who can read what. Everything is off by default, and turning something off takes effect immediately.

| Switch | What it allows |
| [[Read working repository]] | The agent can read and search the files of the project chosen in Chat. |
| [[Modify file]] | The agent can write to its own working copy. Only you can carry changes over to the original. Works only when reading is turned on. |
| [[Run commands]] | Blocked for everyone. |
| [[Read panel state]] | Codex can see which agent is working and how far the work has got. It cannot see your conversations. |

- [[Add folder]]: one more folder, with all its subfolders, read-only. Up to ten per agent.
- [[Revoke]]: appears next to every permission. Anything the agent has already read cannot be taken back.
- [[What was read, and what did you change?]]: the log, in time order.

Never readable: folders and files whose names start with a dot, files whose names suggest passwords or keys, system folders and network folders. The panel masks keys it recognises in text.

>! The panel cannot mask a password visible in an image. Only add folders that contain no such images.

> You set the rights of Codex, ChatGPT, Dot and the Claude app in their own programs. ATLAS only displays them.

## Event log {#log}

Everything that happened according to the panel, in time order: agent runs, chats and your own settings. The text of messages is not included.

![The latest events, with the search at the top](naplo)

- Type a word into [[Search the log]], for example a task code.
- In the filter you can choose one agent, the [[Companion agents]] group or your own actions.
- The latest 400 rows are shown at a time. The search also looks through older rows.

# Settings and help

## Appearance {#look}

Opens with the [[Skin]] icon. Every change shows right away, and this browser remembers it. The highlighted name shows your current setting.

![The Appearance window](megjelenes)

![Indigo, Petrol, Graphite, PowerShell, CMD and a light theme](palettak)

{{választék}}

- **Icon set.** With [[Automatic]], the colour palette picks a matching set.
- **Side menu.** In the [[Icons only]] view, page names appear in tooltips. [[Icons and labels]] always shows them.
- **[[Intensity]]:** {{csúszka intensity}}. How strongly the background shows.
- **[[Card transparency]]:** {{csúszka boxes}}. The higher the value, the more the background shows through the cards. If text is hard to read, turn it down.
- **[[Restore defaults]]:** restores every setting to its original value.

> This help also uses your chosen colours, text size and icons.

## What to do if… {#gyik}

? The tab says “Access denied. Press o in the launcher to reopen the panel.”
You probably reloaded the tab, or the panel restarted. In the black window, type ((o)), then ((Enter)). Use the new tab that opens and close the old one.

![The tab has lost its access](zarva)

? “Panel server unavailable.”
The black window was closed or has stopped. Start it again with the `ATLAS-panel-inditas.cmd` file.

? The panel does not start.
Another copy is probably already running. Find the other black window and type ((o)), then ((Enter)) there. To restart it, first type ((q)), then ((Enter)) in that window.

? I cannot see a Codex thread.
Check that the two lists at the top are not narrowing the view. The panel automatically picks up threads from the last two days, up to twelve of them.

? A companion agent is working, but it does not appear.
It appears with a delay of about five seconds. If the panel page was not open, it only shows up afterwards if Codex's log has a record of it.

? I sent a reply and nothing happened.
Read the confirmation on the Approvals page. If the reply was queued or delivery is uncertain, check the thread in Codex first. Do not send it again.

? The agent says it cannot see the file.
In Chat, check that the right working repository is selected. Then check on the Permissions page that reading is turned on. The agent cannot see folders whose names start with a dot even then.

? The text is hard to read because of the background.
In the Appearance window, turn down the [[Card transparency]] or [[Intensity]] slider, or choose the [[Solid colour]] background.

? After an update, the old interface still shows.
In the black window, type ((o)), then ((Enter)). If the new tab also shows the old version, stop the panel and start it again.

## Keyboard shortcuts {#billentyuk}

| Key | Where | What it does |
| ((F1)) | Anywhere in the panel | Opens help at the page you are viewing |
| ((Esc)) | In windows | Closes the help or the open window |
| ((Enter)) | In message and reply boxes | Send |
| ((Shift + Enter)) | In message and reply boxes | New line |
| ((Tab)) | In an empty reply box, on Approvals | Copies in the suggested text |
| ((Ctrl + V)) | In a reply box, on Approvals | Pastes a screenshot |

## Where is my data? {#adatok}

- The panel can only be reached from your own computer. It cannot be opened from another computer.
- ChatGPT account registrations and local conversations are in `~/.atlas-chatgpt`. Completed exchanges and summaries remain on disk after sign-out. Protect your home folder and backups. Sign-in tokens stay in memory until the panel closes or you sign out.
- OpenAI receives the question, selected previous exchanges and any summary. To update a summary, ATLAS sends the previous summary and up to six older exchanges separately.
- Separate API mode uses `ATLAS_OPENAI_API_KEY` and keeps its budget in `~/.atlas-openai`. After approval, the reviewed text goes to OpenAI and usage may cost extra.
- With `--codex-chat`, sending to a registered thread may start work with its existing permissions and billing settings.
- Appearance settings and message marks are stored in your browser. In another browser you start with the default settings.
- Whatever a cloud agent reads goes to its provider: Anthropic for Claude, Google for Antigravity, OpenAI for Codex, GitHub for Copilot.
- A model running on your computer does not send the text you give it anywhere.

## What's new {#ujdonsagok}

In 2.2.13, Filter lets you change the default 168 hours and 24 main threads. Sidebar badges clear when you visit the page. The overview keeps the colored edge until you resolve the item. Focus a button or hover over it for a short explanation. Use Workspace folder to allow read-only discovery. Opening a registered profile is a separate choice.

In 2.2.12, Launch and Approvals stay inside the dashboard and keep your project and thread selection.

The 2.2.11 security update restricts icons to the local set. Words on either side of a help comment stay separate.

In 2.2.10 the plan fits its available space. Saved conversations show the title first. Pictures in both languages can be enlarged.

### 27 December 2026

- Continue saved ChatGPT conversations and choose how much history to share. Long replies now survive reopening.
- Account restrictions and temporary outages have separate messages. Codex chat and paid API mode require separate activation.
- Each API request reserves USD 2.21696 for Astra or USD 0.55424 for Sol. Verified usage determines the final local charge.

### 26 December 2026

- New name and emblem: **ATLAS**, with four icon sets.
- Five colour palettes, including PowerShell and CMD.
- Cinematic backgrounds and adjustable transparency.
- Multiple images and text files with previews on Approvals. Open this help from the ATLAS emblem or with the F1 key.
- This help.
