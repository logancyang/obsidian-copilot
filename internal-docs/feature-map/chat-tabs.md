# Chat tabs

The tabs across the top of the chat, one per open chat. A tab stays open, and its chat's agent keeps running, until the user closes it.

## Sub-features

- tab-new: `New chat` (**+**) opens a new chat in a new tab; every other tab stays open.
- tab-switch: click a tab to show its chat; the chat left behind stays open with its agent running.
- tab-agent-face: a chat with a teammate shows the teammate's face in its tab and in the `Show N more chats` menu, in place of its agent's icon; while the chat responds, a ring spins around the face. Copilot chats keep the agent's icon and its spinner. Tabs stay the same width.
- tab-teammate-card: hovering or focusing a teammate chat's tab shows a card with the teammate's face, name, title, and "Working with you in <chat>". A Copilot chat's tab shows only its title when its title is cut short.
- tab-attention: a blue dot at the top right of the tab's icon marks a chat that needs the user: it finished while the user was elsewhere, it or a [teammate it asked](asking-a-teammate.md) waits on the user (a question or a permission request), or its last turn failed. The dot looks the same whatever the reason. A chat waiting on its own question or permission request keeps its dot after the user views it, until the user answers, denies or stops the turn; the work of the teammate it asked never makes the chat's tab spin, only the chat's reply that passes its question or reply on.
- tab-overflow-dot: `Show N more chats` carries the same blue dot at its top right when a chat with a dot sits in its menu.
- tab-close: close a tab with its `Close tab` (X), a middle click, or right-click → Close. The agent keeps running if the user sent a message or left unsent text in the chat; otherwise it stops. The chat stays in history either way.
- tab-title: a new chat's tab takes the short title its agent gives the chat around its first reply; until then a Claude or Codex chat is named after its first message. A name set with Rename is never replaced, and a reopened chat keeps its name.
- tab-rename: right-click → Rename.
- tab-overflow: tabs that do not fit move into a `Show N more chats` menu.
- tab-project: each project has its own tabs; leaving the project brings the other tabs back with their chats still open.
- tab-restore: after Obsidian restarts, Copilot Chat opens with the tabs it had, in the same order, in the same project, with the same tab selected. Only the selected tab's agent starts; any other tab starts its agent the first time it is opened, with a spinner in the tab until it is ready.

## How to get to it

Open Copilot Chat from the ribbon icon or the `Open Copilot Chat window` command. The tabs run across the top, under the [chat header](chat-header.md), and stay while the [Copilot Navigator](copilot-navigator.md) is open.

## Driving it

- New tab: open a chat from Recent chats on the [start screen](start-screen.md), then choose `New chat` (**+**). Two tabs show: the past chat and an empty new chat. The past chat's row in Recent chats still offers `Shut down`.
- Switch: choose the past chat's tab. Its conversation shows and both tabs remain.
- Teammate face: start chats with two teammates from the [start screen](start-screen.md) and one Copilot chat. Each teammate's tab shows its face and the Copilot tab shows its agent's icon. Send a message in a teammate's chat: a ring spins around its face until the reply finishes. Open enough tabs that some move into `Show N more chats`: the menu shows the same faces.
- Teammate card: hover a teammate chat's tab. A card shows the teammate's face, name, and title, and the chat it is in. Hover a Copilot chat's tab: no card shows.
- Attention: send a message, switch tabs before the reply finishes, and wait. The first tab shows a dot until you switch back.
- Waiting dot: in Default mode, ask a chat to run `touch probe.txt`, switch tabs, and wait for its permission request. The chat's tab shows a dot. Open it without answering and switch away: the dot stays. Answer it with `Allow once`, `Deny once` or Stop: the dot goes away.
- Teammate dots: in a teammate's chat, send `@Leo reconcile the books; before you start, ask me which month` and switch to another tab. When Leo's question comes back, the first tab shows a blue dot; answer it there, switch away again, and when Leo's reply comes back the tab shows the same dot. While only Leo works, the first tab shows its face without a ring.
- Overflow dot: with enough tabs that the chat above sits in `Show N more chats`, the button shows the same dot until you open that chat.
- Close untouched: close the past chat's tab without sending anything. The tab goes away; its row in Recent chats stays but no longer offers `Shut down`.
- Close worked-in: send a message in a tab, wait for the reply, close the tab. Its row still offers `Shut down`, and opening it brings back the same conversation.
- Idle stop: close a worked-in tab as above and wait an hour. Its row no longer offers `Shut down`; opening it resumes the conversation after a short start.
- Title: in a new Claude chat, send `Help me plan a week in Iceland with two kids`. The tab shows the message, then a few seconds after the reply a short title such as "Iceland family trip plan". A Codex chat does the same. Rename the tab and send another message: the tab keeps your name.
- Rename: right-click a tab, choose Rename, type a name, press Enter. The tab shows the new name.
- Overflow: with three or more tabs, narrow the pane. `Show N more chats` lists the tabs that no longer fit.
- Project: enter a [project](projects.md) from the Projects shelf on the [start screen](start-screen.md). Only its tabs show. Leave the project; the other tabs return.
- Restore: send a message in each of three tabs, select the middle one, and reload Obsidian. Copilot Chat opens on the middle tab's conversation with all three tabs in their order. Choose the first tab: a spinner shows in it, then its conversation. Close the third tab without opening it and reload again: two tabs come back.

## Gotchas

- A chat whose last turn failed keeps its dot even while it is open, until its next turn.
- `New chat` in the [chat controls](chat-controls.md) replaces the current tab's chat instead of adding a tab. The replaced chat follows the tab-close rule.
- A past chat reopened from history counts as untouched until the user sends a message.
- Closing Copilot Chat stops the agent of every untouched chat in a background tab, so those tabs are gone when Copilot Chat opens again.
- A tab shows its teammate's face with every license, and with none; when the teammate's folder is deleted, the tab shows its agent's icon.
- Every running agent costs memory, a few hundred MB each for Claude.
- A tab comes back after a restart only if its chat has a note in chat history, so with autosave off a chat never saved by hand loses its tab. A tab whose note was deleted, or whose project no longer exists, does not come back. Tabs come back per device and vault; another computer keeps its own.
- A chat whose tab was closed stops its agent after an hour unused, unless it is responding, waiting on the user, has an unread result or holds unsent text. Once more than five chats have a running agent, the one whose tab closed longest ago stops first. A chat in a tab never stops this way, even while Copilot Chat is closed.
