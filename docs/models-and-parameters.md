# Choose models and effort

Copilot keeps a separate model list for each experience. A model can be
available in Copilot without appearing in every picker: you choose where it is
enabled, then choose the default for new chats.

Models come from Copilot-hosted plans, your own API keys and local models, or
the agents' own accounts. See [Choose a model source](llm-providers.md#choose-a-model-source)
for which models work where.

## Enable models and choose defaults

Open **Settings → Copilot → Basic**.

1. Under **All agents**, set **Default agent** to the agent you want when a new chat opens.
2. Under **Agents**, select **OpenCode**, **Claude**, **Codex**, or **Quick Chat**.
3. Turn on the models you want shown in that experience's model picker.
4. Choose **Default model**. For an agent, **Agent default** leaves the choice
   to that agent.
5. If the selected agent model supports it, choose **Default effort**. The
   available effort levels come from the agent and model, so they vary.

The four lists are independent:

- **OpenCode** can combine Copilot-hosted models, compatible BYOK models, and
  models reported by OpenCode.
- **Claude** and **Codex** show only models reported by their installed tools.
  Their CLI accounts own access and billing; BYOK models are not added to these
  lists.
- **Quick Chat** contains Copilot-hosted and BYOK chat models. Agent-owned
  models do not appear here.

New BYOK chat models start enabled for both Quick Chat and OpenCode. You can
turn either copy off without affecting the other. Models newly reported by an
agent may also appear switched off until you enable them.

For Copilot-hosted models in OpenCode, the effort picker shows the levels that
model supports. BYOK model choices follow OpenCode's model catalog; a custom
endpoint with no published levels uses low, medium, and high when its model is
marked as reasoning-capable.

## Choose a model while chatting

Locked Copilot models link to the pricing page rather than selecting a model.
You can click the row or lock icon, or activate the row with the keyboard.
Opening pricing from the model-and-effort picker discards any pending changes
in that picker and keeps your current model and effort.

In **Copilot Chat**, the model picker is grouped by agent. Before the first message in
an empty chat, choosing a model from another installed agent switches that
chat to the other agent. After the conversation has started, the picker
stays with the current agent.

In the **OpenCode** group, models from a custom provider appear as
`Provider name/Model name`, using the display name you gave the provider, so
the same model from two endpoints stays distinguishable. If the provider's
display name is blank, the picker shows the provider's internal ID instead.

A model or effort picked beside the message box applies to that chat; it does
not replace the saved **Default model** or **Default effort**. Saved agent
defaults are used for new chats. Changes to an explicit
default apply to open chats on their next turn; choosing **Agent default**
leaves open chats unchanged.

In **Quick Chat**, the picker shows only the models turned on in the **Quick Chat** tab. Its
**Default model** is the model new Quick Chat conversations start with.

### Effort and reloads

- **Effort** appears only when the selected agent and model support it. Higher
  effort can help with difficult reasoning but may take longer and use more of
  your account allowance.
- A model with effort controls always uses a set effort. A saved effort the
  model supports is kept; otherwise Copilot picks the lowest supported effort
  and updates the saved default. **Agent default** clears the saved model
  preference, and the new chat shows the agent's model and its effort.
- Reloading an agent keeps each open chat's model and effort. If you turned that
  model off for the agent, or is still waiting for its API key, the
  chat falls back to your saved default or to one of your enabled models.

## What each chat lets you choose

| Chat or agent  | Choices                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **OpenCode**   | Model; effort when the model supports it.                                                                                                   |
| **Claude**     | Model; effort when supported. **Show extended thinking** in the **Claude** tab shows Claude's reasoning blocks; it is separate from effort. |
| **Codex**      | Model; effort when reported.                                                                                                                |
| **Quick Chat** | Model only.                                                                                                                                 |

What the agent may do without asking is set by the permission picker. See
[Permissions: Safe, Plan and Auto](permissions.md).

Copilot does not expose temperature, top-p, or similar tuning in these model
lists. Quick Chat uses your vault-root `AGENTS.md` by default. **Chat settings**
can select a saved prompt for that chat.

## Related

- [API keys and local models](llm-providers.md)
- [Copilot Chat](agent-mode-and-tools.md)
- [Permissions: Safe, Plan and Auto](permissions.md)
- [Premium models](premium-models.md)
- [Set up your agents](agents.md)
- [Plans and privacy](copilot-plus-and-self-host.md)
