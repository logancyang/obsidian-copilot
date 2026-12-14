# Projects

Projects are focused workspaces inside Copilot Chat. Each Project keeps its own instructions, reusable context, and chat history, so ongoing work for a client, codebase, course, or research topic stays together.

A Project works with OpenCode, Claude, or Codex. It uses the agent, model, effort, and permission setting selected for the current chat. It does not lock you to a separate model.

On the Copilot Chat home, select **No project** or the current Project name above the message box. Type part of a name to find a Project. Your choice applies to the next chat. The list of chats on the home still includes other Projects.

## Create a Project

1. Open **Copilot Chat** from the ribbon or command palette.
2. Choose **No project** or the current Project name, then **New project**.
3. Enter a name and select **Create**.

The home now shows the new Project above the message box. Use **More actions → Edit project** in the picker to add a description and instructions. Once you start a chat, select the Project name above the input to browse files and link reusable context.

Each Project has a folder under `<Copilot folder>/projects/`. The default root is `copilot/projects/`. Its `project.md` file stores Project details and the context list. Its `AGENTS.md` file contains the instructions you own and edit.

With [Miyo](vault-search-and-indexing.md), notes you keep in a Project's folder are searchable like the rest of your vault. When Copilot registers your vault with Miyo, it excludes the Copilot folder's other subfolders and leaves `projects/` indexed. Miyo keeps the folder rules a vault was registered with, so if they exclude the whole Copilot folder, exclude its subfolders other than `projects/` instead in the Miyo app.

## Add Project instructions

In a Project chat, select the Project name above the input, then **AGENTS.md** under **Project folder**. You can also select **Project settings** there, or **More actions → Edit project** in the home picker, and edit **Project instructions**.

Vault-wide instructions still apply. Project instructions are more specific, so they take precedence when the two files conflict. The same Project `AGENTS.md` works with OpenCode, Claude, and Codex.

Useful Project instructions include:

- the goal and intended audience;
- important source and output folders;
- the expected deliverable format;
- naming, style, or citation rules; and
- actions that should always require confirmation.

Keep stable rules in `AGENTS.md` and put one-off requests in chat. Start a new Project chat after changing the file so every backend reads the latest instructions. See [Instructions for Copilot Chat and Quick Chat](system-prompts.md).

## Browse Project files

In a Project chat, select the Project name above the input. **Project folder** shows folders first. **Linked** lists the notes, folders, tags, properties and links saved for the Project.

- Select a file to open it, or a folder to expand it.
- Drag a file into the message box to add it to your message.
- Right-click a file or folder for its file menu.

### Link notes, folders, tags, properties, and web pages

Choose **Link context** beside **Linked**, then **Files**, **Folders**, **Tags**, **Properties**, or **Link**. Pick a note, folder, tag, or property, or paste a web or YouTube link. For a property, pick a value or **Any value** to link every note that has the property.

- A linked tag shows how many notes have it. Select it to list those notes. A note counts when the tag is in its properties or its text, and a tag also covers the tags nested under it, so `#project` includes `#project/alpha`. The list updates as you tag and untag notes.
- A linked property, such as `status: active`, works the same way: it shows how many notes have that value and lists them when selected.
- Select a linked web page or YouTube video to open it in your browser.
- Select **Unlink** on a linked item to remove it from the Project. The note, folder, tag, or property stays in your vault.

Linking keeps the original file in place. Dropping on the message box attaches the item to that message only. A file from your computer is copied into the Project's `sources/` folder first.

### See what a chat changed

Select the Project name above the input. **Changed in this chat** lists each file the chat created, edited, or deleted, newest first. Each file appears once with its total line changes. If two files have the same name, the list includes their folders. Select a file to open it.

After you reload Obsidian or reopen a saved chat, the list stays empty until the chat changes another file.

## Add reusable context

In a Project chat, Relevant Notes uses the Project's context until you start typing. It then uses the chat itself.

Use [Link context](#link-notes-folders-tags-properties-and-web-pages) to add reusable material. A property targets notes by a frontmatter field, such as `Topics: Physics`.

When a new Project chat starts, Copilot gives the agent a list of the saved context: folders, notes, and files by their location, tags and properties by name, and web pages and YouTube videos as links. Nothing is downloaded or converted in advance. The agent reads each source when a question needs it, and finds the notes that have a linked tag or property itself.

An existing Project chat keeps the instructions and context captured when that chat started. Start a new chat after changing either one when you need the updated version.

### File and link support

Markdown, text, and source files can be read directly by the active agent. Binary files such as PDFs, Office documents, EPUBs, spreadsheets, and common images are not converted. Copilot gives the agent the absolute path of each original file, and the agent opens it with its own tools. With **Miyo document processing** on, agents use Copilot's Miyo parse tool for PDF and EPUB files. How well an agent reads a given format depends on that agent.

The agent opens a saved web page with its own web tool or Copilot's web fetch Skill, and reads a YouTube video through Copilot's YouTube transcript Skill, which requires an eligible Copilot plan. An agent without its own web tool or the matching Skill cannot read a saved link.

> **Private Projects:** When a chat starts, Copilot does not upload a Project's files or fetch its links. The list of file paths and links goes to the selected model as part of the first message. A link's address goes to Brevilabs only when the agent fetches it through a Copilot-hosted Skill. If a Project must not send task content to Brevilabs, use Markdown and document files with local tools or local [Miyo](vault-search-and-indexing.md), use a local model if prompts must also stay on the device, and disable cloud-backed Copilot Skills for every agent you use.

To keep the agent away from a folder, say so in the Project's instructions (`AGENTS.md`).

## Work with Project chats

**New chat** returns to the home. Copilot remembers the Project you last started a chat in. Choose **No project** to work outside it. Use **All chats** to browse chats across Projects or filter by Project.

In the home picker, hover over a Project and choose **More actions** to **Reveal in vault**, **Edit project**, **Archive**, or **Delete** it. Archiving removes the Project from the picker and leaves its chats available. Choose **View archived** in the picker and **Unarchive** to bring it back.

Deleting a Project removes its Copilot Project configuration. It does not delete your ordinary vault notes or conversation notes already saved in the vault.

## When to use a Project

Use a Project when a task has a stable scope or will continue across several chats. Use a one-turn [context attachment](context-and-mentions.md) when the material matters only for the next message. Use the vault-root `AGENTS.md` when an instruction should apply everywhere.

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [Context and Mentions](context-and-mentions.md)
- [`AGENTS.md` Examples](agents-md-examples.md)
- [Copilot Plans, Privacy, and Self-Hosting](copilot-plus-and-self-host.md)
