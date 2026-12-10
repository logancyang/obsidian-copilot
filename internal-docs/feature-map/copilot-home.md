# Copilot home

With a Supporter license, Copilot Chat opens on the Copilot home in place of the [start screen](start-screen.md), [chat tabs](chat-tabs.md) and [chat header](chat-header.md): a top line, the row of faces under it, the list of chats, and the [chat input](chat-input.md) at the bottom.

## Sub-features

- copilot-home-layout: with a Supporter license, Copilot Chat shows the Copilot home; without one, the start screen with chat tabs. Entering or removing the license switches the layout without a reload; the unsent text and every open chat stay.
- copilot-home-startup: when Obsidian opens, Copilot Chat first shows the layout this device showed last and switches only once the stored license has been checked.
- copilot-home-top-line: the Copilot logo and `Copilot` at the left; `Find notes with Copilot search` and `Copilot settings` at the right. No line under it and no tabs.
- copilot-home-faces: under the top line, a row of faces with names under them: the pinned teammates in the order they were pinned, a thin divider, the rest by name, then `New` (**+**). The picked face sits on a light fill, and a hovered face gets the same fill. A face focused with the keyboard gets an accent ring, and Enter or Space picks it. Faces show no tooltip. Teammates that do not fit go into `+N More`, which lists them with their titles; the picked teammate and `New` always stay in the row.
- copilot-home-no-teammates: with no teammates, "What can I do for you?" shows above Copilot and `New` in the middle of the pane, with Copilot picked. A short pane drops the greeting first.
- copilot-home-teammate-picked: once a teammate exists, Copilot leaves the row and a teammate is always picked: the default teammate, or else the first teammate in the row that can chat. A teammate whose chat fails to start is skipped for that new chat. When no teammate can chat (each needs setup, or the license no longer includes teammates), Copilot comes back to the row, picked. Copilot chats started before keep working.
- copilot-home-default-teammate: one teammate is the default, and the home picks it every time it shows: opening Copilot Chat, after a reload and after `New chat`, whoever the last chat was with. The first teammate made becomes the default. In a vault whose teammates were made before defaults existed, the default starts as the last chat's teammate, or else the first in the row, pinned first. Adding, renaming, pinning or reordering teammates never moves it; deleting it makes the last chat's teammate, or else the first in the row, the default. A face the user picks keeps that new chat. While the default needs setup another teammate is picked and the default stays; once it can chat again, the home goes back to it. The row shows no mark for the default.
- copilot-home-picked-title: the picked teammate's title, with an arrow, sits under the row. Choosing it opens the [teammate profile](teammate-profile.md).
- copilot-home-face-menu: right-clicking a face, or pressing Shift+F10, the context-menu key or the down arrow on it, opens `Pin` (`Unpin` for a pinned teammate), `Set as default` and `Edit profile`, which opens its profile. The default teammate's own menu has no `Set as default`. Choosing it makes that teammate the default, kept across restarts; a new chat the home picked for moves to it, while a face the user picked stays. Escape closes the menu and returns to the face.
- copilot-home-new-teammate: `New` opens the [New teammate dialog](new-teammate-dialog.md); after `Create`, the new teammate is picked. `Ask Copilot` in the dialog picks the default teammate and puts its request, unsent, in that teammate's input, or in Copilot's when there are no teammates.
- copilot-home-needs-setup: a teammate whose model can't run on this device shows greyed with a small lock, named "<name> · Needs setup" to a screen reader, in the row and in `+N More`. Choosing it opens its profile, which says why; it is never the picked teammate, even when it is the default. No line under the row explains the lock.
- copilot-home-chat-list: under the row of faces, every chat that is not archived, from every project and with every teammate, whichever face or project is picked. Chats in archived projects are listed too. With no chats there is no list. An archived chat leaves the list.
- copilot-home-needs-you: chats waiting for an approval or an answer and chats with an unread reply (a finished reply or a problem) come first, on a filled group headed in blue `2 need you` (`1 needs you` for one). A chat that is responding is not in it. Once answered or read, a chat moves below the group. The group is absent when nothing needs the user.
- copilot-home-chat-card: each chat shows its face, its title in bold with its project beside it, the latest reply in up to two lines, and the files it changed. While a chat waits, the reply's place shows "Waiting for your approval:" and the request, naming a file in the vault by its path in the vault. Pointing at the face shows who the chat is with: their face, name and title, or Copilot. At the right, the waiting, unread or responding icon, or else how long ago the last message was. A read chat is dimmed. A long title keeps its room and the project drops first.
- copilot-home-chat-order: each group lists chats by their last message, newest first. Sending a message or a reply arriving moves a chat to the top of its group; opening a chat does not move it. Pinned chats lead the rest, most recently pinned first, with a pin after the title.
- copilot-home-chat-actions: pointing at a chat or focusing it shows `Archive chat` and `More actions`, and `Mark as read` on an unread chat that is not waiting. The time and icon give way to them and the title ends in an ellipsis before them. `More actions`, right-click, Shift+F10 and the context-menu key open `Pin chat`, `Open chat note`, `Rename`, `Copy chat link`, `Add to bookmarks`, `Archive chat`, `Shut down` (while the chat is open) and `Delete`. Escape closes the menu and the chat keeps the focus, as it does after `Rename`.
- copilot-home-chat-select: Cmd-click and Shift-click select several chats; the menu of a selected chat then offers `Archive N chats` and `Delete N chats`. Escape clears the selection.
- copilot-home-chat-open: choosing a chat, or pressing Enter on it, opens it in its own project with its teammate.
- copilot-home-input: the chat input sits at the bottom of the pane, where it sits in a chat. Its hint names the picked teammate: "Ask Coco anything • @ to add context • / for commands"; with Copilot picked, "Ask Copilot anything • @ to add context • / for commands".
- copilot-home-first-message: sending the first message turns the home into the chat; the input stays where it is and keeps the cursor. The chat shows its messages, the [chat controls](chat-controls.md) and the input, without the top line and the row of faces. The chat is with the teammate picked when it was sent.
- copilot-home-new-chat: `New chat` in the chat controls goes back to the home, with the cursor in the input. The chat left behind keeps running and shuts down after an hour unused.
- copilot-home-release-update: when a newer Copilot is out, the `Copilot <version> is ready` card rises from the bottom of the home and may cover the input. It never shows in a chat.
- copilot-home-select-agent: when the agent can't start, `Select your agent` shows, as it does without a Supporter license.

