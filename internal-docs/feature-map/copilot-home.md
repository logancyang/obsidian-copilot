# Copilot home

With a Supporter license, Copilot Chat opens on the Copilot home in place of the [start screen](start-screen.md), [chat tabs](chat-tabs.md) and [chat header](chat-header.md): a top row, the greeting in the middle, the teammate button on the line above the input, and the [chat input](chat-input.md) at the bottom.

## Sub-features

- copilot-home-layout: with a Supporter license, Copilot Chat shows the Copilot home; without one, the start screen with chat tabs. Entering or removing the license switches the layout without a reload; the unsent text and every open chat stay.
- copilot-home-startup: when Obsidian opens, Copilot Chat first shows the layout this device showed last and switches only once the stored license has been checked.
- copilot-home-top-line: a top row that ends with `Relevant notes` and `Copilot settings` at the right. No Copilot logo or name, no line under it and no tabs.
- copilot-home-relevant-notes: `Relevant notes` opens the [Relevant Notes](relevant-notes.md) list over the home, under the top row, with `Open in separate pane` at its end. `Open in separate pane` opens the Relevant Notes pane and closes the list. While that pane is open, the button is gone; closing the pane brings it back. Escape or a click outside closes the list and returns focus to the button, and Escape never reaches the chat input.
- copilot-home-greeting: "What can I do for you?" sits in the middle of the pane, between the top row and the line above the input.
- copilot-home-teammate-button: at the left end of the line above the input, a button with the picked teammate's face, its full name and a down arrow. It opens the teammate menu above it. The right end of the line is empty.
- copilot-home-teammate-menu: the menu lists every teammate, pinned ones first in the order they were pinned, then the rest by name, each with its face, name and title, and a check on the picked one; then `New teammate`. When the teammates do not fit above the button, the menu scrolls. Choosing a teammate picks it: the button and the input's hint change and the cursor goes to the input. Arrow keys, Home, End and typing a name move through the menu; Escape closes it and returns to the button.
- copilot-home-default-teammate: one teammate is the default, and the home picks it every time it shows: opening Copilot Chat, after a reload and after `New chat`, whoever the last chat was with. The first teammate made becomes the default. In a vault whose teammates were made before defaults existed, the default starts as the last chat's teammate, or else the first in the menu, pinned first. Adding, renaming, pinning or reordering teammates never moves it; deleting it makes the last chat's teammate, or else the first in the menu, the default. A teammate the user picks keeps that new chat. While the default needs setup another teammate is picked and the default stays; once it can chat again, the home goes back to it. The menu shows no mark for the default.
- copilot-home-teammate-actions: pointing at a row, or moving to it with the keyboard, shows `More actions` (**⋯**) at its right end, and the row's text makes room for it. It opens `Pin` (`Unpin` for a pinned teammate), `Set as default` and `Edit profile`, which opens the [teammate profile](teammate-profile.md). The default teammate's own `More actions` has no `Set as default`. Choosing it makes that teammate the default, kept across restarts; a new chat the home picked for moves to it, while a teammate the user picked stays.
- copilot-home-no-teammates: with no teammates, the line reads `Add a teammate` with a dashed circle, and it opens the [New teammate dialog](new-teammate-dialog.md). The input's hint reads "Ask anything • @ to add context • / for commands", as in a Copilot chat without a Supporter license.
- copilot-home-teammate-picked: once a teammate exists, a teammate is always picked: the default teammate, or else the first teammate in the menu that can chat. A new chat from the home is always with a teammate. A teammate whose chat fails to start is skipped for that new chat. When no teammate can chat (each needs setup, or the license no longer includes teammates), the button names Copilot. Copilot chats started before keep working.
- copilot-home-new-teammate: `New teammate` in the menu opens the [New teammate dialog](new-teammate-dialog.md); after `Create`, the new teammate is picked. `Ask Copilot` in the dialog picks the default teammate and puts its request, unsent, in that teammate's input, or in Copilot's when there are no teammates.
- copilot-home-needs-setup: in the menu, a teammate whose model can't run on this device shows greyed with a small lock, named "<name> · Needs setup" to a screen reader. Choosing it opens its profile, which says why; it is never the picked teammate, even when it is the default.
- copilot-home-input: the chat input sits at the bottom of the pane, where it sits in a chat. Its hint names the picked teammate: "Ask Coco anything • @ to add context • / for commands"; with no teammate picked, "Ask anything • @ to add context • / for commands".
- copilot-home-first-message: sending the first message turns the home into the chat; the input stays where it is and keeps the cursor. The chat shows its messages, the [chat controls](chat-controls.md) and the input, without the top row and the teammate button. The chat is with the teammate picked when it was sent.
- copilot-home-new-chat: `New chat` in the chat controls goes back to the home, with the cursor in the input. The chat left behind keeps running and shuts down after an hour unused.
- copilot-home-release-update: when a newer Copilot is out, the `Copilot <version> is ready` card rises from the bottom of the home and may cover the input. It never shows in a chat.
- copilot-home-select-agent: when the agent can't start, `Select your agent` shows, as it does without a Supporter license.

