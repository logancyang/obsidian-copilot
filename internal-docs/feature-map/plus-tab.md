# Plus tab

The Plus tab in Copilot settings: the license card, then every Copilot Plus feature with its guide and, with an active license, its switch or the button that opens where it is set up.

## Sub-features

- plus-tab-layout: `Plus` is the second tab, after `Basic`. Under the license card come three sections: `Tools Copilot can use` (`Premium web search`, `YouTube`, `X`, `OpenArtifacts`), `Powered by Copilot AI` (`AI chat status`, `AI boost search`) and `Also in your plan` (`Premium models`, `Copilot Teammates`, `Connectors`). Each row has its title and a one-line description ending in a faint `Guide ↗`.
- plus-tab-guide: pointing at a row's title or description turns its `Guide ↗` to the accent color, and clicking anywhere on them opens that feature's guide on docs.obsidiancopilot.com. The row's switch, its button and the link in an AI boost note do their own thing.
- plus-tab-switches: with an active license, the six rows in the first two sections have a switch, on by default. Each switch applies to every agent, Codex included. `Premium web search` covers searching and reading pages. A tool turned off leaves an open Claude chat without Reload. `OpenArtifacts` off also hides `Publish file to OpenArtifacts` from the command palette. `AI boost search` is the same setting as the AI boost control in [Copilot search](copilot-search.md): with it on, searches are ranked right away, and changing either one changes the other. `AI chat status` off stops [chat rows](chat-rows.md) from staying in the group that needs the user. While the license is being checked, the switches keep their state and are disabled.
- plus-tab-plan-rows: with an active license, every row has its switch or button, whatever features the plan lists. `Premium models` has `Configure models`, which opens `Basic` with OpenCode's tab selected and its model list in view. `Copilot Teammates` has `Create a teammate`, which closes settings and opens the [New teammate dialog](new-teammate-dialog.md). `Connectors` has `Open Connectors`, which opens the [Connectors tab](connectors-tab.md).
- plus-tab-free: without a license, or with an inactive one, the card offers `Upgrade to Plus` (an inactive key shows `Inactive`) and the last section is `Also in Plus`. Every row starts with the feature's icon, spans the full width and has no switch, button or note; its title and description still open its guide. After the last section, one line with a lock reads "Everything on this tab comes with Copilot Plus.", or with an inactive key "Renew Copilot Plus to turn these back on. Your choices are kept.", then `See plans`, which opens the pricing page. Agents get no web search, page reading, YouTube, X or OpenArtifacts tool. Saved switches come back as they were with the license.
- plus-tab-boost-notes: with an active license, `AI boost search` on and Miyo not set up, its row says "Needs Miyo, which isn't set up." with `Set up Miyo`, which opens the Miyo tab.
- plus-tab-custom-services: with Self-Host Mode on and a plan that includes custom services, a line under the tools heading says which services use the user's keys, that reading a page isn't available with custom services, and which go through Brevilabs, such as "Custom services are on: web search uses your Firecrawl key and YouTube your Supadata key. Reading a page isn't available with custom services, and X still goes through Brevilabs." Its `Self-Host` opens the Self-Host tab.
- plus-tab-mobile: on mobile, the tools section says "Agent tools are available on desktop." in place of its rows.
- plus-tab-basic-link: on `Basic`, an active license card offers `See your Plus features` and the free card `See everything Plus adds`. Both open the Plus tab.
- plus-update-dialog: once after updating, on the desktop Copilot home, a user whose license is active on this device and whose saved settings came from a version with the built-in web skills sees "Your Plus tools now work in every agent" and "Premium web search, YouTube and X are no longer skills. Their settings have moved to the Plus tab." It lists `Premium web search`, `YouTube` and `X`, each with "On" or "Off", with `Got it` and `Change them in Plus settings`, which opens the Plus tab. A device with no key or an inactive one shows nothing and keeps the dialog for later, so it shows once a license is active there, or on another licensed device that syncs the vault. Applying a valid key in settings drops it, so that user sees only the welcome dialog; a key that fails to apply keeps it. Fresh installs never see it.
- plus-welcome: after `Apply` with a valid key, "Welcome to Copilot Plus" always lists the same five items, whatever the key includes: premium models, Copilot Teammates, Connectors, premium web search, YouTube, X and OpenArtifacts in every agent, and AI boost search and AI chat status. It says "Everything is on. Each one has its own switch on the Plus tab." when every Plus switch is on, and only "Each one has its own switch on the Plus tab." when any is off, leaving the switches as they were; from `Basic`, `the Plus tab` opens it, and from the Plus tab the line ends "on this tab". It then asks "Use Copilot Plus Flash as your default model?" with "New chats start with it. You can pick another model in any chat.", `Apply later` and `Apply now`.

