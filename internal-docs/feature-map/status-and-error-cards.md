# Status and error cards

Cards in the conversation that report a problem with the chat's agent or a failed reply, and offer the fix.

## Sub-features

- card-agent-status: when the chat's agent cannot run, a card offers `Install <agent>`, `Update`, `Configure <agent>`, or `Sign in` ([agent setup](agent-setup.md)).
- card-update-required: `<agent> update required` ends with "Also check whether you have multiple versions installed and make sure you set up the correct path."; `set up the correct path` opens `Configure <agent>`. The line hides while an update runs.
- card-sign-in: after a reply fails because Claude or Codex rejected its Claude.ai or ChatGPT login, `<agent> not signed in` with `Sign in` shows right below that reply, and goes away once sign-in completes. A rejected API key gets no card.
- card-settings-changed: `<agent> settings changed` with `Reload`.
- card-error: `<agent> ran into a problem` with the error and `Retry`.
- card-connectors-attention: at the top of the chat, `You have connectors that need your attention` with `Manage`, which opens the [Connectors tab](connectors-tab.md).
- card-feedback: after a failed reply, or when the agent suggests it, `Report this to the Copilot team?` shows a draft title and, when the agent suggested it, what the user said, and offers `Review & report`, `Dismiss`, or `Don't offer again`; once sent it reads `Report sent to the Copilot team` with the report ID.

## How to get to it

- Agent status and settings changed: change the agent in [agent setup](agent-setup.md) while its chat is open.
- Error: with a chat open, run `New Copilot Chat` from the command palette while `Default agent` is an agent that is not set up.
- Connectors attention: let a connected service's login expire, or add a [custom connector](custom-connectors.md) whose key this device lacks.
- Feedback: tell the agent something went wrong and ask it to report it to the Copilot team. `Offer feedback reports in Copilot Chat` in Settings → Advanced turns these cards on or off.

## Driving it

- Agent status: with a chat open, sign the agent out from `Configure <agent>`. A card reads `<agent> not signed in` with `Sign in`.
- Sign in after a rejected login: with Claude or Codex signed in to its Claude.ai or ChatGPT account, revoke that login from the account's website, then send a message. Below the agent's error, a card reads `<agent> not signed in` with `Sign in`, and no `Report this to the Copilot team?` card appears. Set an invalid API key under the agent's `Environment variables` instead and send a message: only the agent's error shows.
- Update required: point the agent's path in `Configure <agent>` at an install older than Copilot's minimum, then open a chat. The card reads `<agent> update required` with the multiple-installs line; choose `set up the correct path` and `Configure <agent>` opens.
- Settings changed: with a chat open on OpenCode or Codex, add a variable under that agent's `Environment variables` in Settings. A card reads `<agent> settings changed`; choose `Reload` and the card goes away.
- Error: in a chat, set `Default agent` to an agent that is not set up, then run `New Copilot Chat` from the command palette. The chat stays open with a card that says the agent isn't set up and where to set it up, and offers `Retry`.
- Connectors attention: with a connected service showing `Needs login` in the [Connectors tab](connectors-tab.md), open Copilot Chat. `You have connectors that need your attention` shows above the conversation; `Manage` opens Settings on the Connectors tab. Reconnect the service and the banner goes away.
- Feedback: tell Claude something looked broken and ask it to report it to the Copilot team. `Report this to the Copilot team?` shows a title and "You said: …". Choose `Review & report`: [Report an issue](report-issue.md) opens with the draft under "What went wrong?" and every attachment ticked. Cancel it and choose `Dismiss`; the card goes away.

## Gotchas

- The connectors banner shows only with a Plus license, and not for a service that `Couldn't reach`.
- No feedback card appears for an error the agent reports about its own run (provider, account, model or its internal service), or when the agent asks to report a failed tool Copilot doesn't run (the agent's own tools, a connected service). You can still open `Report an issue` from `More actions`.
- `Don't offer again` turns off `Offer feedback reports in Copilot Chat` for every chat.
