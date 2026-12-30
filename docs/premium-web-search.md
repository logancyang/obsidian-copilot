# Premium web search

Let your agent search the web and compare what it finds with your notes. Copilot's search is built for agents, so the agent gets readable results with sources instead of pages made for a browser.

Ask in plain words, with the note open that you want it to work from:

![A question that asks for this year's cherry blossom forecast and checks it against an open trip plan](https://images.brevilabs.com/newsletters/copilot-docs/premium-web-search/ask-the-web-165079fb.png)

## Turn on web search

Web search requires Plus and is off by default.

1. Open **Settings → Copilot → Skills** and scroll to **Built-in skills**.
2. Beside **copilot-web-search**, click **⋮**, then **Enable skill**.
3. Do the same for **copilot-web-fetch**, so the agent can open a page you link to.
4. If an open chat shows **settings changed**, click **Reload**.

![Enabling copilot-web-search and copilot-web-fetch under Built-in skills](https://images.brevilabs.com/newsletters/copilot-docs/premium-web-search/enable-web-search-634ffafa.webp)

The icons on each row show which agents can use the skill. Click one to turn it on or off for that agent.

## Ask a question

Ask for what you need and say you want a web search:

- "Search the web for the 2027 cherry blossom forecast for Kyoto. Do my dates still work?"
- "Find three recent reviews of this espresso machine and add a comparison table to this note."
- "Read this article and tell me what it adds to my notes: (link)"

In **Safe** mode, the agent asks before it searches. Click **Allow once**, or the agent's "always" option, such as **Always allow** in OpenCode or **Allow always** in Claude, to skip the question next time.

## Search in Quick Chat and on mobile

In [Quick Chat](chat-interface.md), choose **Copilot Plus** in the mode menu and ask it to search the web. There is nothing to turn on.

## If the agent doesn't use it

- Check that both skills are on for the agent you're chatting with.
- Start your message with "Search the web".
- Check that your license is active under **Settings → Copilot → Basic**.

With these skills off, the agent uses its own web tools if it has any.

## Web search privacy

Copilot sends the search text or page link to Brevilabs to get the result. [Self-Host Mode](self-host.md) lets you use your own search provider instead.
