# Relevant Notes

Miyo finds notes related to the current note or chat, shown over the [Copilot home](copilot-home.md) or in a separate pane.

## Sub-features

- rn-source: `Relevant to` names what the list is about: the open note, `Chat context` once the user works in the chat, or `—` when neither applies.
- rn-list: related notes ranked by similarity, each with its folder, a similarity percentage, and `Outgoing link` or `Backlink` marks.
- rn-preview: resting the pointer on a note for a moment shows a preview of it with its `Similarity`, `Add to chat`, and `Open note`.
- rn-add-to-chat: `Add to chat` attaches the note to the [chat input](chat-input.md).
- rn-open: `Open note` or the note's title opens it in a new tab.
- rn-live: the `Live` switch re-ranks the notes as the source changes.
- rn-pane: `Open in separate pane` opens or reveals the standalone pane and closes the list on the home.
- rn-miyo: with Miyo off, the list offers `Add semantic matches with Miyo`, `Download Miyo`, and `Set up in Copilot`; other Miyo states, such as `Miyo is not connected`, explain why there are no matches.

## How to get to it

- `Relevant notes` in the top row of the [Copilot home](copilot-home.md).
- Run `Open Relevant Notes` from the command palette or from `Actions` in [Copilot search](copilot-search.md).

## Driving it

- Source: open a note beside Copilot Chat and choose `Relevant notes`. `Relevant to` names the note. Click into the chat input: it reads `Chat context`. Open another note: it names that note.
- List: with a note open, the list shows related notes with percentages, highest first. Add a link from the open note to a listed note: that row shows the `Outgoing link` mark.
- Preview: rest the pointer on a listed note. After a moment, a preview shows its text, `Similarity` with a percentage, `Add to chat`, and `Open note`.
- Add to chat: hover a row and choose `Add to chat`. The note shows as a chip in the chat input.
- Open: hover a row and choose `Open note`. The note opens in a new tab.
- Live: with `Live` on, edit the open note. The percentages and order update without reopening the note.
- Pane: choose `Open in separate pane`. With the pane open, choose `Relevant notes` on the home and then `Open in separate pane` again. The list closes and the same pane comes into view. `Open Relevant Notes` opens the same pane.
- Without Miyo: turn Miyo off in Copilot settings. The list shows `Add semantic matches with Miyo` with `Download Miyo` and `Set up in Copilot`.
- Miyo not reachable: with Miyo on but not running, the list shows `Miyo is not connected` with `Open Miyo settings`.
- Vault not registered: with Miyo running, open a note in a vault Miyo does not have. The list shows "This vault isn't registered in Miyo" with `Open folder settings in Miyo`, or `Review Miyo connection` when Miyo runs on another machine.

## Gotchas

- The source follows where the user last worked: clicking into the chat switches it to `Chat context`, and activating a note switches it back. Clicks inside Relevant Notes keep the current source.
