# AI boost search

AI boost search reads your question, scores the notes that match and puts the most relevant ones first in [Copilot search](copilot-search.md). With Plus and [Miyo](miyo-setup.md), it is **on by default**. While it is on, your search and details of the matching files [are sent to Brevilabs](#whats-shared-with-copilot).

Take the search "why do customers cancel". Without AI boost, an interview that mentions customers comes first.

![Note results without AI boost, with the Turn on AI boost button at the bottom](https://images.brevilabs.com/newsletters/copilot-docs/ai-boost/boost-off-a4637370.png)

With AI boost, the note that answers the question moves to the top with a score of 94%, and weak matches are gone.

![The same search with AI boost, led by Retention pre-read at 94%](https://images.brevilabs.com/newsletters/copilot-docs/ai-boost/boost-on-17c1c8c2.png)

## Set up AI boost search

1. [Add your Plus license](plus-getting-started.md#2-add-your-license) and [connect Miyo](miyo-setup.md).
2. Open **Copilot search** and choose **Notes**.
3. Type your question. The colored **AI boost** button at the bottom of the list shows that scoring is on. In **All**, it appears beside the **Notes** heading when your search finds notes.

Use it every day? [Set a hotkey for Copilot search](copilot-search.md#set-a-hotkey).

## Read the scores

- **Green** is a strong match, 80% or higher.
- **Yellow** is a possible match, 40% to 79%.
- Desktop search hides results below 10%.

Type at least three characters to get scores. AI boost scores up to 25 files per search: 20 matches from Miyo and five file name matches. If scoring fails, you see the usual results without percentages.

## Turn AI boost search off or on

Turn it off in either place:

- In **Copilot search**, click the colored **AI boost** button. The same search refreshes without percentages. Click **Turn on AI boost** to turn it back on.
- In **Settings → Copilot → Plus**, turn off **AI boost search**.

Both change the same setting, and it follows a synced vault.

## If AI boost isn't working

Without Miyo, the **AI boost search** row under **Settings → Copilot → Plus** says **Needs Miyo, which isn't set up.** Click **Set up Miyo**.

## What's shared with Copilot

When you pause after typing at least three characters and there are matches, Copilot sends Brevilabs:

- Your search text and the current date and time.
- For up to 25 matching files: the name, folder, type, size, dates, tags and properties.
- Up to 1,000 characters from the start of each matching note, and up to 1,000 from the part that matched.

Brevilabs uses TypeSafe AI's Jev to score the matches. Brevilabs doesn't keep this after returning the result, or use it to train models. Turning AI boost off stops this. See [what gets shared](copilot-search.md#what-gets-shared) for the full list.

See [what each Plus feature shares](copilot-plus-and-self-host.md#what-each-plus-feature-shares).
