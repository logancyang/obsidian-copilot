# Skills

A skill is a saved set of instructions your agents can follow, such as "review a draft" or "write a release note". Set it up once and use it with OpenCode, Claude and Codex.

Skills work in Copilot Chat on desktop. Your own skills are free.

## Use a skill

Type `/` in Copilot Chat and choose the skill, or describe the task and let the agent pick one.

## Choose which agents can use it

1. Open **Settings → Copilot → Skills**.
2. Click the OpenCode, Claude or Codex icon on the skill's row to turn it on or off for that agent.
3. If an open chat shows **settings changed**, click **Reload**.

An agent you haven't [set up](agents.md) shows as off.

![The Skills settings, with one personal skill and the built-in skills turned on for OpenCode and Claude](https://images.brevilabs.com/newsletters/copilot-docs/skills/choose-agents-39b26a9e.png)

## Built-in skills

Copilot includes these skills and keeps them up to date. You can read them but not edit them.

| Skill                                         | What it does                                                  | Requires | On from the start |
| --------------------------------------------- | ------------------------------------------------------------- | -------- | ----------------- |
| **copilot-web-search**, **copilot-web-fetch** | [Search the web and read pages](premium-web-search.md)        | Plus     | No                |
| **copilot-youtube-transcript**                | [Read YouTube videos](youtube.md)                             | Plus     | Yes               |
| **copilot-fetch-x**                           | [Read X posts](x-posts.md)                                    | Plus     | Yes               |
| **obsidian-markdown**                         | Write links, callouts, embeds and properties the Obsidian way | Nothing  | Yes               |
| **obsidian-bases**                            | Create and edit Bases                                         | Nothing  | Yes               |
| **json-canvas**                               | Create and edit canvases                                      | Nothing  | OpenCode only     |

To turn one off for every agent, click **⋮**, then **Disable skill**. Copilot remembers your choice after updates.

Copilot replaces a built-in skill's whole folder when it updates or removes it, so keep your own files somewhere else.

## Add your own skill

1. Put a folder with a `SKILL.md` file in `copilot/skills/`.
2. In **Settings → Copilot → Skills**, find it under **Your skills**.
3. Click the icon of each agent that should use it. New skills start off.

For example, `copilot/skills/weekly-review/SKILL.md`:

```markdown
---
name: weekly-review
description: Sum up the week from my daily notes and list what is still open. Use when I ask for a weekly review.
---

1. Read the daily notes from the last seven days.
2. List what got done, grouped by project.
3. List open tasks, with a link to the note each one comes from.
4. Suggest three priorities for next week.
```

If you changed the [Copilot folder](saved-chats.md#change-the-copilot-folder), use the `skills` folder inside it. Copilot also finds skills in `.opencode/skills/`, `.claude/skills/` and `.agents/skills/`.

Each skill's menu has:

- **Edit SKILL.md** to change the instructions.
- **Properties…** to change the name, description and allowed tools. The name is what you type after `/`: lowercase letters, numbers and single hyphens, up to 64 characters. The description tells agents when to use the skill, so it's required.
- **Reveal in vault** to find the folder.
- **Delete…** to remove the skill from every agent. There is no undo.
- **Migrate to shared folder** when the same skill sits in several agents' folders. It keeps one copy and links it to each agent.

For Claude only, **Properties…** also has **Model override**, **Don't let Claude invoke this on its own** and **Hide from slash menu**.

## Fix a skill that doesn't load

A dot on the **Skills** tab means a skill couldn't load.

1. Click **View details** to see the file and the problem.
2. Click **Fix with agent** to open a chat with the details filled in, or **Fix all with agent** for several.
3. Check the message and press **Enter**.

You can also click **Open SKILL.md** and fix it yourself.

## Fix a skill missing from one agent

Copilot links shared skills into each agent's folder.

- **Windows blocks the link:** turn on **Windows Settings → Privacy & security → For developers → Developer Mode**, then turn the skill off and on for that agent.
- **OneDrive, iCloud or Dropbox replaced the link:** turn the skill off and on for that agent.

## Skill or command?

Use a skill for a process an agent should follow, with supporting files if needed. Use a [command](custom-commands.md) for a short prompt you run again, also from the editor and in Quick Chat.

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [Custom instructions](system-prompts.md)
- [Copilot Commands and Quick Ask](custom-commands.md)
