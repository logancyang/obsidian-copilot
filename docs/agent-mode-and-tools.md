# Copilot Chat

Copilot Chat is where an AI agent works in your vault with you. It reads your notes, uses tools and changes files with your permission, and you can follow each step. It runs on desktop.

New here? Start with [Get started with Copilot Plus](plus-getting-started.md) if you have a license, or [Get started with your own API key or subscription](getting-started.md).

## Copilot Chat or Quick Chat?

|                                                | Copilot Chat                                             | Quick Chat                                                                               |
| ---------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Best for**                                   | Work with several steps, or work that changes your notes | A quick question or rewrite                                                              |
| **Who answers**                                | An agent: OpenCode, Claude or Codex                      | A chat model                                                                             |
| **Can change your notes**                      | Yes, with your approval                                  | Only in **Copilot Plus** mode, and you review each edit first                            |
| **Teammates, projects, skills and connectors** | Yes                                                      | No                                                                                       |
| **Works on**                                   | Desktop                                                  | Desktop and mobile                                                                       |
| **Open it with**                               | The Copilot icon in the ribbon                           | **Open Copilot Quick Chat window** in the command palette, or the Copilot icon on mobile |

Not sure? Use Copilot Chat on desktop and [Quick Chat](chat-interface.md) on mobile.

## Choose an agent

OpenCode, Claude or Codex does the work. OpenCode is the best start for most people. [Set up your agents](agents.md) covers each one.

## Start a chat

1. Click the **Open Copilot Chat** ribbon icon, or run **Open Copilot Chat window** from the command palette. Copilot Chat opens in the right sidebar, or comes into view if it is already open.
2. To ask about the note you're reading, click the Copilot icon beside the note's view controls instead. The note is attached to your next message.
3. Type your message. Type `@` to add context or `/` for skills and commands.
4. Press Enter to send, or the key you chose under **Send shortcut**.

If your default agent can't start, Copilot opens **Select your agent**. See [Copilot Chat opens Select your agent](troubleshooting-and-faq.md#copilot-chat-opens-select-your-agent).

When a new Copilot release is out, a card on the Copilot Chat home offers **See what’s new**, with the notes for every stable release since yours, newest first, up to ten.

## Follow the agent's work

The chat groups consecutive tool calls and reasoning into a compact activity row. The row reports the total tool commands, distinct files read or edited, and recorded reasoning time. Open it to inspect every step.

OpenCode steps name the connector tools they ran, such as **Execute · Notion · Search**. A block that runs several tools lists each distinct tool once. Approval cards and steps without reported tool names show **Execute**; expand their details to inspect the code.

### When a reply stops early

A model can only write so much in one reply. When a reply runs out of room partway through a step, such as writing a long note, that step never runs. Its row shows as failed instead of spinning, and Copilot asks the agent once, in the same reply, to continue in smaller steps. Copilot never continues a turn you stopped or one the model refused, and it continues only once per message.

If the reply still stops early, it ends with a **Stopped early** notice that names the cause: the model hit its output limit, the agent hit its step limit, or the model's safety system stopped it. The last step may not have run. Send another message to continue.

A step cut short by **Stop** shows as stopped. Any other step the agent left unfinished when its turn ended shows as failed, including in chats you reopen from history.

## While the agent works

### Send a message

You can type and send while the agent works. The button beside the message box is **Stop** while the agent's reply runs and the box is empty. Otherwise it is **Send**. With Claude, the message waits above the message box under **The agent reads these at its next step**, then moves into the chat when the agent reads it. Select **Withdraw queued message** to take it back into the message box, or **Send now** to stop the agent's current reply so it reads every waiting message right away. Background subagents and commands keep running. With Codex and OpenCode, the message waits with **Sends when the agent finishes**.

### Stop the agent

Select **Stop** to cancel the current turn. Messages the agent has not read yet return to the message box, with their notes, web pages, agent mentions and images, so you can edit or resend them. They come before the current draft, and custom commands return as their expanded text. Subagents and background commands keep running; stop each one from the running-tasks list.

### Background subagents and commands

Claude runs subagents and long commands in the background unless it needs to wait on one, so you can keep chatting. A task appears as soon as Claude starts launching it. When one finishes, Claude replies with its result on its own. The chat's spinner stays on until every subagent has finished and Claude has replied about it.

- Hover the task count above the message box, such as **2 tasks running**, to see each running task.
- Select a task, or its card in the chat, to open its view: a subagent's steps or a command's output. Select **Back to chat** or press Escape to return.
- Select **Stop task** on a task to end only that task. It turns on once the task starts.

## Add context

