# Copilot home

With a Supporter license, Copilot Chat opens on the Copilot home in place of the [start screen](start-screen.md), [chat tabs](chat-tabs.md) and [chat header](chat-header.md): a top row, the greeting in the middle, and the [chat input](chat-input.md) at the bottom.

## Sub-features

- copilot-home-layout: with a Supporter license, Copilot Chat shows the Copilot home; without one, the start screen with chat tabs. Entering or removing the license switches the layout without a reload; the unsent text and every open chat stay.
- copilot-home-startup: when Obsidian opens, Copilot Chat first shows the layout this device showed last and switches only once the stored license has been checked.
- copilot-home-top-line: a top row that ends with `Copilot settings` at the right. No Copilot logo or name, no line under it and no tabs.
- copilot-home-greeting: "What can I do for you?" in the middle of the home.
- copilot-home-input: the chat input sits at the bottom of the pane, where it sits in a chat. Its hint names the selected teammate: "Ask Coco anything • @ to add context • / for commands"; with no teammate, "Ask anything • @ to add context • / for commands".
- copilot-home-first-message: sending the first message turns the home into the chat; the input stays where it is and keeps the cursor. The chat shows its messages, the [chat controls](chat-controls.md) and the input, without the top row.
- copilot-home-new-chat: `New chat` in the chat controls goes back to the home, with the cursor in the input. The chat left behind keeps running and shuts down after an hour unused.
- copilot-home-release-update: when a newer Copilot is out, the `Copilot <version> is ready` card rises from the bottom of the home and may cover the input. It never shows in a chat.
- copilot-home-select-agent: when the agent can't start, `Select your agent` shows, as it does without a Supporter license.

## How to get to it

- Open Copilot Chat in a vault with a Supporter license entered in Copilot settings.

## Driving it

- Layout: type a message without sending it, enter a Supporter license in Copilot settings and choose `Apply`. Copilot Chat switches to the Copilot home with the typed text still in the input. Remove the license and choose `Apply`: the start screen with chat tabs comes back, text still there.
- Startup: with a Supporter license stored, reload Obsidian. Copilot Chat shows the Copilot home from its first paint, never the start screen.
- Top line: choose `Copilot settings`. Copilot settings opens on the Basic tab.
- Greeting: open the home. "What can I do for you?" sits in the middle, between the top row and the input.
- Input: with a teammate selected, the input's hint names it.
- First message: send a message from the home. The chat shows the message and its reply, the input stays in place and keeps the cursor.
- New chat: in a chat, choose `New chat`. The home shows again with an empty input and the cursor in it.
- Release update: with a newer Copilot out, open the home. The card covers the bottom of the pane; `Dismiss release update` removes it.
- Select your agent: with no agent set up, open Copilot Chat. `Select your agent` shows.

## Gotchas

- A chat left by `New chat` has no tab to return to it, so it keeps its agent running only until it has sat unused for an hour.
- When the stored license has expired, Copilot Chat keeps the layout this device showed last until a license check gets an answer from the server. A renewed license keeps or changes the layout by what it grants; a refused one shows the start screen with chat tabs. Offline, the layout stays as it was.
- A chat opened in a project (from a chat link, or a license entered inside a project) stays in that project: a file attached from the computer is copied into the project's `sources` folder, and `New chat` starts in the same project. The home does not yet show the project.
