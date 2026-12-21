# Quick Chat

Quick Chat is a simple conversation with an AI model. Use it for a quick question or rewrite, and for every chat on mobile. It doesn't run agents, so it has no teammates, projects, skills or connectors. For those, use [Copilot Chat](agent-mode-and-tools.md).

|                                                | Copilot Chat                                             | Quick Chat                                                                               |
| ---------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Best for**                                   | Work with several steps, or work that changes your notes | A quick question or rewrite                                                              |
| **Who answers**                                | An agent: OpenCode, Claude or Codex                      | A chat model                                                                             |
| **Can change your notes**                      | Yes, with your approval                                  | Only in **Copilot Plus** mode, and you review each edit first                            |
| **Teammates, projects, skills and connectors** | Yes                                                      | No                                                                                       |
| **Works on**                                   | Desktop                                                  | Desktop and mobile                                                                       |
| **Open it with**                               | The Copilot icon in the ribbon                           | **Open Copilot Quick Chat window** in the command palette, or the Copilot icon on mobile |

## Open Quick Chat

Run **Open Copilot Quick Chat window** from the command palette. On mobile, the Copilot ribbon button opens Quick Chat because Copilot Chat requires desktop Obsidian.

In a mobile workspace tab, the message box stays above the software keyboard and Obsidian's bottom navigation bar as you open and close the keyboard.

In the phone's right sidebar, the message box sits above the keyboard while typing and above the sidebar controls when the keyboard closes.

![Quick Chat answering a question about the open note](https://images.brevilabs.com/newsletters/copilot-docs/chat-interface/ask-about-a-note-68543dff.png)

## Choose a model

Use the model picker below the message box. It shows only models enabled under **Settings → Copilot → Basic → Agents → Quick Chat**, including Copilot-hosted and bring-your-own-key models.

To change the list, open that tab and turn models on or off. **Default model** there is the model new Quick Chats start with. On mobile, the list is under **Basic → Quick Chat models**.

## Choose a chat mode

Use the mode picker above the message box to choose between two distinct experiences:

- **Chat (free)** answers from the context you attach. It does not search your vault automatically.
- **Copilot Plus** can use tools, including local search. When Miyo is enabled, local search is semantic; when Miyo is disabled, it uses keyword search. Copilot Plus requires an eligible license.

Choose **Copilot Plus** when you want Quick Chat to search your vault on its own. See [How Quick Chat searches with Miyo](vault-search-and-indexing.md#how-quick-chat-searches-with-miyo).

## Ask with context

Quick Chat can include the active note, other notes, folders, images, and what you select in a Canvas or an Excalidraw drawing. On desktop it can also include text selected in an agent turn's diff tab, open Web Viewer tabs, and text selected in them. On mobile, text you select in a note or PDF is attached as you select it. The selected model must support images. Context appears above the message box, where you can review or remove it before sending.

A new Quick Chat attaches the active note (unless **Auto-attach active note** is off in settings) and, on desktop, the page open in the Web Viewer, including pages you are signed in to. If you remove either badge, it stays off for that chat until you start a new chat or switch modes.

- Use **Add context** (`+`) or type `@` to find context.
- Type `[[Note Title]]` to reference a note directly.

For all supported context types, see [Context and mentions](context-and-mentions.md).

## Run a saved command

Type `/` and choose a saved command. You can add an instruction after the command name before sending. When you send, Quick Chat replaces `/command-name` with the saved command prompt followed by your extra instruction, matching Copilot Chat.

Manage saved commands under **Settings → Copilot → Commands**. See [Copilot Commands and Quick Ask](custom-commands.md).

## Send and manage messages

Press **Enter** to send by default. You can switch this to **Shift + Enter** under **Settings → Copilot → Basic → General → Send shortcut**. Use the stop button to interrupt a response.

The chat follows the latest response as it grows. Scroll up to read earlier messages without being pulled back down. A round down-arrow appears near the bottom of the chat; select it, or scroll to the end, to follow the response again.

Your sent messages display Markdown formatting, including headings, lists, code blocks, links, and image embeds. Copy and Edit keep the original Markdown text. Links and image embeds in saved chats resolve from the conversation note, even when another note is open.

Hover over a message to use its actions:

- Your messages: **Copy**, **Edit**, and **Delete**.
- Copilot responses: **Insert / Replace at cursor**, **Copy**, **Regenerate**, and **Delete**.

Your messages collapse after 12 lines. Select **Show more** to read the full message or **Show less** to collapse it again. Copy and Edit still use the complete message.

After a response, the token counter above the message box shows the context used for the latest response when the provider reports token usage.

## Start or reopen a chat

Use **New chat** above the message box or run **New Copilot Quick Chat**. Starting over clears the current messages and attaches the active web tab again, plus the active note unless **Auto-attach active note** is off.

Use **Chat history** to search saved conversations, reopen one, rename it, open its Markdown source, or delete it. Continuing a reopened conversation updates its existing note, including after the note has been renamed or while its source is open.

Select **Copy chat link** beside **New chat** to copy an `obsidian://` link to the current conversation. Paste it into another note to reopen that chat in the same vault. The button becomes available once the chat has a message and is disabled while a response is streaming. If the chat has no conversation note yet, for example because autosave is off, Copilot saves one first. The link still works if the conversation note is renamed.

Quick Chat saves chats as notes the same way Copilot Chat does. See [Save chats as notes](saved-chats.md#save-chats-as-notes).

## Chat settings

Click the gear above the message box to choose a **System prompt** for the current chat or go back to the default. These settings do not configure Copilot Chat, which reads `AGENTS.md` instead. See [Custom instructions](system-prompts.md).

## Quick Ask

For one question or rewrite without opening a chat pane, run **Quick Ask** from the command palette or the editor's **Copilot** menu. Quick Ask uses a Quick Chat model, not the model selected in Copilot Chat. See [Copilot Commands and Quick Ask](custom-commands.md#quick-ask).

## Related

- [Get started with your own API key or subscription](getting-started.md)
- [Copilot Chat](agent-mode-and-tools.md)
- [Copilot Commands and Quick Ask](custom-commands.md)
- [Context and mentions](context-and-mentions.md)
