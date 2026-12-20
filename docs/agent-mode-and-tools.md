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

Select the **Open Copilot Chat** ribbon icon or run **Open Copilot Chat window** from the command palette. From an open note, select the Copilot icon beside the note's view controls to open Copilot Chat with that note attached to your next message. If Copilot Chat is already open, the icon brings it into view; otherwise, it opens in the right sidebar. If the default agent is missing, outdated or not signed in, Copilot opens **Select your agent** with the reason and a **Configure** action. You can also choose another working agent and select **Start chat**. If an agent is still starting, wait for that launch to finish before starting another agent. **Configure** remains available while you wait. If you already have a chat open, Copilot keeps the conversation and your unsent draft visible and shows a warning above the chat.

An empty chat shows a fixed hint: "Ask anything • @ to add context • / for commands".

The chat groups consecutive tool calls and reasoning into a compact activity row. The row reports the total tool commands, distinct files read or edited, and recorded reasoning time. Open it to inspect every step.

After execution, OpenCode steps keep **Execute** and list the connector tools OpenCode reports, such as **Execute · Notion · Search**. A block that runs several tools lists each distinct tool once. Approval cards and steps without reported tool names show **Execute**; expand their details to inspect the code.

Copilot checks for updates in the background when the plugin loads, including when Obsidian starts. If a newer version is available, a notice offers **View release notes** once per release. This is remembered separately from dismissing the Copilot Chat home banner. You can keep using or close Obsidian while the check runs. Copilot reads the version from the published release’s manifest, and Settings and Copilot Chat share that check.

When a newer Copilot release is available, a card appears at the bottom of the Copilot Chat home. Select **See what’s new** to read the release notes, or dismiss the card for that release. If the release has a demo video, select its thumbnail to watch it.

The release notes open with the newest release. If you skipped earlier stable releases, their notes follow below it, newest first, so you can catch up on every change since your installed version. The dialog shows up to ten releases and leaves out prereleases. If GitHub’s release list can’t be loaded, only the newest release appears.

## Models, effort, and permissions

Each agent has its own model list. The models shown in one agent do not automatically appear in another.

- Set the model and effort used by new chats under **Settings → Copilot → Basic → Agents**.
- Use the controls beside the message box to change the model or effort for the current chat.
- Before the first message, choosing a model from another installed agent switches the chat to that agent. A chat opened with **Continue from here in a new chat** keeps its earlier messages, title and chat note when it switches. Once you send a message, the chat stays with its agent.
- **Effort** appears only when the selected agent and model support it. Higher effort can improve difficult reasoning but may take longer and use more of your account allowance.
- Models with effort controls always use a concrete effort. A supported saved effort is kept; otherwise Copilot chooses the lowest supported effort and updates the saved default. Models without effort controls omit effort. **Agent default** clears the saved model preference; the new chat shows the agent's model and its resolved effort.
- Reloading an agent keeps each open chat's model and effort. If that model is no longer enabled for the agent, or is still waiting for its API key, the chat falls back to your saved default, or to one of your enabled models.

The permission picker shows only choices supported by the current agent:

| Choice   | What it does                                                                                         |
| -------- | ---------------------------------------------------------------------------------------------------- |
| **Safe** | Allows edits under the agent's approval rules                                                        |
| **Plan** | Drafts a plan and waits for your approval before editing when the current agent supports this choice |
| **Auto** | Reduces approval prompts according to the current agent's automatic permission rule                  |

OpenCode supports **Safe** and **Auto**. Claude supports **Safe**, **Plan**, and **Auto**. Codex shows the choices supported by the installed adapter. Claude also has an **Auto mode permissions** setting that controls how much Auto may approve.

With Codex, **Safe** uses the adapter's **Ask for approval** preset. It can edit files in the working directory; the adapter asks before editing external files or using the internet. **Auto** uses automatic review within the same workspace-write sandbox, without enabling full access. **Plan** uses Auto's approval preset while Codex drafts a plan and waits for your approval. Once you approve it, Codex continues in **Auto** mode to implement the plan.