## How to get to it

- Open Copilot Chat in a vault with a Supporter license entered in Copilot settings.

## Driving it

- Layout: type a message without sending it, enter a Supporter license in Copilot settings and choose `Apply`. Copilot Chat switches to the Copilot home with the typed text still in the input. Remove the license and choose `Apply`: the start screen with chat tabs comes back, text still there.
- Startup: with a Supporter license stored, reload Obsidian. Copilot Chat shows the Copilot home from its first paint, never the start screen.
- Top line: choose `Copilot settings`. Copilot settings opens on the Basic tab.
- Relevant notes: open a note beside Copilot Chat and choose `Relevant notes`. The list opens under the top row with notes related to the open note. Hover a note and choose `Add to chat`: it shows as a chip in the input and the list stays open. Press Escape: the list closes and nothing changes in the input. Choose `Open in separate pane` with the pane set to open in the editor area: the pane opens, the list closes and the button is gone; close the pane and the button is back.
- Greeting: open the home. "What can I do for you?" sits in the middle, between the top row and the line above the input.
- No teammates: in a vault with no teammates, open the home. The line reads `Add a teammate`; choose it and create a teammate. The button names the new teammate.
- Teammate menu: in a vault with two teammates, choose the teammate button. The menu opens above it with both teammates and their titles, a check on the picked one, and `New teammate` last. Choose the other teammate: the button and the input's hint name it and the cursor is in the input. With more teammates than fit above the button, the menu scrolls.
- Default teammate: create two teammates, send a message to the second, then choose `New chat`. The first is picked, named on the button and in the input's hint. Reload Obsidian: the first is still picked.
- Ask Copilot: pick a teammate other than the default, choose `New teammate`, type a name and choose `Ask Copilot`, then `Discard`. The default teammate is picked and its input holds the request, unsent.
- More actions: open the menu and point at a teammate. Choose `More actions`, then `Pin`: it moves to the top of the menu without being picked. Choose `Edit profile` from the same menu: its profile opens. Choose `Set as default` on another teammate, then reload Obsidian: that teammate is picked, and its `More actions` no longer offers `Set as default`.
- Keyboard: Tab from `Copilot settings` to the teammate button and press Enter. Arrow keys move through the teammates, each row's `More actions` and `New teammate`; the focused one shows an accent ring. Press the right arrow on `More actions` to open it. Escape closes the menu and the button keeps the focus. Shift+Tab from `Copilot settings` to `Relevant notes` and press Enter or Space: the list opens with the focus inside it; Tab and Shift+Tab stay in the list, and Escape returns the focus to the button.
- Needs setup: give the default teammate a model this device can't run, then open the home and reload Copilot. Another teammate is picked. Open the menu: the default shows greyed with a lock; choose it and the profile opens with the reason. Give it back a model that runs here: the home picks it again.
- Input: the hint names the picked teammate; with no teammates it reads "Ask anything".
- First message: pick a teammate and send a message from the home. The chat is with that teammate and shows the message and its reply; the input stays in place and keeps the cursor.
- New chat: in a chat, choose `New chat`. The home shows again with an empty input and the cursor in it.
- Release update: with a newer Copilot out, open the home. The card covers the bottom of the pane; `Dismiss release update` removes it.
- Select your agent: with no agent set up, open Copilot Chat. `Select your agent` shows.

## Gotchas

- A chat left by `New chat` has no tab to return to it, so it keeps its agent running only until it has sat unused for an hour.
- Once a vault has a teammate, a new chat from the home is always with a teammate. Copilot chats from before stay Copilot chats and answer as before when opened again.
- When the stored license has expired, Copilot Chat keeps the layout this device showed last until a license check gets an answer from the server. A renewed license keeps or changes the layout by what it grants; a refused one shows the start screen with chat tabs. Offline, the layout stays as it was.
- A chat opened in a project (from a chat link, or a license entered inside a project) stays in that project: a file attached from the computer is copied into the project's `sources` folder, and `New chat` starts in the same project. The home does not yet show the project.
