# Find in chat

The bar that slides down over the [chat’s top bar](copilot-home.md) to find text in the open chat.

## Sub-features

- find-open: Cmd/Ctrl+F in Copilot Chat, or the `Find in chat` command, opens the bar with its text field focused. Cmd/Ctrl+F in a note still opens the note's own search.
- find-highlight: every match in the chat's messages is highlighted as the user types, ignoring case, and the right side of the field shows `N of M` or `No results`. Text in collapsed tool, activity, and reasoning rows is not searched.
- find-step: Enter or `Next match` goes to the next match down, Shift+Enter or `Previous match` to the one above, wrapping at either end. The current match is highlighted in a stronger color and scrolled to the middle of the chat.
- find-older: matches in older messages that have not loaded yet still count; going to one loads the chat back to it.
- find-close: Escape or `Close find` closes the bar, clears the highlights, and shows the chat’s top bar again. Opening find again shows the last search.

## How to get to it

Open a conversation in Copilot Chat and press Cmd/Ctrl+F, or run `Find in chat` from the command palette while Copilot Chat is the active pane. The bar covers the chat’s top bar.

## Driving it

- Open: open a chat with at least 20 replies, click in it, and press Cmd/Ctrl+F. The bar covers the chat’s top bar with the cursor in its text field. Click a note and press Cmd/Ctrl+F: the note's own search opens instead.
- Highlight: type a word that appears in several replies. Every match is highlighted and the bar shows `M of M`; type a word that appears nowhere and the bar shows `No results`.
- Step: press Shift+Enter. The highlight moves to the match above and the count drops by one without resizing the field when the number loses a digit; press Enter twice and it wraps to `1 of M`.
- Older: type a word that appears only in the chat's first message. The bar shows `1 of 1` and the chat scrolls back to that message with the word highlighted.
- Close: press Escape. The highlights disappear and the chat’s top bar returns. Press Cmd/Ctrl+F: the bar shows the last search and its matches.

## Gotchas

- A new search starts at the newest match, at the bottom of the chat, not at the top.
- The count comes from the messages' text, so a word that appears only in a link's target or in formatting can count without being highlighted.
- After a jump, the chat keeps the current match in view while older messages load, until the user scrolls.
- Find works only in a conversation: on the start screen, in a teammate's profile, while a task's details are open, or while All chats or Archive covers the chat, Cmd/Ctrl+F does nothing.
