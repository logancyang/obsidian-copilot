# Chat controls

The bar between a conversation and its [chat input](chat-input.md) shows usage, running tasks, project files and actions for that chat.

## Sub-features

- controls-project: in a [project](projects.md) chat, the project name opens changed files, the project folder, linked context and project settings.
- controls-usage: `Usage` shows how full the context window is, and the agent plan's usage when it reports one.
- controls-tasks: `N tasks running` lists the agent's background tasks; choose one to open it, or `Stop task`.
- controls-mentioned-agents: while a [teammate you asked](asking-a-teammate.md) works for this chat, the same place reads `Maya is working`; two or three teammates are named (`Maya and Leo are working`), four or more counted (`4 teammates are working`), and the chat's own tasks are added as `· 1 task`. A teammate waiting on the user comes first and turns the line orange: `Leo is waiting for you`, or `Leo needs your OK` for a permission request. Hovering lists one row per teammate before the tasks, with its face, what it was asked, `Waiting for you` or `Needs your OK` when it waits, and `Stop Leo`; choosing a row opens that teammate's conversation, read-only.
- controls-save-note: `Save chat as note`, shown only when chats are not saved automatically.
- controls-more: `More actions` → `Rename`, `Open chat note` (once the chat is saved as a note), `Copy chat link`, `Add to bookmarks` / `Remove from bookmarks`, and `Archive chat` / `Unarchive chat`.
- controls-archived-banner: an idle chat stays open when archived. Archiving a chat with work in progress asks first, then `Stop and archive` closes it. An open archived chat shows "This chat is archived." and `Unarchive` above the conversation. Sending a message restores it. A late reply leaves it archived.
- controls-report: `More actions` → `Report an issue` opens [Report an issue](report-issue.md) with this chat's agent, model, and session filled in.
- controls-shut-down: `More actions` → `Shut down` stops the agent and returns to the [Copilot home](copilot-home.md). The chat stays in the list.

## How to get to it

Send a message from the [Copilot home](copilot-home.md), or choose a [chat row](chat-rows.md) in `All chats`. The top bar holds `Back`, `Chats` and `New chat`. The chat controls sit above the input.

## Driving it

- Project: open a project chat and choose the project name above the input. `Changed in this chat`, `Project folder` and `Linked` appear, with `Link context` beside `Linked`.
- Rename: choose `More actions` → `Rename` and save a new name. The title in the top bar changes.
- Usage: hover `Usage`. A tooltip shows `Context window` with used / total tokens and a percentage, plus the plan's usage windows (such as `Weekly · resets in …`) when the agent reports them.
- Tasks: ask the agent to start a shell command in the background. `1 task running` shows at the left of the bar; choose it and the task is listed with `No output yet` or its last output line. Choose the task: its detail view opens, and `Back to chat` returns. Choose `Stop task`: the indicator goes away and the task's card reads `Stopped`.
- Teammates you asked: send `@Maya check every claim in <note>, one by one`. Once the chat answers, the bar reads `Maya is working` with her face. Hover it: Maya's row shows what she was asked. Choose `Stop Maya`: no question is asked, the line goes away, and the chat replies once saying how far she got, with a Files changed card for anything she changed.
- Save: with automatic saving off, choose `Save chat as note`. A notice reads "Chat saved as note." With automatic saving on, the button is not shown.
- Copy link: choose `More actions` → `Copy chat link`. A notice reads "Chat link copied." and the clipboard holds a link to the chat.
- Bookmark: choose `More actions` → `Add to bookmarks`. The chat shows in Obsidian's Bookmarks, and the menu now offers `Remove from bookmarks`.
- Archive: in an idle chat, choose `More actions` → `Archive chat`. The chat stays open, "This chat is archived." shows above the conversation, and the menu now offers `Unarchive chat`. On the home, find the chat under `All chats` → `Archive`. Choose `Unarchive` on the banner: it goes away and the chat is back in Recent chats.
- Archived chat: open a chat from `Archive`. The banner shows; send a message and the banner goes away as the chat unarchives.
- Chat note: choose `More actions` → `Open chat note`. The chat's note opens in a new tab.
- Shut down: choose `More actions` → `Shut down`. The home returns. Reopen the chat from `All chats` to resume it.
- Report: choose `More actions` → `Report an issue`. The Report an issue dialog opens with the chat's agent, model, and session under "What went wrong?".

## Gotchas

- `Copy chat link` and `Add to bookmarks` save the chat as a note first, even when chats are not saved automatically, so `Open chat note` appears after either. `Archive chat` saves it too, so an archived chat can be reopened from `All chats` → `Archive`.
- The line counts only teammates that still work for this chat since Obsidian started; after a restart, a chat opened again shows no line for them.
