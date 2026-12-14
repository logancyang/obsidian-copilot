# Copilot search

On desktop, open **Copilot search** from the top of the Copilot Chat home or run **Open Copilot search** from the command palette. Everyone can search chats, actions and projects on this device. If you have Copilot Teammates, you can also search by teammate name.

- **All** starts with recent chats and actions. Type to see up to five matches of each kind. Choose a type to see all its matches without retyping your search.
- **Chats** matches titles, including archived chats, with the latest message first. The preview shows the last message. **Search chats** on **All chats** and the command while a chat is open start here.
- **Actions** lets you run a command such as **New chat** or **Copilot settings**. Choose a project or teammate to start a chat with it.

Use **↑** and **↓** to highlight a result, **Enter** to choose it, and **Esc** to close search. Press **Tab** to reach the search types and use **←** and **→** to switch.

## Searching notes

**Notes** is a Supporter preview. Without preview access, the Notes tab and note results stay hidden even if you have Miyo. You can use the other search types without installing Miyo.

With preview access, choose **Download Miyo** or **Set up in Copilot** in the Notes section to [connect Miyo](miyo-setup.md). Once connected, **All** and **Notes** show recently edited files before you type. On mobile, Copilot search only searches notes and requires preview access and a [remote Miyo connection](miyo-remote-setup.md).

**AI boost runs automatically in the preview.** Even if you're looking for a chat, typing in **All** can send your query and note excerpts for scoring. To search only chats on your device, select **Chats** before typing.

## What gets shared

On desktop, **Chats**, **Actions**, **Teammates** and **Projects** search on your device. When you search in one of those tabs, Copilot skips note search and AI boost.

With note search connected, **All** and **Notes** send your search text to your configured Miyo server. This can be a local server on your device or a remote server. **Even with local Miyo, AI boost uses a separate online service.**

When you pause typing with at least three characters and there are matches, Copilot sends your search text, the current date and time, and details of up to 25 matching files to Brevilabs. Brevilabs uses TypeSafe AI’s Jev to score those matches. This can happen before you press **Enter** or open a file.

| Information         | What AI boost receives                                                          |
| ------------------- | ------------------------------------------------------------------------------- |
| File details        | Name, folder path, file type, creation and modification dates, size and tags    |
| Markdown properties | Up to 500 characters, in addition to tags                                       |
| Markdown text       | The first 1,000 characters after the properties, even if the match is elsewhere |
| Matching passage    | Up to 1,000 characters from the matching part of a top Miyo result              |

For a short note, the excerpt can include the entire text. The preview has no separate switch for AI boost. To avoid sending note content for scoring, use a specific non-note tab or Obsidian’s built-in Search for notes.

## How results are ranked

Copilot combines Miyo’s results with up to 50 fuzzy file name matches from Obsidian. Each list contributes equally by position. A file found in both gets credit for both positions. Obsidian’s excluded files stay hidden.

AI boost considers up to 20 Miyo matches and five file name matches, counting each file once. When scoring succeeds, Copilot shows scored results in order of relevance. Green means 80% or higher and yellow means 40% to 79%. Desktop search hides results below 10%. For shorter queries or when scoring fails, you see the combined results without percentages.

While results update, the list dims and **Enter** waits. In a wide window the highlighted file appears on the right. Click or press **Enter** to open it, or **Cmd/Ctrl+Enter** to open it in a new tab.
