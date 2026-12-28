# Relevant Notes

Relevant Notes brings related notes into view while you work. You can read a suggestion, link it into your writing, or add it to a chat before asking your question.

This guide covers two workflows: discovering connections while writing a note, and finding useful context while composing a chat message.

## Before you use Relevant Notes

Use desktop Copilot 4.0.8 or newer with Miyo 0.2.27 or newer, running and connected to your indexed vault. If you have not connected it yet, follow [Connect Miyo with Obsidian Copilot](miyo-setup.md).

## 1. Open Relevant Notes

On the Copilot Chat home, click **Relevant notes** at the top. To keep the suggestions beside your editor or chat, click **Open in separate pane**. You can still open the list from the home while the pane is open, and **Open in separate pane** brings the existing pane into view. You can also find **Open Relevant Notes** under **Actions** in [Copilot search](copilot-search.md) or in the command palette.

The percentage beside each note shows how closely it matches. Hover over a note to read its preview, with the percentage to one decimal place. The preview shows the note's formatted Markdown without its properties and scrolls for longer notes.

Check that **Live** is on. The source label tells you what the suggestions relate to: the note name, or **Chat context**.

## 2. Discover related notes while writing

Open a note with some text and begin writing. As the subject develops, Relevant Notes can bring different notes into view.

In this demo, a weekend plan starts with hiking, then shifts toward visiting Hong Kong. The suggestions change along with the writing.

<video controls muted loop playsinline preload="metadata" aria-label="Relevant Notes changes as the note shifts from hiking to a Hong Kong visit" style="width: 100%; height: auto;">
  <source src="https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/live-relevant-editor-clean-62eb5ce757a0.mp4" type="video/mp4">
  <a href="https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/live-relevant-editor-clean-62eb5ce757a0.mp4">Watch: Relevant Notes changes as the note shifts from hiking to a Hong Kong visit</a>
</video>

Hover over a suggested title to preview the note. Click **Open note** when you want to read it in full.

The percentage beside a suggestion describes its similarity to the source context. Use the preview to decide whether it is useful; the number is not a measure of factual accuracy.

## 3. Link a suggestion into your note

Keep the note you are writing open in an editable view. Drag a suggested note's title from Relevant Notes to the place in your editor where you want the reference.

Obsidian inserts a link to that note. This adds a reference, not a copy of its contents.

**What to look for:** the linked note title appears at the drop position in your writing.

<video controls muted loop playsinline preload="metadata" aria-label="Drag Daily Notes Best Practices into the editor to insert a note link" style="width: 100%; height: auto;">
  <source src="https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/relevant-notes-drag-to-note-d16596640a03.mp4" type="video/mp4">
  <a href="https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/relevant-notes-drag-to-note-d16596640a03.mp4">Watch: Drag Daily Notes Best Practices into the editor to insert a note link</a>
</video>

## 4. Find context before sending a question

With Live on, start typing in Copilot Chat. Suggestions follow your draft and conversation, so you can discover useful context before sending the message.

Try a question related to material in your vault. The demo uses:

> Help me plan our next team workshop.

Hover over a useful suggestion and choose **Add to chat**. Check that the note appears in your chat context, then make your question more specific using what you found.

<video controls muted loop playsinline preload="metadata" aria-label="Preview a related note and add it to Copilot Chat while drafting a question" style="width: 100%; height: auto;">
  <source src="https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/live-relevant-notes-clean-35f7a92dda84.mp4" type="video/mp4">
  <a href="https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/live-relevant-notes-clean-35f7a92dda84.mp4">Watch: Preview a related note and add it to Copilot Chat while drafting a question</a>
</video>

For example, a note about silent writing might remind you to ask for a workshop that starts with five minutes of individual thinking.

Suggested notes are not all attached automatically. You choose which ones to add before sending.

## How Relevant Notes picks notes

Miyo finds every suggestion and its percentage. Copilot keeps Miyo's order. **Outgoing link** and **Backlink** badges mark suggestions that link to or from the source note, but links and backlinks never add rows of their own.

