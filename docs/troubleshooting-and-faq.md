# Troubleshooting and FAQ

Start in **Settings → Copilot → Basic → Agents** and check the status beside the agent you want to use.

## Copilot is starting or did not start

### A Copilot tab or Copilot's settings say “Starting Copilot…”

Copilot finishes loading in the background after Obsidian opens your vault, so the vault never waits for it. Until it is ready, Copilot tabs that were open last time and **Settings → Copilot** show **Starting Copilot…**, and Copilot's commands and ribbon icon are not there yet. This usually lasts a moment. The first start after an update can take longer while Copilot updates your settings.

Keep the tab open. It turns back into your chat as soon as Copilot is ready, and the settings page fills in on its own.

### “Copilot failed to start”

Copilot ran into an error while loading and stayed off for this session. To see the error, open the developer console (**View → Toggle Developer Tools**, then the **Console** tab). Then turn Copilot off and on again under **Settings → Community plugins**, or restart Obsidian. If the notice comes back, open an issue and include the error from the console.

## Copilot Chat setup

### Copilot Chat opens Select your agent

Copilot opens **Select your agent** when your default agent is missing, outdated or not signed in. Each agent shows why it can't start.

- Click **Configure** to fix that agent, or pick another agent that is ready and click **Start chat**.
- If an agent is still starting, wait for it to finish before you start another. **Configure** stays available while you wait.
- A chat that is already open keeps its conversation and your unsent draft, with a warning above the chat.

### OpenCode shows “isn't installed” or “setup error”

1. Open **Basic → Agents → OpenCode**.
2. Click **Install OpenCode** or **Configure**. Under **Managed by Copilot**, select **Download & install**. If it fails, read the displayed error and retry.
3. If OpenCode is already on your computer, choose **My own installation** and select **Auto-detect**. If detection misses it, enter its absolute path and choose **Apply**.

Use **Configure → Managed by Copilot** to reinstall or uninstall it. Setup is complete at **Ready**.

### Claude shows “Update required,” cannot be found, or is signed out

- **Update required:** update Claude Code to the minimum version shown by Copilot, then run **Configure Claude → Auto-detect**. For a custom path, update that installation or choose **Clear**.
- **Not found:** run the displayed install command, then choose **Auto-detect**, or enter the absolute path to `claude`.
- **Signed out:** choose **Sign in**. If **Open sign-in page** appears, use it to finish authentication.

Copilot uses your Claude Code login; there is no API key to paste here.

### Codex is installed, but Copilot cannot find it

Copilot connects through `codex-acp`, not the `codex` executable alone. Manual installations require a supported `@agentclientprotocol/codex-acp` adapter. **Configure** reports any required compatibility update; managed downloads use the version pinned by Copilot.

1. Open **Basic → Agents → Codex** and click **Install Codex** or **Configure**.
2. Choose **Download & install** under **Managed by Copilot**. If this first installation fails, read the error in Configure, fix the reported problem, then choose **Download & install** again. Failed updates of an already-managed adapter show the same error in Settings and Copilot Chat. Use **Retry** in either place.
3. For an adapter you manage yourself, choose **My own installation**, then **Auto-detect** or enter the absolute path to `codex-acp` on macOS/Linux or its `dist\index.js` on Windows. Copilot does not update your own installation.
4. Click **Sign in with your browser** and finish authentication in your browser. If it does not open, click **Open sign-in page**. Cancel or retry if needed. Managed Codex includes its runtime; Node.js and npm are not required.

If a chat shows **Codex not signed in**, click **Sign in**. To sign in from a terminal, open **Configure**, follow **Sign in using a terminal instead** and run the command shown.

See [Get started with your own API key or subscription](getting-started.md) for the first setup and [Set up agents on Windows](agent-mode-windows-setup.md) for Windows-specific commands.

## Models, licenses, and API keys

### No models are enabled for Quick Chat

Open **Basic → Agents → Quick Chat**, enable a model, and choose a **Default model**. If none are configured, first add a provider under **Settings → Copilot → BYOK**.

- **Add API key:** edit that provider under **BYOK**.
- **Not offered by agent:** the active agent no longer advertises that saved model. Select one it currently offers.
- A locked Copilot-hosted model requires an active license under **Basic → Copilot Plus → Enter license key**. **This key didn't work** means that key was not accepted.

Claude and Codex models come from their CLI accounts; BYOK serves OpenCode and Quick Chat. See [Choose models and effort](models-and-parameters.md) and [API keys and local models](llm-providers.md).

### Keys disappeared

