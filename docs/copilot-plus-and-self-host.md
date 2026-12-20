# Copilot Plans, Privacy, and Self-Hosting

Copilot Chat is free. You can use it with your own API keys, local models, a Claude Code subscription, or a ChatGPT plan through Codex. A Copilot paid plan is optional and adds managed models or services when you do not want to assemble everything yourself.

This guide explains the practical difference between the plans, who supplies each model, and where your data goes. See the [live pricing page](https://www.obsidiancopilot.com/en/pricing) for current prices, allowances, and promotions.

## Choose a plan by what you need

| Plan          | Best for                                                    | What it adds                                                                                                                        |
| ------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Free**      | You already have model access or want a local setup         | Copilot Chat, Projects, Quick Ask, Copilot Commands, BYOK, local models, and custom Skills                                          |
| **Lite**      | You want Copilot-hosted models without configuring API keys | Hosted models with plan allowances and optional credits                                                                             |
| **Plus**      | You want premium models and an AI team in your vault        | Premium models, Copilot Teammates, Connectors, AI boost search, premium web search, YouTube and X, and OpenArtifacts sharing        |
| **Supporter** | You want a long-term local-first setup and early access     | Lifetime Self-Host Mode and Miyo, two years of Plus, preview access, and ongoing credit-purchase benefits shown on the pricing page |

Existing Believer customers keep their original benefits. The plugin may show **Lifetime** for a Believer or Supporter license because both grant the same long-term self-host entitlement inside Copilot.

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

## Lite

Lite adds Copilot-hosted models. Enter the Copilot license key once, then eligible models appear in the OpenCode and Quick Chat model lists without separate provider setup.

Lite is a good fit when you want managed model access but do not need Copilot's collaboration and premium research features. Usage is subject to the current plan allowances. You can purchase Copilot credits from the dashboard when you need additional hosted usage.

Lite does not include:

- Copilot Teammates, Connectors or AI boost search
- Premium web search, YouTube and X
- OpenArtifacts sharing
- Self-Host Mode

Your own BYOK, Claude, Codex, local model, Commands, Projects, Quick Ask, and custom Skills continue to work independently of the Lite allowance.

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

Plus is for people who want Copilot to provide both the models and the services around them. It does not include Self-Host Mode.

## Supporter

Supporter is the ownership-focused lifetime option. Its current benefits include:

- Lifetime **Self-Host Mode**
- Two years of **Plus**
- Lifetime **Miyo**
- Preview access to supported new features
- The credit-purchase bonus described on the live pricing page

After the included Plus period ends, the lifetime Self-Host and Miyo benefits remain. Hosted Copilot models still require an active plan or purchased credits.

## Understand who supplies the model

The label in the model picker tells you which service handles the conversation:

| Model source                | How access works                                               | Who processes the prompt                                        |
| --------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------- |
| **Copilot-hosted**          | Lite, Plus, or included Supporter access                       | Brevilabs and the enterprise model provider used for that model |
| **Cloud BYOK**              | Your API key under BYOK                                        | The provider and endpoint you configured                        |
| **Local BYOK**              | Ollama, LM Studio, or another local OpenAI-compatible endpoint | Your local endpoint                                             |
| **opencode-reported model** | Authentication managed by OpenCode                             | The provider behind that OpenCode model                         |
| **Claude**                  | Claude Code login or environment                               | Anthropic under your Claude account                             |
| **Codex**                   | Codex CLI login through `codex-acp`                            | OpenAI under your Codex or ChatGPT account                      |

A Claude or ChatGPT subscription is not an API key. Use the Claude or Codex agent setup for those subscriptions. Use BYOK only when you have API access or an OpenAI-compatible endpoint.

## Understand service data routes

The selected model is only one possible route. A feature may call another service for the part of the task you asked it to perform:

- A **Copilot-hosted Skill** sends the search query or URL needed by that Skill to Brevilabs.
- In [Copilot search](copilot-search.md), desktop searches for chats, actions, teammates and projects run on your device. With Miyo connected, **All** and **Notes** use your configured Miyo server. If you turn on [AI boost search](ai-boost.md) (Plus), Copilot also sends search text, metadata and excerpts from up to 25 files to Brevilabs for scoring with TypeSafe AI’s Jev. [Learn what gets shared](copilot-search.md#what-gets-shared).
- In **Copilot Chat**, **Miyo document processing** gives agents Copilot's Miyo parse tool, which asks the connected Miyo service to parse PDF and EPUB files. A configured remote Miyo server parses vault files there and can't reach files outside the vault. If Miyo cannot parse a file, the agent reads it with its own tools.
- In **Quick Chat**, **Miyo document processing** uses the connected Miyo service to read PDFs. A configured remote Miyo server processes the document there rather than on this computer. Without Miyo document processing, Quick Chat does not send PDFs anywhere and tells you to use Miyo or Copilot Chat.
- Saved **project context** is not converted. The agent receives the path of each file, such as a PDF or Office document, and reads it itself. It fetches a saved web page or YouTube link only when a question needs it, through its own tools or a Copilot-hosted Skill.
- An agent can read a local note and include relevant text in the prompt sent to the selected model. Opening Copilot Chat alone does not upload the whole vault.

For a workflow that does not send task content to Brevilabs, use direct Markdown context, local tools or local Miyo, and a local model. Disable Copilot's cloud-backed Skills for every agent you use.

The [privacy policy](https://www.obsidiancopilot.com/en/privacy) describes how Copilot's hosted requests are processed. Your model provider and Miyo server have their own boundaries and terms.

## Self-Host Mode is a guide, not a firewall

Supporter and eligible legacy licenses can open **Settings → Copilot → Self-Host** and enable **Self-Host Mode**.

When it is on, Copilot:

- Lets you supply Firecrawl, Perplexity, Parallel, or Exa credentials for web search.
- With OpenCode selected, routes Copilot Chat web searches through that selected provider while keeping its API key inside Obsidian. This does not require Obsidian's command line interface.
- Disables OpenCode's native web-search and web-fetch tools so they cannot bypass the selected route. Full-page fetching through OpenCode is unavailable until the self-host providers share a supported fetch interface.
- Lets you supply a Supadata key for YouTube transcripts.
- Directs you to BYOK for local or self-hosted model endpoints.
- Flags and sorts cloud agents and models below local or self-hosted choices.

It does not disable the cloud. Claude, Codex, Copilot-hosted models, cloud BYOK providers, Firecrawl, Perplexity, Parallel, Exa, and Supadata can still send data to their services when you select them. The warnings make those routes visible so you can decide.

You do not need Self-Host Mode to use a local BYOK model or local Miyo. Those are available independently.

## Add or change a license

1. Open **Settings → Copilot → Basic**.
2. Paste your license key under **Copilot license**.
3. Select **Apply**.
4. Review the hosted models enabled under **Basic → Agents → OpenCode** and **Basic → Agents → Quick Chat**.

Use the [Copilot dashboard](https://www.obsidiancopilot.com/en/dashboard) for current plan, allowance, and credit details. Removing a Copilot license does not remove your BYOK providers or vendor subscriptions.

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [Model Sources and BYOK](llm-providers.md)
- [Miyo: Local-First Search and AI Ownership](vault-search-and-indexing.md)
- [Settings: Basic](settings.md#basic)
- [Settings: Self-Host](settings.md#self-host)
