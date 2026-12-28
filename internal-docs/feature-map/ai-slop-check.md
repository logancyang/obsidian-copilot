# AI slop check

Underlines the sentences in a note that sound like AI slop, names the AI pattern behind each one, and scores the note from 0 to 100 in a bar above it. A preview for Supporters.

## Sub-features

- sc-access: without a Supporter license, `AI slop check is a preview for Supporters` explains it with an example, `Already a Supporter? Enter your license key` and `See plans`.
- sc-first-check: once per vault on a device, `Check this note for AI slop?` says what goes to Brevilabs and TypeSafe AI before anything is sent.
- sc-bar: the bar above the note with `Slop score`, a word for the smell, the number of marks, `Previous mark`, `Next mark`, `Details` and `Close AI slop check`.
- sc-marks: orange lines under the text: thick for strong, thin for medium, dotted for light. Forced beats show one line per piece.
- sc-card: a card at a mark with the pattern's name, its strength, what it does, `Try this` and `Dismiss`.
- sc-details: what the score means, a strip of where the smell is, and the AI patterns by how much they add to the score.
- sc-dismiss: `Dismiss` takes a mark out of the note and the score; `Show again` in `Details` brings dismissed marks back.
- sc-edit: changing a marked sentence removes its mark at once, and the changed sentences are checked shortly after typing stops.
- sc-states: what the bar says while checking, with nothing to mark, with nothing to check, in another language, and when Brevilabs can't be reached, refuses the license or the hourly limit is reached.

## How to get to it

- Run `Check for AI slop` from the command palette with a note open.
- `Check for AI slop` in the note's `More options` menu, checked while the bar is open.
- Right-click in the editor, then `Copilot` and `Check for AI slop`.

## Driving it

- Without a license: run `Check for AI slop`. The explanation opens, and no bar or mark appears.
- First check: with a Supporter license, run it on a device that never checked a note. `Not now` closes the dialog and nothing happens. Run it again and choose `Check this note`: the bar opens with `Details` already open.
- Marks: check a note with AI slop in English, then one in Chinese. Marks appear in Live Preview, Source mode, reading view and callouts, and none on headings, code or quoted text. In the Chinese note, the pattern names carry their Chinese name too.
- Card: click a mark. Its card opens at the text and the mark is highlighted. Click a link inside a mark: the link opens and the card doesn't.
- Steps: choose `Next mark` until the end. The note scrolls to each mark, the bar counts `2 of 7`, and after the last mark it goes back to the first.
- Details: choose a pattern, then a part of the strip. The note goes to a mark of that pattern, then to the first mark in that part.
- Dismiss: choose `Dismiss` on a card. The mark goes, the score drops, and `Details` says `1 mark dismissed`. `Show again` restores both.
- Edit: change a word in a marked sentence. The mark goes at once, the score dims, and both settle shortly after typing stops.
- Nothing found: check a plain note. The bar says `Nothing to mark`. Check an empty note, then a German one: the bar says why there is no score.
- Offline: turn the network off and check a new note. The bar says `Brevilabs didn’t answer` with `Try again`. With a score already showing, edit the note: the score stays, and the bar says the latest changes aren't checked yet.
- Close: choose `Close AI slop check`. The bar and every mark go away in all panes that show the note.

## Gotchas

- The check belongs to the note, not to the pane: every pane showing the note gets the bar and the marks, also in a separate window. Moving a pane to another note removes them there.
- Marks must not be mistaken for the user's own `==highlights==`, which are filled in, or for quotes and comments that Copilot marks in a note.
- The score can be above 0 with nothing marked, because an even rhythm adds a little without one sentence to point at.
