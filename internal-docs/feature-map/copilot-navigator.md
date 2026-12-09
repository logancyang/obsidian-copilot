# Copilot Navigator

A panel listing chats and projects that slides in over the full height of Copilot Chat, [chat header](chat-header.md) included. It is a preview for Supporters. The [chat tabs](chat-tabs.md) stay while it is open, so a chat picked from it opens in a tab like one picked from Recent chats.

## Sub-features

- nav-toggle: `Copilot Navigator` in the chat header opens it. `Close Copilot Navigator` in its header, a click on the chat beside it, and Esc also close it.
- nav-width: as wide as the pane, up to 448 px, with a shadow along its left edge over the chat. A line runs under its header row.
- nav-search: `Search chats` filters the list.
- nav-sections: chats grouped under Pinned, Projects, and Recents.
- nav-activity: the bell between `New chat` and `Search chats` in the Navigator's header shows how many chats are unread whenever any are. Pressing it (`Show activity`) swaps the groups for Activity: every chat that isn't archived as a card, newest reply first. A card's top-right corner shows the same status icon as the chat's row: the bell while unread, the question mark while waiting for approval, the spinner while responding, and otherwise the time of the last reply. An unread card lists the files its chat edited or created since it was last read; choosing a file opens it. Opening a card opens its chat like a picked chat, which closes the Navigator, and clears the bell without moving the card; `Mark as read` clears it and leaves the Navigator open. A new reply moves its chat to the top as unread. The `All` / `Unread` switch at the bottom narrows the list to unread chats, keeping the open chat until another one opens. `Archive chat` on a card removes it. The Navigator reopens on the view and switch position the user left, after a restart too.
- nav-open-chat: click a chat to switch to its tab, or open it in a new one, entering its project when it has one. The Navigator closes.
- nav-new-chat: `New chat` starts a chat where the user is: inside a project it adds a project chat, as **+** in the tabs does. The Navigator closes.
- nav-shut-down: `Shut down`, on hover or in the row menu of a running chat, stops its agent and closes its tab.
- nav-project-folders: a project row opens its home and closes the Navigator; its `Show/Hide chats in <project>` chevron expands or collapses its chats without navigating. `New chat in <project>` opens that project's home. A project name is dimmed unless the current chat is in it or a chat folded inside it needs the user.
- nav-new-project: `New project` creates a project and opens it.
- nav-reorder: drag pinned chats and projects to reorder them.
- nav-archived: `Sidebar options` → View archived lists archived chats and projects to open or unarchive. Opening one closes the Navigator.
- nav-upgrade: without a Supporter license, opening it shows the `Copilot Navigator is a preview for Supporters` dialog instead, with `See plans` and `Already a Supporter? Enter your license key`. Entering a license with Navigator access from there opens the Navigator.

Each chat in the list is a [chat row](chat-rows.md). A chat with a teammate starts with the teammate's face in place of its agent's icon, under Pinned, Projects, and Recents alike.

## How to get to it

Choose `Copilot Navigator` at the right of the [chat header](chat-header.md), or run the `Open Copilot Navigator` command, which opens Copilot Chat with the Navigator open, even while the agent still needs signing in or setting up. Supporter preview only: it needs a Supporter license.

## Driving it

- Open: in an 800 px pane, choose `Copilot Navigator`. The Navigator slides in at the right over the whole chat, header included, and the tabs stay beside it.
- Close: press Esc, click the chat beside it, or choose `Close Copilot Navigator`. Each slides it back out to the right, and the chat takes clicks right away.
- Pick: open chat A, then pick chat B in the Navigator. The Navigator closes, B opens in a new tab, and A's tab stays.
- Narrow pane: narrow the pane below 448 px and open the Navigator. It fills the pane; widen the pane and the Navigator grows with it until it is 448 px wide.
- New chat in a project: enter a project and choose `New chat` in the Navigator. A new tab opens in the project and the chat lists under that project.
- Shut down: hover a running chat and choose `Shut down`, or choose it from the row's `More actions`. Its tab closes.
- Search: type part of a chat title into `Search chats`. Only matching chats remain.
- Activity: with three chats in tabs, finish a turn in a read chat while another tab is selected, then open the Navigator and choose `Show activity`. That chat is at the top with a bell on its card and the header's bell counts it. Open it from its card: the Navigator closes and the chat's tab is selected; open the Navigator again and Activity shows, the card's bell gone and the card where it was. Choose `Unread`: only unread chats and the open chat remain; open another unread card, reopen the Navigator, and the first chat has left the list. Hover a card and choose `Mark as read`: the card's bell goes and the Navigator stays open. Hover a card and choose `Archive chat`: it leaves Activity.
- Activity files: have a background chat edit a note, then open Activity. Its card lists the note; choosing it opens the note.
- Folder: click a project row or press Enter on it. The Navigator closes and the project's home opens. Choose the row's `Show/Hide chats in <project>` chevron, or focus it and press Enter or Space: the chats expand or collapse and the shown chat does not change.
- Project name: open a chat outside every project. Each project name is dimmed; open a chat in one project and its name brightens.
- Teammate faces: open the Navigator with chats from teammates and from Copilot. Teammates' chats show their face, Copilot chats their agent's icon; the running spinner and the unread bell stay at the right end.
- Archived: choose `Sidebar options` → View archived. Archived chats are listed; Unarchive returns one to Recents.
- Upgrade: without a Supporter license, open the Navigator. The `Copilot Navigator is a preview for Supporters` dialog opens and no panel slides in.

## Gotchas

- A chat waiting for the user's approval stays unread in Activity until the request is answered; its card offers no `Mark as read`.
- A chat opened from the Navigator follows the [chat tabs](chat-tabs.md) rule: its agent keeps running until its tab is closed.
- A Navigator tab left in Obsidian's sidebar from an earlier layout closes when Copilot starts.
