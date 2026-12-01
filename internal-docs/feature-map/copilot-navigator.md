# Copilot Navigator

A sidebar listing chats and projects, available only as a preview for Supporters. While it is open there are no chat tabs to hold chats, so leaving a chat stops its agent unless the user worked in it, whichever control the user leaves it with.

## Sub-features

- nav-toggle: open and close the Navigator. Opening it hides the [chat tabs](chat-tabs.md) and stops the agent of every chat left in a background tab untouched; closing it brings the tabs back, one per chat whose agent is running.
- nav-search: `Search chats` filters the list.
- nav-sections: chats grouped under Pinned, Projects, and Recents.
- nav-activity: the bell between `New chat` and `Search chats` shows how many chats are unread whenever any are. Pressing it (`Show activity`) swaps the groups for Activity: every chat that isn't archived as a card, newest reply first, unread ones marked with a dot. An unread card lists the files its chat edited or created since it was last read, as on [Home's](start-screen.md) `Needs attention`; choosing a file opens it. Opening a card or `Mark as read` clears the dot without moving the card; a new reply moves its chat to the top as unread. The `All` / `Unread` switch at the bottom narrows the list to unread chats, keeping the open chat until another one opens. `Archive chat` on a card removes it. Activity starts off each time Copilot loads.
- nav-open-chat: click a chat to show it in Copilot Chat. The chat left behind stops its agent unless the user sent a message or left unsent text in it.
- nav-new-chat: `New chat` at the top starts a chat outside any project, under the same rule.
- nav-project-folders: a project row opens its home; its `Show/Hide chats in <project>` chevron expands or collapses its chats without navigating. `New chat in <project>` starts a chat there, under the same rule. A project name is dimmed unless the current chat is in it or a chat folded inside it needs the user.
- nav-new-project: `New project` creates a project and opens it, under the same rule.
- nav-reorder: drag pinned chats and projects to reorder them.
- nav-archived: `Sidebar options` → View archived lists archived chats and projects to open or unarchive, under the same rule.
- nav-upgrade: without a Supporter license, opening it shows `Copilot Navigator is a preview for Supporters` instead.

Each chat in the list is a [chat row](chat-rows.md). A chat with a teammate starts with the teammate's face in place of its agent's icon, under Pinned, Projects, and Recents alike.

## How to get to it

Run the `Open Copilot Navigator` command, or choose `Open Copilot Navigator` at the left of the chat tabs. Supporter preview only: it needs a Supporter license.

## Driving it

- Open: with one chat in a background tab, untouched, run `Open Copilot Navigator`. The sidebar shows Pinned and Recents, the chat tabs hide, and the background chat no longer shows `Running`. The shown chat still does.
- Browse: open chat A without sending anything, then chat B. A no longer shows `Running`.
- Worked-in: open A, send a message, wait for the reply, then open B. A still shows `Running`.
- Chat controls: open A without sending anything, then choose `New chat` in the [chat controls](chat-controls.md). A no longer shows `Running`.
- Search: type part of a chat title into `Search chats`. Only matching chats remain.
- Activity: with three chats, choose `Show activity`, then finish a turn in a read chat while another chat is open. That chat moves to the top with a dot and the bell counts it. Open it from its card: the dot goes and the card stays where it is. Choose `Unread`: only unread chats and the open chat remain; open another chat and the first one leaves the list. Hover a card and choose `Archive chat`: it leaves Activity. Have a background chat edit a note: its card lists the note, and choosing it opens the note without opening the chat.
- Folder: click a project row or press Enter on it. Its home opens. Choose the row's `Show/Hide chats in <project>` chevron, or focus it and press Enter or Space: the chats expand or collapse and the shown chat does not change.
- New chat in a project: hover a folder and choose `New chat in <project>`. Copilot Chat shows a new chat inside that project.
- Project name: open a chat outside every project. Each project name is dimmed; open a chat in one project and its name brightens.
- Teammate faces: open the Navigator with chats from teammates and from Copilot. Teammates' chats show their face, Copilot chats their agent's icon; the running spinner and the unread bell stay at the right end.
- Archived: choose `Sidebar options` → View archived. Archived chats are listed; Unarchive returns one to Recents.
- Close: close the Navigator. The chat tabs return, one per chat still showing `Running`.

## Gotchas

- A chat waiting for the user's approval stays unread in Activity until the request is answered; its card offers no `Mark as read`.
- The rule covers every way of leaving a chat, not only the Navigator's own rows. `New chat` and `Chat history` in the [chat controls](chat-controls.md) stop an untouched chat the same way.