V4 stores secrets in the Obsidian Keychain. Keys are per device and do not follow a synced vault, so re-enter them under **BYOK** on each device.

Do not delete `data.json`: it contains the vault's Keychain namespace. Use the in-app reset; it does not delete Keychain entries.

## A chat is waiting or behaving unexpectedly

### Nothing happens after you send

Look for **Permission required** or **Question for you**. Review the inputs or diff, then choose an offered option. See [Permissions](permissions.md#approve-or-deny-a-request). Check the count on **Chats** to see whether another chat needs you.

Permission choices depend on the active agent. **Stop** cancels the current reply and Claude's running subagents, including their unanswered requests. Review every persistent permission carefully.

### A reply says “Retrying after an error from the model provider”

OpenCode could not get an answer from the model's provider and is trying again. The message in quotes comes from the provider. For a local model, check that its server, such as Ollama, is running. Otherwise, click **Stop** and choose another model.

### You cannot switch agents in the current chat

A chat keeps its original agent after work begins. Create an empty chat to choose another. Use **All chats** on the Copilot Chat home for earlier work.

### A skill or skill command is missing

In **Settings → Copilot → Skills**, confirm the skill has a valid `SKILL.md` and is turned on for your agent. Turn it off and on for that agent to recreate its link.

On Windows, **Turn on Windows Developer Mode to share skills with your agents** means you must enable **Settings → Privacy & security → For developers → Developer Mode** (or run Obsidian as administrator), then turn the skill off and on again. The same repair works when vault sync replaces a link.

Learn more in [Skills](skills.md).

### A connector shows Needs login or Couldn't reach

See [Reconnect a service](connectors.md#reconnect-a-service).

### The agent can't use a service you just connected

Click **Reload** on the chat's **settings changed** notice, then send your next message. Learn more in [Connectors](connectors.md).

## Miyo is unavailable or search is not running

Open **Settings → Copilot → Miyo** and read the badge beside your connection: **Connected**, **Checking…** or **Offline**. To learn what Miyo does, see [Miyo: search your notes by meaning](vault-search-and-indexing.md).

### Copilot can't connect to Miyo

- **Offline** or **Miyo is unavailable:** open Miyo, then click **Check connection**.
- **Couldn't connect to this server:** check the **Server address**, that the host computer is awake and running Miyo, and that this device can reach it. For Tailscale, see [If the connection or search fails](miyo-remote-setup.md#if-the-connection-or-search-fails).
- **Enter a valid HTTP or HTTPS server address:** enter the full address, such as `https://your-server.example/miyo`, without a user name or password in it.
- **On a phone or tablet:** **Local** is unavailable. Select **Remote server** and enter the address of a Miyo on another computer.

### Copilot asks you to register this vault with Miyo

- **Register this vault with Miyo:** on the computer running Miyo, choose **Register & connect**.
- **With a remote server or on mobile:** Copilot can't register the vault. Add it in Miyo on the host, then click **Connect** again. Its folder name in Miyo must match the vault name.
- **Registration fails:** Copilot shows why Miyo refused the vault, such as a folder in Miyo that already contains it or has the same name. Fix that folder in Miyo, then choose **Retry**.

**Connected** means Copilot reached Miyo. It does not mean this vault is registered.

### Agents don't search with Miyo

- Check that **Semantic search for agents** is on under **Powered by Miyo**, then start a new chat. The switch is only on desktop.
- If the Miyo search card in the chat shows a failure, open Miyo and ask again. The agent keeps searching with its file tools meanwhile.

### Miyo doesn't find a note

- **A new note is missing:** run **Refresh Miyo index** from the command palette. Miyo shows indexing progress.
- **A note is still indexing or excluded:** check the note's folder in Miyo. With a remote server, check the host's copy of the note.
- **Miyo indexes a folder you wanted skipped:** add an exclusion in Miyo. See [Review which notes are included](miyo-setup.md#3-review-which-notes-are-included).
- **No relevant result:** check that the note is indexed and has text, then describe the idea with more context.
- **Relevant Notes shows a card instead of notes:** see [If suggestions do not appear](relevant-notes.md#if-suggestions-do-not-appear).

### Miyo can't read a PDF or EPUB

- **In Copilot Chat:** the agent reports the error and reads the file with its own tools. Check that Miyo is running and connected. With a remote server, check that the file is inside the vault. To stop using Miyo for documents, turn off **Miyo document processing**.
- **In Quick Chat:** turn on **Miyo document processing** and connect Miyo, or ask in Copilot Chat. With a remote server, check that the server can reach the registered vault and the document.

### The Search chat row says Not set up

**Search chat** is Miyo's ChatGPT and Claude history search. **Not set up — add chat sources in Miyo** means Miyo has no ChatGPT or Claude history yet. Vault search works without it. Click **Manage in Miyo** only if you want to search those chats.

### Where did Vault QA and the old index go?

Copilot doesn't build its own index or store embeddings. Search by meaning comes from [Miyo](vault-search-and-indexing.md), which keeps the index outside your vault and Copilot's plugin data.

- **Vault QA:** Quick Chat has two modes, **Chat (free)** and **Copilot Plus**. A Quick Chat set to Vault QA opens in **Chat (free)**. To search your vault from Quick Chat, choose **Copilot Plus**, or ask an agent in Copilot Chat.
- **Old index files:** once on each device, Copilot deletes the files that match its old index file names in `.copilot-index` and in Obsidian's configuration folder, its old index settings, and the API keys saved for embedding models. It leaves every other file alone. If it can't delete them, a notice names the folder so you can delete the files yourself.
- **Old search exclusions:** they don't carry over to Miyo. Set folder rules in Miyo.

## Quick Ask does not open or has no model

- **Quick Ask is not available in source mode:** switch the note to Live Preview and try again.
- **No active editor found:** open a Markdown note in an editor pane.
- **No active model configured:** configure and select a default under **Basic → Agents → Quick Chat**.
- **Error generating response. Please try again:** retry once; if it continues, collect a log as described below.

See [Copilot Commands and Quick Ask](custom-commands.md#quick-ask) for selection and note-context behavior.

## Logs and bug reports

Use **Advanced → Debugging & support → Report an issue** for any Copilot problem, Copilot Chat or Quick Chat alike. Turn on **Debug mode** in the same section first and reproduce the problem, so the logs you send actually contain it.

### Filing a report

1. **Describe what went wrong, and tick what to include.** The sources on offer are a screenshot of the Obsidian window, the **Agent activity log**, the regular Copilot chat log, and the OpenCode log when OpenCode is your backend. Anything you tick that turns out to have nothing to collect is listed on the next page with the reason, so you never have to guess whether it was gathered.
2. **Let Copilot prepare the report.** The review page shows **Preparing report…** until the zip is ready. Copilot briefly hides open dialogs, including Settings, to photograph the window behind them, reads and cleans the logs you asked for, and packs everything into one zip on your own computer — the zip is the only file it writes.
3. **Review what was packed, then upload.** Copilot lists what actually went into the zip, source by source, with the finished file's size and, beside anything skipped or failed, the reason. **Show zip** opens the file in your file manager if you want to look inside. Uploading is a separate click — **Upload & open issue** — and nothing leaves your machine until you press it. **Cancel** here deletes the zip unless you have already chosen **Open issue anyway**.
4. **Finish the issue in your browser.** As soon as the upload lands, Copilot opens a prefilled GitHub issue with the report ID already in the body, closes the dialog, and shows a short notice. If your browser could not be opened, the notice carries the report ID and a link to the issue page instead. Nothing is filed until you press Submit in your browser.

### Reporting from Copilot Chat

When something goes wrong in a chat, select **More actions** (⋯) above the message box and choose **Report an issue**. **Report an issue** opens for that chat without going through Settings: the screenshot is of the Obsidian window, every available attachment starts ticked, and the description ends with which agent, model and chat the report came from. Write what went wrong above that line, then continue with the steps above.

When Copilot itself fails in Copilot Chat, such as a Copilot tool erroring, a needed tool missing, or you telling the agent Copilot crashed or lost your text, the agent may draft a report for you. The agent's own mistakes and answers don't get a card, since the Copilot team can't change how a model reasons. Neither does a failing tool that isn't Copilot's, such as the agent's own shell or a connected service. A **Report this to the Copilot team?** card appears under its reply, with a one-line summary and your own words. The card never interrupts the agent, and it appears at most once each time you open a chat. The card is not saved with the chat, so it is gone once you close the chat or reload Obsidian.

When Copilot makes a reply fail, the same card appears under it, carrying the error. Errors your agent or AI provider reports, such as used-up credit, a rate limit, a sign-in problem or a conversation too long for the model, get no card; the error says what to fix.

- **Review & report** opens **Report an issue** with the draft already in the description: what happened, what you said, and steps to reproduce, or the error for a failed reply, plus which agent, model and chat it came from. Every available attachment starts ticked, so untick anything you would rather not send. Edit the description freely, then continue with the steps above. Once the upload lands, the card shows the report ID.
- **Dismiss** removes the card. Nothing is sent.
- **Don't offer again** removes the card and turns off **Offer feedback reports in Copilot Chat** in **Advanced → Debugging & support**.

### What gets sent, and what does not

Before anything is written into the zip, Copilot cleans every log and your own description on this device: usernames taken from home-folder paths, email addresses, and recognizable credentials such as API keys and tokens are replaced with visible markers so you can see that something was removed. This is a best-effort pass over the formats Copilot knows, so an unfamiliar secret can still slip through — which is exactly what the review step is for.

**The screenshot is not cleaned at all.** It is a picture, so nothing can be found and removed in it. Look at it before you upload.

A log too large for the report keeps its newest entries rather than being dropped, and the file itself opens with a banner identifying it as a truncated log and naming the original size. Cleaning always runs over the whole log before anything is cut, so a log too large to clean whole (over 64 MB) is left out and listed with that reason.

The zip is uploaded only to Brevilabs. The upload reuses the random device identifier already used for this vault to group reports and limit uploads. It does not create a separate identifier for bug reports or use your Copilot account identity. If Copilot cannot read a valid saved device identifier, it refuses the upload; you can still save the zip and open the issue to attach it manually. The upload carries no license key or account identity. The public GitHub issue carries the report ID and nothing else — there is no download link on it, and nothing on that page can fetch the bundle.

### What the report ID is for

It is the reference a maintainer looks your report up by. It is not a link, not a password, and there is nothing behind it that anyone reading the issue can open. Because it is just a reference, you can also paste it into Discord when you ask for help there, and it points at the same report.

### How long a report is kept

An uploaded report is stored privately and deleted automatically after 60 days. The report ID is in the issue you filed; copy it somewhere else if you may need it after that.

That deletion covers the uploaded copy only. The zip on your own computer is yours; Copilot leaves it alone after an upload or after you choose **Open issue anyway**, so delete it yourself when you are done with it.

### If the upload fails

- **Retry first.** **Retry upload** re-sends the very same file, and it cannot leave you with two copies stored: if the first attempt quietly did land, the retry returns that same report rather than storing another. The error text starts with **Upload failed (HTTP …)** when the server refused the file and says the outcome is unconfirmed when no answer came back; either way a retry is safe.
- **The manual path is always open.** The zip is still on your computer. Use **Show zip** to find it and **Open issue anyway** to file the report by hand — that issue carries no report ID, so attach the zip to it yourself. After choosing **Open issue anyway**, you can close the Copilot dialog without losing the zip, even if your browser did not open.
- **Closing the dialog does not stop an upload.** It finishes in the background; when it lands, a notice shows the report ID and a link to the issue page, and the zip stays where it was.
- **If uploads are turned away because too many were sent recently,** wait a while and try again, or file it by hand. On a shared or office network it may not have been your own uploads that used up the limit.

### Choose what Copilot records

These are under **Settings → Copilot → Advanced → Debugging & support**:

- **Agent activity log** (on) records messages between Copilot and the agent, so a report has recent activity. It stays on this device, outside your vault, and can contain prompts and note text. Turn it off to stop.
- **Debug mode** (off) logs chat activity to the developer console and selects the chat log when you report an issue.
- **Offer feedback reports in Copilot Chat** (on) lets Copilot draft a report when something goes wrong. Nothing is sent unless you press **Report**.

### Collecting logs by hand

Run **Copilot: Open Copilot log file** from the command palette to save the Copilot log into your vault as a note and open it. The agent activity log can be opened or cleared under **Advanced → Debugging & support → Agent activity log**.

Logs and screenshots can contain prompts, note contents, paths, and tool inputs. Review them before attaching anything to a public issue.

## Reset settings

Click **Reset settings** at the top of **Settings → Copilot** to go back to the defaults. Copilot keeps your license, API keys, providers that have a key, and connectors. Turn your models on again under **Basic → Agents** if they're missing.

Your notes, chats, commands, skills and `AGENTS.md` stay as they are.

## What works on mobile?

Copilot Chat, including OpenCode, Claude, Codex, Projects, Skill execution, and Connectors, is desktop-only. On mobile, use Quick Chat. Agent settings display **Agent settings are available on desktop.** Miyo on mobile requires a remote Miyo connection and manual vault registration in Miyo.

## Related

- [Get started with your own API key or subscription](getting-started.md)
- [Copilot Chat](agent-mode-and-tools.md)
- [Context and mentions](context-and-mentions.md)
- [Set up your agents](agents.md)
- [Plans and privacy](copilot-plus-and-self-host.md)
