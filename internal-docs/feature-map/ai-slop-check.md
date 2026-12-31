# AI slop check

Underlines the sentences in a note that sound like AI slop, and shows the note's slop score from 0 to 100 and a list of the marks in a panel in the right sidebar. A preview for Supporters.

## Sub-features

- sc-panel: the `AI slop check` panel, a sidebar tab whose icon is a page with a pencil. Copilot adds it once, with an orange dot until it is first opened, and never adds it again after the user closes it.
- sc-access: without a Supporter license, the panel says `Does your note sound like AI slop?` with an example, `Already a Supporter? Enter your license key` and `See plans`.
- sc-first-check: once per vault on a device, the panel says what goes to Brevilabs and TypeSafe AI, and sends nothing before `Check this note`.
- sc-long-note: a note with more than 2,000 sentences waits for `Check the whole note`.
- sc-score: the note's name, its slop score, a word for the smell and `Stop checking this note`.
- sc-marks: orange lines under the text: thick for strong, thin for medium, dotted for light. Forced beats show one line per piece. The panel lists every mark in the note's order.
- sc-open-mark: one mark open at a time, in the note and in the panel, with the pattern's name, its strength, what it does, `Try this` and `Dismiss`.
- sc-dismiss: `Dismiss` takes a mark out of the note and the score; `Show again` at the bottom of the panel brings dismissed marks back.
- sc-edit: changing a marked sentence removes its mark at once, and the changed sentences are checked shortly after typing stops.
- sc-states: what the panel says while checking, with nothing to mark, with nothing to check, in another language, and when Brevilabs can't be reached, refuses the license or the hourly limit is reached.
- sc-agents: in [Copilot Chat](replies.md), the agent reads the score, every marked sentence, its pattern and its fix, and edits the note from them.

## How to get to it

- `Check for AI slop`, the button with a page and a pencil at the top right of every note. Supporters only.
- The `AI slop check` tab in the right sidebar.
- `Check for AI slop` in the command palette, in the note's `More options` menu, and under `Copilot` in the editor's right-click menu.

## Driving it

- Panel: start Copilot on a device that never had it. The tab is in the right sidebar with a dot, and the sidebar stays as it was, open or closed. Open the tab: the dot goes. Close the tab and restart: it stays closed.
- Without a license: notes have no `Check for AI slop` button. Run `Check for AI slop`: the panel opens with the explanation, and no mark appears.
- First check: with a Supporter license, choose `Check for AI slop` at the top of a note on a device that never checked a note. The panel opens and nothing is marked. Choose `Check this note`: the score and the marks appear. The next note is checked with one click on the button.
- Marks: check a note with AI slop in English, then one in Chinese. Marks appear in Live Preview, Source mode, reading view and callouts, and none on headings, titles written as a bold line, code or quoted text. In the Chinese note, the pattern names carry their Chinese name too.
- Open a mark: click a marked sentence. Its row opens in the panel and the sentence is tinted. Click another row: the note scrolls to that sentence. Click a link inside a mark: the link opens and the mark doesn't.
- Sidebar closed: collapse the right sidebar and click a marked sentence. The same card opens next to the sentence, and typing closes it.
- Follow the note: go to a note that isn't checked. The panel offers `Check this note`. Go back: the score and the marks are there at once.
- Dismiss: choose `Dismiss` on an open mark. The mark goes, the score drops, and the panel says `1 mark dismissed`. `Show again` restores both.
- Edit: change a word in a marked sentence. The mark goes at once, the score dims, and both settle shortly after typing stops.
- Nothing found: check a plain note. The panel says `Nothing to mark`. Check an empty note, then a German one: the panel says why there is no score.
- Offline: turn the network off and check a new note. The panel says `Brevilabs didn’t answer` with `Try again`. With a score already showing, edit the note: the score stays, and the panel says the latest changes aren't checked yet.
- Agents: with the check on for a note, ask in Copilot Chat `Fix the AI slop in this note`. The agent reads the marks and edits the marked sentences, and the panel shows the new score. Ask the same about a note that isn't checked: the agent asks the user to check it first.
- Stop: choose `Stop checking this note`. The score and every mark go away in all panes that show the note.

## Gotchas

- The check belongs to the note, not to the pane: every pane showing the note gets the marks, also in a separate window. Moving a pane to another note removes them there.
- An agent never turns the check on, because checking sends the note's sentences to another company.
- Marks must not be mistaken for the user's own `==highlights==`, which are filled in, or for quotes and comments that Copilot marks in a note.
- The score can be above 0 with nothing marked, because an even rhythm adds a little without one sentence to point at.
