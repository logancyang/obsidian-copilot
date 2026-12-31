# AI slop check

AI slop is text that sounds like nobody meant it. The AI slop check underlines the sentences in your note that sound that way, tells you which AI pattern each one follows, and gives the note a slop score from 0 to 100. Your text stays as you wrote it, and you decide what to change.

It is a **preview for Supporters**, and it reads English and Chinese.

An **AI pattern** is a way of writing that AI models fall into often, such as knocking down one idea to make the next look bigger. People use these patterns too. The check looks at how the text sounds, and it can't tell who wrote it.

## Check a note

1. [Add your Supporter license](copilot-plus-and-self-host.md#add-or-change-a-license).
2. Open a note and click **Check for AI slop** at its top right. The button shows a page with a pencil. The **AI slop check** panel opens in the right sidebar.
3. The first time, read what Copilot sends, then click **Check this note**.

The panel shows the slop score and lists every mark, and the marks appear in the text. The check works while you edit and in reading view, on desktop and mobile. The panel follows the note you are in.

You can also start it in these places:

- Run **Check for AI slop** from the command palette. Use it often? Set a hotkey for it in **Settings → Hotkeys**.
- Open the note's **More options** menu and choose **Check for AI slop**.
- Right-click in the editor and choose **Copilot → Check for AI slop**.

To stop, click **×** next to the note's name in the panel. The score and every mark disappear. Copilot checks a note only after you ask it to, and it asks again before it checks a note with more than 2,000 sentences.

Copilot adds the panel to the right sidebar once. Close its tab if you don't want it there, and it stays closed until you check a note.

## Read a mark

The line under the text shows how much the pattern adds to the score:

| Line        | Strength | What it means                      |
| ----------- | -------- | ---------------------------------- |
| Thick line  | Strong   | Readers notice this pattern first  |
| Thin line   | Medium   | It adds a fair amount to the score |
| Dotted line | Light    | It adds a little, so fix it last   |

Click an underlined sentence, or its row in the panel. The panel shows the name of its pattern, what it does and one way to fix it. When the sidebar is closed, the same card opens next to the sentence.

If you want to keep a sentence, click **Dismiss**. Its mark goes away and stops counting in the score. To bring dismissed marks back, click **Show again** at the bottom of the panel. Copilot remembers what you dismissed until you close Obsidian.

## Ask Copilot to fix the marks

Copilot can read the marks too. With the check on for a note, open [Copilot Chat](agent-mode-and-tools.md) and ask, for example:

- "Fix the AI slop in this note."
- "Fix only the strong marks, and keep my first paragraph."
- "Why is the open mark smelly? Give me three other ways to say it."

Copilot sees the score, each marked sentence, its pattern, how strong it is and the suggested fix. It can also see which mark you have open and how many you dismissed. After it edits the note, the panel shows the new score.

Copilot can't turn the check on. If you ask about a note you haven't checked, it asks you to check the note first.

## Read the slop score

The slop score says how much the note sounds like AI slop to a reader. Higher is smellier.

| Score     | Reads as        |
| --------- | --------------- |
| 0 to 24   | Fresh           |
| 25 to 49  | Slightly smelly |
| 50 to 74  | Smelly          |
| 75 to 100 | Strong smell    |

A low score doesn't mean an AI detector will pass the text, because detectors look for something else.

The bottom of the panel names patterns that are **too faint to mark**. They count a little across the whole note, with no single sentence to point at.

When you change a marked sentence, its mark disappears at once. About a second after you stop typing, Copilot checks the changed sentences and updates the score.

## What it leaves out

Copilot rates only what you wrote. It skips headings, titles written as a bold line, code, tables, math, properties, tags, links to web addresses and passages you quote with `>`. Text in callouts counts, because it is usually yours.

## What gets shared

When you check a note, Copilot sends its sentences to Brevilabs. Brevilabs passes them on to TypeSafe AI, the company that runs Jev, the model that finds the patterns. While the check stays open, Copilot also sends the sentences you change, together with the text around them. It doesn't send the note's name, folder, headings, bold titles, code, tables or properties.

Brevilabs does not keep this content after returning the answer. The [privacy policy](https://www.obsidiancopilot.com/en/privacy) explains what its providers may do with it. Copilot sends nothing from notes you don't check, and **×** in the panel stops it. The score itself is worked out on your device.

When you ask Copilot Chat about the marks, the agent you chat with reads the marked sentences, the same way it reads the note.

## When something goes wrong

- **Brevilabs didn't answer:** check your connection and click **Try again**. Marks from the last check stay in place.
- **Brevilabs didn't accept your license:** click **Open license settings** and check your key.
- **You've reached this hour's limit for checks:** wait an hour, then click **Try again**. [AI boost search](ai-boost.md) counts toward the same limit.
- **The note is mostly in another language:** the check reads English and Chinese for now.
