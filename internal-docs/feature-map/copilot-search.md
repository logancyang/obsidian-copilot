# Copilot search

The Copilot search window, opened over the workspace. On the [Copilot home](copilot-home.md) it finds chats, actions and notes; elsewhere it finds notes only.

## Sub-features

- search-home-nothing-typed: on the Copilot home, before anything is typed, the window lists `Actions` (`New chat`, `New teammate`, `New project`, `Open Relevant Notes`, `Copilot settings`), then `Recent chats`, then `Recently edited`, with `New chat` highlighted. `New chat` starts a chat with the default teammate, or Copilot with no teammates, and its preview names who. The box says "Search chats, notes and actions...".
- search-home-groups: once something is typed, the window lists `Chats`, `Actions` and `Notes`, always in that order. A group with nothing in it stays, with `No chats match.` or `No matching notes.`.
- search-home-chats: `Chats` lists every chat on this device whose title contains the typed words, newest first, with archived chats after the others, tagged `Archived`. Archived chats are the ones the home lists under `History`, including chats quiet for the auto-archive duration; a chat of an archived project counts as archived only when the chat itself is, as on the home. `Recent chats` leaves them out. A row shows the teammate's face, the title, the project, and how long ago the chat was last active. Its preview names the teammate, when, and "needs you" when the chat waits for the user, over the chat's last reply. Choosing a row opens the chat in Copilot Chat.
- search-home-actions: `Actions` lists Copilot's actions whose names contain the typed words, then `New chat: <words>`, which starts a chat with the default teammate, or Copilot with no teammates, in the open project if there is one, and sends the words, then `New chat in <project>` for each project whose name contains them.
- search-home-notes-wait: chats and actions show as soon as a key is typed. Until the notes arrive, `Notes` shows three grey rows and the box shows a spinner. The notes then land in one step; the rows above and the highlight stay put.
- search-home-miyo: without Miyo set up in Copilot, `Notes` says "Download Miyo, then connect it in Copilot settings to search notes by meaning." with `Download Miyo` and `Set up in Copilot`. When Miyo does not know the vault or cannot be reached, `Notes` says so in one line. Without a license that includes Copilot search, the window has no `Notes` group and the box says "Search chats and actions...".
- search-notes: away from the Copilot home, the window lists `Recently edited`, then the notes that match what is typed, with no chats or actions.
- search-keys: the arrow keys move the highlight across every group, skipping headings, placeholders and messages; `Enter` opens or runs the highlighted row; `Esc` closes the window. `Tab` reaches `Download Miyo` and `Set up in Copilot`, and `Enter` presses the focused one.

## How to get to it

- Run `Open Copilot search` from the command palette.
- On the Copilot home, choose `Search chats, notes, actions` at the start of the top row.
- In the chat header, choose `Find notes with Copilot search` (notes only).

## Driving it

- Nothing typed: on the Copilot home, open Copilot search. The three groups show as above; run each of the five actions once. Each does what its name says.
- Groups and chats: type a word that matches a chat, an archived chat and a note. The chats and the archived chat show at once, the notes a moment later, and the highlight does not move. Choose the archived chat: it opens in Copilot Chat.
- Quiet chats: with a chat whose last reply is older than `Archive after`, type its title. It is tagged `Archived` and listed after the other chats, as it is under `History` on the home. Bookmark it, or turn `Auto-archive chats` off, and search again: the tag is gone.
- Actions: with a default teammate, type a few words; the preview of `New chat: <words>` names the teammate. Choose it: a chat with that teammate starts and the words are sent. With no teammates the preview names Copilot. Type part of a project's name and choose `New chat in <project>`: Copilot Chat shows a new chat in that project.
- Notes wait: type quickly. Grey rows and the spinner show; only the last query's notes land.
- Miyo: in a vault Miyo does not know, type a word. `Notes` says the vault is not registered. Turn Miyo off in Copilot settings and open Copilot search: `Notes` shows the setup words; `Download Miyo` opens Miyo's site and `Set up in Copilot` opens Copilot's Miyo settings.
- Nothing matches: type words nothing matches. Both groups say so, `New chat: <words>` is highlighted, and `Enter` starts a chat with them.
- Keys: drive the window with the keyboard only, as listed under search-keys. Closing it returns focus to where it was.

## Gotchas

- Chats are matched by title only.
- `Enter` works while the notes load: chats and actions already belong to the typed words.
