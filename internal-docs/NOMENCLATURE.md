# Nomenclature

The words Copilot shows users. Each concept has one plain name; use it in UI labels, tooltips, notices, errors, and user docs. Code identifiers, setting keys, IDs, logs, and anything persisted keep their internal names.

| Concept                                                     | Use                                                            | Never show users                      |
| ----------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------- |
| One conversation with an agent                              | chat                                                           | session, conversation                 |
| The chat screen                                             | chat (Copilot Chat in command and view names)                  | Agent Chat, Agent Mode                |
| Claude, Codex, OpenCode                                     | agent; the product's name where a teammate is also meant       | backend, coding agent                 |
| The feature that lets the user make their own teammates     | Copilot Teammates, with a singular verb                        | custom agents, Copilot Teammate       |
| One the user made                                           | teammate                                                       | agent, custom agent                   |
| A chat with no teammate picked                              | Copilot                                                        | plain Copilot chat, Classic agent     |
| Asking a teammate from a chat                               | `@`, `Asking`, `Messaged`, `Message from`                      | relay, run, hidden chat, fan-out      |
| What a teammate reads at the start of every chat            | instruction                                                    | instructions file, prompt, persona    |
| What a teammate keeps from the user's corrections           | memory, rule, `remembered`                                     | save row, saved memory                |
| A teammate's picture, its line under the name, its page     | face, title, profile                                           | avatar, subtitle                      |
| Everything an agent says between two of the user's messages | response                                                       | turn, run                             |
| A teammate whose model can't run on this device             | Needs setup                                                    | setup-locked                          |
| Whether the user has the feature                            | a valid Plus license; only available for Plus users; Plus only | entitlement, license feature          |
| The agent picker in settings                                | Default agent                                                  | Default backend                       |
| OpenCode                                                    | OpenCode                                                       | opencode, Opencode                    |
| An agent's install                                          | installation                                                   | binary                                |
| The debug log                                               | Agent activity log                                             | frame log, Agent Mode activity log    |
| Where failure details are                                   | the Copilot log                                                | console                               |
| Getting a newer version of an agent or of Copilot           | update                                                         | upgrade                               |
| A failed reply                                              | `<agent>` ran into a problem                                   | session error, backend error          |
| An agent that quits                                         | `<agent>` stopped unexpectedly                                 | backend exited                        |
| Stopping a chat's agent from a chat list                    | Shut down                                                      | Close chat, Close session, Stop agent |
| A chat whose agent is running                               | Running                                                        | Session open, Session live            |
| A chat whose agent is replying                              | Responding                                                     | Running                               |
| A chat with a reply, request or failure not yet seen        | unread                                                         | unseen, new, notification             |
| Custom commands                                             | command, Add command, Slash menu, Right-click                  | Cmd, Add Cmd, Slash Cmd, In Menu      |
| Saved chats                                                 | chat note                                                      | conversation                          |
| Attaching text selected in a chat to the next message       | Quote; Comment for a quote with the user's reply               | Add to context, selection, excerpt    |
| The Add to chat and Quick Ask buttons over note text        | Note selection toolbar                                         | tooltip, pill, popover                |
| Notes, folders, and other items a project uses as context   | link, Linked, Link context, Unlink                             | inclusion, context source             |
| The command-palette dialog that finds notes                 | Copilot search; Open Copilot search for the command            | Search notes with Miyo                |
| The settings tab with every Plus feature and its switch     | Plus tab; Plus settings in a link to it                        | paid tools, Plus features page        |
| Agents searching the web and reading pages through Copilot  | Premium web search                                             | copilot-web-search, web skill         |
| Scoring Copilot search's note matches to put the best first | AI boost search; AI boost on its button in Copilot search      | rerank, boost mode                    |
| A read chat kept with those that need you while it waits    | AI chat status; waiting on you                                 | attention judge, flagged session      |

## Rules

- Labels use sentence case: `Add command`, not `Add Command`.
- Say what happened in the user's terms. No internal class, API, or protocol names in messages.
- A new user-visible concept gets a row here in the same change that names it.
- "Upgrade" means moving to a paid plan, and nothing else. Users who read "upgrade" think Copilot is asking them to pay, so getting a newer version is always "update".
