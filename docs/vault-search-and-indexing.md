# Miyo: search your notes by meaning

[Miyo](https://miyo.md) is a local-first app that indexes your notes and finds them by meaning, even when your question uses different words from the note. Copilot finds exact words and file names without it. Connect Miyo when your vault is large or you want to ask about ideas, not keywords.

To connect it, follow [Connect Miyo](miyo-setup.md). To use one Miyo server from several devices, follow [Use one Miyo server from several devices](miyo-remote-setup.md).

## What Miyo adds to Copilot

- **Search by meaning for agents.** Claude, Codex and OpenCode in Copilot Chat get a Miyo search tool.
- **Search by meaning in Quick Chat.** In **Copilot Plus** mode, Quick Chat searches your vault through Miyo.
- **[Relevant Notes](relevant-notes.md).** See notes related to the note you are writing or the chat you are drafting.
- **Notes in [Copilot search](copilot-search.md).** Find notes that use different words from your search.
- **PDF and EPUB reading.** Miyo reads documents for Quick Chat and for agents.
- **ChatGPT and Claude history search.** Miyo can index your ChatGPT and Claude chat histories.
- **Your notes in other AI tools.** Miyo's Connector lets supported ChatGPT and Claude apps use the folders you registered in Miyo.

## What Miyo costs and needs

- The Miyo desktop app and its connection to Copilot on the same computer are free.
- Miyo runs on your computer. On a phone or tablet, Copilot connects to a Miyo running on another computer through **Remote server**.
- Your chat model or subscription is a separate choice. Miyo does not answer questions; it finds notes for the model you chose.
- Remote access for the Connector needs Miyo Relay or Lifetime access after its trial. Supporter and eligible legacy Copilot licenses can include that access.

## How agents search with Miyo

Agents in Copilot Chat can combine three kinds of search:

- **File search** finds exact words, phrases, file names and paths with the agent's own tools. It needs no index.
- **Obsidian-aware search** uses Copilot's Obsidian CLI tool when a question depends on links, backlinks, properties, tags, tasks, Bases or the open note.
- **Miyo search** finds related ideas even when your notes use different words. Use it for fuzzy recall, research across many notes and large vaults.

Check that **Semantic search for agents** is on under **Settings → Copilot → Miyo → Powered by Miyo**. It is on by default, and only on desktop. Start a new chat after you change it.

Agents run a Miyo search when you ask about your notes, or about what you wrote, saved, decided or planned, such as "What did I write about closures?" or "Find my notes on the trip." Each Miyo search runs alongside file search for exact names and terms. Agents answer general, coding and outside questions without a Miyo search, and open a note you attached or named directly. Say "Use Miyo" when you want a Miyo search for sure.

Each Miyo search appears in the chat as a card with the query and, when available, how many notes it found or why the search failed. Links in the answer to notes Miyo found get a small Miyo logo.

Two settings below **Semantic search for agents** shape each search:

- **Maximum results** sets the most notes one search returns, from 1 to 20. The default is 20. Lower it if you use a local model with a small context window.
- **Search variants** sets how many rephrasings of the question one search can add, from 0 to 2. The default is 2.

## How Quick Chat searches with Miyo

Quick Chat searches your vault on its own only in **Copilot Plus** mode, which needs an eligible license. **Chat (free)** mode answers from the context you attach and never searches the vault.

- With Miyo connected, **Copilot Plus** searches your vault by meaning.
- Without Miyo, **Copilot Plus** uses keyword search.
- If you connected Miyo and it stops responding, Quick Chat reports that Miyo is unavailable. It does not switch to keyword search.

Learn more in [Quick Chat](chat-interface.md).

## Choose what Miyo searches

Miyo decides which files it indexes. To keep a folder out of every search, add an exclusion to that folder in the Miyo app. See [Review which notes are included](miyo-setup.md#3-review-which-notes-are-included).

Inside Copilot, **Search scope** in **Settings → Copilot → Miyo** narrows searches further. It appears when **Semantic search for agents** is on.

- **Current vault** searches only this vault. It is the default, and the safer choice when Miyo has several folders.
- **Unrestricted** searches everything registered in that Miyo.

With **Current vault** selected, **Also search these Miyo folders** lists the other folders in Miyo, such as a research folder or a second vault. Tick any of them to search them together with this vault. Synced ChatGPT and Claude chat folders are in the list too, tagged **Chat**. Quick Chat and agents then search this vault and the ticked folders, and no other folder.

Searching several folders at once needs a Miyo version that supports it. An older Miyo searches only this vault until you update it. If a ticked folder is missing from this computer's Miyo, for example after your settings sync from another computer, the list marks it **Not in Miyo** and searches skip it.

In chat sources, a result from another folder shows that folder's name, and a result from a chat folder shows **Chat**. These results are not notes in this vault, so you can't open them from the sources list.

**Search scope** is a search preference, not a security boundary. Keep Miyo's registered folders intentional, especially with **Unrestricted** or a shared remote server.

## Read PDFs and EPUBs with Miyo

**Miyo document processing** in **Settings → Copilot → Miyo** is on by default.

- **Copilot Chat:** agents get Copilot's Miyo tool for reading PDF and EPUB files while Miyo is connected. If Miyo can't read a file, the agent reports the error and reads the file with its own tools.
- **Quick Chat:** Miyo reads PDF and EPUB files you add to the chat. Quick Chat never sends a PDF to a hosted reader.
- **With the switch off, or Miyo not connected:** agents read documents with their own tools. Quick Chat can't read PDFs and tells you to turn the switch on and connect Miyo, or to ask in Copilot Chat.

A remote Miyo server reads files on that server. It needs access to the registered vault files and can't reach files outside the vault.

Other formats such as DOCX are not read by Miyo. [Projects](projects.md) give the agent the path of each file to read itself.

## Search your ChatGPT and Claude history with Miyo

Miyo can index your ChatGPT and Claude chat histories. Set up the chat sources in Miyo. In **Settings → Copilot → Miyo**, the **Search chat** row shows their status, such as **Ready · chats indexed**, and **Manage in Miyo** opens Miyo's screen for them. With a remote server, manage chat sources on the Miyo host.

ChatGPT and Claude history search is separate from searching your vault. To include those chats in Quick Chat and agent searches, tick their folders under **Also search these Miyo folders**.

## Let other AI tools use your notes through Miyo

Miyo's Connector lets supported ChatGPT and Claude apps work with the folders you registered in Miyo. Click **Set up in Miyo** on the **Connector** row under **External apps** in **Settings → Copilot → Miyo**, or set it up in Miyo. Local desktop and command-line use is free; remote access needs Relay, as described in [What Miyo costs and needs](#what-miyo-costs-and-needs).

The Connector is separate from Copilot's own connection to Miyo. Review the folders, remote access and write permissions in Miyo before you turn it on.

## See your notes as a map

Run **Open Miyo Map**, or click the map icon in Obsidian's left ribbon. Miyo groups your files by topic and draws each one as a point, with files about similar things close together. Pick a topic to zoom in, and open a file from the map to read it in Obsidian.

- The map opens as a tab. You can drag it to a sidebar or into its own window.
- Miyo must be running on this computer, but its window can be closed and you don't need to connect Miyo in Copilot settings. Until Miyo runs, the panel shows a sample map. Your own map replaces it when Miyo starts.
- The map covers every folder in Miyo, not only this vault. If a file is outside this vault, a notice names its Miyo folder.
- If the panel says **Update Miyo to see your map**, your Miyo is too old to show the map in Obsidian.
- Phones and tablets show only the sample. The panel never shows the map of a remote Miyo server.

## What Miyo sends and keeps

- Indexing and search requests go only to the Miyo server you connected. A **Local** connection stays on your computer.
- Notes that a search finds become context for your chat model. A cloud model receives those excerpts like any other context.
- With **AI boost search** on, Copilot search sends your search text and note excerpts to an online service for scoring, even when Miyo runs locally. See [What gets shared](copilot-search.md#what-gets-shared).
- Your index lives in Miyo, outside Copilot's plugin data, so other AI tools you choose can use it too.

See [Plans and privacy](copilot-plus-and-self-host.md) before using sensitive documents.

## If Miyo isn't connected, what still works

| Feature                  | Without Miyo                                                                                                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Copilot Chat             | Agents search with their own file tools and Copilot's Obsidian CLI tool. If a Miyo search fails, the agent keeps going with file tools. |
| Quick Chat, Copilot Plus | Keyword search. If you connected Miyo and it stops responding, Quick Chat reports that Miyo is unavailable instead.                     |
| Copilot search           | Finds notes by file name and keyword on desktop. On mobile it needs a remote Miyo connection.                                           |
| Relevant Notes           | Shows how to set up Miyo. It does not list linked notes or backlinks instead.                                                           |
| PDFs and EPUBs           | Agents read them with their own tools. Quick Chat can't read PDFs.                                                                      |

To fix a Miyo connection or a missing result, see [Miyo is unavailable or search is not running](troubleshooting-and-faq.md#miyo-is-unavailable-or-search-is-not-running).

## Related

- [Connect Miyo](miyo-setup.md)
- [Use one Miyo server from several devices](miyo-remote-setup.md)
- [Relevant Notes](relevant-notes.md)
- [Copilot search](copilot-search.md)
- [Copilot Chat](agent-mode-and-tools.md)
- [Plans and privacy](copilot-plus-and-self-host.md)