- Add the active note, selected text, other notes, folders, a Copilot Web Viewer tab, or supported images. You can also mention a note with `[[Note title]]`.
- Attachments apply to the next message. For instructions and context to reuse, create a [Project](projects.md) or add rules to [`AGENTS.md`](system-prompts.md). See [Context and mentions](context-and-mentions.md) for every context option.
- You can send an image without text, for example when the agent asks for a screenshot. Choose a model that supports images.
- Type `/` to insert an enabled Skill or [Copilot command](custom-commands.md). For a quick question or rewrite beside the current selection, use [Quick Ask](custom-commands.md#quick-ask).
- Hover the context ring beside the send controls to see how much of the model's context window is in use. The ring stays empty until the agent reports usage, and a stopped response keeps the last reported reading. If the connected account reports usage limits, the same panel shows the available limit and reset time.

## Choose a model and permissions

Use the controls beside the message box to change the model, effort or permissions for the current chat.

- [Choose models and effort](models-and-parameters.md): each agent's model list, defaults for new chats and effort levels.
- [Permissions: Safe, Plan and Auto](permissions.md): what the agent may do without asking, approval cards, question cards and the rules you always allow.

## Manage your chats

Each chat keeps its own history, draft, attachments and queued follow-ups. Select **Chats** at the top right to switch chats, and **All chats** to find older ones. See [Find, pin, archive and save chats](saved-chats.md) to rename, pin, archive, bookmark, link, branch, shut down, delete and save chats.

To report a problem with the current chat, select **More actions** (⋯) above the message box and choose **Report an issue**. See [Reporting from Copilot Chat](troubleshooting-and-faq.md#reporting-from-copilot-chat).

## Find and compact long chats

### Find text in a chat

Press Cmd+F (Ctrl+F on Windows and Linux) in Copilot Chat, or run **Find in chat** from the command palette, to search the open chat. A bar slides down over the chat’s top bar and every match is highlighted as you type. The bar shows which match you are on, such as **3 of 12**, starting at the newest one.

- Press Enter or select **Next match** to go down, and Shift+Enter or **Previous match** to go up. The chat scrolls to the current match, loading older messages when it needs to.
- Find searches the text of messages. It doesn't search inside collapsed tool, activity, or reasoning rows.
- Press Escape or select **Close find** to close the bar and bring back the chat’s top bar. Cmd+F opens the bar again with your last search.

### Compact a long chat

When a conversation grows long, choose **/compact** at the start of an empty message to have the agent summarize it and free up room in its context window. The `/` menu offers **/compact** only at the start of a message, and it replaces any Skill or command named exactly `compact`. Anything you type after `/compact` is sent with it, so an agent that accepts compaction instructions, such as Claude, can use them.

- Attached notes, web pages, images, and agent mentions are not sent with `/compact`. Project context waits for your next regular message.
- A queued `/compact` runs as its own turn instead of joining other queued messages. If you stop the current turn, the other queued messages return to the message box without it.

Agents also compact on their own when the context window fills up. Either way, the chat shows the progress in line with the conversation:

| Status                                                       | Meaning                                                                                              |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| **Compacting conversation…**                                 | The agent is summarizing the chat after **/compact**                                                 |
| **Context is full, compacting…**                             | The agent started compacting on its own                                                              |
| **Context compacted** or **Context compacted automatically** | The summary is done. When the agent reports them, the token counts before and after follow the label |
| **Couldn't compact**                                         | Compaction failed. The reason appears with the row or below it                                       |
| **Compaction cancelled**                                     | You stopped the turn before compaction finished                                                      |
| **Nothing to compact yet**                                   | The chat is too short to summarize                                                                   |

When a finished compaction reports its new size, the context ring drops to that size instead of keeping the reading from before it.

Reopening a Codex or OpenCode chat from chat history shows its past compactions again, each in the place it happened. A compaction that never finished shows as **Compaction cancelled**. Reopening does not change the context ring.

## Review and undo changes

When a turn edits your vault, a **Files changed** card lists each note the agent changed. Open a note's changes, then **Revoke** a stretch or **Revoke all**. See [Review and undo agent changes](review-changes.md).

## Skills across agents

Type `/` to choose a skill, a saved set of instructions that works with every agent. See [Skills](skills.md).

## The running Obsidian app

While **Command line interface** is on in Obsidian's **Settings → General**, Claude Code, Codex, and OpenCode reach the running Obsidian app through Copilot's Obsidian CLI tool. Ask about open tabs, daily notes, typed properties, tasks, backlinks and unresolved links, or Bases results, or create a note from a template and rename notes with their links updated. There is no skill to turn on. Depending on the permission mode, the agent asks before each command. The tool refuses to reload Obsidian or turn off Copilot, because that would end the chat.

The CLI stops if either its normal output or error output exceeds 1 MiB. Copilot reports that limit without sending an incomplete result to the agent. Even when the command finishes, Copilot shortens results over 32,000 bytes. If you hit either limit, ask for fewer results or shorter excerpts, or ask the agent to read individual notes using its file tools.

## Excalidraw drawings

While the Excalidraw plugin (2.29 or later) is enabled, Claude Code, Codex, and OpenCode read, draw, and edit Excalidraw drawings through Copilot's Excalidraw tools. The Excalidraw plugin builds each drawing, so labels stay inside their shapes and arrows stay attached when you move a shape. There is no skill to turn on.

- Ask for a diagram, flowchart or chart, for example "Draw a diagram of the steps in [[Release process]]". The agent draws it in Excalidraw and embeds it in the note it belongs to. Ask for a Mermaid diagram or a canvas to get that instead. Creating a drawing never overwrites an existing file.
- Select shapes in an open drawing to point the agent at them, for example "make these red". The selection is attached to your next message, like selected text. Clicking empty canvas removes it.
- When the agent edits a drawing, Obsidian opens it in a tab and saves each change.
- After drawing or editing, the agent looks at a picture of the result and fixes overlaps before it answers.
- In the chat, a Copilot card marks each drawing the agent draws, edits or reads. Click the drawing's name to open it.
- Codex asks you to approve each change to a drawing unless the chat is in **Auto**. See [Permissions](permissions.md).

## Outside services

Agents can use Notion, Linear, Jira and more through [Connectors](connectors.md). OpenCode calls connected tools individually, so each step and permission request names its tool.

## Make it yours

These are under **Settings → Copilot → Basic → General**, unless noted:

| Setting                                        | Default          | What it does                                                                                                                |
| ---------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Open plugin in**                             | **Sidebar view** | Opens Copilot in the sidebar or as an **Editor** tab.                                                                       |
| **Send shortcut**                              | **Enter**        | Sends with **Enter** or **Shift + Enter**. If it doesn't work, check **Obsidian Settings → Hotkeys** for a conflict.        |
| **Auto-attach active note**                    | On               | Attaches the open note to each new chat. See [Context and mentions](context-and-mentions.md#active-note-and-selected-text). |
| **Note selection toolbar**                     | On               | Shows **Add to chat** when you select text in a note or PDF.                                                                |
| **Enable tab management** under **Advanced**   | Off              | Shows a tab for each chat you open. Closing a tab never stops or deletes the chat.                                          |
| Hotkeys, under **Obsidian Settings → Hotkeys** | None             | Give **Open Copilot Chat window**, **Add note selection to chat** or **Find in chat** a key of your own.                    |

You can also get [a sound when an agent finishes](agents.md#get-a-sound-when-an-agent-finishes) and choose [how chats are saved](saved-chats.md#save-chats-as-notes).

## Applying a settings change

Agents read their configuration when they start: API keys, enabled models, instructions, skills, and connectors. A change you make while a chat is open does not reach the agent already running. The chat says so with a **settings changed** notice and a **Reload** action, and the chat keeps working in the meantime.

The notice names the agent that needs to reload. Changing Claude's enabled models does not ask you to reload OpenCode. Settings an agent can apply without restarting do not need a reload notice.

Choose **Reload** when you want the change to take effect. The agent restarts and reopens every chat using that agent, keeping each chat’s history and anything you had typed but not sent. During a running turn the reload waits for that turn to finish. If the agent cannot reopen a conversation, Copilot starts a fresh chat and the old one remains under **All chats**. If a chat failed to start, correct its settings and choose **Retry** to apply them.

Turning on Self-Host Mode never waits: it restarts the agent straight away, so no later step in the conversation can browse outside the new boundary. Changes to Miyo's **Search scope**, the Miyo folders ticked under **Current vault**, **Maximum results** and **Search variants** apply to the agent's next search, with no reload.

## Related

- [Set up your agents](agents.md)
- [Choose models and effort](models-and-parameters.md)
- [Permissions: Safe, Plan and Auto](permissions.md)
- [Review and undo agent changes](review-changes.md)
- [Find, pin, archive and save chats](saved-chats.md)
- [Skills](skills.md)
- [Projects](projects.md)
- [Connectors](connectors.md)
- [Custom instructions](system-prompts.md)
- [Copilot Commands and Quick Ask](custom-commands.md)
- [Plans and privacy](copilot-plus-and-self-host.md)
