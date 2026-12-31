# Copilot search

Desktop [Copilot home](copilot-home.md) and chat share a search window for notes, chats, actions, teammates and projects.

## Sub-features

- search-home-types: the row under the search box offers `All`, `Notes`, `Chats`, `Actions`, `Teammates` and `Projects`. One is always picked. Switching keeps the typed words and changes the hint from "Search notes, chats and more..." to "Search notes...", "Search chats...", "Search actions...", "Search teammates..." or "Search projects...".
- search-home-access: everyone can search notes. Without Miyo, file names are matched fuzzily, followed by case-insensitive text matches in Markdown files for queries of two or more characters. Up to 50 files appear. There is no boost button.
- search-home-boost: with Miyo configured and `AI boost search` on in the [Plus tab](plus-tab.md) (on by default, with or without Plus), the boost control stays at the bottom of the `Notes` list, even before typing and with no matches. In `All` it appears beside the `Notes` heading only when the search finds notes. By default it shows an outlined `Turn on AI boost` button with a sparkle and a right arrow. Choosing it opens `AI boost for Copilot Plus` with a comparison showing relevance percentages only on the boosted results, `Keep off` and either `Upgrade to Plus` or `Turn on AI boost`. A note at the end of the instructions, just above the buttons, explains what Brevilabs receives for scoring, says it doesn’t retain that data and links to `Learn what gets shared`. Turning it on shows a colored `AI boost` button. Choose it once to stop scoring and refresh the same search without percentages. No confirmation dialog opens. The choice persists per vault on this device. With `AI boost search` off there is no boost control and nothing is scored, even on a device that said yes; turning it on again restores that device's choice.
- search-home-opened-type: for a fresh search, `Open Copilot search` opens on `All` on the home and on `Chats` while a chat is open, including with its chat list or `All chats` over it. The home's search button starts on `All` and `Search chats` on `All chats` starts on `Chats`.
- search-home-resume: the two starting tabs remember separate searches for this vault session. Reopening restores the text and selected tab and refreshes matches. Clearing the text restores the default on the next open.
- search-home-file-types: `Recently edited` and note matches in `All` and `Notes` include notes, canvases, bases, common documents and media. They exclude configuration files and scripts, with or without Miyo or AI boost.
- search-home-nothing-typed: before typing, `All` lists up to four `Recent chats` and `Actions` (`New chat`, `New teammate` with Teammates access, `New project`, `Open Relevant Notes` and `Copilot settings`). `New chat` previews the teammate and project for the next chat. `Chats` lists every unarchived chat newest first. `Actions`, `Teammates` and `Projects` show their full lists. On desktop, `All` starts with up to three `Recently edited` notes and `Notes` shows the full list with edit times, newest first.
- search-home-groups: once something is typed, `All` lists `Notes`, `Chats`, `Actions`, `Teammates` and `Projects`, always in that order, with the first row highlighted. A group with nothing matching is left out, heading included; when nothing matches anywhere, the window says `No results.`. `All` shows at most the top 5 matches of each type, in that type's own order; a single type lists every match, with no heading.
- search-home-notes: Miyo matches and up to 50 fuzzy filename matches contribute by rank. A note found by both gets credit for both positions. Ties favor Miyo. When turned on for queries of at least three characters, AI boost can score the top 20 Miyo matches and top five filename matches, counting each note once. When scoring succeeds, the list shows scored notes in order of relevance, with percentages of at least 10%.
- search-home-chats: `Chats` lists every chat on this device whose title contains the typed words, archived ones included, in one list ordered by the last message from either side, newest first; an archived chat comes after another only when their times are equal. Archived chats are the ones under `Archive` on the home, marked by a small faded archive icon beside the time, which screen readers read as `Archived`. A row shows the teammate's face, the title, the project in the same tag as on the home's chat cards, and how long ago the last message was. Its preview names the teammate, the project, when, and "needs you" when the chat waits for the user, over the chat's saved last message, without opening the chat; a chat with none says "No preview for this chat. It was last answered in an older version of Copilot." in a faded line. Choosing a row opens the chat in Copilot Chat.
- search-home-actions: `Actions` lists Copilot's actions whose names contain the typed words.
- search-home-teammates: with Teammates access, `Teammates` lists the teammates whose names contain the typed words, each as its face, its name and its one-line description. Choosing one opens the home on a new chat with that teammate, in the project the home starts chats in, with the cursor in the input.
- search-home-projects: `Projects` lists the active projects whose names contain the typed words. Choosing one opens the home on a new chat in that project, with the teammate the home had picked, and the cursor in the input.
- search-home-one-change: while notes are searched, the whole list stays exactly as it was, dimmed, and the box shows a spinner; once every searched type has answered, the list is replaced in one step. Types other than notes answer on every keystroke and never dim. A newer query drops the older one's note search.
- search-home-miyo: without Miyo configured, a Miyo logo and the accent-colored `Set up Miyo to search notes by meaning` link open Miyo settings. The link follows the last note in `Notes` and in the matching `Notes` group in `All`. It scrolls with the results. In `Notes` it also appears below the empty message. When Miyo does not know the vault or cannot be reached, the `Notes` group says so in one line.
- search-keys: the up and down arrow keys move the highlight across every group shown, skipping headings and messages; `Enter` opens or runs the highlighted row, and does nothing while the list waits for notes; `Cmd/Ctrl+Enter` opens a highlighted note in a new tab; `Esc` closes the window. `Tab` from the box reaches the picked type, and the left and right arrow keys pick the type beside it. After a pick that starts a new chat, the keyboard is in that chat's input. `Tab` reaches the Miyo setup link or AI boost control. `Enter` activates the focused control.

