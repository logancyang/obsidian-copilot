# Copilot Settings

Open **Settings → Copilot** to configure Copilot V4. Settings normally save as soon as you change them. Controls labeled **Apply** or **Save** are the exceptions.

Copilot V4 starts with [Copilot Chat](agent-mode-and-tools.md). Quick Chat remains available for lightweight conversations and as the main chat on mobile. Copilot Chat, its agent settings, and Skills require desktop Obsidian.

> **Choose your data route deliberately.** Copilot-hosted models, cloud BYOK providers, Claude, Codex, remote Miyo servers, and hosted skills can receive the prompt, note excerpts, or files needed for a request. Local models and local Miyo can keep model and search traffic on your computer, but an agent or skill can still use a network service when you ask it to. See [Copilot Plans, Privacy, and Self-Hosting](copilot-plus-and-self-host.md#understand-service-data-routes).

The top of the settings page has two controls that apply across every tab:

| Control                       | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Version and update status** | Shows the installed Copilot version. When an update is available, the link opens Copilot's Obsidian plugin page.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Reset settings**            | Restores non-credential preferences to their defaults after confirmation. It keeps API and license keys, credential-bearing provider rows and their models, the last confirmed paid state, and the history of Copilot folders. Keyless provider rows, including local ones, and their models are reset. Backend model enablement is also reset, so you may need to enable models again under **Basic → Agents**. Reset does not delete `AGENTS.md`, saved chats, commands, skills, or data registered in Miyo. To remove a provider's key, delete the provider under **BYOK**. |

## Basic

Basic contains licensing, the main Copilot Chat setup, Quick Chat model curation, general behavior, vault instructions, and conversation saving.

### Copilot license

| Control                            | Default                   | What it does                                                                                                                                                                                                                                   |
| ---------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **License key**                    | Blank on a new free setup | Paste a Copilot license key, then select **Apply** to validate it. The badge reports the current plan or **Inactive**. The key is stored in this device's Obsidian Keychain.                                                                   |
| **Copilot paid plans / See plans** | Not applicable            | Opens the paid-plan page. Paid access can add Copilot-hosted models, document processing, cloud-backed skills, and other services.                                                                                                             |
| **Miyo / pair Copilot with Miyo**  | Not applicable            | Opens [miyo.md](https://www.miyo.md/). Miyo is a separate local-first knowledge product. Remote Relay access requires a Relay or Lifetime entitlement after its trial; Supporter and eligible legacy Copilot licenses can include that access. |

A Copilot license is optional. You can use Copilot Chat with OpenCode plus BYOK or local models, Claude with your Claude Code account, or Codex with your Codex account. Those vendors may charge separately. See [Copilot Plans, Privacy, and Self-Hosting](copilot-plus-and-self-host.md) for the full free and paid boundary.

### Agents

On desktop, the first selector and four inline tabs control what new chats in Copilot Chat and Quick Chat can use. On mobile, **Quick Chat models** appears directly in **Basic**, below the desktop-only agent notice. Its default model, search, and model switches work the same on both platforms.

| Control                            | Default                      | What it does                                                                                                                                                                                                                                                                                               |
| ---------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Default agent**                  | **OpenCode**                 | Chooses the agent used when you select **New chat** and when Copilot starts a chat automatically. Choosing a model from another agent in the chat's model picker also changes this default. Options are **OpenCode**, **Claude**, and **Codex**.                                                           |
| **Notification**                   | **On**                       | Plays a short sound whenever an agent stops and wants you: the turn finished, the turn hit an error, or a tool is waiting for your approval. It stays quiet while focus is inside that chat, and repeated alerts within one second play only once. Turn it off when you do not want audible notifications. |
| **Sound**                          | **Piano key**                | Chooses which sound plays: **Piano key**, **Marimba**, **Bell**, or **Doorbell**. Selecting one previews it unless another sound played in the last second. Appears only while **Notification** is on.                                                                                                     |
| **OpenCode / Claude / Codex tabs** | **OpenCode** tab opens first | Configure each installed agent, its default model and effort, its enabled models, and its process environment.                                                                                                                                                                                             |
| **Quick Chat tab**                 | Not applicable               | Curates the separate model list used by Quick Chat and Quick Ask. Claude and Codex account models do not become Quick Chat models.                                                                                                                                                                         |

The model controls shared by installed agents behave as follows:

| Control                              | Default                                   | What it does                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Default model**                    | **Agent default** until explicitly chosen | Sets the model for new chats on that agent. An already open chat adopts a changed default on its next turn. A model disabled later remains visible as disabled until you clear or replace the default. New chats start on one of your enabled models instead of that one, and Copilot tells you once which model is no longer offered. |
| **Default effort**                   | **Agent default**                         | Appears as a disabled or dynamic selector according to what the chosen model reports. Available effort names differ by agent and model.                                                                                                                                                                                                |
| **Search models and model switches** | Dynamic                                   | Controls which reported, BYOK, or Copilot-hosted models appear in that agent's model picker. A missing-key label means the model is known but cannot run until its provider key is set.                                                                                                                                                |
| **Environment variables**            | No rows                                   | Select **Add variable** to pass a name and value only to that agent process; use the trash button to remove a row. Names must be valid environment variable identifiers. Values are used literally, so `~` is not expanded. Do not treat this editor as a secret manager.                                                              |

#### OpenCode

Copilot can install and manage OpenCode for you. It can route Copilot-hosted models, supported BYOK providers, local OpenAI-compatible endpoints, and models reported by OpenCode.

When OpenCode is absent:

1. Open **Configure**, choose **Managed by Copilot**, then select **Download & install** to download Copilot's pinned build. Progress and **Cancel** appear in the dialog.
2. If you already installed it, choose **My own installation** and select **Auto-detect**.
3. If detection fails, enter an absolute path and select **Apply**.

The **Configure OpenCode** dialog has these controls:

| Control                      | Default                               | What it does                                                                                                                                                                                                                                                      |
| ---------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Managed by Copilot**       | Selected when no source is configured | Shows the platform, pinned version, and destination. Use **Download & install** for first setup, **Reinstall** to replace the managed copy, and **Uninstall** to remove every Copilot-downloaded OpenCode binary. Uninstall keeps your custom path and BYOK keys. |
| **My own installation**      | Off                                   | Enter an absolute path, then use **Apply**, or select **Auto-detect**. **Clear** forgets the custom path. Applying a valid path switches the active source and removes unused Copilot-managed downloads.                                                          |
| **Update / Update OpenCode** | Shown when an update is needed        | A managed source downloads the pinned version. A custom source runs OpenCode's own `opencode upgrade` command.                                                                                                                                                    |

After installation, choose the **Default model**, **Default effort**, model switches, and optional environment variables such as `XDG_CONFIG_HOME` or `HTTPS_PROXY`. Copilot-hosted models require an eligible Copilot license. BYOK and local models do not.

**Edit approved rules** lists the rules OpenCode saved for the vault folder when you chose **Always allow**. Select **Remove** on a rule to have OpenCode ask again.

#### Claude

Claude uses the Claude Code CLI and the credentials held by that CLI. It does not use Anthropic keys from the BYOK tab. If the installed CLI is too old, Copilot shows the current minimum supported version in the configuration dialog.

Select **Configure** to open these controls:

| Control                      | Default                     | What it does                                                                                                                                                                                                |
| ---------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Claude Code installation** | Auto-detected when possible | Shows the resolved `claude` path. **Auto-detect** searches common install locations, **Apply** validates and saves a custom absolute path, and **Clear** removes an override and returns to auto-detection. |
| **Install it**               | Not applicable              | Shows the platform-specific Claude Code installation command. Copy and run it outside Copilot when Claude is missing or too old.                                                                            |
| **Sign in**                  | Not applicable              | Shows the CLI sign-in command. When supported, the **Sign in** button runs the flow and may expose **Open sign-in page**. Copilot inherits the CLI login and never asks you to paste it into this dialog.   |

The Claude settings card also includes:

| Control                                             | Default                                   | What it does                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Default model / Default effort / model switches** | Agent defaults; models reported by Claude | Curates Claude models for Copilot Chat. Billing and limits belong to your Claude Code account.                                                                                                                                                                                                                                     |
| **Auto mode permissions**                           | **Auto**                                  | **Auto** lets Claude judge risk and still ask about sensitive work. **Accept edits** automatically approves file edits only. **Bypass permissions** skips all checks and should be used only in a trusted vault and task.                                                                                                          |
| **Show extended thinking**                          | Off                                       | Streams Claude's reasoning blocks in the conversation. This can increase token use.                                                                                                                                                                                                                                                |
| **Claude in Chrome**                                | Off                                       | Gives new Claude chats the Claude in Chrome browser tools. Requires the [Claude in Chrome extension](https://claude.com/chrome), connected to Claude Code. Browser actions ask for approval like any other tool.                                                                                                                   |
| **Environment variables**                           | No rows                                   | Passes values such as `CLAUDE_CONFIG_DIR` or `HTTPS_PROXY` to Claude. These can change where Claude reads configuration and credentials.                                                                                                                                                                                           |
| **Approved rules**                                  | Not applicable                            | **Edit approved rules** lists the rules Claude saved when you chose **Allow always**, with the settings file each is saved in. Select **Remove** on a rule to have Claude ask again. A removed rule stays on the page, crossed out, with **Undo** until you leave the page. **Undo** restores it without replacing newer settings. |

#### Codex

Codex uses the `codex-acp` adapter and the login held by the Codex CLI. It does not use an OpenAI API key from the BYOK tab. Managed downloads use the adapter version pinned by Copilot. For an existing or manually installed adapter, **Configure** reports any required compatibility update. See [Codex installation details](agent-mode-and-tools.md#codex).

Select **Configure** to open these controls:

| Control                                             | Default                                  | What it does                                                                                                                                                                                                                                                        |
| --------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **My own installation**                             | Blank until detected or applied          | **Auto-detect** finds a supported `@agentclientprotocol/codex-acp`. **Apply** validates its package and version before saving its path. Copilot does not update it.                                                                                                 |
| **Managed by Copilot**                              | Selected for a new setup                 | Shows the platform, pinned adapter version, and destination. Use **Download & install**, **Reinstall**, or **Uninstall** to manage Copilot's downloaded copies. Installs show progress and an explicit **Cancel** button. No Node.js or npm installation is needed. |
| **Sign in**                                         | Not applicable                           | Starts browser sign-in and shows the verified login status. **Open sign-in page** is available if the browser does not open; you can cancel or retry. There is no key field here.                                                                                   |
| **Default model / Default effort / model switches** | Agent defaults; models reported by Codex | Curates the models available to Codex. Billing and limits belong to the OpenAI or ChatGPT account used by the CLI.                                                                                                                                                  |
| **Environment variables**                           | No rows                                  | Passes values such as `CODEX_HOME` or `OPENAI_BASE_URL` to the adapter.                                                                                                                                                                                             |
| **Approved rules**                                  | Not applicable                           | **Edit approved rules** lists the commands and hosts Codex saved when you chose **Yes, and don't ask again**. Select **Remove** on a rule to have Codex ask again in new chats; a chat that is already open keeps the rule.                                         |

Removing an approved rule keeps your other saved approvals, including approvals saved while the removal is running. A removed rule stays on the page, crossed out, with **Undo** until you leave the page. **Undo** restores only that rule. If its saved text has changed, Undo stops with an error rather than overwriting your edit.

You can also choose **Sign in to Codex** on the chat's status card. For terminal login, run your configured adapter with `cli login` using the same `CODEX_HOME` as Copilot.

The Configure dialog uses the same **Managed by Copilot** and **My own installation** tabs as OpenCode. Switching tabs only changes the controls shown; installing or applying a path changes the active source. **Uninstall** asks for confirmation and keeps your own binary and Codex login.

Codex and Claude share an **Authentication** section. The badge beside its heading shows the current sign-in state. When signed out, choose **Sign in with your browser** or use the displayed terminal command. After signing in, the section shows the account label when the CLI provides one and offers **Sign out** so you can sign in with another account. Sign-out uses the selected CLI profile; environment-provided API keys must be removed from the environment separately.

The Codex row always offers **Configure**, including when its adapter is below the supported minimum. Progress and failure messages are shared with Copilot Chat; open Configure to manage the installation or retry. A custom binary remains usable and is never changed automatically.

See [Copilot Chat](agent-mode-and-tools.md) for setup, permissions, projects, and normal use.

#### Quick Chat

Quick Chat uses Copilot-hosted or BYOK models, not the model currently selected in Copilot Chat.

| Control                                   | Default                                                      | What it does                                                                                                          |
| ----------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| **Default model**                         | **Select model** until an enabled, usable model is available | Chooses the model for new Quick Chat conversations. A licensed setup may seed a Copilot-hosted default.               |
| **Search chat models and model switches** | New BYOK chat models are enabled automatically               | Controls what appears in the Quick Chat model picker. Add or remove providers in **BYOK**, then curate the list here. |

Quick Ask uses an enabled Quick Chat model, starting with **Default quick command model** in the **Commands** tab. This default is shared with Quick Command and saved commands set to **Default model**. Popup model changes apply only to that run. See [Quick Chat](chat-interface.md) and [Quick Ask](custom-commands.md#quick-ask).

### General

| Control                     | Default          | What it does                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Open plugin in**          | **Sidebar view** | Chooses whether Copilot opens in a sidebar leaf or an editor tab. Options are **Sidebar view** and **Editor**.                                                                                                                                                                                                                                                                                    |
| **Send shortcut**           | **Enter**        | Chooses **Enter** or **Shift + Enter** to send. If the shortcut does not work, check **Obsidian → Hotkeys** for a conflict.                                                                                                                                                                                                                                                                       |
| **Auto-attach active note** | On               | Attaches the active note to each new Copilot Chat and Quick Chat. Turn it off to add the **Active Note** yourself from **Add context** or with `@`.                                                                                                                                                                                                                                               |
| **Note selection toolbar**  | On               | On desktop, shows **Add to chat** and **Quick Ask** when you select text in a note, and **Add to chat** in a PDF or in another plugin's text editor for a file, such as LaTeX Live's. With it off, selecting text shows neither; in a note's editing view, both stay in the right-click **Copilot** menu.                                                                                         |
| **Copilot folder location** | `copilot`        | Sets the root for conversations, custom prompts, system prompts, skills, and projects. Press Enter or select **Apply** to validate and confirm the change. Folder names can't start with a dot, because Obsidian hides those folders. If your folder was hidden, such as `.copilot`, Copilot moves it to the same name without the dot when it starts. The folder button reveals the active root. |

Changing the Copilot folder does not move existing files. The old root remains treated as Copilot data, and a new root that already contains notes becomes excluded from Copilot search. Move files yourself after the change. Copilot applies the new root to its own search results immediately. Miyo results follow the registered folder's rules, so update them in the Miyo app to skip the new root.

### Custom instructions

| Control                       | Default                              | What it does                                                                                                                                                                                                                                                                                |
| ----------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Custom vault instructions** | Blank `AGENTS.md`                    | Edits the root `AGENTS.md` used by Copilot Chat and, by default, Quick Chat. Text saves automatically after a short delay. **Open AGENTS.md** closes settings and opens the file as a note. Quick Chat reads saved edits on its next request; start a new chat after changing instructions. |
| **Saved Chat prompt notice**  | Hidden unless old prompt files exist | Points updating users to their old system-prompt files so useful instructions can be copied into `AGENTS.md`. It does not migrate or delete those files.                                                                                                                                    |

Empty instruction fields show a fixed example until you type.

See [`AGENTS.md` examples](agents-md-examples.md) and [Projects](projects.md) for project-specific instructions.

### Saving chats

| Control                        | Default                    | What it does                                                                                                                                                                                                                                                                                                                           |
| ------------------------------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Autosave chats as Markdown** | On                         | Writes a Markdown note under `<Copilot folder>/copilot-conversations/` after each user message and response. Turning this off skips automatic note creation. Copilot Chat keeps existing notes up to date. **Copy chat link** creates a note if needed. Quick Chat offers **Save chat as note**.                                       |
| **Chat note name template**    | `{$topic}@{$date}_{$time}` | Expand the disclosure, edit the template, then select **Apply**. It controls automatic and manual conversation-note names. The template must contain `{$topic}`, `{$date}`, and `{$time}` and cannot add backslashes, slashes, colons, asterisks, question marks, quotes, angle brackets, or vertical bars outside those placeholders. |

**Local chat history stays on when Markdown autosave is off.** Copilot Chat keeps titles, reply summaries and last-message previews on this device so you can find conversations in **All chats** after restarting Obsidian. A preview can include up to 300 characters of your question, plus an ellipsis if shortened. If you stop before any reply text arrives, the question stays in the preview. Once Copilot saves a partial or complete reply in local history, that text replaces the question in the preview. Your first question can still appear in the chat title.

## BYOK

Bring Your Own Key connects Copilot directly to a model provider, compatible gateway, Ollama, LM Studio, or another OpenAI-compatible endpoint. No Copilot license is required. Cloud-provider billing and data handling belong to that provider.

### Add a provider

1. Select **Add a provider**.
2. Search or choose from **Recommended** providers, **Self-host** templates for Ollama and LM Studio, the dynamic **More providers** catalog, or **Add a custom provider**.
3. Complete the configuration and select at least one model.
4. Select **Save**. New chat models are enabled for Quick Chat and OpenCode automatically; curate each list later under **Basic → Agents**.

The configuration dialog contains:

| Control                     | Default                                           | What it does                                                                                                                                                                                                                                     |
| --------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Display name**            | Provider name                                     | Changes the label shown throughout Copilot.                                                                                                                                                                                                      |
| **API key**                 | Blank; required or optional according to provider | **Test** verifies the current key and refreshes model discovery. In edit mode, **Clear** stages key removal until you select **Save**. Required-key providers cannot be saved without a key. Keys are stored in this device's Obsidian Keychain. |
| **Base URL**                | Provider's standard endpoint when known           | Overrides where Copilot sends requests. A custom OpenAI-compatible provider must have a Base URL. Ollama defaults to `http://localhost:11434/v1`; LM Studio defaults to `http://localhost:1234/v1`.                                              |
| **Enable CORS**             | Off                                               | Compatibility option for Quick Chat endpoints that reject browser-style requests. When enabled, responses arrive only after completion instead of streaming token by token. It does not change OpenCode routing.                                 |
| **Model ID → Add**          | Blank                                             | Adds an exact model ID manually. Use this when an endpoint cannot list models. A typed ID can be removed from the candidate list with its remove button.                                                                                         |
| **Search available models** | Blank                                             | Filters discovered, previously configured, and manually added models. Check each model you want to save. Model rows can show context size, release date, and capabilities when known.                                                            |
| **Save / Cancel**           | Save disabled until the setup is usable           | Save requires at least one model, a required key when applicable, and a routable custom endpoint. A conclusive invalid-key result blocks saving; a temporary network failure does not prevent an offline setup from being saved.                 |

### Manage providers and models

| Control                   | What it does                                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **Search providers**      | Filters by provider name, model name, or model ID.                                                                            |
| **Provider card**         | Expand it to see configured models. The status reads **Running** for keyless local providers, **API key set**, or **No key**. |
| **More actions → Edit**   | Reopens the full configuration dialog, where you can change the name, key, Base URL, CORS behavior, and selected models.      |
| **More actions → Remove** | Removes the provider and all of its models from every model picker after confirmation.                                        |
| **Remove model**          | The remove button on an expanded model row removes that model from the provider and all model pickers after confirmation.     |

When Self-Host Mode is on, local and self-hosted endpoints sort first. Cloud providers remain usable but receive a cloud-egress warning. See [Model Sources and BYOK](llm-providers.md) for routing details and local-server setup.

## Miyo

Miyo supplies Copilot's current semantic search and selected chat-history search through the connected Miyo service. A local search connection keeps those requests on your computer; a remote connection sends them to the address you enter. PDF and EPUB processing in Copilot Chat and Quick Chat also goes through the connected Miyo service.

### Connection

| Control                                | Default                   | What it does                                                                                                                                                                                                                                                                            |
| -------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Miyo → Connect**                     | Disconnected              | Probes local discovery or the configured remote server. A healthy connection shows **Connected · local** or **Connected · remote**. If an enabled server becomes unreachable, the pill shows **Unavailable**. Select the pill to **Disconnect** and return Copilot to non-Miyo routing. |
| **Download**                           | Not applicable            | Opens [miyo.md](https://www.miyo.md/) when Miyo is not installed.                                                                                                                                                                                                                       |
| **Connector · Relay → Set up in Miyo** | Status detected from Miyo | Opens Miyo's Connector setup. Connector can let cloud ChatGPT or Claude clients read and write registered local files. This is a separate, explicit Miyo Relay setup and privacy boundary.                                                                                              |
| **Remote Miyo server (advanced)**      | Blank                     | Expand the disclosure and enter a server URL. Blank uses local discovery. The value saves on blur and is used by both Copilot's Miyo connection and the Connector row.                                                                                                                  |

When Copilot first registers a vault, it sends the subfolders of its current and historical working folders, except `projects/`, and Obsidian's ignored paths as the folder's initial Miyo exclusions. Copilot does not overwrite an existing registration or later Miyo edits. Copilot search, Relevant Notes, and chat's Miyo search show what Miyo returns. Manage the registered folder's server-side scope in Miyo; those rules also determine what any enabled Relay client can read.

If Miyo is reachable but the vault is not registered, the connection dialog offers **Register & connect** for a local Miyo. With a remote server or mobile setup, select **Open Miyo**, add the vault there, then **Retry**. Register only folders you intend Miyo and any enabled Relay clients to access.

### Powered by Miyo

| Control                          | Default                                    | Dependency and effect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Semantic search for agents**   | On                                         | Desktop-only, and hidden on mobile, where Copilot Chat does not run. Requires a reachable Miyo to turn on. While Miyo is connected it gives Claude, Codex and OpenCode a Miyo search tool; turning it off or disconnecting removes the tool from new chats. The switch remains available if Miyo later goes offline. Searches are local and unlimited when Miyo is local.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Search scope**                 | **Current vault**                          | Available while connected. **Current vault** restricts integrated searches to this vault. **Unrestricted** searches everything registered in that Miyo instance. With **Current vault**, you can also tick other Miyo folders, including synced chat folders, for Quick Chat and agents to search alongside the vault. This needs a Miyo version that can search several folders; an older Miyo searches only the vault. A ticked folder this Miyo doesn't have is marked **Not in Miyo**. Quick Chat skips it, and agents search only the vault until you untick it. Scope is a retrieval preference, not an authorization boundary.                                                                                                                                                                             |
| **Maximum results**              | 20                                         | Shown while **Semantic search for agents** is on. The most notes one agent search returns, from 1 to 20. A lower cap also shortens the result, which helps local models with small context windows. A list of notes by date can hold more, within the same length.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Search variants**              | 2                                          | Shown while **Semantic search for agents** is on. How many rephrasings of the question an agent search can add, from 0 to 2. At 0, agents search with the question alone.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Search chat → Manage in Miyo** | Not set up until Miyo reports chat sources | Shows whether ChatGPT or Claude chat sources are ready or syncing, and opens Miyo to manage them. Chat search is separate from vault search.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Miyo document processing**     | On                                         | Lets Miyo parse documents. While Miyo is connected, Copilot Chat gives agents Copilot's Miyo parse tool for PDF and EPUB, and Quick Chat reads PDFs through Miyo. Both ask the connected Miyo service, so a configured remote server parses vault files there and can't reach files outside the vault. If Miyo cannot parse a file, the agent reports the error and reads the file with its own tools. When off, Copilot Chat reads documents with the agent's own tools, and Quick Chat cannot read PDFs and points you to Miyo and Copilot Chat. Outside the Miyo route, EPUB and ordinary non-PDF formats such as DOCX are unsupported in regular chat context; Projects hand binary files to the agent as original paths instead of converting them. The switch remains available while Miyo is disconnected. |

See [Miyo: Local-First Search and AI Ownership](vault-search-and-indexing.md) for setup, privacy, search behavior, and troubleshooting.

## Skills

Skills are reusable instruction packets centered on a `SKILL.md` file. The Skills tab is desktop-only and does not require a Copilot license. Individual cloud-backed skills can still require paid Copilot access or another service.

Copilot discovers skills automatically from:

- `<Copilot folder>/skills/`, the shared home, which defaults to `copilot/skills/`
- `.opencode/skills/`
- `.claude/skills/`
- `.agents/skills/`

There is no separate Skills folder setting. Change the root under **Basic → General → Copilot folder location**.

The tab separates **Your skills** from **Built-in skills**. Your skills keeps the editing, properties, and deletion controls described below. Built-in skills are maintained by Copilot; you can preview their content but cannot edit, rename, or delete them from this tab.

Each built-in skill has per-agent icon switches. While a change is saving, only that skill’s controls are temporarily unavailable. Choose **Disable skill** from its overflow menu to disable it for every agent. Disabling the whole skill removes its entire folder and agent links, including any files you added inside the folder, while leaving its row visible so you can re-enable it. Keep custom skills and files in separate folders. Turning off one agent removes that agent's access and remembers your choice. Restarting Obsidian, updating Copilot, or changing the Copilot folder does not reset these choices. Re-enabling a skill preserves its per-agent opt-outs. Only opt-outs are saved. Turning a skill and all of its agents back on clears that skill’s preference entry; skills that are on for every agent need no entry. Retired skills lose their saved preferences and entire folders, and renamed skills start with fresh defaults.

Copilot generates a built-in skill only when at least one available agent can use it. Agents that have not been set up do not receive skill links or new skill directories. Existing shared skill files are retained when an agent is temporarily unavailable on this device. When another agent becomes available, Copilot automatically enables eligible built-in skills for it unless you previously disabled that skill or that agent's access to it. In new installs, web search and web fetch start disabled; choose **Enable skill** from the overflow menu to turn one on. The Obsidian skills start on for OpenCode only, and `obsidian-bases` also for Codex; select another agent's icon to turn one on for it. Disabling every current agent individually does not disable the skill for future agents; choose **Disable skill** for that.

If Copilot finds a `SKILL.md` that it cannot load, a warning dot appears on the Skills tab and the top of that tab shows how many skills are not available to agents. Choose **View details** to see each file's path, its specific error, and the rejected line when available. Long rejected lines stay collapsed until you choose **Show more**. **Fix with agent** opens a fresh vault-wide chat using your saved default agent and model, with the file diagnostics filled into the composer but not sent; review the request and press Enter when ready. When several skills failed, **Fix all with agent** prepares one reviewable request for the full list. You can also choose **Open SKILL.md** to edit an indexed file in Obsidian or a hidden agent file in your default editor, while **Reveal in vault** or **Show in folder** locates it. The notice and warning dot disappear after the repaired file loads successfully; returning to Obsidian refreshes files edited externally.

### Your skills controls

| Control                                       | What it does                                                                                                                                                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Search skills**                             | Filters the visible name and description. The adjacent count reports skills that loaded successfully; files awaiting repair are listed separately above it.                                                         |
| **OpenCode, Claude, and Codex icon switches** | Enables or disables the skill for each agent by managing a link in that agent's native skills folder. A project-only or duplicated skill may first require migration into the shared folder.                        |
| **Edit SKILL.md**                             | Opens the shared skill in Obsidian. A skill under a hidden agent folder opens with the system's default editor.                                                                                                     |
| **Properties…**                               | Edits structured `SKILL.md` frontmatter.                                                                                                                                                                            |
| **Reveal in vault**                           | Reveals a shared skill folder in Obsidian's File Explorer. Hidden agent folders may need your system file manager.                                                                                                  |
| **Delete…**                                   | Lists every real folder and link that will be removed, then asks for confirmation. Deletion has no built-in undo; vault sync or Git is the recovery path.                                                           |
| **Migrate to shared folder**                  | Appears for identical copies spread across agent folders. It consolidates them into one shared copy and creates links for the enabled agents. Editing and deletion remain locked until the copies are consolidated. |

The **Properties** dialog contains:

| Control                                     | Default               | What it does                                                                                                                                                                            |
| ------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Name**                                    | Current folder name   | Renames the skill. Names are required, at most 64 characters, lowercase alphanumeric with single hyphens, and have no leading or trailing hyphen. This is the `/skill-name` users type. |
| **Description**                             | Current description   | Required summary of when the skill should be used, up to 1,024 characters.                                                                                                              |
| **Allowed tools**                           | Blank unless declared | Writes the tool allow-list used by agents that support this skill field.                                                                                                                |
| **Model override**                          | Blank                 | Claude Code only. Requests a specific Claude model for this skill.                                                                                                                      |
| **Don't let Claude invoke this on its own** | Off                   | Claude Code only. When on, Claude cannot select the skill automatically.                                                                                                                |
| **Hide from slash menu**                    | Off                   | Claude Code only. When on, the skill does not appear in Claude's slash menu.                                                                                                            |
| **Save / Cancel**                           | Not applicable        | Save validates the name and description and writes the `SKILL.md`; a name collision keeps the dialog open.                                                                              |

When a toggle needs to move or consolidate a skill, Copilot previews every move, deletion, and link it will create. **Don't ask again for future migrations** suppresses later migration confirmations. Leave it off if you want to review each filesystem change.

On Windows, creating links can require administrator access or **Settings → Privacy & security → For developers → Developer Mode**. A warning appears after a permission failure. Vaults under OneDrive, iCloud, or Dropbox can also show a sync warning because a sync client may replace links; re-toggle the agent to recreate one.

See [Skills across agents](agent-mode-and-tools.md#skills-across-agents).

## Connectors

The tab lists the services you connected and their status. Click **Browse connectors** to add one. See [Connectors](connectors.md).

## Command

Custom commands are reusable prompt files loaded from `<Copilot folder>/copilot-custom-prompts/`. The Command tab and command execution do not require a Copilot license, but the selected model or hosted service can have its own cost. Editing the Markdown files directly updates this tab.

### Command-wide controls

| Control                         | Default          | What it does                                                                                                                                                                                             |
| ------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Default quick command model** | **Select model** | Shared by Quick Ask, Quick Command, and saved commands set to **Default model**. Choose from enabled Quick Chat models. If a saved command has no usable model, configure it here and rerun the command. |
| **Command templating**          | On               | Resolves variables such as active note, folder, tag, and selected text. Turn it off when prompt braces should remain literal.                                                                            |
| **Command sort order**          | **Recency**      | **Recency** sorts by last use, **Alphabetical** sorts by name, and **Manual** uses the saved drag order.                                                                                                 |
| **Generate defaults**           | Not applicable   | After confirmation, adds Copilot's starter command files to the custom-prompts folder. It does not replace the folder setting because that folder derives from the Copilot root.                         |
| **Add command**                 | Not applicable   | Opens the command editor with a blank command.                                                                                                                                                           |

### Command list and editor

| Control                  | Default                 | What it does                                                                                                        |
| ------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Drag handle**          | Saved order             | Reorders commands. Choose **Manual** if you want drag order to control the slash menu.                              |
| **Right-click**          | On for a new command    | Shows the command in the editor right-click menu.                                                                   |
| **Slash menu**           | On for a new command    | Shows the command after `/` in Quick Chat and Copilot Chat. Sending resolves the command name to its saved prompt.  |
| **Edit**                 | Not applicable          | Opens the command editor.                                                                                           |
| **Duplicate**            | Not applicable          | Creates a uniquely named copy beside the original.                                                                  |
| **Delete**               | Not applicable          | Permanently removes the command's Markdown file after confirmation.                                                 |
| **Name**                 | Blank for a new command | Required unique command name.                                                                                       |
| **Prompt**               | Blank for a new command | Required prompt body. With templating on, the syntax helper shows the supported note variables.                     |
| **Model (optional)**     | **Default model**       | Selects a Quick Chat model for editor and command-palette runs. A slash run in Copilot Chat uses that chat's model. |
| **Show in context menu** | On                      | Same setting as **Right-click** in the list.                                                                        |
| **Show in slash menu**   | On                      | Same setting as **Slash menu** in the list.                                                                         |
| **Save / Cancel**        | Not applicable          | Save validates and writes the command file.                                                                         |

See [Copilot Commands and Quick Ask](custom-commands.md) for prompt variables, invocation, and Quick Ask.

## Self-Host

Self-Host Mode is an optional presentation and routing aid for licenses whose signed entitlement includes Self-Host. The tab labels it a **Lifetime license** feature for Believer and Supporter access. A local BYOK model and local Miyo do not require this entitlement.

> **Self-Host Mode is not a firewall.** It flags and sorts cloud options but does not disable them. Claude, Codex, Copilot-hosted models, cloud BYOK providers, Firecrawl, Perplexity, Parallel, Exa, and Supadata can still send data off-device when selected.

| Control                   | Default        | Dependency and effect                                                                                                                                                                                                                                             |
| ------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Enable Self-Host Mode** | Off            | Can turn on only when the current signed entitlement grants Self-Host. Turning it off is always allowed. While on, local options sort first and cloud agents, providers, and models receive warnings. The entitlement can remain usable offline until it expires. |
| **Web search provider**   | **Firecrawl**  | Enabled only while Self-Host Mode is on. Chooses **Firecrawl**, **Perplexity Sonar**, **Parallel**, or **Exa** as the web-search skill provider.                                                                                                                  |
| **Firecrawl API Key**     | Blank          | Appears when Firecrawl is selected. Enables Firecrawl web search and fetch. Firecrawl is a separate third-party service.                                                                                                                                          |
| **Perplexity API Key**    | Blank          | Appears when Perplexity Sonar is selected. Enables Perplexity web search. Perplexity is a separate third-party service.                                                                                                                                           |
| **Parallel API Key**      | Blank          | Appears when Parallel is selected. Enables Parallel web search. Parallel is a separate third-party service.                                                                                                                                                       |
| **Exa API Key**           | Blank          | Appears when Exa is selected. Enables Exa web search. Exa is a separate third-party service.                                                                                                                                                                      |
| **Supadata API key**      | Blank          | Enables YouTube transcript retrieval through Supadata, a separate third-party service.                                                                                                                                                                            |
| **Open BYOK**             | Not applicable | Opens the BYOK tab, where you add local or self-hosted OpenAI-compatible endpoints. It does not choose or install a model automatically.                                                                                                                          |

All controls below the main switch are disabled while Self-Host Mode is off. See [Copilot Plans, Privacy, and Self-Hosting](copilot-plus-and-self-host.md#self-host-mode-is-a-guide-not-a-firewall) for routes and limitations.

## Advanced

Advanced contains the Copilot Chat tab switch and diagnostic controls.

### Copilot Chat

| Control                   | Default | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Enable tab management** | Off     | Shows a tab for each chat you open in Copilot Chat, so you can return to it in one click. In a chat, the tabs and a **New chat** (+) button take the place of the chat's header; on the home they sit below its header. Opening a chat that already has a tab selects it. Closing a tab, or turning this off, never stops or deletes the chat. Turning it back on shows the tabs you had. The first time you open the Copilot home with this off, a short dialog points you to **Chats** and links here. |

### Debugging & support

One place to report a problem, plus the switches for the two logs a report can carry.

| Control                                    | Default        | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Report an issue**                        | Not applicable | Desktop-only, in two pages. First, describe what went wrong and tick which attachments to include; then review what was actually packed into a single zip and upload it. Copilot uploads that zip privately and opens a prefilled GitHub issue carrying only the report ID. Nothing leaves this device until you choose to upload, and nothing on the issue itself can download the bundle.                                                                                                                                                                                           |
| **Offer feedback reports in Copilot Chat** | On             | When Copilot itself fails in Copilot Chat, such as a Copilot tool erroring or a needed tool missing, the agent can draft a bug report as a card in the chat. The agent's own mistakes and answers don't get a card. A reply that fails with an error gets the same card, unless your AI provider reports an authentication failure, used-up quota or credit, or a rate limit. **Review & report** opens **Report an issue** with the draft filled in; nothing is sent unless you upload it. Turn this off, or press **Don't offer again** on a card, to stop the agent from offering. |
| **Debug mode**                             | Off            | Logs Quick Chat activity to **View → Toggle Developer Tools**. Turn it on and reproduce the problem before you report an issue, so the Copilot log a report collects actually contains it. It does not control the Agent activity log below.                                                                                                                                                                                                                                                                                                                                          |
| **Agent activity log**                     | On             | Records the messages between Copilot and the agent, so a report always has recent activity to attach. The log is plain text, lives on this device outside your vault, and can contain your prompts, note contents, and tool inputs or outputs. Turn it off to stop further logging. On the same row, **Open** shows the log file on disk and **Clear** deletes it; both are desktop-only.                                                                                                                                                                                             |

The Copilot log can still be saved by hand whenever you want it: run **Copilot: Open Copilot log file** from the command palette to write it into your vault as a note and open it.

See [Troubleshooting and FAQ](troubleshooting-and-faq.md) before sharing logs or filing an issue.
