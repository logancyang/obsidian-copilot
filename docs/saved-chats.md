# Saved chats and the Copilot folder

Copilot saves your chats as Markdown notes in your vault, so you can search, link and back them up like any other note.

## Save chats as notes

**Autosave chats as Markdown** is on by default. Copilot writes each chat to `copilot/copilot-conversations/` after every message and reply.

To save only the chats you choose, turn it off under **Settings → Copilot → Basic → Saving chats**. Then use **Save chat as note** in the chat you want to keep. These also save a note when you use them: **Copy chat link**, **Add to bookmarks**, **Pin chat** and **Continue from here in a new chat**.

With autosave off, your chats still appear in **All chats**. Copilot keeps their titles and a short preview of the last message on this device.

Images you send are saved in an `attachments` folder beside your chats. If you delete one, it stays deleted.

## Name chat notes

Under **Saving chats**, click **Advanced**, edit **Chat note name template** and click **Apply**. The default is `{$topic}@{$date}_{$time}`. Keep all three parts, and don't use `\ / : * ? " < > |` in the rest of the name.

You can add your own properties to a chat note. Copilot keeps them when it saves again.

## Delete a chat

Deleting a chat removes its note and its place in **All chats**. Claude Code, Codex and OpenCode may keep their own copy on your computer.

## Change the Copilot folder

Copilot keeps its files in one folder, `copilot` by default:

| Folder                   | What's inside                                                               |
| ------------------------ | --------------------------------------------------------------------------- |
| `copilot-conversations`  | Saved chats                                                                 |
| `copilot-custom-prompts` | [Commands](custom-commands.md)                                              |
| `projects`               | [Projects](projects.md)                                                     |
| `skills`                 | [Skills](skills.md)                                                         |
| `teammates`              | [Copilot Teammates](copilot-teammates.md)                                   |
| `system-prompts`         | Saved [Quick Chat prompts](system-prompts.md#optional-quick-chat-overrides) |

To use another folder:

1. Open **Settings → Copilot → Basic → General**.
2. Enter a name under **Copilot folder location** and click **Apply**. The name can't start with a dot.
3. Move your existing files to the new folder. Copilot doesn't move them for you.

Copilot search skips everything in the Copilot folder except `projects`. If you use Miyo, set the same exclusions for the new folder there.

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [Quick Chat](chat-interface.md)
- [Copilot search](copilot-search.md)
