# Review and undo agent changes

When an agent edits your vault in [Copilot Chat](agent-mode-and-tools.md), Copilot shows what each turn changed and lets you undo it, a stretch at a time or a whole note at once.

## See what a turn changed

When a turn finishes after the agent edited your vault, a **Files changed** card closes that turn.

- The card lists one row per note, with the number of added and removed lines.
- A **new** or **deleted** badge marks notes the agent created or removed.
- The header totals the changes. The card scrolls when a turn touched many files.
- A subagent's edits show on a card in that subagent's view instead.

In a Project chat, the Project info menu beside the Project name lists every file the chat has changed so far. See [See what a chat changed](projects.md#see-what-a-chat-changed).

## Read the changes in a note

Select a row on the **Files changed** card to open that note's before and after as a single tab.

- Removed text is struck through and added text is highlighted. Everything else reads as the note normally does, including the blank lines between paragraphs.
- Select **Open note** in the tab's header to open the note itself and edit it there.
- Files that are not notes, such as canvases, show as a plain line-by-line comparison.
- Selecting the same row again returns you to the tab that is already open.

### Move between changes

The tab's header shows which change you are at, such as "1 of 6". Use the up and down arrows beside it to move to the previous or next change. Moving past the last change returns to the first.

The **Go to next change in file diff** and **Go to previous change in file diff** commands do the same, so you can give them hotkeys in Obsidian's settings.

In a long note, a narrow strip along the left edge of the tab maps the whole note, with one mark per change: green where text was added, red where it was removed, and blue where both happened. Select a mark to jump to that change.

## Undo part of a turn

Hover over a stretch of changes in the tab and select **Revoke**. That stretch goes back to what the note said before the turn; the rest of the note stays as it is. The agent is not told about a revoke.

**Revoke** is unavailable for a stretch that you or a later turn edited after this turn, and for notes the agent created or deleted.

## Undo everything a turn did to a note

Select **Revoke all** in the tab's header:

- An edited note goes back to its text from before the turn.
- A note the agent created is deleted, following your **Files and links > Deleted files** setting.
- A note the agent deleted is recreated.

**Revoke all** is unavailable once you or a later turn edits the note, or, for a deleted note, once another file takes its place.

## Ask the agent about a change

Select text in the tab to attach it to your next message. Removed and added words in the selection stay marked, so a question such as "why did you change this?" is about exactly that change.

## What the Files changed card covers

- The card covers the notes an agent changed with its editing tools. Changes an agent makes by running a shell command, such as deleting a note with `rm`, are not listed. Treat the card as a review aid, not a complete audit of the turn.
- The cards and diff tabs last until you close Obsidian or reload the plugin. A saved chat you reopen shows no cards for its earlier turns.

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [Permissions: Safe, Plan and Auto](permissions.md)
- [Projects](projects.md)
