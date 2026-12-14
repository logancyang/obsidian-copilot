# Miyo: Local-First Search and AI Ownership

Copilot V4 uses ordinary file tools for exact text and file lookup. For meaning-based search across a large vault, connect [Miyo](https://miyo.md).

Miyo is a local-first knowledge service built for more than one plugin. It can search notes by meaning, process supported documents, search selected chat histories, and make the same knowledge available to the AI tools you choose. Your knowledge stays in a system you control instead of being locked inside one chat feature.

## What moved from Copilot V3

Semantic search from Copilot V3 has moved to Miyo. Connect Miyo and turn on **Semantic search for agents** for a more powerful local-first path. Copilot no longer exposes controls for its old in-plugin index.

When you update, Copilot removes its retired index settings and recognized index files. It deletes only files that match Copilot's exact legacy index naming scheme. Other files in your vault and Obsidian configuration folder are left alone. If cleanup fails, Copilot names the folder so you can remove the old index files manually.

## How Copilot Chat searches

Copilot Chat can combine three kinds of search:

- **File search** finds exact words, phrases, filenames, and paths with the active agent's normal tools. It needs no index.
- **Obsidian-aware search** uses Copilot's Obsidian CLI tool when a question depends on Obsidian's index, such as links, backlinks, properties, tags, tasks, Bases, or the currently open note.
- **Miyo semantic search** finds related ideas even when the notes use different words. It is useful for fuzzy recall, research across many notes, and large collections.

You can ask naturally, such as “Find everything I have written about memory consolidation,” or say “Use Miyo” when you want semantic search explicitly. Search results become context for the model you selected, so the model still receives the excerpts Copilot Chat uses in its answer.

With **Semantic search for agents** on, agents run a Miyo search only when you ask about your notes, or what you wrote, saved, decided, or planned, such as “What did I write about closures?” or “Find my notes on the trip.” Each Miyo search runs alongside file search for exact names and terms. Agents answer general, coding, and outside questions without a Miyo search, and work on a note you attached or named directly.

Each Miyo search appears in the chat as a card with the query and, when available, how many notes it found, or why the search failed.

Two settings in the Miyo tab shape each agent search. **Maximum results** sets the most notes one search returns, from 1 to 20; lower it if you use a local model with a small context window. **Search variants** sets how many rephrasings of the question a search can add, from 0 to 2.

Links in the answer to notes Miyo found get a small Miyo logo.

## Connect Miyo

Open **Settings → Copilot → Miyo** and choose one connection:

- **Local** discovers Miyo on this device. Download and open Miyo, select **Connect**, and register the current vault if prompted. On mobile this option is disabled, because Copilot cannot discover a Miyo server on a phone or tablet.
- **Remote server** connects using a server address such as `http://miyo-home:8742`. Enter the same Tailscale URL on your computers and select **Connect**. You do not need Miyo installed on the computer running Copilot.

Selecting a connection option or editing the address leaves the current connection running. Select **Connect** to apply the chosen connection. The saved remote address and feature preferences are retained. An incomplete address is not saved as an active endpoint. Existing remote configurations remain selected after an update.

The badge beside the saved connection option shows **Connected**, **Checking…**, or **Offline**. It stays beside that option while you browse another. When the saved connection is selected, **Check connection** checks it again and **Disconnect** turns it off. Selecting another option or changing the remote address shows **Connect** instead.

A remote server can be connected without the current vault being registered there. Manage folders on the Miyo host to make this vault available for search. Copilot does not send this computer's filesystem path to register it remotely.

**Semantic search for agents** under **Powered by Miyo** gives agents a Miyo search tool while Miyo is connected. The switch appears on desktop only, since Copilot Chat does not run on mobile; a connected mobile device still uses Miyo for Copilot Plus chat search and Relevant Notes. For remote connections, manage chat sources and Relay on the Miyo host. The **External apps** Connector is separate from Copilot's connection and does not set its server address.

Indexing and search requests go to your selected Miyo server. **Disconnect** disables Copilot's Miyo backend and removes the agents' Miyo search tool.

## What Miyo availability means

Copilot checks Miyo when a feature needs it and when you open the Miyo settings tab. It does not poll in the background or show an availability notice at startup. If a check is running, Settings shows **Checking…** instead of reusing an older **Connected** result.

This table is the shared availability contract for the Miyo-only migration across Copilot. Free Chat never searches the vault automatically. "Quick Chat" below refers to Copilot Plus retrieval and its Miyo document processing.

| Runtime state                               | Settings → Miyo                                                                                                 | Relevant Notes                                                                                          | Quick Chat retrieval                                                              | Copilot Chat Miyo search                                                        | PDF and EPUB processing                                                       | Miyo refresh command                               | Startup notice | Recovery                                                          |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------- | -------------- | ----------------------------------------------------------------- |
| Miyo was never enabled                      | Shows **Connect**; Miyo-only rows are unavailable.                                                              | Shows Miyo setup guidance.                                                                              | Copilot Plus uses keyword search. Free Chat uses no automatic vault retrieval.    | The agent has no Miyo search tool; its exact file tools still work.             | Turn off Miyo document processing.                                            | Not shown.                                         | None.          | Connect Miyo if you want semantic search.                         |
| Miyo is healthy                             | Shows **Connected** beside the active connection option.                                                        | Shows Miyo results, then links and backlinks.                                                           | Copilot Plus uses Miyo for local search.                                          | Returns semantic results when **Semantic search for agents** is on.             | Copilot Chat and Quick Chat use the connected Miyo service.                   | Starts a Miyo folder scan.                         | None.          | No action needed.                                                 |
| Miyo quit after a successful check          | Shows **Checking…**, then **Offline**, with **Check connection** and **Disconnect**.                            | Shows that Miyo is unavailable; no graph-only fallback appears.                                         | Reports that Miyo is unavailable instead of silently switching to keyword search. | Reports that Miyo is unavailable; the agent can continue with exact file tools. | Unavailable; agents read files with their own tools.                          | Reports that Miyo is unavailable.                  | None.          | Open Miyo, then retry the action.                                 |
| Obsidian opened before Miyo started         | Shows **Checking…**, then **Offline**, with **Check connection** and **Disconnect**.                            | Shows that Miyo is unavailable.                                                                         | Reports that Miyo is unavailable.                                                 | Reports that Miyo is not running.                                               | Unavailable; agents read files with their own tools.                          | Reports that Miyo is unavailable.                  | None.          | Start Miyo, then select **Check connection**.                     |
| The vault was removed from Miyo             | The service can remain **Connected**, but vault features report that registration is missing.                   | Names the unregistered vault and offers folder setup instead of showing links or backlinks.             | Reports that the vault is not registered.                                         | Reports that the vault is unavailable to Miyo.                                  | Vault files need the registered vault.                                        | Reports that the vault is not registered.          | None.          | Register the vault in Miyo, then retry.                           |
| The vault or active note is not indexed yet | Remains **Connected**. Indexing progress stays in Miyo.                                                         | Distinguishes an empty, pending, failed, excluded, or older-Miyo unknown state when Miyo can report it. | May return no Miyo context; an empty search cannot identify the cause.            | May return no semantic results; an empty search cannot identify the cause.      | Processing does not depend on the semantic index.                             | Starts a folder scan.                              | None.          | Check indexing in Miyo, then refresh the feature.                 |
| A configured remote URL is unreachable      | Shows **Checking…**, then **Offline**, with **Check connection** and **Disconnect**.                            | Shows that the remote Miyo is unavailable.                                                              | Reports that Miyo is unavailable without a keyword fallback.                      | Reports that the configured Miyo service is unavailable.                        | Unavailable; agents read files with their own tools.                          | Reports that Miyo is unavailable.                  | None.          | Fix or start the remote server, then select **Check connection**. |
| Mobile has no remote URL                    | Shows **Offline** because local discovery is desktop-only.                                                      | Opens Miyo connection setup.                                                                            | Reports that Miyo is unavailable.                                                 | Copilot Chat is unavailable on mobile.                                          | Turn off Miyo document processing, or configure a remote Miyo for Quick Chat. | Reports that a remote Miyo connection is required. | None.          | Enter a reachable remote Miyo URL.                                |
| Miyo returns after an unreachable state     | **Check connection** changes the existing status to **Connected** without disconnecting or enabling Miyo again. | **Refresh** resumes Miyo results.                                                                       | Retrying the message resumes Miyo retrieval.                                      | Asking again resumes semantic search.                                           | Retry the failed document action.                                             | Run the command again.                             | None.          | Retry the feature you were using.                                 |

## Choose what Miyo can search

Use **Search scope** in the Miyo settings tab:

- **Current vault** keeps Copilot's integrated Miyo searches within this vault. This is the safer default when Miyo manages several folders.
- **Unrestricted** allows searches across everything registered with that Miyo instance.

With **Current vault** selected, the settings tab also lists the other folders registered in Miyo, such as a research folder or a second vault. Tick any of them to search them together with this vault. Synced ChatGPT and Claude chat folders are in the list too, tagged **Chat**. Quick Chat's vault search and the agents' Miyo search then cover this vault and the ticked folders, and no other folder.

Searching several folders at once needs a Miyo version that supports it. An older Miyo searches only this vault until you update it. If this computer's Miyo doesn't have a ticked folder, for example after your settings sync from another computer, Quick Chat skips that folder and searches the rest. Agents search only this vault until you untick it. The list marks it **Not in Miyo** so you can find it.

In chat sources, a result from another folder shows that folder's name, and a result from a chat folder shows **Chat**. These results aren't notes in this vault, so you can't open them from the sources list.

The scope is a retrieval preference, not a security boundary. Keep Miyo's registered folders intentional, especially when you use an unrestricted scope or connect to a shared remote server.

### Copilot search

Choose **Find notes with Copilot search** at the top of Copilot Chat, next to **Copilot settings**, or run **Open Copilot search** from the command palette. Before you type, Copilot search lists the files you edited most recently, newest first, under **Recently edited**. Type what the note is about to search instead. Copilot search uses Miyo to find notes in this vault by meaning, not only by their names, and lists them most relevant first. Files whose names contain at least half the words you typed also appear. A word can have one wrong, missing, extra or swapped letter, or two in a word of 8 letters or more; words of 3 letters or fewer must match exactly. Files hidden by Obsidian's **Excluded files** setting are not listed. Each result shows the file's name and folder. Files other than Markdown notes, such as PDFs and canvases, show their type next to the name. The highlighted result shows on the right as Obsidian shows it, scrolled to the part that matches your search; PDFs, canvases and images show their embed. Use the arrow keys or the mouse to highlight a result or a recent file. Press **Enter** or click to open a note, **Cmd/Ctrl+Enter** to open it in a new tab, or **Esc** to close the search. In a narrow window the preview hides. Until Miyo is connected, Copilot search opens on **Copilot search needs Miyo**, with **Download Miyo** and **Set up in Copilot**, which opens Copilot's Miyo settings; on mobile, connect Miyo with a server address. In a project, the button hides when the chat pane is very narrow; use the command there.

For a search of 3 or more characters, **AI boost** re-ranks Miyo's top matches and the files whose names match your search, by how well each file's name, folder, type, dates, size, tags, the part Miyo matched, and, for a Markdown note, its properties and first 1,000 characters match your search. While you type, the previous results, or the recent files, stay dimmed and a spinner replaces the clear button; the results change once, shortly after you stop typing: for a search of 3 or more characters, to only the files AI boost ranked, best match first, and for a shorter one, in Miyo's order. Each result AI boost ranked shows its relevance as a percentage, green for a strong match (80% or more) and yellow for a possible match (40% to 79%). If AI boost is slow or unavailable, the results show in Miyo's order without scores. **Enter** opens a note once the spinner stops. To clear the search, hover over the spinner and click the X; the recent files come back. [Service data routes](copilot-plus-and-self-host.md#understand-service-data-routes) lists what it sends.

On the Copilot home, Copilot search also finds chats, actions, teammates and projects. Open it with the search button at the top of the home, with **Search chats** on **All chats**, or with **Open Copilot search**; **Search chats**, and the command while a chat is open, open it on **Chats**. Under the search box, pick what to search: **All**, **Notes**, **Chats**, **Actions**, **Teammates** or **Projects**; your typed words stay when you switch. With the keyboard, press **Tab** to reach the types and the left and right arrow keys to switch. Before you type, **All** lists your **Recently edited** files, your **Recent chats** and Copilot's actions (**New chat**, **New teammate**, **New project**, **Open Relevant Notes**, **Copilot settings**); each other type lists everything it holds, and **Notes** shows when each file was edited. When you type, **All** lists **Notes**, **Chats**, **Actions**, **Teammates** and **Projects**, in that order, at most the top 5 of each, leaving out any with nothing matching; pick a type to see all of its matches; when nothing matches, it says **No results.** A note AI boost scores under 10% is not listed. **Chats** lists every chat whose title contains your words, newest message first, archived chats included and marked with a faded archive icon; archived chats are the ones under **Archive** on **All chats**. A chat's preview shows its last message without opening the chat. Choose a teammate or project to start a new chat with it on the home. The list changes once your search is done; until then it stays as it was, dimmed, with a spinner in the search box. Until Miyo is connected, **Notes** shows **Download Miyo** and **Set up in Copilot**.

Copilot search is a preview for Supporters. Without Supporter access, the button and the command open a dialog with **Already a Supporter? Enter your license key** and **See plans**.

### See your notes as a map

Run **Open Miyo Map**, or click the map icon in Obsidian's left ribbon. Miyo groups your files by topic and draws each one as a point, with files about similar things close together. Pick a topic to zoom in, and open a file from the map to read it in Obsidian.

- The map opens as a tab. You can drag it to a sidebar or into its own window.
- Miyo must be running on this computer, but its window can be closed and you don't need to connect Miyo in Copilot settings. Until Miyo runs, the panel shows a sample map. Your own map replaces it when Miyo starts.
- The map covers every folder in Miyo, not only this vault. If a file is outside this vault, a notice names its Miyo folder.
- If the panel says **Update Miyo to see your map**, your Miyo is too old to show the map in Obsidian.
- Phones and tablets show only the sample. The panel never shows the map of a remote Miyo server.

### Relevant Notes

Hover over a relevant note to read its Markdown preview, with formatted headings, lists, code, and links. The preview hides note properties and scrolls for longer notes.

In Copilot Chat, select the **Relevant Notes** tab, then **Open in separate pane** at the bottom to keep the notes alongside your conversation. This button stays available below the results, including while notes are loading or the list is empty. Closing the separate pane brings the Relevant Notes tab back to chat.

Miyo is the source of Relevant Notes results and similarity percentages; Copilot's legacy local embedding index no longer scores this pane. Copilot keeps Miyo's result order. Direct links and backlinks annotate notes returned by Miyo but never add their own rows. Relevant Notes does not apply Copilot's inclusion or exclusion patterns; the registered folder's Miyo scope determines which notes can appear.

If Miyo is disabled, unavailable, or its vault registration cannot be confirmed, the pane does not fall back to link and backlink rows. Instead, it offers Miyo download or setup actions. **Open Miyo settings** returns directly to the existing connection flow under **Settings → Copilot → Miyo**, including when you use a remote endpoint or mobile device.

A successful search with zero results shows **No semantic matches yet** without treating the empty result as a setup failure. If the active note has no indexed chunks, Copilot asks Miyo for that file's current state:

- **This vault isn't registered in Miyo** names the missing vault while confirming that Miyo is connected. On a local desktop connection, **Open folder settings in Miyo** opens Sources so you can add the vault. Remote and mobile connections offer **Review Miyo connection** and ask you to add the vault on the host machine.
- **Miyo found no text in this note** means Miyo processed the file but found no searchable text.
- **Miyo is still indexing this note** covers files that are pending, not scanned yet, or not yet visible to Miyo. Select **Refresh** to check again.
- **Miyo couldn't index this note** includes Miyo's error message. On a local desktop connection, **Open Miyo** opens this vault's folder under Sources.
- **This note is excluded in Miyo** names the matching filter when Miyo provides it. On a local desktop connection, **Open folder settings in Miyo** opens this vault's folder under Sources.

For a remote Miyo or mobile device, error and exclusion cards tell you to review the folder on the host machine. Copilot cannot open or change that machine's Miyo settings. Older Miyo builds show **This note isn't indexed in Miyo** and **Update Miyo to the latest version to see why** because they cannot report the more specific reason. Their local desktop action still opens the vault's folder under Sources; remote and mobile connections offer **Review Miyo connection** in Copilot.

Links and backlinks do not create rows in any of these empty states. Copilot's own inclusion and exclusion patterns do not filter Relevant Notes; Miyo's folder filters are the only scope there.

#### Live update

The **Live** switch makes Relevant Notes follow the last editor or chat you focused. The source label shows the note name or **Chat context**. Clicking inside Relevant Notes preserves that source. The switch is on by default and your choice is remembered.

For chat, suggestions use the conversation, your unsent draft, selected text, and notes attached to the chat. A Project chat also uses the Project's linked notes and folders until you type or send a message. Suggestions update after a 500 ms typing pause, attachment changes, and completed agent responses. Previous results stay visible while a refresh runs. An empty composer still uses conversation history; a completely empty chat uses the active note.

**Add** includes a suggested note in the chat context and refreshes suggestions. Full attached notes are excluded from results. Selecting an excerpt alone leaves its source note eligible. Miyo looks up existing indexed attachments; this feature does not upload or index their contents. Skipped attachments produce a notice. If none of the chat context is usable, the pane explains that instead of switching to an unrelated note.

Chat-context retrieval needs a compatible Miyo service. With an older Miyo, Relevant Notes returns to the editor-note flow and shows the note name as its source. Open a Markdown note if no source is available. Update Miyo to get conversation-based recommendations. Connection errors and valid empty chat results do not switch sources. Development previews can show a **Mock preview** notice; those example notes do not demonstrate relevance or retrieval speed.

With Live off, only the active note supplies context, and the list stays fixed until you open another note or reconnect Miyo. Editor updates follow Miyo's index, so they arrive a few seconds behind typing. If your system is set to reduce motion, the list still updates without animation.

## Search conversations and process documents

Miyo can also index supported ChatGPT and Claude chat histories. Configure those sources in Miyo, then use the **Search chat** row in Copilot to see their status and open Miyo's management screen. Chat-history search is separate from vault search.

The **Miyo document processing** switch is on by default and affects more than one chat surface, so check the route you use:

- In **Copilot Chat**, it gives agents Copilot's Miyo parse tool while Miyo is connected. The tool asks the connected Miyo service to parse PDF and EPUB files, so a configured remote server parses vault files there and can't reach files outside the vault. If Miyo cannot parse a file, the agent reports the error and reads the file with any other tool it has.
- In **Quick Chat**, it asks the connected Miyo service to parse PDF and EPUB files. A local connection stays local; a configured remote connection processes them on that server and requires the server to have access to the registered vault files.
- With the switch off, Copilot Chat does not offer the tool and the agent reads documents with its own tools. Quick Chat cannot read PDFs and tells you to turn the switch on and connect Miyo, or to use Copilot Chat, where your agent can read them directly. The same message appears when the switch is on but Miyo is not connected. Copilot never sends a PDF to a hosted parser in Quick Chat.

Outside the Miyo route, EPUB and ordinary non-PDF formats such as DOCX are not processed by this switch in regular chat context. Projects give the agent the path of each binary file to read itself. See [Copilot Paid Plans and Data Routes](copilot-plus-and-self-host.md) before using sensitive documents.

## Let other AI tools use your knowledge

Miyo's Connector can let supported ChatGPT and Claude clients work with files you registered in Miyo. Set it up from the **Connector** row in Copilot's Miyo settings or from Miyo itself. Local desktop and command-line use is free. Remote Connector access requires Miyo Relay or Lifetime access after its trial; Supporter and eligible legacy Copilot licenses can include that access.

Connector access is separate from Copilot Chat search. Review the folders, remote access, and write permissions in Miyo before enabling it. This is the ownership advantage of Miyo: one local-first knowledge layer can serve several AI tools without turning Copilot's private plugin data into the permanent home of your knowledge.

Copilot uses Miyo’s recommendation API for related notes. Older Miyo installations continue to support recommendations from the editor note. Update Miyo to use conversation context for recommendations.

## Troubleshooting

- **Unavailable:** open Miyo, return to **Settings → Copilot → Miyo**, and retry. Check the remote server address if you configured one.
- **Register this vault:** register the folder in Miyo, then connect again.
- **Semantic search is missing:** confirm the connection is healthy and **Semantic search for agents** is on. Start a new chat after changing it.
- **New notes are missing:** run **Refresh Miyo index** from the command palette. Indexing progress is shown in Miyo.
- **Relevant Notes has no semantic results:** Read the card for the active note's Miyo state. **No semantic matches yet** means Miyo found no related notes. The other cards distinguish an empty note, indexing work, an indexing error, and a Miyo folder filter. Older Miyo builds use the less specific **This note isn't indexed in Miyo** card. None of these states shows link-only or backlink-only rows.
- **Copilot Chat Miyo document processing fails:** the agent reports the error and reads the file with its own tools. Check that Miyo is running and connected. With a remote server, check that the file is in the vault; to stop using it, turn off **Miyo document processing**.
- **Quick Chat Miyo document processing fails:** confirm that the connected Miyo service can access the registered vault and document. When a remote server is configured, troubleshoot the document on that server.
- **Miyo indexes folders you wanted skipped:** When Copilot first registers a vault, it supplies the subfolders of its working folders, except `projects/`, and Obsidian ignored paths as initial Miyo exclusions. It does not overwrite an existing registration or later folder edits, and Copilot shows Miyo's results as returned. Exclusions name folder paths, so moving or renaming an excluded folder stops excluding it. Edit the registered folder's include and exclude rules in Miyo.
- **Mobile:** a remote Miyo server can be configured on mobile, but Copilot Chat and its Skills are desktop features. Use Quick Chat on mobile.

## Related

- [Settings: Miyo](settings.md#miyo)
- [Copilot Chat](agent-mode-and-tools.md)
- [Context and Mentions](context-and-mentions.md)
- [Copilot Paid Plans and Data Routes](copilot-plus-and-self-host.md)
