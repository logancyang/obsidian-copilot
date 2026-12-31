# AI boost search

AI boost search reads your question, scores the notes that match and puts the most relevant ones first in [Copilot search](copilot-search.md). It requires Plus and [Miyo](miyo-setup.md). Each device asks once before it sends your first search.

Take the search "why do customers cancel". Without AI boost, an interview that mentions customers comes first.

![Note results without AI boost, with the Turn on AI boost button at the bottom](https://images.brevilabs.com/newsletters/copilot-docs/ai-boost/boost-off-a4637370.png)

With AI boost, the note that answers the question moves to the top with a score of 94%, and weak matches are gone.

![The same search with AI boost, led by Retention pre-read at 94%](https://images.brevilabs.com/newsletters/copilot-docs/ai-boost/boost-on-17c1c8c2.png)

## Turn on AI boost search

1. [Add your Plus license](plus-getting-started.md#2-add-your-license) and [connect Miyo](miyo-setup.md).
2. Open **Copilot search** and choose **Notes**.
3. Click **Turn on AI boost** at the bottom of the list. In **All**, it appears beside the **Notes** heading when your search finds notes.
4. Read what Copilot sends, then click **Turn on AI boost** to confirm.

![The AI boost for Copilot Plus dialog](https://images.brevilabs.com/newsletters/copilot-docs/ai-boost/boost-dialog-a6090e6b.png)

Your current search updates right away. Your choice applies to this vault on this device.

Use it every day? [Set a hotkey for Copilot search](copilot-search.md#set-a-hotkey).

## Read the scores

- **Green** is a strong match, 80% or higher.
- **Yellow** is a possible match, 40% to 79%.
- Desktop search hides results below 10%.

Type at least three characters to get scores. AI boost scores up to 25 files per search: 20 matches from Miyo and five file name matches. If scoring fails, you see the usual results without percentages.

## Turn off AI boost search

Click the colored **AI boost** button. Scoring stops immediately and the same search refreshes without percentages.

To hide AI boost from Copilot search, open **Settings → Copilot → Plus** and turn off **AI boost search**. It is on by default. Turning it back on brings back each device's choice.

## If AI boost isn't working

Check the **AI boost search** row under **Settings → Copilot → Plus**:

- **Needs Miyo, which isn't set up.** Click **Set up Miyo**.
- **Off on this device until you say yes in Copilot search.** Click **Open Copilot search**, then **Turn on AI boost**.
- **Not in your current plan.** Your plan doesn't include AI boost search.

## AI boost search privacy

While AI boost is on, Copilot sends your search text and details from up to 25 matching files to Brevilabs for scoring. See [what gets shared](copilot-search.md#what-gets-shared) for the full list.
