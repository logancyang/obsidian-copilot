# Copilot feature map

A behavior-level inventory of Copilot Chat, one file per part of the screen a user can point at. Agents use it to decide what to drive and what evidence counts; humans use it as the regression checklist. To add or change an entry, follow [`FEATURE_MAP_GUIDE.md`](../FEATURE_MAP_GUIDE.md).

The map holds what has been mapped so far, not everything the product does. An entry's sub-features can miss capabilities. When a change touches behavior the map does not describe, drive that behavior too, and add it to the entry.

## Baseline

- This working tree's build is deployed into your own scratch vault, per [`TESTING_GUIDE.md`](../TESTING_GUIDE.md), "End-to-end testing". Never drive a vault you did not create for this run.
- Copilot Chat is open, its agent has finished starting, and `All chats` lists at least two past chats.
- Find controls by their visible name or tooltip, within the pane under test.
- Replies stream. Wait for the reply to finish, not for a fixed time.
- "Sent a message" means a message sent since Obsidian started.

## Proof and skip reporting

The feature file a change touches defines its coverage set. Also drive every journey in [`multi-surface-journeys.md`](multi-surface-journeys.md) whose `Touches:` line names a feature the change affects.

- Walk the entries as the base branch has them, per [`FEATURE_MAP_GUIDE.md`](../FEATURE_MAP_GUIDE.md), "Testing a change against the map".
- Exercise every entry point and every path the change can affect.
- Record the action and the resulting screen, not only the final one.
- A chat's agent is running when `More actions` on its row offers `Shut down`.
- When a path is unreachable, name it and what blocks it (license, OS, an agent not installed), then cover the closest path that remains.

## Start

- [copilot-home](copilot-home.md): start a chat, pick a teammate and project, switch chats and browse `All chats`.
- [copilot-search](copilot-search.md): search notes, chats, actions, teammates and projects. With Miyo connected, Plus users can turn on AI boost.
- [new-teammate-dialog](new-teammate-dialog.md): the `New teammate` dialog that makes a teammate.

## Chats

- [find-in-chat](find-in-chat.md): the bar that slides down over the chat’s top bar to find text in the open chat.
- [teammate-profile](teammate-profile.md): a teammate's page in the sidebar: its name, face and title, its two files, its model, a new chat with it, and Delete.
- [chat-rows](chat-rows.md): one chat in a list, wherever chats are listed.
- [chat-tabs](chat-tabs.md): optional tabs in Copilot Chat, one per opened chat, with `Enable tab management` (Advanced) on.
- [chat-controls](chat-controls.md): project files, Usage, tasks, saving and More actions above the chat input.

## Conversation

- [chat-input](chat-input.md): model, mode, and effort pickers, mentions, note context, images, send, stop.
- [queued-messages](queued-messages.md): messages queued while the agent works.
- [replies](replies.md): streaming text, reasoning, tool and activity cards, subagents, tasks.
- [asking-a-teammate](asking-a-teammate.md): `@` a teammate, the one line while it works, and its reply coming back.
- [permission-requests](permission-requests.md): `Permission required` cards that wait for the user to allow or deny a tool call.
- [agent-questions](agent-questions.md): `Question for you` cards that wait for the user's answer.
- [plan-proposals](plan-proposals.md): Plan mode cards to approve, reject, or redirect a plan.
- [status-and-error-cards](status-and-error-cards.md): agent status, settings changed, error, and feedback cards.
- [turn-diffs](turn-diffs.md): file changes per turn, Revoke.

## Projects and setup

- [projects](projects.md): create and pick a project, manage its files and link context in a chat.
- [relevant-notes](relevant-notes.md): Relevant Notes over the Copilot home and in its own pane.
- [builtin-skills](builtin-skills.md): bundled skills, Plus availability, and saved agent choices.
- [agent-setup](agent-setup.md): choose and install an agent, sign in, default model and effort.
- [report-issue](report-issue.md): the Report an issue flow.

## Notes

- [ai-slop-check](ai-slop-check.md): lines under the sentences of a note that sound like AI slop, with a slop score and a list of the marks in their own sidebar panel. Supporters only.

## Connectors

- [connectors-tab](connectors-tab.md): the Connectors tab in settings: connected services, their status, login, Reconnect, Disconnect.
- [browse-connectors](browse-connectors.md): every service Copilot can connect, with search, categories, and Connect.
- [custom-connectors](custom-connectors.md): servers added from a pasted config, their status, Edit, Turn off, Remove.
- [connector-tools-page](connector-tools-page.md): one service's tools, grouped Read only and Write, with search.
- [connector-cards](connector-cards.md): Connect and Reconnect cards the agent shows in the conversation.

## Multi-surface journeys

- [multi-surface-journeys](multi-surface-journeys.md): flows that cross features, added when testing the features one at a time misses a real problem.

## Entry contract

A feature file uses these four H2s, in order.

1. `Sub-features`
2. `How to get to it`
3. `Driving it`
4. `Gotchas`
