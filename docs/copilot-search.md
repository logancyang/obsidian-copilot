# Copilot search

Copilot search finds your notes, chats, actions, teammates and projects from one box.

![Copilot search showing notes, chats and a project that match "kitchen"](https://images.brevilabs.com/newsletters/copilot-docs/copilot-search/all-kitchen-6ddeca58.png)

## Open Copilot search

On desktop, click the search icon at the top of the Copilot Chat home, or run **Open Copilot search** from the command palette.

![The search icon at the top of the Copilot Chat home](https://images.brevilabs.com/newsletters/copilot-docs/copilot-search/open-search-7ca7a1cf.png)

Before you type, **All** shows recently edited files, recent chats and actions, so you can jump back to what you were doing.

![Copilot search before typing, with recently edited files, recent chats and actions](https://images.brevilabs.com/newsletters/copilot-docs/copilot-search/all-recent-b7d592e5.png)

## Set a hotkey

Open Copilot search from anywhere in Obsidian with one key combination.

1. Open **Obsidian Settings → Hotkeys** and search for **Open Copilot search**.
2. Click **+** beside **Copilot: Open Copilot search**.
3. Press the keys you want, such as **Cmd+Shift+K** (**Ctrl+Shift+K** on Windows and Linux).
4. Close Settings and press them to open search.

![Setting Cmd+Shift+K for Open Copilot search, then pressing it to open search](https://images.brevilabs.com/newsletters/copilot-docs/copilot-search/set-hotkey-bf211c03.webp)

If Obsidian shows the keys in red, another command uses them too. Pick a different combination.

## Search one type

Type once, then switch types. Your search text stays.

| Type          | What it finds                                          | What choosing a result does      |
| ------------- | ------------------------------------------------------ | -------------------------------- |
| **All**       | Up to five matches of each type                        | Depends on the result            |
| **Notes**     | Notes, canvases, bases, documents and media            | Opens the file                   |
| **Chats**     | Chats by title, including archived ones, newest first  | Opens the chat                   |
| **Actions**   | Commands such as **New chat** and **Copilot settings** | Runs the action                  |
| **Teammates** | [Copilot Teammates](copilot-teammates.md) by name      | Starts a chat with that teammate |
| **Projects**  | [Projects](projects.md) by name                        | Starts a chat in that project    |

### Find a chat

Choose **Chats** and type part of the title. The preview shows the last message, so you can check the answer without opening the chat. **Search chats** on **All chats** and the command while a chat is open start here.

![Chats that match "kitchen", with the last message in the preview](https://images.brevilabs.com/newsletters/copilot-docs/copilot-search/chats-db9012d7.png)

### Run an action

Choose **Actions** to start a chat, create a teammate or project, open Relevant Notes or go to Copilot settings.

![The list of actions in Copilot search](https://images.brevilabs.com/newsletters/copilot-docs/copilot-search/actions-bda052d1.png)

## Search notes

Choose **Notes** to search only your files. Configuration files and scripts such as `.json`, `.gs` and `.js` stay hidden.

### By name or exact text

Search matches file names, even with small typing mistakes, and the exact text inside Markdown notes. Here "backsplash" finds three notes that have it in the body, not the title.

![Notes that contain the word "backsplash"](https://images.brevilabs.com/newsletters/copilot-docs/copilot-search/notes-text-97a8fe88.png)

File name matches come first, with up to 50 results in total. Text search needs at least two characters and can take time in a large vault. Without Miyo, all of this runs on your device.

### By meaning

Connect Miyo to find notes that use different words from your search. Here "wall shades to test" finds **Paint colors**.

![A search for "wall shades to test" that finds the Paint colors note](https://images.brevilabs.com/newsletters/copilot-docs/copilot-search/notes-meaning-c61547d2.png)

Choose **Set up Miyo to search notes by meaning** below the last note to [connect Miyo](miyo-setup.md). On mobile, Copilot search only searches notes and needs a [remote Miyo connection](miyo-remote-setup.md).

With Miyo connected, Copilot combines Miyo's results with up to 50 file name matches. A file found by both ranks higher. Obsidian's excluded files stay hidden.

### Most relevant first

With Plus and Miyo, [AI boost search](ai-boost.md) scores each match and puts the most relevant notes first. It is on by default.

## Use the keyboard

| Key                   | What it does                              |
| --------------------- | ----------------------------------------- |
| **↑** and **↓**       | Highlight a result                        |
| **Enter**             | Choose the highlighted result             |
| **Cmd/Ctrl+Enter**    | Open a highlighted note in a new tab      |
| **Tab**, **←**, **→** | Reach the types, then switch between them |
| **Esc**               | Close search                              |

While results update, the list dims and **Enter** waits.

## Pick up where you left off

Reopen search to see your last search text and type with refreshed results. The home search and **Search chats** remember separate searches until you reload the vault. Choose **Clear search** to start fresh.

## What gets shared

**Chats**, **Actions**, **Teammates** and **Projects** search on your device. Pick the specific tab before typing if you want to skip note search. **All** searches notes too, even if you were looking for a chat.

With Miyo connected, **All** and **Notes** send your search text to your configured Miyo server, including when you reopen a search. That server can be on your device or remote. With AI boost off, Copilot sends no query or note content to Brevilabs for ranking.

**With AI boost on**, the default with Plus, even local Miyo searches use a separate online service for scoring. After you pause typing with at least three characters and there are matches, Copilot sends your search text, the current date and time, and details of up to 25 matching files to Brevilabs. Brevilabs uses TypeSafe AI’s Jev to score the matches. This can happen before you press **Enter** or open a file.

| Information         | What AI boost receives                                                          |
| ------------------- | ------------------------------------------------------------------------------- |
| File details        | Name, folder path, file type, creation and modification dates, size and tags    |
| Markdown properties | Up to 500 characters, in addition to tags                                       |
| Markdown text       | The first 1,000 characters after the properties, even if the match is elsewhere |
| Matching passage    | Up to 1,000 characters from the matching part of a top Miyo result              |

For a short note, the excerpt can include the entire text. [Brevilabs does not retain this content](https://www.obsidiancopilot.com/en/privacy) after returning the scores. Turning off AI boost stops future requests. It cannot recall information already sent.
