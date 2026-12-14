# Copilot search

The Copilot search window, opened over the workspace. On the [Copilot home](copilot-home.md) it finds notes, chats, actions, teammates and projects, one type at a time or all together; elsewhere it finds notes only.

## Sub-features

- search-home-types: on the Copilot home, a row of types sits under the search box: `All`, `Notes`, `Chats`, `Actions`, `Teammates`, `Projects`. One is always picked. Picking another keeps the typed words. The box hint follows the type: "Search notes, chats and more...", "Search notes...", "Search chats...", "Search actions...", "Search teammates...", "Search projects...". There is no row of key hints.
- search-home-opened-type: `Open Copilot search` opens on `All` on the home and on `Chats` while a chat is open, its `Chats` list or `All chats` over it included; the home's search button opens on `All`, and the `Search chats` field on `All chats` opens on `Chats`.
- search-home-nothing-typed: before anything is typed, `All` lists three `Recently edited` notes, four `Recent chats`, then `Actions` (`New chat`, `New teammate`, `New project`, `Open Relevant Notes`, `Copilot settings`). `Notes` lists every recently edited note newest first with how long ago it was edited; `Chats` lists every chat that is not archived under `Recent chats`, newest first; `Actions`, `Teammates` and `Projects` list everything they hold. `New chat` starts the chat the home would start next and its preview names its teammate and project.
- search-home-groups: once something is typed, `All` lists `Notes`, `Chats`, `Actions`, `Teammates` and `Projects`, always in that order, with the first row highlighted. A group with nothing matching is left out, heading included; when nothing matches anywhere, the window says `No results.`. `All` shows at most the top 5 matches of each type, in that type's own order; a single type lists every match, with no heading.
- search-home-notes: `Notes` lists the notes Miyo and AI boost find, with their score; a note AI boost scores under 10% is left out, and a note it did not score stays.
- search-home-chats: `Chats` lists every chat on this device whose title contains the typed words, archived ones included, in one list ordered by the last message from either side, newest first; an archived chat comes after another only when their times are equal. Archived chats are the ones under `Archive` on the home, marked by a small faded archive icon beside the time, which screen readers read as `Archived`. A row shows the teammate's face, the title, the project in the same tag as on the home's chat cards, and how long ago the last message was. Its preview names the teammate, the project, when, and "needs you" when the chat waits for the user, over the chat's saved last message, without opening the chat; a chat with none says "No preview for this chat. It was last answered in an older version of Copilot." in a faded line. Choosing a row opens the chat in Copilot Chat.
- search-home-actions: `Actions` lists Copilot's actions whose names contain the typed words.
- search-home-teammates: `Teammates` lists the teammates whose names contain the typed words, each as its face, its name and its one-line description. Choosing one opens the home on a new chat with that teammate, in the project the home starts chats in, with the cursor in the input.
- search-home-projects: `Projects` lists the active projects whose names contain the typed words. Choosing one opens the home on a new chat in that project, with the teammate the home had picked, and the cursor in the input.
- search-home-one-change: while notes are searched, the whole list stays exactly as it was, dimmed, and the box shows a spinner; once every searched type has answered, the list is replaced in one step. Types other than notes answer on every keystroke and never dim. A newer query drops the older one's note search.
- search-home-miyo: without Miyo set up in Copilot, or with a license that does not include Copilot search, `Notes` says "Download Miyo, then connect it in Copilot settings to search notes by meaning." with `Download Miyo` and `Set up in Copilot`; in `All` it comes last. When Miyo does not know the vault or cannot be reached, the `Notes` group says so in one line.
- search-notes: away from the Copilot home, the window lists `Recently edited`, then the notes that match what is typed, with no types, chats or actions, and lists the keys at its foot.
- search-keys: the up and down arrow keys move the highlight across every group shown, skipping headings and messages; `Enter` opens or runs the highlighted row, and does nothing while the list waits for notes; `Cmd/Ctrl+Enter` opens a highlighted note in a new tab; `Esc` closes the window. `Tab` from the box reaches the picked type, and the left and right arrow keys pick the type beside it. After a pick that starts a new chat, the keyboard is in that chat's input. `Tab` reaches `Download Miyo` and `Set up in Copilot`, and `Enter` presses the focused one.

## How to get to it

- Run `Open Copilot search` from the command palette.
- On the Copilot home, choose `Open Copilot search` in the header.
- On `All chats`, choose `Search chats`.
- In the chat header, choose `Find notes with Copilot search` (notes only).

## Driving it

- Types: on the Copilot home, open Copilot search and type `launch`. Pick each type in turn. The typed words stay, the hint changes, and only that type's matches show, with no heading.
- Opened type: open a chat, then run `Open Copilot search`. `Chats` is picked and `Recent chats` lists the chats. On the home, open `All chats` and choose `Search chats`: `Chats` is picked too.
- Nothing typed: on the home, open Copilot search. `Recently edited`, `Recent chats` and `Actions` show; pick each type and see its whole list. Run each of the five actions once. Each does what its name says.
- Groups: type a word that matches a note, a chat, a teammate and a project. The groups show in the order above.
- Notes: type words that match a weakly related note. It is not listed under `Notes`.
- Chats: type a word that matches an archived chat and a newer one. They show in time order with the archived one marked. Highlight a chat last answered before Copilot saved last messages: its preview shows the faded line. Choose the archived chat: it opens in Copilot Chat.
- Teammates: choose a teammate. The home shows a new chat with that teammate and the cursor in its input; send a message and the teammate answers.
- Projects: choose a project. The home shows a new chat in that project with the same teammate, and it stays there.
- One change: type quickly. The list stays as it was, dimmed, with a spinner, then changes once to the last query's results.
- Top 5 in `All`: type a word that matches many notes. `All` lists 5 notes, then `Chats` and the other types, 5 at most each; `Notes` lists every note that matches.
- Miyo: in a vault Miyo does not know, type a word. `Notes` says the vault is not registered. Turn Miyo off in Copilot settings and open Copilot search: `Notes` shows the setup words last under `All`; `Download Miyo` opens Miyo's site and `Set up in Copilot` opens Copilot's Miyo settings.
- Nothing matches: type words nothing matches. Once the search is done the window says `No results.` and `Enter` does nothing.
- Keys: drive the window with the keyboard only, as listed under search-keys. Closing it returns focus to where it was.

## Gotchas

- Chats are matched by title only.
- `Enter` waits for the notes: while the list still shows the previous query's rows, it does nothing.
- The 10% cut belongs to AI boost's Jev scorer; a new scorer needs a new number.
