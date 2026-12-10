# Chat header

The row above the [chat tabs](chat-tabs.md) that says this is Copilot, with Copilot search, Copilot settings, and the [Copilot Navigator](copilot-navigator.md) one click away.

## Sub-features

- header-brand: the Copilot logo and `Copilot` sit at the left of every chat, start screen, and project home. A line runs under the row, level with the line under the [Copilot Navigator](copilot-navigator.md)'s header.
- header-copilot-search: `Find notes with Copilot search` sits left of `Copilot settings`, with a page-and-lens icon, and opens Copilot search. Without Miyo connected, Copilot search opens on `Copilot search needs Miyo`.
- header-settings: `Copilot settings` opens Copilot's settings on the Basic tab.
- header-navigator: `Copilot Navigator`, at the right end, slides the [Copilot Navigator](copilot-navigator.md) in over the full height of the chat, header included.
- header-navigator-dot: while any open chat has a tab dot, `Copilot Navigator` carries the same blue dot in its top-right corner. With a Supporter license, an unread chat with no open tab, such as one left unread before a restart, also lights the dot; these are the chats the Navigator's activity bell counts. Without one, only open chats light the dot.
- header-breadcrumb: inside a [project](projects.md), the row reads `Copilot` / the project's name / its menu. `Copilot` leaves the project.
- header-narrow: in a pane narrower than 360 px, inside a project, `Copilot` shortens to the logo; outside a project it always shows. In a pane narrower than 280 px, inside a project, `Find notes with Copilot search` hides.

## How to get to it

Open Copilot Chat from the ribbon icon or the `Open Copilot Chat window` command. The header is the top row.

## Driving it

- Brand: open Copilot Chat. The top row shows the logo and `Copilot`, with buttons at the right.
- Copilot search: connect Miyo, then choose `Find notes with Copilot search`. The Copilot search dialog opens; without a Supporter license, the `Copilot search is a preview for Supporters` dialog opens instead. Disconnect Miyo in Copilot settings and choose the button again: the dialog opens on `Copilot search needs Miyo` with `Download Miyo` and `Set up in Copilot`, and `Set up in Copilot` closes it and opens Copilot's Miyo settings.
- Settings: choose `Copilot settings`. Obsidian's settings open on Copilot's Basic tab.
- Navigator: choose `Copilot Navigator`. The Navigator slides in from the right over the whole chat, covering the header's right end; `Close Copilot Navigator` in its header closes it. Without a Supporter license, the button opens the `Copilot Navigator is a preview for Supporters` dialog instead.
- Navigator dot: with a Supporter license, start a chat in a project, then leave it for the start screen outside the project and let it finish. `Copilot Navigator` shows a blue dot; close and reopen the vault and it is still there. Open that chat and the dot clears. Without a license, the same chat leaves the dot off after the vault is reopened.
- Breadcrumb: enter a project. The row reads `Copilot` / the project's name. Choose `Copilot`: the start screen outside the project returns.
- Narrow: inside a project, narrow the pane below 360 px. Only the logo stays before the project's name; leave the project and `Copilot` shows again. Narrow it to about 240 px: `Find notes with Copilot search` hides, and comes back when the pane widens or you leave the project.

## Gotchas

- The Navigator covers the header's right end while it is open, so it closes from its own `Close Copilot Navigator`, Esc, or a click on the chat beside it.
