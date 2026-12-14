# Copilot search

On desktop, open **Copilot search** from the top of the Copilot Chat home or run **Open Copilot search** from the command palette. Everyone can search chats, actions and projects on this device. If you have Copilot Teammates, you can also search by teammate name.

- **All** starts with recently edited files, recent chats and actions. Type to see up to five matches of each kind. Choose a type to see all its matches without retyping your search.
- **Chats** matches titles, including archived chats, with the latest message first. The preview shows the last message. **Search chats** on **All chats** and the command while a chat is open start here.
- **Actions** lets you run a command such as **New chat** or **Copilot settings**. Choose a project or teammate to start a chat with it.

Use **↑** and **↓** to highlight a result, **Enter** to choose it, and **Esc** to close search. Press **Tab** to reach the search types and use **←** and **→** to switch.

Reopen search after checking a file to see your last search text and selected tab with refreshed results. The home search and **Search chats** remember separate searches until you reload the vault. Choose **Clear search** to start fresh.

## Searching notes

Choose **Notes** to see recently edited files or search for a note. **All** also includes note results. Both show notes, canvases, bases, common documents and media. Configuration files and scripts such as `.json`, `.gs` and `.js` stay hidden.

- **Without Miyo**, desktop search matches file names even with small typing mistakes. After a short pause, searches of two or more characters also look for the exact text in Markdown notes, ignoring case. File name matches come first, with up to 50 results in total. This runs on your device. Scanning a large vault can take time.
- **With Miyo**, you can search by meaning as well as by file name. Choose **Set up Miyo to search notes by meaning** just below the last note in **All** or **Notes** to [connect Miyo](miyo-setup.md). On mobile, Copilot search only searches notes and needs a [remote Miyo connection](miyo-remote-setup.md).

## Turn AI boost on or off

AI boost is optional and **off by default**. With Miyo connected, you can change it at the bottom of the **Notes** tab, even before typing. In **All**, the same control appears beside the **Notes** heading when your search finds notes.

Choose **Turn on AI boost** to see what Copilot sends before you decide. If you have Plus, confirm in the dialog to apply AI boost to your current search and future note searches. Otherwise, you can choose **Upgrade to Plus**. Buying Plus alone leaves boost off.

To stop scoring, select **AI boost** with the colored star. It turns off immediately, without a confirmation dialog. The **Turn on AI boost** button returns and the same search refreshes without percentages. Your choice applies to this vault on this device.

## What gets shared

**Chats**, **Actions**, **Teammates** and **Projects** search on your device. Pick the specific tab before typing if you want to skip note search. **All** searches notes too, even if you were looking for a chat.

With Miyo connected, **All** and **Notes** send your search text to your configured Miyo server, including when you reopen a search. That server can be on your device or remote. With AI boost off, Copilot sends no query or note content to Brevilabs for ranking.

**With AI boost on**, even local Miyo searches use a separate online service for scoring. After you pause typing with at least three characters and there are matches, Copilot sends your search text, the current date and time, and details of up to 25 matching files to Brevilabs. Brevilabs uses TypeSafe AI’s Jev to score the matches. This can happen before you press **Enter** or open a file.

| Information         | What AI boost receives                                                          |
| ------------------- | ------------------------------------------------------------------------------- |
| File details        | Name, folder path, file type, creation and modification dates, size and tags    |
| Markdown properties | Up to 500 characters, in addition to tags                                       |
| Markdown text       | The first 1,000 characters after the properties, even if the match is elsewhere |
| Matching passage    | Up to 1,000 characters from the matching part of a top Miyo result              |

For a short note, the excerpt can include the entire text. [Brevilabs does not retain this content](https://www.obsidiancopilot.com/en/privacy) after returning the scores. Turning off AI boost stops future requests. It cannot recall information already sent.

## How results are ranked

When Miyo is connected, Copilot combines Miyo’s results with up to 50 fuzzy file name matches from Obsidian. Each list contributes equally by position. A file found in both gets credit for both positions. Obsidian’s excluded files stay hidden.

When enabled, AI boost considers up to 20 Miyo matches and five file name matches, counting each file once. When scoring succeeds, Copilot shows scored results in order of relevance. Green means 80% or higher and yellow means 40% to 79%. Desktop search hides results below 10%. For shorter queries or when scoring fails, you see the combined results without percentages.

While results update, the list dims and **Enter** waits. In a wide window the highlighted file appears on the right. Click or press **Enter** to open it, or **Cmd/Ctrl+Enter** to open it in a new tab.
