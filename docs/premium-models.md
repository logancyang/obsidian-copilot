# Premium models

Copilot Plus comes with AI models you can use right away. You don't need API keys or provider accounts. Use them with **OpenCode** in Copilot Chat, and in [Quick Chat](chat-interface.md).

Haven't added your license yet? Start with [Get started with Copilot Plus](plus-getting-started.md).

## Pick a model for a chat

1. Click the model name under the message box.
2. Choose a model.
3. Click the model name again to close the menu. The chat now uses that model.

![Opening the model menu in Copilot Chat and switching to DeepSeek V4 Pro](https://images.brevilabs.com/newsletters/copilot-docs/premium-models/pick-model-83e2913c.webp)

Your choice applies to this chat only. An eye with a line through it means the model can't read images.

## Choose a model for the job

| Model                   | Good for                                                    |
| ----------------------- | ----------------------------------------------------------- |
| **Copilot Plus Flash**  | Everyday questions. The fastest replies and the most usage. |
| **GLM-5.3-Flash**       | Fast, cost-efficient coding and long agent tasks            |
| **DeepSeek V4.1 Flash** | Fast reasoning over text and images                         |
| **MiMo V2.6 Flash**     | Cost-effective everyday use                                 |
| **MiniMax M3**          | Very long notes and chats                                   |
| **GLM-5.2**             | Demanding work with a frontier open-weight model            |
| **DeepSeek V4 Pro**     | The hardest reasoning and agent tasks                       |

The lineup changes as new models arrive. The list in Copilot is always current.

## Add or hide models

Copilot Plus Flash, GLM-5.3-Flash and DeepSeek V4.1 Flash are on from the start. To add another:

1. Open **Settings → Copilot → Basic → Agents → OpenCode**.
2. Under **Copilot**, turn on the model.
3. If an open chat shows **OpenCode settings changed**, click **Reload**.

![Turning on DeepSeek V4 Pro in the OpenCode model list](https://images.brevilabs.com/newsletters/copilot-docs/premium-models/turn-on-model-e747a7dc.webp)

Turn a model off to hide it from the menu. Quick Chat has its own list on the **Quick Chat** tab.

## Change the model new chats start with

In **Settings → Copilot → Basic → Agents → OpenCode**, choose a **Default model**. Open chats on the default model switch on their next message.

If the model supports it, **Default effort** sets how much it thinks before it answers. Higher effort helps with hard problems, takes longer and uses more of your plan.

## Check your usage

Plus includes a five-hour limit and a weekly limit. Hover over the ring above the message box to see how much of each you have used and when it resets.

The [Copilot dashboard](https://www.obsidiancopilot.com/en/dashboard) shows your usage too. To keep going after you reach a limit, add credits there and turn on **Use credits past my plan limit**.

## What's shared with Copilot

When you chat with a premium model, Copilot sends Brevilabs what the model needs to answer:

- Your message and the earlier messages in the chat.
- Notes, selections, images and files you attach, and the parts of files the agent reads while it works.
- Results from the tools the agent uses, such as web pages or connector results.
- Instructions, such as `AGENTS.md`, a teammate's instruction or a skill.

Premium models run on servers in the US. Brevilabs doesn't keep this content after the reply, or use it to train models. Chats with Claude Code, Codex, your own API key or a local model don't go through Brevilabs.

See [what each Plus feature shares](copilot-plus-and-self-host.md#what-each-plus-feature-shares).

## Use other models

You can also use [your own API key or a local model](llm-providers.md), Claude Code or Codex beside the premium models.
