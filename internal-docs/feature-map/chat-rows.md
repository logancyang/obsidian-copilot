# Chat rows

One chat in a list: the Navigator, Recent chats on the start screen, or the chat history list.

## Sub-features

- row-open: click a row to show its chat in Copilot Chat. A saved chat the agent still has shows its tool steps along with the times, images and attached context saved in its note, and opening it leaves the note's messages unchanged.
- row-open-saved: a saved chat the agent no longer has, such as one saved on another computer, opens from its note on the model the chat last ran. On the next message the agent is told the earlier messages, the notes and web tabs attached to each, which tools and files each reply used, and where each earlier image is saved. The chat shows the same messages and their attached context, with no tool steps. When the chat is too long to tell in full, the agent is told only the most recent messages and a notice says the oldest ones were left out. Once a message is sent, reopening the chat again shows the earlier messages, then the new messages with their tool steps.
- row-status: the row shows a spinner while responding, `Waiting for permission`, or `Unread result`; an idle chat shows no status.
- row-agent: in the Navigator, the row starts with the icon of the agent that runs the chat. A chat with a teammate starts with that teammate's face instead, in the Navigator and in Recent chats.
- row-attention: in the Navigator, a chat with an unread result shows a bell in the accent color. It and a chat waiting for permission show a bold title; other chats are dimmed except the current one. In Recent chats and `Chat history`, a chat that needs the user shows the same blue dot as the [chat tabs](chat-tabs.md), at the top right of its icon.
- row-pin: `Pin chat` / `Unpin chat`.
- row-rename: `More actions` → Rename.
- row-close: `Shut down` stops the chat's agent and keeps the chat. It is offered only while the agent is running: on hover and in `More actions` in the Navigator and Recent chats.
- row-archive: `Archive chat` hides the chat from the list; it stays under View archived. If that chat is open, it stays open with the [archived banner](chat-controls.md).
- row-delete: `More actions` → Delete chat.
- row-note: `Open chat note`, `Copy chat link`, and bookmarking, for chats saved as notes.
- row-multi-select: in Recent chats and the Navigator, Shift-click selects the rows between the last clicked row and this one, and Cmd-click (Ctrl-click on Windows) adds or removes one row. Right-clicking a selected row offers only `Archive N chats` and `Delete N chats`, each confirmed first.

## How to get to it

- Recent chats on the [start screen](start-screen.md).
- `Chat history` in the [chat controls](chat-controls.md).
- The [Copilot Navigator](copilot-navigator.md).

## Driving it

- Open: choose a row in Recent chats. Its conversation shows in Copilot Chat.
- Open with an image: paste an image and attach a note to a message, ask Claude to read a note, then close the tab and reopen the chat from Recent chats. The message shows the image, the note's chip and its original time, the reply shows its tool step, and the chat note's messages are unchanged.
- Open saved: ask Claude to read three notes and summarize them, then open the chat on another computer, or remove Claude's own record of it. Reopen it from Recent chats: the messages show without tool steps. Ask which notes the summary came from: Claude names all three with their paths.
- Open saved, long chat: reopen the same way a chat whose saved note runs past about 200,000 characters, and send a message. A notice says the agent wasn't told the oldest messages; the next message shows none.
- Open saved with an attached note: attach a note to a message and send it, then reopen the chat the same way. The earlier message shows the note's chip. Ask which note was attached earlier: the agent names it by path.
- Open saved with an image: paste an image into a message and get a reply, then reopen the chat the same way. Ask what the image shows: the agent opens the saved image and describes it.
- Pin: hover the row and choose `Pin chat`. The chat moves under Pinned and offers `Unpin chat`.
- Rename: choose `More actions` → Rename, type a name, confirm. The row shows the new name.
- Close: hover a chat you sent a message in and choose `Shut down`. The button goes away, the chat's tab closes, and the row stays. A chat you never sent a message in offers no `Shut down`.
- Agent: open the Navigator with chats from two agents. Each row starts with its own agent's icon.
- Teammate face: open the Navigator with chats from two teammates and a Copilot chat. Each teammate's row starts with its face; the Copilot chat keeps its agent's icon. Delete one teammate's folder: its rows show their agent's icon.
- Attention: let a chat finish while another chat is open. In the Navigator, its title turns bold and a bell shows at the row's end; in Recent chats, its icon shows a blue dot at its top right. Opening the chat clears them.
- Archive: choose `Archive chat`. The row leaves the list and shows under View archived.
- Multi-select: in Recent chats, Cmd-click one row and Shift-click another. Those rows and every row between them are outlined. Right-click one: the menu offers only `Archive N chats` and `Delete N chats`. Choose `Delete N chats` and confirm; the rows leave the list and one notice gives the count. Repeat in the Navigator with a range from Pinned into Recents.
- Repeat open and close from the Navigator and from `Chat history`, which list the same chats.

## Gotchas

- A row's `Shut down` also closes the chat's [tab](chat-tabs.md), if it has one.
- A chat's agent also stops by itself, following the [chat tabs](chat-tabs.md) rule, so a row can stop offering `Shut down` without anyone choosing it.
- A row shows its teammate's face with every license, and with none; a chat whose teammate's folder is gone shows its agent's icon.
- A Shift-click range covers only rows on screen: chats in a folded group, a collapsed project, or behind `Show more` are skipped. Changing the search text, a plain click, or Esc clears the selection. `Chat history` has no multi-select.
