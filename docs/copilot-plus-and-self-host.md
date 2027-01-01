# Plans and privacy

Copilot Chat is free. You can use it with your own API keys, local models, a Claude Code subscription, or a ChatGPT plan through Codex. A Copilot paid plan is optional and adds managed models or services when you do not want to assemble everything yourself.

This guide explains the practical difference between the plans, who supplies each model, and where your data goes. See the [live pricing page](https://www.obsidiancopilot.com/en/pricing) for current prices, allowances, and promotions.

## Choose a plan by what you need

| Plan          | Best for                                                | What it adds                                                                                                                         |
| ------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Free**      | You already have model access or want a local setup     | Copilot Chat, Projects, Quick Ask, Copilot Commands, BYOK, local models, and custom Skills                                           |
| **Plus**      | You want premium models and an AI team in your vault    | Premium models, Copilot Teammates, Connectors, AI boost search, premium web search, YouTube and X, and OpenArtifacts sharing         |
| **Supporter** | You want a long-term local-first setup and early access | Lifetime custom services and Miyo, two years of Plus, preview access, and ongoing credit-purchase benefits shown on the pricing page |

Existing Believer customers keep their original benefits. The plugin may show **Lifetime** for a Believer or Supporter license because both grant the same long-term benefits inside Copilot.

## Free

Free is the complete do-it-yourself path. It requires no Copilot account, license key, or credit card.

You can use:

- **Copilot Chat with OpenCode** and an API provider or local OpenAI-compatible endpoint configured under **Settings → Copilot → BYOK**.
- **Copilot Chat with Claude** through your existing Claude Code installation and subscription.
- **Copilot Chat with Codex** through `codex-acp` and your existing Codex CLI or ChatGPT login.
- **Quick Chat and Quick Ask** with a BYOK model.
- **Projects**, **Copilot Commands**, custom Skills, and Skills shared across OpenCode, Claude, and Codex.
- The separately available Miyo desktop app and CLI for local semantic search and local-first knowledge ownership.

Free does not mean every model is free. Anthropic, OpenAI, Google, OpenRouter, or another provider may charge your account. A local model uses your own computer instead.

## Plus

New to Plus? [Get started with Copilot Plus](plus-getting-started.md).

Plus includes everything in Free, and adds:

- [Premium models](premium-models.md), with no API keys to set up.
- [Copilot Teammates](copilot-teammates.md), an AI team that works on your tasks with you.
- [Connectors](connectors.md) that link your agents to Notion, Linear, Jira and 30+ more apps.
- [AI boost search](ai-boost.md), which puts the note that answers your question first.
- [Premium web search](premium-web-search.md) for your agents.
- [YouTube videos](youtube.md) and [X posts](x-posts.md) your agents can read for you.
- [OpenArtifacts](openartifacts.md) to share agent work with anyone.
- [AI chat status](ai-chat-status.md), where Copilot keeps a chat in view while its reply waits on your answer.

**Settings → Copilot → Plus** lists them all. AI boost search, premium web search, YouTube, X, OpenArtifacts and AI chat status are on by default, each with its own switch. Without Plus, the tab shows each feature with a link to its guide, and **See plans** at the bottom.

Plus is for people who want Copilot to provide both the models and the services around them.

## Supporter

Supporter is the ownership-focused lifetime option. Its current benefits include:

- Lifetime [custom services](self-host.md): web search and YouTube transcripts through your own provider accounts
- Two years of **Plus**
- Lifetime **Miyo**
- Preview access to supported new features
- The credit-purchase bonus described on the live pricing page

After the included Plus period ends, the lifetime custom services and Miyo benefits remain. Hosted Copilot models still require an active plan or purchased credits.

## Understand who supplies the model

The label in the model picker tells you which service handles the conversation. [Choose a model source](llm-providers.md#choose-a-model-source) lists, for each source, where it works and who handles your prompt.

A Claude or ChatGPT subscription is not an API key. Use the Claude or Codex agent setup for those subscriptions. Use BYOK only when you have API access or an OpenAI-compatible endpoint.

## What each Plus feature shares

Plus features need to send some of your data to Brevilabs, the company behind Copilot. Each one sends only what it needs, and only when it runs.

| Feature                                                               | What it sends to Brevilabs                                                                      |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [Premium models](premium-models.md#whats-shared-with-copilot)         | Your messages, the notes and files you attach or the agent reads, and tool results              |
| [Copilot Teammates](copilot-teammates.md#whats-shared-with-copilot)   | Nothing extra. With a premium model, the chat is shared like any other                          |
| [Connectors](connectors.md#whats-shared-with-copilot)                 | Nothing on its way to the service. With a premium model, results are shared as part of the chat |
| [Premium web search](premium-web-search.md#whats-shared-with-copilot) | The search text or page link                                                                    |
| [YouTube](youtube.md#whats-shared-with-copilot)                       | The video link                                                                                  |
| [X](x-posts.md#whats-shared-with-copilot)                             | The post link                                                                                   |
| [OpenArtifacts](openartifacts.md#whats-shared-with-copilot)           | The page you publish, the people you invite and replies to comments                             |
| [AI chat status](ai-chat-status.md#whats-shared-with-copilot)         | The last 1,500 characters of each agent reply                                                   |
| [AI boost search](ai-boost.md#whats-shared-with-copilot)              | Your search text, and details and excerpts of up to 25 matching files                           |

Requests also carry your license key. Most include your Copilot version and a random ID made for your vault.

**What Brevilabs keeps:** the pages you publish with OpenArtifacts, until you delete them, and usage records: which feature or model you used, how much, and whether it worked. The content of every other request is gone once the result comes back. Providers that run a feature may keep limited security logs.

**Training:** your notes, messages and results are never used to train models.

To stop a feature from sending anything, turn it off under **Settings → Copilot → Plus**. The [privacy policy](https://www.obsidiancopilot.com/en/privacy) has the full terms.

## Understand service data routes

The selected model is only one possible route. A feature may call another service for the part of the task you asked it to perform:

- Plus features send Brevilabs what they need to work. See [what each Plus feature shares](#what-each-plus-feature-shares).
- In [Copilot search](copilot-search.md), searches for chats, actions, teammates and projects run on your device. With Miyo connected, **All** and **Notes** use your configured Miyo server.
- In **Copilot Chat**, **Miyo document processing** gives agents Copilot's Miyo parse tool, which asks the connected Miyo service to parse PDF and EPUB files. A configured remote Miyo server parses vault files there and can't reach files outside the vault. If Miyo cannot parse a file, the agent reads it with its own tools.
- In **Quick Chat**, **Miyo document processing** uses the connected Miyo service to read PDFs. A configured remote Miyo server processes the document there rather than on this computer. Without Miyo document processing, Quick Chat does not send PDFs anywhere and tells you to use Miyo or Copilot Chat.
- Saved **project context** is not converted. The agent receives the path of each file, such as a PDF or Office document, and reads it itself. It fetches a saved web page or YouTube link only when a question needs it, through its own tools or Copilot's Plus tools.
- An agent can read a local note and include relevant text in the prompt sent to the selected model. Opening Copilot Chat alone does not upload the whole vault.

For a workflow that does not send task content to Brevilabs, use direct Markdown context, local tools or local Miyo, and a local model. Under **Settings → Copilot → Plus**, turn off **Premium web search**, **YouTube**, **X**, **AI chat status** and **AI boost search**.

The [privacy policy](https://www.obsidiancopilot.com/en/privacy) describes how Copilot's hosted requests are processed. Your model provider and Miyo server have their own boundaries and terms.

## Add or change a license

1. Open **Settings → Copilot → Basic**.
2. In the **Copilot Plus** box, select **Enter license key** and paste your key.
3. Select **Apply**.
4. Choose which [premium models](premium-models.md#add-or-hide-models) to show.

Once a key works, your license moves to **Settings → Copilot → Plus**. The top of the tab shows your plan and how much of your five-hour and weekly limits you have used.

- **Manage plan** opens the [Copilot dashboard](https://www.obsidiancopilot.com/en/dashboard).
- **Remove** takes the key off this device and turns Plus features off. To change keys, remove the current one, then enter the new one.

If a key stops working, **Basic** and **Plus** show it as **Inactive**. Select **Enter another key** or **Renew plan**. Your Plus switches keep their settings until a key works again.

Use the [Copilot dashboard](https://www.obsidiancopilot.com/en/dashboard) for current plan, allowance, and credit details. Removing a Copilot license does not remove your BYOK providers or vendor subscriptions.

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [API keys and local models](llm-providers.md)
- [Miyo: search your notes by meaning](vault-search-and-indexing.md)