When Codex presents a plan, you can **Approve** it, **Reject** it, or type feedback in the plan card. Feedback starts a new chat turn so Codex can revise the plan; review the new proposal before approving it. If you ask Codex to save the plan to a note, approve the revised plan to let it create the note.

When an action needs approval, the chat displays a **Permission required** card with the proposed change or tool input. Choose one of the temporary or persistent allow or deny options offered by that agent. The one-time allow is highlighted. Hover an "always" option to see what it covers and how long it lasts: Claude names its rule and the settings file it saves to, and Codex and OpenCode say when they save a rule for later chats. Claude offers "Allow always" only when it has a rule to save. To review or remove the rules Claude, Codex, or OpenCode saved, open that agent's tab in Copilot settings and select **Edit approved rules**. A Codex chat that is already open keeps a removed rule until you start a new chat. **Stop** cancels the agent's unanswered requests. A running subagent's requests stay open.

Approved rules can be shared with other chats using the same agent settings file or project. For file-backed rules, a removed rule stays on the approved-rules page, crossed out, with **Undo** until you leave the page. A restoration preserves other changes made since removal. If the file cannot be safely updated, the rule's row shows an error and keeps Undo available to retry.

When Claude or Codex asks a set of questions, answer the current tab and select **Next**. Clicking an answer to a pick-one question moves to the next tab for you. On the final tab, **Submit** becomes available after every question has an answer. You can use the tabs to review or skip ahead. **Cancel** dismisses the entire request. If Codex withdraws or times out the question, its card disappears.

Codex can ask questions while the permission picker is on **Safe**, **Plan**, or **Auto**. You do not need to switch to Plan to answer a question.

OpenCode does not show question cards yet. If it asks a clarifying question in chat, answer in the message box.

Permission and question cards stay in a scrolling action area above the message box until you answer them, even while the response continues streaming.

Your vault or project is the agent's working directory, not a security sandbox. Auto or bypass permissions can reach other files and services available to the agent or your account. Use **Safe** for unfamiliar work and review persistent permissions carefully.

## Context and history

Each chat keeps its own history, draft, attachments, and queued follow-ups.

