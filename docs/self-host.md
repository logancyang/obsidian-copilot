# Self-Host Mode

Self-Host Mode turns on custom services: your agents and Quick Chat search the web and read YouTube videos with your own provider accounts. It also puts your local models first. It comes with Supporter and earlier Believer licenses.

You don't need it to use [a local model](llm-providers.md#local-and-custom-endpoints) or Miyo on your computer. Both work on any plan.

> **Self-Host Mode doesn't block the cloud.** Claude, Codex, premium models and cloud providers still send data to their services when you choose them. Copilot marks them with a warning and lists them after your local ones.

## Turn on Self-Host Mode

1. Open **Settings → Copilot → Self-Host**.
2. Turn on **Enable Self-Host Mode**.

OpenCode restarts right away, so no chat keeps searching the old way.

## Use your own web search

1. Choose a **Web search provider**: **Firecrawl**, **Perplexity Sonar**, **Parallel** or **Exa**.
2. Paste your API key for that provider.
3. Check that **Premium web search** is on under **Settings → Copilot → Plus**.

OpenCode, Claude, Codex and Quick Chat then search with your provider. Without a provider key, agents search through Brevilabs.

Agents can't read a full web page with custom services on. They tell you so, and answer from search results when those are enough. The **Plus** tab says which services use your keys.

These providers are separate services with their own prices and privacy terms.

## Read YouTube videos

Paste a [Supadata](https://supadata.ai) key under **Supadata API key**. Agents and Quick Chat then get [YouTube](youtube.md) transcripts through your own account.

[X posts](x-posts.md) still go through Brevilabs.

## Use your own models

Click **Open BYOK** and add [Ollama, LM Studio or another compatible server](llm-providers.md#local-and-custom-endpoints).

## Keep a task on your computer

Use a local model, Miyo running on your computer, and notes instead of web pages. Under **Settings → Copilot → Plus**, turn off **Premium web search**, **YouTube**, **X** and **Flag chats waiting on you**.

## Related

- [Plans and privacy](copilot-plus-and-self-host.md)
- [API keys and local models](llm-providers.md)
- [Miyo](vault-search-and-indexing.md)
