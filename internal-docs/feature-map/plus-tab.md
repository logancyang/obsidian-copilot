# Plus tab

The Plus tab in Copilot settings: the license card, then every Copilot Plus feature with its guide and either its switch or the button that opens where it is set up.

## Sub-features

- plus-tab-layout: `Plus` is the second tab, after `Basic`. Under the license card come three sections: `Tools your agents can use`, with "They run inside Copilot, so they work the same in OpenCode, Claude and Codex chats." (`Premium web search`, `YouTube`, `X`, `OpenArtifacts`); `Copilot Chat and search` (`Flag chats waiting on you`, `AI boost search`); and `Also in your plan` (`Premium models`, `Copilot Teammates`, `Connectors`). Each row has a one-line description ending in `Guide ↗`, which opens that feature's guide on docs.obsidiancopilot.com.
- plus-tab-switches: with an active license, the six rows in the first two sections have a switch, on by default. Each switch applies to every agent, Codex included. `Premium web search` covers searching and reading pages. A tool turned off leaves an open Claude chat without Reload. `OpenArtifacts` off also hides `Publish file to OpenArtifacts` from the command palette. `AI boost search` off hides the AI boost control in [Copilot search](copilot-search.md), even on a device that said yes. `Flag chats waiting on you` off stops [chat rows](chat-rows.md) from staying in the group that needs the user. While the license is being checked, the switches keep their state and are disabled.
- plus-tab-plan-rows: `Premium models` has `Configure models`, which opens `Basic` with OpenCode's tab selected and its model list in view. `Copilot Teammates` has `Create a teammate`, which closes settings and opens the [New teammate dialog](new-teammate-dialog.md). `Connectors` has `Open Connectors`, which opens the [Connectors tab](connectors-tab.md).
- plus-tab-free: without a license, or with an inactive one, the card offers `Upgrade to Plus` (an inactive key shows `Inactive`), the last section is `Also in Plus`, and a `Plus` tag with a lock takes the place of every switch and button. A tag opens the pricing page; the `Copilot Teammates` tag opens the Teammates upgrade dialog. Agents get no web search, page reading, YouTube, X or OpenArtifacts tool. Saved switches come back as they were with the license.
- plus-tab-plan-gap: with an active license whose plan lacks `Copilot Teammates`, `Connectors` or `AI boost search`, that row says "Not in your current plan." and shows an `Upgrade` tag in place of its control. The tag opens the pricing page, or the Teammates upgrade dialog for `Copilot Teammates`.
- plus-tab-boost-notes: while `AI boost search` is on, its row says "Needs Miyo, which isn't set up." with `Set up Miyo`, which opens the Miyo tab, or, with Miyo set up and no yes from this device, "Off on this device until you say yes in Copilot search." with `Open Copilot search`, which closes settings and opens Copilot search on `Notes`.
- plus-tab-custom-services: with Self-Host Mode on and a plan that includes custom services, a line under the tools heading says which services use the user's keys, that reading a page isn't available with custom services, and which go through Brevilabs, such as "Custom services are on: web search uses your Firecrawl key and YouTube your Supadata key. Reading a page isn't available with custom services, and X still goes through Brevilabs." Its `Self-Host` opens the Self-Host tab.
- plus-tab-mobile: on mobile, the tools section says "Agent tools are available on desktop." in place of its rows.
- plus-tab-basic-link: on `Basic`, an active license card offers `See your Plus features` and the free card `See everything Plus adds`. Both open the Plus tab.
- plus-update-dialog: once after updating, a licensed user whose saved settings came from a version with the built-in web skills sees "Your Plus tools now work in every agent". It lists `Premium web search`, `YouTube` and `X`, each with "Now on", "On" or "Off, as you set it", with `Got it` and `Change them in Plus settings`, which opens the Plus tab. Fresh installs and free users never see it.
- plus-welcome: after `Apply` with a valid key, the welcome dialog lists what the key includes: premium models, Copilot Teammates, Connectors, premium web search, YouTube, X and OpenArtifacts in every agent, AI boost search and flagged chats. It says each has its own switch on the Plus tab, then asks whether to use Copilot Plus Flash as the default model.

## How to get to it

- Settings → Copilot → Plus.
- `See your Plus features` or `See everything Plus adds` on the `Basic` tab's license card.
- `Change them in Plus settings` in the one-time update dialog.
- `Open Plus` on the Skills tab, under [Built-in skills](builtin-skills.md).

## Driving it

- Layout: with a Plus license, open the Plus tab. The three sections list their rows in the order above. Choose `Guide ↗` on each row: its guide opens in the browser.
- Switches: in an open Claude chat, ask the agent which Copilot tools it has. Turn off `Premium web search` and ask again in the same chat: web search and page reading are gone, YouTube and X stay. Turn it back on.
- Every agent: in a Codex chat, paste a YouTube link and ask for the video's first sentence. Codex reads it with Copilot's YouTube tool.
- OpenArtifacts: with a note open, turn off `OpenArtifacts`. The command palette doesn't offer `Publish file to OpenArtifacts`, and an agent asked to publish the note has no OpenArtifacts tool.
- AI boost: with Miyo connected and AI boost turned on in Copilot search, turn off `AI boost search`. Copilot search's `Notes` shows no AI boost control. Turn it on: the colored `AI boost` is back.
- Plan rows: choose `Configure models`: `Basic` opens with OpenCode selected and its models in view. Choose `Create a teammate`: settings closes and `New teammate` opens. Choose `Open Connectors`: the Connectors tab opens.
- Free: clear the license key. Every row shows a `Plus` tag and the last section reads `Also in Plus`. `Plus` on `Connectors` opens the pricing page; `Plus` on `Copilot Teammates` opens "Build your AI team with Copilot Teammates". Ask an agent which Copilot tools it has: none of the five. Enter the key again: the switches are as they were.
- Plan gap: with a key whose plan lacks Connectors, the `Connectors` row says "Not in your current plan." with `Upgrade`.
- Custom services: with a Supporter license, turn on Self-Host Mode with a Firecrawl key and a Supadata key. The line under the tools heading names both keys and says X still goes through Brevilabs. Ask an agent to read a web page: it says reading pages isn't available while custom services are on. Choose `Self-Host`: the Self-Host tab opens.
- Boost notes: without Miyo, the `AI boost search` row says "Needs Miyo, which isn't set up."; `Set up Miyo` opens the Miyo tab.
- Basic link: on `Basic`, choose `See your Plus features`. The Plus tab opens.
- Update dialog: in a vault whose saved settings come from a version with the built-in web skills, with one of them turned off for every agent, update Copilot with a Plus license. The dialog lists that tool as "Off, as you set it" and `Premium web search` as "Now on". Reload: it does not show again.
- Welcome: on a free vault, enter a valid key and choose `Apply`. The welcome dialog lists the plan's features and asks about Copilot Plus Flash.

## Gotchas

- `AI boost search` on sends nothing by itself: each device still says yes once in Copilot search, and that yes stays while the switch is off.
- The switches are vault settings, so they follow a synced vault. AI boost's yes is per device.
- Quick Chat's `Copilot Plus` mode is not affected by these switches.
- With custom services, page reading stays refused even with every key set, and web search without a provider key goes through Brevilabs.
- Updating keeps a YouTube or X "off" only when it applied to every agent; `Premium web search` turns on for everyone.
