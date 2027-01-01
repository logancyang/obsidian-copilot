# Premium web search

Let your agent search the web and compare what it finds with your notes. Copilot's search is built for agents, so the agent gets readable results with sources instead of pages made for a browser.

Ask in plain words, with the note open that you want it to work from:

![A question that asks for this year's cherry blossom forecast and checks it against an open trip plan](https://images.brevilabs.com/newsletters/copilot-docs/premium-web-search/ask-the-web-165079fb.png)

## Ask a question

Premium web search works as soon as [your Plus license is active](plus-getting-started.md#2-add-your-license).

Ask for what you need and say you want a web search:

- "Search the web for the 2027 cherry blossom forecast for Kyoto. Do my dates still work?"
- "Find three recent reviews of this espresso machine and add a comparison table to this note."
- "Read this article and tell me what it adds to my notes: (link)"

## Turn premium web search on or off

Premium web search is on by default. To turn it off, open **Settings → Copilot → Plus** and turn off **Premium web search**. One switch covers both searching and reading pages.

With it off, the agent uses its own web tools if it has any.

## Search in Quick Chat and on mobile

In [Quick Chat](chat-interface.md), choose **Copilot Plus** in the mode menu and ask it to search the web. There is nothing to turn on.

## If the agent doesn't use it

- Check that **Premium web search** is on under **Settings → Copilot → Plus**.
- Start your message with "Search the web".
- Check that your license is active under **Settings → Copilot → Basic**.

## What's shared with Copilot

- **When an agent searches:** the search text the agent writes.
- **When an agent reads a page:** the page's link.

Your notes aren't sent, but an agent can use words from them in a search. Brevilabs passes the request to a search provider, which may process it outside the US. Brevilabs doesn't keep the search, link or page after returning the result, or use them to train models.

With [custom services](self-host.md) on, searches go to your own search provider once you add its key, and agents can't read a full page.

See [what each Plus feature shares](copilot-plus-and-self-host.md#what-each-plus-feature-shares).
