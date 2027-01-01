# Context and mentions

Context is the material Copilot gives an AI with your request. Choose the shortest lifetime that fits the job:

Clicking a PDF page citation in a chat opens the target page at its top while keeping your current zoom. Citations to selected text, annotations, or an explicit position keep their original destination.

| Context type                       | How long it lasts                           |
| ---------------------------------- | ------------------------------------------- |
| Copilot Chat attachment or mention | The next message                            |
| Project context                    | Every new chat started in that Project      |
| Vault or Project `AGENTS.md`       | Every chat started in that vault or Project |
| Quick Chat attachment              | The next Quick Chat message                 |

## Add context to Copilot Chat

Select **+** beside the Copilot Chat composer to open **Add context**. Depending on what is open, you can add the **Active Note**, other **Notes**, **Folders**, the **Active Web Tab**, other **Web tabs**, or **Files** from your computer. Web tabs come from Copilot's desktop Web Viewer.

You can also select the Copilot icon in a note's header. Copilot Chat opens with that specific note attached to the current draft. The attachment stays with the draft if you switch notes before sending.

You can also add context while typing:

- Type `[[` and select a note, PDF, or canvas to insert `[[Note title]]`.
- Type `@` to browse the available context categories.
- Choose a folder to insert its path as `{Folder/path}`.
- Paste or drag an image into the composer. The selected model must support images.
- Drag any other file into the composer to attach it. A file from outside the vault is copied to the folder set in **Settings → Files and links → Default location for new attachments**, or into the Project's `sources/` folder when you are in a [Project](projects.md), and one notice lists the copies and their folder.

Context badges above the composer show what will be sent with the next message. Select the **x** on a badge to remove it. After the message is sent, one-turn attachments are cleared.

A note mention gives the agent the note's vault path so it can read the current file when needed. A folder mention points to a folder to inspect. It does not paste every file in that folder into the prompt.

### Active note and selected text

A new chat starts with an **Active Note** badge unless **Auto-attach active note** is off in settings. It shows for any file you have open, such as a PDF, an image, or a `.tex` file. The badge stays attached to every message. Each message tells the agent which note is active when you send it, so switching notes mid-chat points the agent at the new note. The agent gets the note's path and opens the note only when it needs the contents. If you remove the badge, no active note is attached to later messages in that chat until you add the **Active Note** again from **Add context** or with `@`.

### Active web tab

When a page is open in the desktop Web Viewer, Copilot Chat attaches it as an **Active Web Tab** badge on every message, so the agent sees the page you are reading, including pages you are signed in to. The page's full content is sent the first time. While it stays the same, later messages do not send it again, because the agent already has it earlier in the chat. If you go to another page, or the content changes, the new content is sent in full. If you remove the badge, no web page is attached to later messages in that chat, even after you open another page, until you add the **Active Web Tab** again from **Add context** or with `@`.

On desktop, selecting text in a note or a PDF with the mouse shows **Add to chat** above it. It adds the passage to Copilot Chat as a quote and opens a comment box over it in the note. Type a comment if you want one, or click away to keep the plain quote. With several cursors, each selected passage becomes its own quote. Reading view and PDF quotes show the file path without line numbers. Text selected in another plugin's text editor for a file, such as LaTeX Live's for `.tex` files, also shows **Add to chat** when that editor is built on Obsidian's own editor; its quote names the file and lines. In editing view, the passage stays highlighted in the note until you send; click it or its badge to edit its comment there. In Live Preview, **Quick Ask** sits beside **Add to chat**. Selecting text in a note or PDF without choosing **Add to chat** attaches nothing.

On mobile, text you select in a note or PDF is attached to Quick Chat as you select it. Clear the selection, or remove its badge, to leave it out.

To stop these buttons from showing on every selection, turn off **Note selection toolbar** in settings. In editing view, you can always right-click selected text and choose **Copilot → Add to chat**, or run **Add note selection to chat** from the command palette or with a hotkey. Both work the same way.

Text selected in the desktop Web Viewer or an agent turn's diff tab, and cards or shapes selected in a Canvas or an Excalidraw drawing, are attached as you select them, in Copilot Chat and Quick Chat. Selection badges show the start of the selected text; hover over one to see the full excerpt and its source, and review or remove it before sending. For text selected in the Web Viewer, you can also run **Add web selection to chat context**. Copilot sends the selected excerpt together with the active web tab it came from.

The editor's Copilot menu contains Add to chat (when note text is selected), Quick Ask, quick commands, and custom commands.

To point at part of a reply, select text in one message and choose **Add to chat**. Type a comment on it if you want one, or click away to keep the plain quote. The passage stays highlighted until you send. Select the highlight or its badge to edit the comment, or choose **Delete** to remove it.

## Reuse context with Projects

For material that should be prepared for more than one chat, create a [Project](projects.md). In a Project chat, select the Project name above the message box, then **Link context** beside **Linked** to link files, folders, tags, properties, or a web or YouTube link. Dropping on the message box attaches the item to that message only.

Project context is prepared for every new chat in that Project. If preparation is still running when you send a message, Copilot queues the message and starts it when the context is ready.

Saved context is a focus aid, not a permission boundary. The agent can still inspect other files available through its tools. To keep the agent away from a folder, say so in the Project's instructions (`AGENTS.md`).

One-turn attachments remain one-turn attachments inside a Project. Start a new Project chat after changing saved context or Project instructions when you want the latest version applied.

## Context in Quick Chat

Quick Chat has a separate composer and context state. It can attach the active note and, on desktop, the active Web Viewer tab. Use **Add context** for a note, folder, web tab, or file. Quick Chat accepts images and Markdown, canvas, base, and PDF files. You can also type `[[Note title]]` for a note.

Editing a sent Quick Chat message keeps its original attachments. Switching the active note or changing the composer attachments does not add them to the edited message.

Quick Chat attachments apply to the next Quick Chat message. They do not become Copilot Chat context, Project context, or `AGENTS.md` instructions.

For vault-wide semantic search and AI history that you own outside the plugin, use [Miyo](vault-search-and-indexing.md).

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [Projects](projects.md)
- [Custom instructions](system-prompts.md)
- [Quick Chat](chat-interface.md)
