# Projects

A project groups chats with its own instructions and context. Pick one for the next chat on the [Copilot home](copilot-home.md) and manage its files from the conversation.

## Sub-features

- project-create: `New project` asks for a `Name`. `Create` makes the project and picks it for the next chat.
- project-list: the button above the input shows `No project` or the picked project. It opens the project menu with `Search projects...`, active projects, `No project` and `New project`. `View archived` appears when there are archived projects.
- project-row-actions: a project row offers `Reveal in vault`, `Edit project`, `Archive`, and `Delete`. Archiving moves the project under `View archived`; deleting asks first and keeps the notes in the vault.
- project-enter: picking a project changes where the next chat starts. The home still shows chats across projects. `All chats` → `Filter chats` narrows the list by project.
- project-info: in a project chat, the project name above the input shows how many files changed and opens `Changed in this chat`, `Project folder` and `Linked`, followed by `Project settings` and `Reveal in vault`, which stay in view while a long list of files scrolls above them. On the home, `Project files` beside the picked project opens the same list without `Changed in this chat`.
- project-edit: `Edit project` opens `Project name`, `Description`, `Project instructions` and the project's `Linked` section with `Link context` and `Unlink`, then `Cancel` and `Save`. A link is saved as soon as it is picked; `Cancel` does not undo it. The agent reads the description at the start of each new chat in the project.
- project-files: the project info lists files created, edited, or deleted in the chat, with `new`, `edited`, or `deleted` and lines added and removed.
- project-folder: `Project folder` lists files and expandable folders. Choosing a file opens it in the editor.
- project-context: the `Linked` section lists linked notes, folders, tags, properties, and web or YouTube links. `Link context` offers `Files`, `Folders`, `Tags`, `Properties`, and `Link`; `Unlink` removes a link without deleting notes.

## How to get to it

- On the [Copilot home](copilot-home.md), choose `No project` or the project name. [Copilot search](copilot-search.md) also offers `New project` and `Projects`.
- Open a project's chat from `All chats` and choose its project name in the [chat controls](chat-controls.md).

## Driving it

- Create: open the project menu and choose `New project`. Type a name and choose `Create`. The menu closes, the button names the new project and the cursor returns to the input.
- List: type part of a project name into `Search projects...`. Only matching projects remain.
- Enter: choose a project and send a message. The project name appears above the input in the conversation. Open `Chats` → `All chats` and choose `Filter chats` → the project. Only its chats remain.
- Leave: choose `New chat`, open the project menu and choose `No project`. Send a message. The chat controls have no project button.
- Info: ask the agent to edit a project file. The project button reads `1 changed` beside the name. Choose it. `Changed in this chat` shows the file and its line counts. Choose the row. The file opens and the list closes.
- Folder tree: in a project chat, ask the agent to generate a file and open the project list. Expand a folder and its nested folders, then choose a file. It opens in a tab. Create, rename, or delete a file in the folder: the tree updates without restarting.
- Files: in a narrow chat pane, expand a long tree under `Project folder` or `Linked`. The list fits the pane and scrolls.
- Context: choose `Link context` → `Files` and select a note outside the project folder. It appears under `Linked` with its parent folder. Choose `Folders`, select a nested folder, and expand its row to browse its contents.
- Tag: choose `Link context` → `Tags` and pick a tag. Its row shows the matching-note count. Expand it to open matching notes; tag or untag a note and the list and count update.
- Link: choose `Link context` → `Link`, type or paste a web or YouTube address, and select it. Its row appears under Linked; choosing the row opens the address in the browser.
- Property: choose `Link context` → `Properties`, select a property, then a value. Its row shows the property, value, and matching-note count. Expand it to open matching notes; change a note's property and the list and count update.
- Any value: choose a property and `Any value`. The row reads `<property>: (any)` and lists notes that declare that property.
- Unlink: hover a linked row and choose `Unlink`. Its link disappears; the original note or folder stays in the vault.
- Attach: drop a PDF from outside the vault on the [chat input](chat-input.md). A copy appears in `sources/` and its badge shows above the message. Dropping a file on the project list adds nothing under `Linked`.
- Edit: choose the project name in a chat and choose `Project settings`. The `Edit project` dialog opens; edit the fields and choose `Save`. Enter saves; Escape cancels. In a narrow window, open the dialog: Cancel and Save remain visible.
- Edit context: open `Edit project`, choose `Link context` → `Folders` and pick a folder. It appears under `Linked` in the dialog. Change the description and choose `Save`: the folder stays linked in the project's list.
- Description: set `Description` to the project's goal and choose `Save`. In a new chat in the project, ask what the project is for: the agent answers with that goal.
- Reveal: choose `Reveal in vault`. The file explorer opens with the project's folder selected.
- Archive: on the home, open the project menu and choose `More actions` → `Archive` on the picked project. The button reads `No project`. Its chats remain in `All chats`. In the project menu choose `View archived`, find it in `Archived projects` and choose `Unarchive`. The project returns to the menu.
- Delete: in the project menu, choose `More actions` → `Delete`, then `Delete` in the confirmation. The project leaves the menu; its folder and `AGENTS.md` stay in the vault.

## Gotchas

- `Project instructions` in `Edit project` and the project's `AGENTS.md` are the same text; editing either changes both.
- A chat that is already open keeps the description it started with; an edited description reaches new chats only.
- An archived project stays available in its existing chats, including its files and linked context.
- The folder tree shows `AGENTS.md` when present, but hides the project's configuration note and dotfiles. Folders appear before files, sorted by name.
- A missing linked item stays listed as `Not found` so it can still be unlinked.
- Linked tags include nested tags. Linking a page does not fetch a snapshot or a YouTube transcript.
- Tags and properties are live queries rather than frozen lists of notes. Unlinking a query leaves its matching notes unchanged.
- `Changed in this chat` is empty after reopening a chat following a reload. A file changed in several turns appears once; a file restored to its original content drops out.
- Use `Link context` beside `Linked` to add project context. Saved file-type patterns and exclusions do not limit project context. Project instructions can ask the agent to avoid a folder; they do not enforce an access restriction.