## How to get to it

- Open Copilot Chat in a vault with a Supporter license entered in Copilot settings.

## Driving it

- Layout: type a message without sending it, enter a Supporter license in Copilot settings and choose `Apply`. Copilot Chat switches to the Copilot home with the typed text still in the input. Remove the license and choose `Apply`: the start screen with chat tabs comes back, text still there.
- Startup: with a Supporter license stored, reload Obsidian. Copilot Chat shows the Copilot home from its first paint, never the start screen.
- Top line: choose `Find notes with Copilot search`, then `Copilot settings`. Copilot search opens, then Copilot settings on the Basic tab.
- Faces: in a vault with pinned teammates and more teammates than fit, open the home. The pinned ones come first, then a divider and the rest by name, then `+N More` and `New`. Open `+N More` and choose a teammate: it joins the row, picked, and its title shows under the row.
- No teammates: in a vault with no teammates, open the home. "What can I do for you?" shows with Copilot and `New`, Copilot picked. Make the pane very short: the greeting goes and the row stays.
- Teammate picked: choose `New` and create a teammate. Copilot leaves the row and the new teammate is picked.
- Default teammate: create two teammates, send a message to the second, then choose `New chat`. The first is picked, with its title under the row and its name in the input's hint. Reload Obsidian: the first is still picked.
- Ask Copilot: pick a teammate other than the default, choose `New`, type a name and choose `Ask Copilot`, then `Discard`. The default teammate is picked and its input holds the request, unsent.
- Picked title: choose the title under the row. The teammate's profile opens; `Back to chat` returns to the home.
- Face menu: right-click a face and choose `Pin`: it moves before the divider without being picked. Right-click it and choose `Edit profile`: its profile opens. Right-click a face other than the default's and choose `Set as default`, then reload Obsidian: that teammate is picked, and its menu no longer offers `Set as default`. Tab to a face and press Shift+F10: the same menu opens; Escape closes it and the face keeps the focus.
- Keyboard: Tab from the top line through each face, `+N More`, `New` and the title under the row to the input. The focused face shows an accent ring, no fill and no tooltip; Enter picks it.
- Needs setup: give the default teammate a model this device can't run, then open the home and reload Copilot. It shows greyed with a lock and another teammate is picked. Choose its face: the profile opens with the reason. Give it back a model that runs here: the home picks it again.
- Input: the hint names the picked teammate, or Copilot when Copilot is picked.
- Chat list: in a vault with chats in two projects, with two teammates and with Copilot, open the home. Every chat is listed; pick another face and enter another project: the list stays the same.
- Needs you: send a message, choose `New chat` while the reply runs. The chat shows below the group with a spinning icon, then moves into `1 needs you` with a bell once the reply is in. Open it and go back: it is below the group, dimmed. Ask for a file edit in Safe mode and leave the chat: it shows in the group with "Waiting for your approval:", the file's path in the vault and a red question icon. Reload Obsidian: the chat no longer says it is waiting.
- Chat card: point at a chat's face: a card with the teammate's face, name and title shows beside it. A chat in a project shows the project beside its title; with a long title the project is gone and the title is whole or ends in an ellipsis.
- Chat order: open an older chat and go back: it keeps its place. Send a message in it: it moves to the top. Right-click a chat and choose `Pin chat`: it leads the chats below the group with a pin after its title.
- Chat actions: point at a chat: `Archive chat` and `More actions` show, plus `Mark as read` on an unread one, and the time is gone. `Archive chat` removes it from the list. Tab to a chat and press Shift+F10: the menu opens; Escape closes it and the chat keeps the focus ring. Choose `Rename`, type a title and press Enter: the renamed chat keeps the focus ring.
- Select: Cmd-click two chats, then right-click one: the menu offers `Archive 2 chats` and `Delete 2 chats`.
- Open: choose a chat in another project. It opens in that project.
- First message: pick a face and send a message from the home. The chat is with that teammate and shows the message and its reply; the input stays in place and keeps the cursor.
- New chat: in a chat, choose `New chat`. The home shows again with an empty input and the cursor in it.
- Release update: with a newer Copilot out, open the home. The card covers the bottom of the pane; `Dismiss release update` removes it.
- Select your agent: with no agent set up, open Copilot Chat. `Select your agent` shows.

## Gotchas

- A chat left by `New chat` has no tab to return to it, so it keeps its agent running only until it has sat unused for an hour.
- Once a vault has a teammate, a new chat from the home is always with a teammate. Copilot chats from before stay Copilot chats and answer as before when opened again.
- When the stored license has expired, Copilot Chat keeps the layout this device showed last until a license check gets an answer from the server. A renewed license keeps or changes the layout by what it grants; a refused one shows the start screen with chat tabs. Offline, the layout stays as it was.
- Right-clicking a chat while another pane is active makes Copilot Chat the active pane and moves the cursor into its input; the menu stays open.
- A chat opened in a project (from a chat link, or a license entered inside a project) stays in that project: a file attached from the computer is copied into the project's `sources` folder, and `New chat` starts in the same project. The home does not yet show the project.
