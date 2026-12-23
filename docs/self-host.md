# Self-Host Mode

Self-Host Mode lets OpenCode and Quick Chat search the web with your own provider, and puts your local models first. It comes with Supporter and earlier Believer licenses.

You don't need it to use [a local model](llm-providers.md#local-and-custom-endpoints) or Miyo on your computer. Both work on any plan.

> **Self-Host Mode doesn't block the cloud.** Claude, Codex, premium models and cloud providers still send data to their services when you choose them. Copilot marks them with a warning and lists them after your local ones.

## Turn on Self-Host Mode

1. Open **Settings → Copilot → Self-Host**.
2. Turn on **Enable Self-Host Mode**.

OpenCode restarts right away, so no chat keeps searching the old way.

## Use your own web search

1. Choose a **Web search provider**: **Firecrawl**, **Perplexity Sonar**, **Parallel**, **Exa** or **SearchApi**.
2. Paste your API key for that provider.
3. Open **Settings → Copilot → Skills** and check that **copilot-web-search** is on.

Use **OpenCode** or **Quick Chat** to search with your provider. In this mode OpenCode can search, but it can't open a full web page. Claude and Codex don't use your provider.

These providers are separate services with their own prices and privacy terms.

## Read YouTube videos

Paste a [Supadata](https://supadata.ai) key under **Supadata API key**. **Quick Chat** then gets transcripts through your own account. In Copilot Chat, [YouTube](youtube.md) still uses Copilot's service.

## Use your own models

Click **Open BYOK** and add [Ollama, LM Studio or another compatible server](llm-providers.md#local-and-custom-endpoints).

## Keep a task on your computer

Use a local model, Miyo running on your computer, and notes instead of web pages. Turn off **copilot-web-search**, **copilot-web-fetch**, **copilot-youtube-transcript** and **copilot-fetch-x** in [Skills](skills.md).

## Related

- [Plans and privacy](copilot-plus-and-self-host.md)
- [API keys and local models](llm-providers.md)
- [Miyo](vault-search-and-indexing.md)