Miyo's folder rules decide which notes can appear. To keep a folder out of the list, exclude it in Miyo. See [Review which notes are included](miyo-setup.md#3-review-which-notes-are-included).

## Which context Relevant Notes uses

With **Live** on, Relevant Notes follows the last editor or chat you focused. Clicking inside Relevant Notes keeps the current source. **Live** is on by default, and Copilot remembers your choice.

For a chat, suggestions use the conversation, your unsent draft, selected text, and notes attached to the chat. A Project chat also uses the Project's linked notes and folders until you type or send a message. An empty message box still uses the conversation; a completely empty chat uses the active note.

Suggestions refresh after you pause typing for half a second, when attachments change, and when the agent finishes a response. The previous results stay visible while a refresh runs. If your system is set to reduce motion, the list updates without animation.

**Add to chat** adds a suggested note to the chat and refreshes the suggestions. Notes attached in full don't appear as suggestions; a note you quoted only part of still can. Miyo looks up attachments it has already indexed and does not index new ones. Copilot shows a notice for attachments it skipped.

With **Live** off, only the active note supplies context. The list stays fixed until you open another note or reconnect Miyo. Editor suggestions follow Miyo's index, so they arrive a few seconds after you type.

If suggestions seem unrelated to what you intended, check the source label first. Then check that the note or chat you want to work with is active.

## If suggestions do not appear

Relevant Notes shows a card that names the problem. None of these cards lists linked notes or backlinks instead.

| Card                                      | What to do                                                                                                                                                                                                                     |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Add semantic matches with Miyo**        | Download Miyo and connect it. **Open Miyo settings** opens **Settings → Copilot → Miyo**.                                                                                                                                      |
| **Miyo is not connected**                 | Start Miyo, then click **Check connection** in **Settings → Copilot → Miyo**.                                                                                                                                                  |
| **This vault isn't registered in Miyo**   | Add the named vault in Miyo. On a local connection, **Open folder settings in Miyo** opens it. With a remote server or on mobile, **Review Miyo connection** opens Copilot's Miyo settings; add the vault in Miyo on the host. |
| **Miyo is still indexing this note**      | Let indexing finish, then click **Refresh**.                                                                                                                                                                                   |
| **Miyo found no text in this note**       | Miyo read the note and found no searchable text. Add text, or try another note.                                                                                                                                                |
| **Miyo couldn't index this note**         | Read Miyo's error on the card. On a local connection, **Open Miyo** opens this vault's folder; with a remote server or on mobile, check the folder on the host.                                                                |
| **This note is excluded in Miyo**         | The card names the rule that excludes it when Miyo reports one. Change the folder's rules in Miyo; on a local connection, **Open folder settings in Miyo** opens them.                                                         |
| **This note isn't indexed in Miyo**       | An older Miyo can't report why. Update Miyo to see the reason.                                                                                                                                                                 |
| **No semantic matches yet**               | Miyo is connected but found no related notes. Try a note with more text, or a more specific chat message.                                                                                                                      |
| **No usable chat context**                | The attachments aren't in Miyo. Write a message or add an indexed note.                                                                                                                                                        |
| **Chat context is too large**             | Remove some attached context or start a shorter chat.                                                                                                                                                                          |
| **Miyo couldn't use this chat context**   | Check that this vault is registered in Miyo, then try again. **Open Miyo settings** opens **Settings → Copilot → Miyo**.                                                                                                       |
| Editor suggestions work, chat ones do not | Chat suggestions need Miyo 0.2.27 or newer. With an older Miyo, Relevant Notes uses the open note and shows its name as the source. Update Miyo, and open a Markdown note if no source is shown.                               |

For connection problems, see [Miyo is unavailable or search is not running](troubleshooting-and-faq.md#miyo-is-unavailable-or-search-is-not-running).

[Watch the full Relevant Notes demo →](https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/releases/4.0.8/relevant-notes-demo-20260910.mp4)
