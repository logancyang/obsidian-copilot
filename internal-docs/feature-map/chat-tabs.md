# Chat tabs

With `Enable tab management` on, a row of tabs, one per chat the user opened, each a one-click way back to that chat, takes the place of a chat's top bar and sits below the home's top line. A tab is only a link: opening, closing or hiding it never starts, stops or deletes its chat.

## Sub-features

- chat-tabs-setting: `Enable tab management` in Copilot settings, Advanced tab, under `Copilot Chat`, is off by default. Off, Copilot Chat shows no tabs and opening chats adds none. Turning it off hides the tabs and keeps them; turning it on again shows the same tabs plus the chat on screen, without the other chats opened while it was off.
- chat-tabs-open: opening a chat adds its tab at the end of the row, however it was opened: a tab, the home, `All chats`, `Archive`, Copilot search, a chat link or a command. A chat that already has a tab selects it, so a chat never has two tabs. A chat gets its tab once its first message is sent; the empty new chat on the home has none.
- chat-tabs-selected: the open chat's tab is highlighted. On the home no tab is.
- chat-tabs-switch: choosing a tab opens its chat with the cursor in its input, as choosing it in `Chats` does; choosing the open chat's tab puts the cursor back in its input.
- chat-tabs-status: a tab shows its chat's teammate face or agent icon and title. A chat whose agent is answering shows the spinning icon in their place; one waiting on the user shows the red question icon, and one with an unread result the bell, as in `Chats`.
- chat-tabs-close: `Close tab` (X), shown on the open chat's tab and on the tab under the pointer, or a middle click, closes a tab. Closing the open chat's tab opens the next tab's chat, or the one before it when it was the last; closing the only tab leaves the chat on screen. The chat keeps running, stays in `Chats` and `All chats`, and keeps its place in history.
- chat-tabs-header: in a chat, the tabs replace the chat's top bar, so `Back`, the chat title line, the teammate face and `Chats` do not show; `New chat` (+) sits at the right end of the row and goes to the home, as `Back` and `New chat` do with the setting off. On the home, `Archive` and `All chats` the page's own top line stays at the top and the tabs sit below it, with no `New chat`. `All chats` is reached from the home.
- chat-tabs-deleted: deleting a chat removes its tab.
- chat-tabs-overflow: when the tabs do not fit, they shrink to a minimum width and the row scrolls sideways.
- chat-tabs-restore: the tabs are kept on this device across restarts of Obsidian. Their chats' agents start only when a chat is opened.

## How to get to it

Turn on `Enable tab management` in Copilot settings, Advanced tab, then open Copilot Chat from the ribbon or run `Open Copilot Chat window`. In a chat the tabs replace its top bar; on the [Copilot home](copilot-home.md) they sit below its top line.

## Driving it

- Setting: with the setting off, open chats A and B from `Chats`. No tabs show. Turn it on: a tab for B, the chat on screen, replaces its top bar.
- Open: with the setting on, open chat A from the home, choose `New chat` (+), then open chat B from `All chats`. Two tabs, A and B, show, and B is highlighted. Open A again from the home: A is highlighted and there are still two tabs.
- New chat: choose `New chat` (+) in B's tab row. The home shows its top line with the tabs below it, none highlighted, and there are still two tabs. Send a first message: a third tab shows for that chat.
- Back to All chats: from a chat, choose `New chat` (+), then `All chats` on the home.
- Switch: choose A's tab. A shows with the cursor in its input and A's tab is highlighted.
- Hide and show: turn the setting off, then open chats C and D. Turn it on while D is open: tabs A, B and D show, without C.
- Status and close: send a long request in A, then choose B's tab. A's tab shows the spinning icon. Close A's tab: the tab goes and the reply finishes; A's card on the home shows it, and reopening A from there shows the reply.
- Close the open chat's tab: in B with tabs A, B and C, close B's tab. C opens.
- Delete: delete a chat that has a tab from `All chats`. Its tab goes.
- Restore: with tabs open, reload Obsidian. The same tabs show.

## Gotchas

- A tab never keeps an agent running. A chat left idle shuts down after an hour unused whether or not it has a tab, and choosing its tab reopens it from history.
- Closing a tab is not `Shut down` or `Archive`: an answering chat keeps answering after its tab closes.