## How to get to it

- Run `Open Copilot search` from the command palette.
- On the Copilot home, choose `Open Copilot search` in the header.
- On `All chats`, choose `Search chats`.

## Driving it

- Types: on the Copilot home, open Copilot search and type `launch`. Pick each type in turn. The typed words stay, the hint changes, and only that type's matches show, with no heading.
- Opened type: open a chat, then run `Open Copilot search`. `Chats` is picked and `Recent chats` lists the chats. On the home, open `All chats` and choose `Search chats`: `Chats` is picked too.
- Resume: from the home, pick `Notes`, type a word and open a result. Reopen from the home. The word and `Notes` are still selected and the matches refresh. Choose `Clear search`, close and reopen. The box is empty and `All` is selected.
- File types: edit a Markdown note, a PDF, a JSON file and a script with the same name. Open `Notes` and search for that name. Only the note and PDF appear, both before and after typing.
- Nothing typed: on the home, open Copilot search. `Recent chats` and `Actions` show. Choose `Open Relevant Notes`. The separate [Relevant Notes](relevant-notes.md) pane opens.
- Groups: with Teammates access, type a word that matches a note, a chat, a teammate and a project. The groups show in the order above.
- Access: without Miyo, search for a phrase found only in the body of a Markdown note. It appears in `All` and `Notes`. Both offer Miyo setup directly below the last note. Neither shows a boost button. Clear the query in `All` and check that recent chats appear without a setup link.
- Boost: connect Miyo, pick `Notes` and click `Turn on AI boost`. Check that `Release dates` moves from third to first with a score of 96% and only boosted results have scores. Check the disclosure link and choose `Keep off`. A free user sees `Upgrade to Plus`. With Plus, choose `Turn on AI boost`. Reopen search, pick `Notes` and scroll. The colored `AI boost` stays visible. With scores visible, click it once. The same query stays in the box and the refreshed results have no scores.
- Notes: with Miyo connected and AI boost on, pick `Notes`. Recently edited files show. Type two characters and check the matches have no score. Enter a longer query and check that scored matches show at least 10%.
- Chats: type a word that matches an archived chat and a newer one. They show in time order with the archived one marked. Highlight a chat last answered before Copilot saved last messages: its preview shows the faded line. Choose the archived chat: it opens in Copilot Chat.
- Teammates: without Teammates access, `New teammate` is absent and `Teammates` has no matches. With access, choose a teammate. The home shows a new chat with that teammate and the cursor in its input; send a message and the teammate answers.
- Projects: choose a project. The home shows a new chat in that project with the same teammate, and it stays there.
- One change: with Miyo connected, type quickly. The list stays as it was, dimmed, with a spinner, then changes once to the last query's results.
- Top 5 in `All`: with Miyo connected, type a word that matches many notes. `All` lists 5 notes, then `Chats` and the other types, 5 at most each; `Notes` lists every note that matches.
- Miyo: in a vault Miyo does not know, type a word. `Notes` says the vault is not registered. Turn Miyo off in Copilot settings and open `Notes`. `Set up Miyo to search notes by meaning` opens Copilot's Miyo settings.
- Nothing matches: type words nothing matches. Once the search is done the window says `No results.` and `Enter` does nothing.
- Keys: drive the window with the keyboard only, as listed under search-keys. Closing it returns focus to where it was.

## Gotchas

- Chats are matched by title only.
- `Enter` waits for the notes: while the list still shows the previous query's rows, it does nothing.
- Short searches and searches where AI boost is off or unavailable keep the combined order without percentages.
