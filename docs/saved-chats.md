# Find, pin, archive and save chats

Every chat in [Copilot Chat](agent-mode-and-tools.md) keeps its own history, draft, attachments and queued follow-ups. Copilot saves chats as Markdown notes in your vault, so you can search, link and back them up like any other note.

## Switch between chats

- Select **New chat** or **Back** to return to the Copilot Chat home. A first message you left unsent on the home is still there when you return. The chat you left keeps working.
- Select **Chats** at the top right to switch chats without going home. Its count shows how many other chats need you.
- In **Chats**, a highlight marks your open chat. Under **Recent**, each card shows up to two lines of the latest message. Your question stays visible until the reply starts, and a stopped reply keeps the text that arrived. When the chats don't fit, the list scrolls and **All chats** stays at the bottom. Select a preview to open that chat.
- A long chat opens at its latest messages. Scroll up to load earlier ones.

### Chats on the Copilot Chat home

The home lists chats that need you first, then **Pinned** and **Recent**. **Recent** holds chats with a message from the last 48 hours or an agent still responding, each with up to two lines of its latest message. Older chats are under **All chats**.

- When the chats don't fit, they scroll under the message box. In a short pane, every chat shows its title alone.
- Picking a project or teammate for your next chat leaves the list unchanged.

### Find an older chat

Choose **All chats**. Use **Search chats** to find a chat by name, or **Filter chats** to narrow the list to a project or teammate.

## Rename a chat

Right-click a chat and choose **Rename**. A new Codex chat starts with a title based on your first message, then takes the short title Codex suggests as soon as it arrives, even while Codex is replying. A title you set with **Rename** is kept.

## Pin a chat

Right-click a chat and choose **Pin chat** to keep it under **Pinned**. Choose **Unpin chat** to return it to its usual place. The pin is saved in the chat's note, so pinning a chat that has no note yet saves it as a note first, even when autosave is off.

## Archive a chat

Hover a chat and select **Archive chat** to put it away. For a chat that is still working, confirm **Stop and archive** to end its work.

To open or unarchive an archived chat, choose **All chats** → **Archive**. Sending a message to an archived chat restores it. A late reply leaves it archived.

## Archive or delete several chats

In **All chats**:

1. Shift-click to select every chat between two chats, or Cmd-click (Ctrl-click on Windows) to add or remove one chat.
2. Right-click a selected chat and choose **Archive N chats** or **Delete N chats**.
3. Confirm.

Click a chat or press Esc to clear the selection.

## Bookmark a chat

Bookmarks put a chat in Obsidian's **Bookmarks** pane. Clicking the bookmark opens the chat in Copilot Chat.

- For the open chat, select **More actions** (⋯) above the message box and choose **Add to bookmarks**.
- For any chat, hover it in **All chats**, select **More actions** (or right-click the row), and choose **Add to bookmarks**.

Choose **Remove from bookmarks** to remove it. The bookmark uses the chat's title. Renaming the chat keeps the bookmark's title, and deleting the chat from **All chats** also removes its bookmark. A chat that has no note yet is saved as one first, even when autosave is off.

While the **Bookmarks** core plugin is off, **Add to bookmarks** is dimmed, with an info icon explaining why. Selecting it opens **Settings → Core plugins** filtered to **Bookmarks** so you can turn it on.

## Copy a link to a chat

Select **More actions** above the message box and choose **Copy chat link** to copy an `obsidian://` link to the chat. Paste it into a note to reopen the chat in the same vault. To copy a link without opening the chat, hover it in **All chats**, select **More actions**, and choose **Copy chat link**.

The link points to the chat's note, so Copilot saves the note first if it doesn't exist yet, even when autosave is off. The link keeps working after the note is renamed.

**Copy chat link** and **Add to bookmarks** stay dimmed until you send the chat's first message.

## Continue from an earlier reply

To branch off from an earlier point, hover a reply and select **Continue from here in a new chat**. The option is hidden while the chat is responding.

- Copilot saves the chat as a note, then saves the conversation up to that reply as a new chat note, even when autosave is off.
- The new chat opens with the same title, agent, model and Project. It shows the earlier conversation as plain messages with their attached notes and images, without tool steps.
- Your first message in the new chat passes that conversation to the agent, with an instruction not to read the original chat's note, which holds the later messages.
- The original chat stays as it was.

Before you send a message, choosing a model from another installed agent switches the new chat to that agent and keeps its earlier messages, title and chat note.

## Shut down a running chat

A spinner marks a chat while its agent is responding or a background task runs. To stop the agent, right-click the chat and choose **Shut down**. You can reopen the chat from **All chats**.

Copilot also shuts down idle chats after an hour, or sooner if more than five chats are loaded. Chats with unsent drafts stay open.

## Delete a chat

Right-click a chat and choose **Delete**, then confirm. Deleting removes the chat's note and its place in **All chats**. Deleting an open chat closes it and stops any reply in progress.

Claude Code, Codex and OpenCode may keep their own copy of the conversation on your computer. Copilot doesn't delete or change those files, so you can still resume the chat in that agent's own tool.

## Save chats as notes

**Autosave chats as Markdown** is on by default. Copilot writes each chat to `copilot/copilot-conversations/` after every message and reply. If you move a chat note to another, unrelated folder in your vault, it stays in **All chats**.

To save only the chats you choose, turn it off under **Settings → Copilot → Basic → Saving chats**. Then select **Save chat as note** above the message box in the chat you want to keep. These also save a note when you use them: **Copy chat link**, **Add to bookmarks**, **Pin chat** and **Continue from here in a new chat**.

With autosave off, your chats still appear in **All chats**. Copilot keeps their titles and a short preview of the last message on this device.

### Images in saved chats

Images you send are embedded in the chat's note. Copilot stores them in an `attachments` folder beside your chats, `<Copilot folder>/copilot-conversations/attachments/`, not in your vault's attachment folder.

- Each unique image is saved once per chat.
- If you delete a saved image, it stays deleted and the note shows a missing image.
- Links that Obsidian or an attachment organizer updates are kept when Copilot saves the chat again.

## Name chat notes

Under **Saving chats**, click **Advanced**, edit **Chat note name template** and click **Apply**. The default is `{$topic}@{$date}_{$time}`. Keep all three parts, and don't use `\ / : * ? " < > |` in the rest of the name.

You can add your own properties to a chat note. Copilot keeps them when it saves the chat again and updates only the properties it manages, such as `model`, `tags` and `usage`.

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
