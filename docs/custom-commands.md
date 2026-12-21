# Copilot Commands and Quick Ask

Copilot commands are prompts you save once and reuse. They are best for repeatable jobs such as fixing grammar, summarizing a note, or rewriting selected text.

For a fast question or rewrite while you are editing, use **Quick Ask** instead.

## Commands or skills?

Commands appear when you type `/` in Quick Chat or Copilot Chat. Skills appear only in Copilot Chat. You can also run saved commands from the editor or command palette.

| Use                 | Best for                                                                     | Managed in                                   |
| ------------------- | ---------------------------------------------------------------------------- | -------------------------------------------- |
| **Copilot command** | A short, repeatable prompt with optional note variables                      | **Settings → Copilot → Commands**            |
| **Skill**           | A reusable agent workflow that can include instructions and supporting files | [**Settings → Copilot → Skills**](skills.md) |

Skills can be shared with OpenCode, Claude, and Codex. Commands stay inside Copilot and also work from the editor and Obsidian command palette. If a command and skill have the same name, the skill takes the slash-menu spot.

## Create a command

1. Open **Settings → Copilot → Commands**.
2. Click **Add command**.
3. Enter a **Name** and **Prompt**.
4. Optionally choose **Model (optional)**, **Show in context menu**, and **Show in slash menu**.
5. Click **Save**.

Choose **Default model** to use **Default quick command model** from **Settings → Copilot → Commands**. A command-specific model applies to editor and command-palette runs. A slash run uses the model selected for that Quick Chat or Copilot Chat.

If a saved command’s selected model or the shared default is unavailable, configure it in **Settings → Copilot → Commands**, then rerun the command. Copilot does not substitute your chat model or another enabled model, and changing the popup picker does not retry the original command. Quick Ask and Quick Command keep your unsent input while you choose a model.

Use **Generate defaults** for a starter set. In the list, you can edit, duplicate, delete, or drag commands, and choose whether each one shows in the **Right-click** menu and the **Slash menu**.

**Command sort order** sets the order in the slash menu: **Recency** by last use, **Alphabetical** by name, or **Manual** to follow the order you drag them into.

### Add note context to a prompt

With **Command templating** on, these variables add vault context. Turn it off to send braces exactly as written.

| Variable           | Adds                                                       |
| ------------------ | ---------------------------------------------------------- |
| `{}`               | Selected text, or the active note when nothing is selected |
| `{activeNote}`     | The active note                                            |
| `{[[Note Title]]}` | A specific note                                            |
| `{Folder/Path}`    | Notes in a folder path                                     |
| `{#tag1, #tag2}`   | Notes with any listed property tag                         |

For example:

```text
Rewrite {} as a concise project update. Match the style of {[[Writing Guide]]}.
```

Tags must be in note properties, not only written inline in the note body. When you run a command from Copilot Chat, the active agent resolves note, folder, and tag references with its vault tools.

## Run a command

- **From the editor:** select text if needed, then right-click and choose **Copilot → _command name_**. The command must have **Show in context menu** enabled.
- **From the command palette:** run **Apply custom command**, then choose any command. Each saved command is also registered by name in the palette.
- **From Quick Chat:** type `/`, choose a command, add any extra instruction, and send. Copilot replaces `/command-name` with the saved prompt before displaying and sending the message, matching Copilot Chat.
- **From Copilot Chat:** type `/`, choose a command, add any extra instruction, and send. Choosing an item inserts it without sending, so you can review it first.

Editor and command-palette runs open a result panel. You can refine the result, copy it, insert it at the cursor, or replace the original selection.

## Quick Ask

**Quick Ask** is the fastest inline flow for a question, explanation, or rewrite.

1. Select text, or place the cursor where you are working.
2. Run **Quick Ask** from the command palette, or choose **Copilot → Quick Ask** from the editor menu. You can assign a hotkey under **Obsidian Settings → Hotkeys**.
3. Ask your question. Use the model picker if needed, and enable **Note** to include the full active note.
4. Use **Copy to clipboard**, **Insert at cursor**, or **Replace selection** on the answer. You can continue with follow-up questions in the same panel.

Quick Ask is an inline panel, not a chat in Copilot Chat or the full Quick Chat view. It uses a Copilot-hosted or [BYOK](llm-providers.md#bring-your-own-key-byok) Quick Chat model, not the model selected in Copilot Chat. It starts with **Default quick command model**, shared with **Trigger quick command** and saved commands set to **Default model**. Model changes in either popup apply only to that run; change the shared default in **Settings → Copilot → Commands**. The **Note** choice is remembered and shared.

Quick Ask is unavailable in Source mode. **Replace selection** appears only when text was selected and stays available only while Copilot can safely identify the original text in the same note and editor pane.

## Quick Command

Run **Trigger quick command** when you want a one-off instruction for selected text without saving a command. A selection is required. The panel starts with the same default model and **Note** preference as Quick Ask and offers the same copy, insert, and replace actions.

Quick Command is also unavailable in Source mode.

## Where commands are stored

Each command is a Markdown file in `<Copilot folder>/copilot-custom-prompts/`. The filename is the command name, and Copilot keeps file changes and the **Commands** settings tab in sync. You can [change the Copilot folder](saved-chats.md#change-the-copilot-folder).

When updating from older command settings, Copilot migrates supported commands to these files. If a name cannot be migrated, Copilot keeps it under the `unsupported/` subfolder and shows a startup notice.

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [Context and mentions](context-and-mentions.md)
- [Get started with your own API key or subscription](getting-started.md)