- Select **New chat** or **Back** to return home. If you left a first message unsent on the home screen, it will be there when you return. The chat you left can keep working. Choose **Chats** at the top right to switch chats without going home. The count shows how many other chats need you.
- In **Chats**, a highlight marks your open chat. Under **Recent**, each card shows up to two lines of the latest message. Your question stays visible until the reply starts. If you stop a reply, any text that arrived stays in the preview. If your chat is older than the others, it shows last under **Recent**. When the chats don't fit, the list scrolls and **All chats** stays at the bottom. Select a preview to open that chat.
- The home lists chats that need you first, followed by **Pinned** and **Recent**. Recent chats have a message from the last 48 hours or an agent still responding. Each **Recent** chat shows up to two lines of its latest message, and older chats are under **All chats**. When the chats don't fit, they scroll under the message box. In a short pane, every chat shows its title alone. Picking a project or teammate for your next chat leaves this list unchanged.
- Select **Stop** to cancel the current turn. Messages the agent has not read yet return to the message box, with their notes, web pages, agent mentions, and images, so you can edit or resend them. They come before the current draft, and custom commands return as their expanded text. Subagents and background commands keep running; stop each one from the running-tasks list.
- Choose **All chats** to find older chats. Use **Search chats** to find a chat by name or **Filter chats** to narrow the list to a project or teammate. A long chat opens at its latest messages. Scroll up to load earlier ones.
- A new Codex chat starts with a title based on your first message. Copilot uses the short title Codex suggests as soon as it arrives, even while Codex is replying. If you choose **Rename**, Copilot keeps your title.
- Right-click a chat and choose **Pin chat** to keep it under **Pinned**. Choose **Unpin chat** to return it to its usual place. The pin is saved in the chat's Markdown note. Pinning a chat that has no note yet saves it as a note first, even when autosave is off.
- The bar above the message box holds **Save chat as note** (when autosave is off) and **More actions** (⋯). While background tasks run, the bar starts with a task count, such as **2 tasks running**. **More actions** has **Copy chat link**, **Add to bookmarks**, **Archive chat**, and **Report an issue**. **Copy chat link** and **Add to bookmarks** stay dimmed until you send the chat's first message.
- Hover a chat and select **Archive chat** to put it away. Choose **All chats** → **Archive** to open or unarchive it. For a busy chat, confirm **Stop and archive** to end its work. Sending a message restores an archived chat. A late reply leaves it archived.
- To archive or delete several chats at once in **All chats**, Shift-click to select every chat between two chats, or Cmd-click (Ctrl-click on Windows) to add or remove one chat. Right-click a selected chat and choose **Archive N chats** or **Delete N chats**, then confirm. Click a chat or press Esc to clear the selection.
- To bookmark the open chat in Obsidian's **Bookmarks** pane, select **More actions** above the message box and choose **Add to bookmarks**. To bookmark a chat without opening it, hover it in **All chats**, select **More actions** (or right-click the row), and choose **Add to bookmarks**. The bookmark uses the chat's title, and clicking it opens the chat in Copilot Chat. A chat that has no note yet is saved as one first, even when autosave is off. Choose **Remove from bookmarks** to remove it. Deleting the chat from **All chats** also removes its bookmark, while renaming the chat keeps the bookmark's title. While the **Bookmarks** core plugin is turned off, **Add to bookmarks** is dimmed, with an info icon explaining why. Selecting it opens **Settings → Core plugins** filtered to **Bookmarks** so you can turn it on.
- Select **More actions** above the message box and choose **Report an issue** to report a problem with the current chat, with its screenshot and agent details ready. See [Reporting from Copilot Chat](troubleshooting-and-faq.md#reporting-from-copilot-chat).
- Select **More actions** above the message box and choose **Copy chat link** to copy an `obsidian://` link to the current conversation. Paste it into another note to reopen the chat in the same vault. The link points to the conversation's Markdown note, so Copilot saves the note first if it does not exist yet, including when autosave is off. The link keeps working after the note is renamed. To copy a link without opening the chat, hover it in **All chats**, select **More actions**, and choose **Copy chat link**. A chat that has no note yet is saved as one first.
- To branch off from an earlier point, hover a reply and select **Continue from here in a new chat**. Copilot saves the chat as a note, saves the conversation up to that reply as a new chat note, even when autosave is off, and opens the new chat with the same title, agent, model and Project. The new chat shows that conversation as plain messages with their attached notes and images, without tool steps, and your first message there passes it to the agent, along with an instruction not to read the original chat's note, which holds the later messages. The original chat stays as it was. The option is hidden while the chat is responding.
- Properties you add to a chat note stay when Copilot saves the chat again. Copilot updates only the properties it manages, such as `backendId`, `sessionId`, `projectId`, `model`, `usage`, `carriedMessages`, `continuedFrom`, and `tags`.
- A spinner marks a chat while its agent is responding or a background task runs. To stop the agent, right-click the chat and choose **Shut down**. Copilot also shuts down idle chats after an hour, or sooner if more than five chats are loaded. It keeps chats with unsent drafts open. You can reopen a saved chat from **All chats**.
- Deleting a chat removes Copilot's chat note and its entry in Copilot's chat history. Claude Code, Codex, and OpenCode may keep their own copy of the conversation on your computer. Copilot does not delete or change those files, so you can still resume the chat in that agent's own tool. The confirmation and the notice after the delete both say this. Deleting an open chat closes it and stops any reply in progress.
- Add the active note, selected text, other notes, folders, a Copilot Web Viewer tab, or supported images. You can also mention a note with `[[Note title]]`.
- Hover the context ring beside the send controls to see how much of the model's context window is in use. The ring stays empty until the agent reports usage, and a stopped response keeps the last reported reading. If the connected account reports usage limits, the same panel shows the available limit and reset time.

You can send an image without adding text, for example when the agent asks for a screenshot. Choose a model that supports images.

Attachments apply to the next message. For instructions and context that should be reused, create a [Project](projects.md) or add rules to [`AGENTS.md`](system-prompts.md). See [Context and mentions](context-and-mentions.md) for every context option.

Uploaded images are embedded in saved conversation notes. Copilot stores the image files under `<Copilot folder>/copilot-conversations/attachments/`, not in your vault attachment folder, and saves each unique image once per conversation. Identical images in the same conversation reuse the saved attachment, including when it has been deleted. Later saves preserve attachment links updated by Obsidian or an attachment organizer; deleting a saved attachment leaves a missing image instead of recreating the file.

Type `/` to insert an enabled Skill or [Copilot command](custom-commands.md). For a quick question or rewrite beside the current selection, use [Quick Ask](custom-commands.md#quick-ask).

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

### When a reply stops early

A model can only write so much in one reply. When a reply runs out of room partway through a step, such as writing a long note, that step never runs. Its row shows as failed instead of spinning, and Copilot asks the agent once, in the same reply, to continue in smaller steps. Copilot never continues a turn you stopped or one the model refused, and it continues only once per message.

If the reply still stops early, it ends with a **Stopped early** notice that names the cause: the model hit its output limit, the agent hit its step limit, or the model's safety system stopped it. The last step may not have run. Send another message to continue.

A step cut short by **Stop** shows as stopped. Any other step the agent left unfinished when its turn ended shows as failed, including in chats you reopen from history.

## While the agent works

### Send a message

You can type and send while the agent works. The button beside the message box is **Stop** while the agent's reply runs and the box is empty. Otherwise it is **Send**. With Claude, the message waits above the message box under **The agent reads these at its next step**, then moves into the chat when the agent reads it. Select **Withdraw queued message** to take it back into the message box, or **Send now** to stop the agent's current reply so it reads every waiting message right away. Background subagents and commands keep running. With Codex and OpenCode, the message waits with **Sends when the agent finishes**.

### Background subagents and commands

Claude runs subagents and long commands in the background unless it needs to wait on one, so you can keep chatting. A task appears as soon as Claude starts launching it. When one finishes, Claude replies with its result on its own. The chat's spinner stays on until every subagent has finished and Claude has replied about it.

- Hover the task count above the message box, such as **2 tasks running**, to see each running task.
- Select a task, or its card in the chat, to open its view: a subagent's steps or a command's output. Select **Back to chat** or press Escape to return.
- Select **Stop task** on a task to end only that task. It turns on once the task starts.

## Review what a turn changed

When a turn finishes after the agent has edited your vault, a **Files changed** card closes that turn. It lists one row per note, with the number of added and removed lines, and a **new** or **deleted** badge for notes the agent created or removed. The card totals the changes in its header and scrolls when a turn touched many files. A subagent's edits show on a card in that subagent's view instead.

Select a row to open that note's before and after as a single tab. Removed text is struck through, added text is highlighted, and everything else reads as the note normally does, including the blank lines between paragraphs, so you can see the exact wording the agent changed without leaving Obsidian. Use **Open note** in its header to open the note itself and edit it there. Files that are not notes, such as canvases, are shown as a plain line-by-line comparison.

To undo part of a turn, hover over a stretch of changes and select **Revoke**. That stretch goes back to what the note said before the turn, and the rest of the note stays as it is. Revoke is unavailable for a stretch that you or a later turn edited after this turn, and for notes the agent created or deleted. The agent is not told about a revoke.

To undo everything the turn did to the note, select **Revoke all** in the tab's header. An edited note goes back to its text from before the turn, a note the agent created is deleted according to your **Files and links > Deleted files** setting, and a note the agent deleted is recreated. Revoke all is unavailable once you or a later turn edits the note, or, for a deleted note, once another file takes its place.

Select text in the tab to attach it to your next message. Removed and added words in the selection stay marked, so a question such as "why did you change this?" is about exactly that change.

In a long note, a narrow strip along the left edge of the tab shows where the changes are. The strip stands for the whole note, with one mark for each change at its position in the note: green where text was added, red where it was removed, and blue where both happened. Select a mark to jump to that change.

The header shows which change you are at, such as "1 of 6". Use the up and down arrows beside it to move to the previous or next change; moving past the last change returns to the first. The **Go to next change in file diff** and **Go to previous change in file diff** commands do the same, so you can assign them hotkeys in Obsidian's settings.

Selecting the same row again returns you to the tab that is already open. This review lasts until you close Obsidian or reload the plugin, which drops the cards and the diff tabs. Earlier turns show no card when you reopen a saved chat.

In a Project chat, the Project info menu beside the Project name lists every file the chat has changed so far. See [See what a chat changed](projects.md#see-what-a-chat-changed).

The card covers the notes an agent changed with its editing tools. Changes an agent makes by running a shell command, such as deleting a note with `rm`, are not listed. Treat the card as a review aid rather than a complete audit of the turn.

## Skills across agents

Type `/` to choose a skill, a saved set of instructions that works with every agent. See [Skills](skills.md).

## The running Obsidian app

While **Command line interface** is on in Obsidian's **Settings → General**, Claude Code, Codex, and OpenCode reach the running Obsidian app through Copilot's Obsidian CLI tool. Ask about open tabs, daily notes, typed properties, tasks, backlinks and unresolved links, or Bases results, or create a note from a template and rename notes with their links updated. There is no skill to turn on. Depending on the permission mode, the agent asks before each command. The tool refuses to reload Obsidian or turn off Copilot, because that would end the chat.

## Excalidraw drawings

While the Excalidraw plugin (2.29 or later) is enabled, Claude Code, Codex, and OpenCode read, draw, and edit Excalidraw drawings through Copilot's Excalidraw tools. The Excalidraw plugin builds each drawing, so labels stay inside their shapes and arrows stay attached when you move a shape. There is no skill to turn on.

- Ask for a diagram, flowchart or chart, for example "Draw a diagram of the steps in [[Release process]]". The agent draws it in Excalidraw and embeds it in the note it belongs to. Ask for a Mermaid diagram or a canvas to get that instead. Creating a drawing never overwrites an existing file.
- Select shapes in an open drawing to point the agent at them, for example "make these red". The selection is attached to your next message, like selected text. Clicking empty canvas removes it.
- When the agent edits a drawing, Obsidian opens it in a tab and saves each change.
- After drawing or editing, the agent looks at a picture of the result and fixes overlaps before it answers.
- In the chat, a Copilot card marks each drawing the agent draws, edits or reads. Click the drawing's name to open it.
- Codex asks you to approve each change to a drawing unless the chat is in **Auto**.

## Outside services

Agents can use Notion, Linear, Jira and more through [Connectors](connectors.md). OpenCode calls connected tools individually, so each step and permission request names its tool. Native OpenCode code execution still uses Execute.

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

You can also get [a sound when an agent finishes](agents.md#get-a-sound-when-an-agent-finishes) and choose [how chats are saved](saved-chats.md).

## Applying a settings change

Agents read their configuration when they start: API keys, enabled models, instructions, skills, and connectors. A change you make while a chat is open does not reach the agent already running. The chat says so with a **settings changed** notice and a **Reload** action, and the chat keeps working in the meantime.

The notice names the agent that needs to reload. Changing Claude's enabled models does not ask you to reload OpenCode. Settings an agent can apply without restarting do not need a reload notice.

Choose **Reload** when you want the change to take effect. The agent restarts and reopens every chat using that agent, keeping each chat’s history and anything you had typed but not sent. During a running turn the reload waits for that turn to finish. If the agent cannot reopen a conversation, Copilot starts a fresh chat and the old one remains under **All chats**. If a chat failed to start, correct its settings and choose **Retry** to apply them.

Turning on Self-Host Mode never waits: it restarts the agent straight away, so no later step in the conversation can browse outside the new boundary. Changes to Miyo's **Search scope**, the Miyo folders ticked under **Current vault**, **Maximum results** and **Search variants** apply to the agent's next search, with no reload.

## Related

- [Set up your agents](agents.md)
- [Models, effort and permissions](models-and-parameters.md)
- [Skills](skills.md)
- [Projects](projects.md)
- [Connectors](connectors.md)
- [Custom instructions](system-prompts.md)
- [Copilot Commands and Quick Ask](custom-commands.md)
- [Plans and privacy](copilot-plus-and-self-host.md)