## How to get to it

- Settings → Copilot → Plus.
- `See your Plus features` or `See everything Plus adds` on the `Basic` tab's license card.
- `Change them in Plus settings` in the one-time update dialog.
- `the Plus tab` in the welcome dialog opened from `Basic`.

## Driving it

- Layout: with a Plus license, open the Plus tab. The three sections list their rows in the order above, with no icons.
- Guide: point at a row's description: its `Guide ↗` takes the accent color and the others stay faint. Click the description, then another row's title: each opens that feature's guide in the browser. Clicking a switch only flips it.
- Switches: in an open Claude chat, ask the agent which Copilot tools it has. Turn off `Premium web search` and ask again in the same chat: web search and page reading are gone, YouTube and X stay. Turn it back on.
- Every agent: in a Codex chat, paste a YouTube link and ask for the video's first sentence. Codex reads it with Copilot's YouTube tool.
- OpenArtifacts: with a note open, turn off `OpenArtifacts`. The command palette doesn't offer `Publish file to OpenArtifacts`, and an agent asked to publish the note has no OpenArtifacts tool.
- AI boost: with Miyo connected, turn off `AI boost search`. Copilot search's `Notes` shows `Turn on AI boost`. Choose it: the switch in the Plus tab is on. Choose the colored `AI boost`: the switch is off. Turn the switch on: `Notes` shows the colored `AI boost`.
- Plan rows: with a key whose plan lacks Connectors, the `Connectors` row still has `Open Connectors`. Choose `Configure models`: `Basic` opens with OpenCode selected and its models in view. Choose `Create a teammate`: settings closes and `New teammate` opens. Choose `Open Connectors`: the Connectors tab opens.
- Free: clear the license key. Every row shows its icon and no switch or button, the last section reads `Also in Plus`, and the tab ends with "Everything on this tab comes with Copilot Plus." and `See plans`, which opens the pricing page. Clicking the `Copilot Teammates` row opens its guide, not an upgrade dialog. Ask an agent which Copilot tools it has: none of the five. Enter the key again: the switches are as they were.
- Inactive: with YouTube off, switch to a key that is no longer active. The tab ends with "Renew Copilot Plus to turn these back on. Your choices are kept." and `See plans`. Restore an active key: YouTube is still off.
- Custom services: with a Supporter license, turn on Self-Host Mode with a Firecrawl key and a Supadata key. The line under the tools heading names both keys and says X still goes through Brevilabs. Ask an agent to read a web page: it says reading pages isn't available while custom services are on. Choose `Self-Host`: the Self-Host tab opens.
- Boost notes: without Miyo, the `AI boost search` row says "Needs Miyo, which isn't set up."; `Set up Miyo` opens the Miyo tab.
- Mobile: on a phone with a Plus license, open the Plus tab. `Tools Copilot can use` says "Agent tools are available on desktop." and the other two sections list their rows.
- Basic link: on `Basic`, choose `See your Plus features`. The Plus tab opens.
- Update dialog: in a vault whose saved settings come from a version with the built-in web skills, with one of them turned off for every agent, update Copilot with a Plus license. The dialog lists that tool as "Off" and the other two as "On". Reload: it does not show again. In the same kind of vault with no key, open the Copilot home: no dialog shows. Enter a key and choose `Apply`: only the welcome dialog shows, and the update dialog doesn't follow after a reload.
- Welcome: on a free vault, enter a valid key on `Basic` and choose `Apply`. The welcome dialog lists all five items and asks about Copilot Plus Flash. Choose `the Plus tab`: the dialog closes and the Plus tab opens. With one Plus switch off, the dialog leaves out "Everything is on." and the switch stays off.

## Gotchas

- With `AI boost search` on, an active license and Miyo set up, note searches of three or more characters are sent to Brevilabs without asking first.
- The switches are vault settings, so they follow a synced vault.
- Quick Chat's `Copilot Plus` mode is not affected by these switches.
- With custom services, page reading stays refused even with every key set, and web search without a provider key goes through Brevilabs.
- Updating a device where AI boost was off in Copilot search turns `AI boost search` off, unless the vault already has the setting saved.
- Updating keeps a YouTube or X "off" only when it applied to every agent; `Premium web search` turns on for everyone.
