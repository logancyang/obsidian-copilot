# Chat rows

A conversation in the lists on the [Copilot home](copilot-home.md), under `Chats` in a conversation and on `All chats`.

## Sub-features

- row-open: click a row to show its chat in Copilot Chat. A saved chat the agent still has shows its tool steps along with the times, images and attached context saved in its note, and opening it leaves the note's messages unchanged.
- row-open-saved: a saved chat the agent no longer has, such as one saved on another computer, opens from its note on the model the chat last ran. On the next message the agent is told the earlier messages, the notes and web tabs attached to each, which tools and files each reply used, and where each earlier image is saved. The chat shows the same messages and their attached context, with no tool steps. When the chat is too long to tell in full, the agent is told only the most recent messages and a notice says the oldest ones were left out. Once a message is sent, reopening the chat again shows the earlier messages, then the new messages with their tool steps.
- row-status: a spinner takes the place of the row's time while the chat responds.
- row-agent: the row starts with the icon of the agent that runs the chat. A chat with a teammate starts with that teammate's face instead.
- row-attention: a chat with an unread reply, a question or a pending approval appears in the group of chats that need you. An unread chat that is not waiting offers `Mark as read`. `AI chat status` (Copilot settings, Advanced tab, under `Copilot Chat`) is on by default and tagged `Plus required`; without a Plus license its switch is off and cannot be turned on. With it on, a chat whose last reply asks the user something stays in that group with a sparkles icon after it is read, and offers `Mark as done` in place of `Mark as read`. Pointing at the chat keeps that icon in place, with the row's buttons to its left, and pointing at the icon shows "Copilot detects this chat needs you" and a `How it works` link to the guide, which opens the guide and not the chat; a chat waiting on an approval or an answer does not show that text. Sending a message in it or choosing `Mark as done` takes it out of the group.
- row-pin: `Pin chat` / `Unpin chat`.
- row-title: a new Codex chat takes the title Codex suggests, even during the first reply. A name you choose with `Rename` takes priority.
- row-rename: `More actions` → `Rename`.
- row-idle: Copilot can stop the agent for an idle background chat. Reopening that chat resumes the conversation.
- row-close: `More actions` → `Shut down` stops a running agent and keeps the chat.
- row-archive: `Archive chat` hides the chat from the list; it stays under `All chats` → `Archive`. If that chat is busy, confirm `Stop and archive` to close it. If an idle chat is open, it stays open with the [archived banner](chat-controls.md).
- row-delete: `More actions` → `Delete` asks for confirmation.
- row-note: `Open chat note`, for chats saved as notes; `Copy chat link` and bookmarking, for every chat.
- row-multi-select: Shift-click selects the rows between the last clicked row and this one, and Cmd-click (Ctrl-click on Windows) adds or removes one row. Right-clicking a selected row offers only `Archive N chats` and `Delete N chats`, each confirmed first.

## How to get to it

- Open the [Copilot home](copilot-home.md) or choose `Chats` in the top bar of a conversation.
- Choose `All chats` for the full list and `Archive` for archived chats.

## Driving it

- Open: choose a row in `All chats`. Its conversation shows in Copilot Chat.
- Open with an image: paste an image and attach a note to a message, ask Claude to read a note, then choose `Back` and reopen the chat from `All chats`. The message shows the image, the note's chip and its original time, the reply shows its tool step, and the chat note's messages are unchanged.
- Open saved: ask Claude to read three notes and summarize them, then open the chat on another computer, or remove Claude's own record of it. Reopen it from `All chats`: the messages show without tool steps. Ask which notes the summary came from: Claude names all three with their paths.
- Open saved, long chat: reopen the same way a chat whose saved note runs past about 200,000 characters, and send a message. A notice says the agent wasn't told the oldest messages; the next message shows none.
- Open saved with an attached note: attach a note to a message and send it, then reopen the chat the same way. The earlier message shows the note's chip. Ask which note was attached earlier: the agent names it by path.
- Open saved with an image: paste an image into a message and get a reply, then reopen the chat the same way. Ask what the image shows: the agent opens the saved image and describes it.
- Pin: choose `More actions` → `Pin chat` on a recent chat. It moves to `Pinned` and offers `Unpin chat`.
- Title: start a Codex chat with a detailed request and open `Chats`. When Codex suggests a title, the row changes from the start of your message to the suggested title. Reopen the chat and check that the title stays.
- Rename: choose `More actions` → `Rename`, type a name, confirm. The row shows the new name.
- Idle: leave a finished, read chat with no draft by choosing `New chat`. After an idle hour its menu no longer offers `Shut down`. Reopen the chat and send a message. The conversation resumes.
- Close: choose `More actions` → `Shut down` on a running chat. The row stays and its menu no longer offers `Shut down`.
- Agent: open `All chats` with chats from two agents. Each row starts with its own agent's icon.
- Teammate face: open `All chats` with chats from two teammates and a Copilot chat. Each teammate's row starts with its face; the Copilot chat keeps its agent's icon. Delete one teammate's folder: its rows show their agent's icon.
- Attention: let a chat finish while another chat is open. `Chats` shows a count. Open the list and choose `Mark as read` on the finished chat. It leaves the group of chats that need you and the count drops. With a Plus license and `AI chat status` left on, ask a chat to suggest two options and ask which one to use. Open it and go back: it stays in the group with a sparkles icon. Point at the icon: "Copilot detects this chat needs you" shows with a `How it works` link. Reload Obsidian: the chat is still in the group with the icon. Choose `Mark as done`: it leaves the group. Ask again and answer instead: the chat leaves the group while it responds.
- Archive: choose `Archive chat`. The row leaves the list and shows under `All chats` → `Archive`.
- Multi-select: in `All chats`, Cmd-click one row and Shift-click another. Those rows and every row between them are outlined. Right-click one: the menu offers only `Archive N chats` and `Delete N chats`. Choose `Delete N chats` and confirm; the rows leave the list and one notice gives the count.
- Delete: choose `More actions` → `Delete` and cancel. The row stays. Repeat and confirm. The row disappears.

## Gotchas

- An idle background chat shuts down after an hour. When more than five chats are loaded, the least recently used idle chats can shut down sooner. The current chat and chats with drafts, pending replies, unread results or requests that need an answer stay open.
- A row shows its teammate's face with every license, and with none; a chat whose teammate's folder is gone shows its agent's icon.
- A Shift-click range covers every row between the two clicks, including rows scrolled out of view. A plain click or Esc clears the selection.
