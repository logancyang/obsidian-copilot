# Quick Chat

Quick Chat is Copilot V4's lightweight conversation view. Use it for a short question, rewrite, or discussion that does not need agent tools or a project workspace.

On desktop, start with **Copilot Chat** for multi-step work, reusable Skills, permissioned file changes, or project context. Click **Open Copilot Chat** in the ribbon or run **Open Copilot Chat window** from the command palette. On mobile, where Copilot Chat is unavailable, Quick Chat is the main conversation view. See [Copilot Chat](agent-mode-and-tools.md).

## Open Quick Chat

Run **Open Copilot Quick Chat window** from the command palette. On mobile, the Copilot ribbon button opens Quick Chat because Copilot Chat requires desktop Obsidian.

In a mobile workspace tab, the message box stays above the software keyboard and Obsidian's bottom navigation bar as you open and close the keyboard.

In the phone's right sidebar, the message box sits above the keyboard while typing and above the sidebar controls when the keyboard closes.

## Choose a model

Use the model picker below the message box. It shows only models enabled under **Settings → Copilot → Basic → Agents → Quick Chat**, including Copilot-hosted and bring-your-own-key models.

The **Default model** in that settings panel controls which model a new Quick Chat starts with. See [Models, Effort, and Permissions](models-and-parameters.md) to manage the list.

## Choose a chat mode

Use the mode picker at the bottom of Quick Chat to choose between two distinct experiences:

- **Chat (free)** answers from the context you attach. It does not search your vault automatically.
- **Copilot Plus** can use tools, including local search. When Miyo is enabled, local search is semantic; when Miyo is disabled, it uses keyword search. Copilot Plus requires an eligible license.

Vault QA is no longer a separate mode. If it was your saved mode before updating, Quick Chat starts in **Chat (free)**. Choose **Copilot Plus** when you want automatic vault retrieval. See [Vault Search and Indexing](vault-search-and-indexing.md).

## Ask with context

Quick Chat can include the active note, other notes, folders, images, and text selected in a PDF, a Canvas, an Excalidraw drawing, or an agent turn's diff tab; on desktop it can also include open Web Viewer tabs and text selected in them. The selected model must support images. Context appears above the message box, where you can review or remove it before sending.

A new Quick Chat attaches the active note (unless **Auto-attach active note** is off in settings) and, on desktop, the page open in the Web Viewer, including pages you are signed in to. If you remove either badge, it stays off for that chat until you start a new chat or switch modes.

- Use **Add context** (`+`) or type `@` to find context.
- Type `[[Note Title]]` to reference a note directly.

For all supported context types, see [Context and Mentions](context-and-mentions.md).

## Run a saved command

Type `/` and choose a saved command. You can add an instruction after the command name before sending. When you send, Quick Chat replaces `/command-name` with the saved command prompt followed by your extra instruction, matching Copilot Chat.

Manage saved commands under **Settings → Copilot → Command**. See [Copilot Commands and Quick Ask](custom-commands.md).

## Send and manage messages

Press **Enter** to send by default. You can switch this to **Shift + Enter** under **Settings → Copilot → Basic → General → Send shortcut**. Use the stop button to interrupt a response.

The chat follows the latest response as it grows. Scroll up to read earlier messages without being pulled back down. A round down-arrow appears near the bottom of the chat; select it, or scroll to the end, to follow the response again.

Your sent messages display Markdown formatting, including headings, lists, code blocks, links, and image embeds. Copy and Edit keep the original Markdown text. Links and image embeds in saved chats resolve from the conversation note, even when another note is open.

Hover over a message to use its actions:

- Your messages: **Copy**, **Edit**, and **Delete**.
- Copilot responses: **Insert / Replace at cursor**, **Copy**, **Regenerate**, and **Delete**.

Your messages collapse after 12 lines. Select **Show more** to read the full message or **Show less** to collapse it again. Copy and Edit still use the complete message.

After a response, the token counter in the top bar shows the context used for the latest response when the provider reports token usage.

## Start or reopen a chat

Use **New chat** in the top bar or run **New Copilot Quick Chat**. Starting over clears the current messages and attaches the active web tab again, plus the active note unless **Auto-attach active note** is off.

Use **Chat history** to search saved conversations, reopen one, rename it, open its Markdown source, or delete it. Continuing a reopened conversation updates its existing note, including after the note has been renamed or while its source is open.

Select **Copy chat link** beside **New chat** to copy an `obsidian://` link to the current conversation. Paste it into another note to reopen that chat in the same vault. The button becomes available once the chat has a message and is disabled while a response is streaming. If the chat has no conversation note yet, for example because autosave is off, Copilot saves one first. The link still works if the conversation note is renamed.

**Autosave chats as Markdown** is enabled by default. Copilot saves after each user message and response under `<Copilot folder>/copilot-conversations/`. If autosave is off, use **Save chat as note** in the top bar. Change autosave and **Chat note name template** under **Settings → Copilot → Basic → Saving chats**.

Uploaded images are embedded in saved conversation notes. Copilot stores the image files under `<Copilot folder>/copilot-conversations/attachments/`, not in your vault attachment folder, and saves each unique image once per conversation. Identical images in the same conversation reuse the saved attachment, including when it has been deleted. Later saves preserve attachment links updated by Obsidian or an attachment organizer; deleting a saved attachment leaves a missing image instead of recreating the file.

## Chat settings

Use **Chat settings** (gear) to choose a **System prompt** for the current chat or reset the session choice. These settings do not configure Copilot Chat, which reads `AGENTS.md` instead. See [Instructions for Copilot Chat and Quick Chat](system-prompts.md).

## Quick Ask

For one question or rewrite without opening a chat pane, run **Quick Ask** from the command palette or the editor's **Copilot** menu. Quick Ask uses a Quick Chat model, not the model selected in Copilot Chat. See [Copilot Commands and Quick Ask](custom-commands.md#quick-ask).

## Related

- [Getting Started](getting-started.md)
- [Copilot Chat](agent-mode-and-tools.md)
- [Copilot Commands and Quick Ask](custom-commands.md)
- [Context and Mentions](context-and-mentions.md)
