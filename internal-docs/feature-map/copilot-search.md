# Copilot search

The Copilot search window, opened over the workspace. On the [Copilot home](copilot-home.md) it finds chats, actions and notes; elsewhere it finds notes only.

## Sub-features

- search-home-nothing-typed: on the Copilot home, before anything is typed, the window lists `Actions` (`New chat`, `New teammate`, `New project`, `Open Relevant Notes`, `Copilot settings`), then `Recent chats`, then `Recently edited`, with `New chat` highlighted. The box says "Search chats, notes and actions...".
- search-home-groups: once something is typed, the window lists `Chats`, `Actions` and `Notes`, always in that order, with the first row highlighted. A group with nothing matching the typed words is left out, heading included; when nothing matches anywhere, the window says `No results.`.
- search-home-chats: `Chats` lists every chat on this device whose title contains the typed words, newest first, with archived chats after the others, each marked by a small faded archive icon beside its time, which screen readers read as `Archived`. A chat of an archived project counts as archived only when the chat itself is, as on the home. A row shows the teammate's face, the title, the project in the same tag as on the home's chat cards, and how long ago the chat was last active. Its preview names the teammate, when, and "needs you" when the chat waits for the user, over the chat's last reply. Choosing a row opens the chat in Copilot Chat.
- search-home-actions: `Actions` lists Copilot's actions whose names contain the typed words, then `New chat in <project>` for each project whose name contains them. `New chat` starts a chat with Copilot, in the open project if there is one.
- search-home-notes-wait: chats and actions show as soon as a key is typed. Until the notes arrive, `Notes` shows three grey rows and the box shows a spinner. The notes then land in one step; the rows above and the highlight stay put.
- search-home-miyo: without Miyo set up in Copilot, `Notes` says "Download Miyo, then connect it in Copilot settings to search notes by meaning." with `Download Miyo` and `Set up in Copilot`. When Miyo does not know the vault or cannot be reached, `Notes` says so in one line. Without a license that includes Copilot search, the window has no `Notes` group and the box says "Search chats and actions...".
- search-notes: away from the Copilot home, the window lists `Recently edited`, then the notes that match what is typed, with no chats or actions.
- search-keys: the arrow keys move the highlight across every group shown, skipping headings, placeholders and messages; `Enter` opens or runs the highlighted row; `Cmd/Ctrl+Enter` opens a highlighted note in a new tab, and the footer lists it only while a note is highlighted; `Esc` closes the window. After an action that starts a new chat, the keyboard is in that chat's input. `Tab` reaches `Download Miyo` and `Set up in Copilot`, and `Enter` presses the focused one.

## How to get to it

- Run `Open Copilot search` from the command palette.
- In the chat header, choose `Find notes with Copilot search` (notes only).

## Driving it

- Nothing typed: on the Copilot home, open Copilot search. The three groups show as above; run each of the five actions once. Each does what its name says.
- Groups and chats: type a word that matches a chat, an archived chat and a note. The chats and the archived chat show at once, the notes a moment later, and the highlight does not move. Choose the archived chat: it opens in Copilot Chat.
- Actions: type `new` and choose `New chat`: a chat starts. Type part of a project's name and choose `New chat in <project>`: Copilot Chat shows a new chat in that project. Typed words that match no action's name list no action.
- Notes wait: type quickly. Grey rows and the spinner show; only the last query's notes land.
- Miyo: in a vault Miyo does not know, type a word. `Notes` says the vault is not registered. Turn Miyo off in Copilot settings and open Copilot search: `Notes` shows the setup words; `Download Miyo` opens Miyo's site and `Set up in Copilot` opens Copilot's Miyo settings.
- Missing groups: type words that match only notes. Only `Notes` shows, its first note highlighted, and the arrow keys move only through the notes. Type words nothing matches: once the notes arrive, the window says `No results.` and `Enter` does nothing.
- Keys: drive the window with the keyboard only, as listed under search-keys. Closing it returns focus to where it was.

## Gotchas

- Chats are matched by title only.
- `Enter` works while the notes load: chats and actions already belong to the typed words.
