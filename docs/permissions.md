# Permissions: Safe, Plan and Auto

The permission picker beside the message box in [Copilot Chat](agent-mode-and-tools.md) sets what the agent may do without asking you. It shows only the choices the current agent supports.

## Choose Safe, Plan or Auto

| Choice   | What it does                                                       |
| -------- | ------------------------------------------------------------------ |
| **Safe** | The agent edits under its normal approval rules                    |
| **Plan** | The agent drafts a plan and waits for your approval before editing |
| **Auto** | The agent asks less often, under its own automatic permission rule |

| Agent        | Choices                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| **OpenCode** | **Safe** and **Auto**. **Plan** is not available.                                                                              |
| **Claude**   | **Safe**, **Plan** and **Auto**. [**Auto mode permissions**](#set-what-claude-may-do-in-auto) controls how much Auto approves. |
| **Codex**    | Whichever of **Safe**, **Plan** and **Auto** the installed adapter supports.                                                   |

Quick Chat has no permission picker. In **Copilot Plus** mode, you review each edit Quick Chat proposes before it lands.

### Safe, Plan and Auto in Codex

- **Safe** uses the adapter's **Ask for approval** preset. Codex can edit files in the working directory, and asks before editing files outside it or using the internet.
- **Auto** uses automatic review inside the same workspace-write sandbox. It does not turn on full access.
- **Plan** uses Auto's approval preset while Codex drafts a plan and waits for you. Once you approve the plan, Codex carries it out in **Auto**.

Codex asks you to approve each change to an Excalidraw drawing unless the chat is in **Auto**.

## Set what Claude may do in Auto

**Auto mode permissions** in the **Claude** tab under **Settings → Copilot → Basic → Agents** sets what Claude may do without asking while the chat is in **Auto**:

| Option                 | What Claude does without asking                      |
| ---------------------- | ---------------------------------------------------- |
| **Auto** (default)     | Judges each request and still asks about risky ones  |
| **Accept edits**       | Approves file edits only                             |
| **Bypass permissions** | Skips every check. Use it only in a vault you trust. |

## Approve or deny a request

When an action needs your approval, the chat shows a **Permission required** card with the proposed change or tool input.

1. Review the change or input on the card.
2. Choose one of the allow or deny options the agent offers. The one-time allow is highlighted.
3. To allow the same action in later requests, choose an "always" option. Hover it first to see what it covers and how long it lasts: Claude names its rule and the settings file it saves to, and Codex and OpenCode say when they save a rule for later chats. Claude offers "Allow always" only when it has a rule to save.

Permission cards and question cards stay in a scrolling area above the message box until you answer them, even while the reply keeps streaming. **Stop** cancels the agent's unanswered requests. A running subagent's requests stay open.

With OpenCode, each step and permission request names the connector tool it calls. OpenCode's own code execution shows **Execute**; expand the card's details to read the code.

## Approve a Codex plan

When Codex presents a plan, choose **Approve** or **Reject**, or type feedback in the plan card. Feedback starts a new turn so Codex can revise the plan; review the new plan before you approve it. If you ask Codex to save the plan to a note, approve the revised plan to let it create the note.

## Answer an agent's questions

When Claude or Codex asks a set of questions, a **Question for you** card shows one tab per question.

1. Answer the current tab and select **Next**. Clicking an answer to a pick-one question moves to the next tab for you.
2. Use the tabs to review or skip ahead.
3. On the final tab, select **Submit**. It turns on once every question has an answer.

**Cancel** dismisses the whole request. If Codex withdraws the question or it times out, its card disappears. Codex can ask questions in **Safe**, **Plan** or **Auto**; you don't need to switch to Plan to answer.

OpenCode doesn't show question cards. If it asks a clarifying question in the chat, answer in the message box.

## Review what you always allow

When you choose an "always" option, the agent saves a rule and stops asking for that action. The rule can apply to other chats that use the same agent settings file or project.

To take a rule back:

1. Open **Settings → Copilot → Basic → Agents** and select the agent's tab (Claude, Codex or OpenCode).
2. Select **Edit approved rules**.
3. Select **Remove** beside the rule.

A removed rule stays on the page, crossed out, with **Undo** until you leave the page. **Undo** keeps any other changes made to the rules since you removed it. If Copilot can't safely update the rules file, the rule's row shows an error and keeps **Undo** available to retry.

A Codex chat that is already open keeps a removed rule. Start a new chat for the removal to apply.

## Your vault is not a sandbox

Your vault or project is the agent's working directory, not a security sandbox. **Auto** and **Bypass permissions** can reach other files and services the agent or your account can reach. Use **Safe** for unfamiliar work, and review every "always" rule before you save it.

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [Set up your agents](agents.md)
- [Review and undo agent changes](review-changes.md)
- [Choose models and effort](models-and-parameters.md)
