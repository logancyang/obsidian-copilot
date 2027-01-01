# Release Notes

# v4.2.1 - Plus Settings Tab, AI Chat Status, Project Home

[![Demo video: Obsidian Copilot 4.2.1: Plus Settings Tab, AI Chat Status, Project Home](https://images.brevilabs.com/newsletters/copilot-releases/4.2.1/github-thumbnail-da369371.png)](https://www.youtube.com/watch?v=mUi1ts5hftM)

Everything in **Copilot Plus** now has its own settings tab and is ready as soon as your license is active. Web search, YouTube and X posts now work in Codex chats too, and Copilot keeps track of the chats still waiting for your answer.

We also heard your feedback and brought two things back. Select a project on the home, and you see your previous project chats. And if you use teammates, you can still chat with Copilot, the default Copilot agent.

## ⭐ Copilot Plus in one place

You no longer have to hunt for what your plan includes. The new **Plus** tab in Copilot settings lists every Plus feature, with one switch for each tool and a link to its guide.

![The Plus tab in Copilot settings. Premium web search, YouTube, X, OpenArtifacts, AI chat status and AI boost search are all switched on, each with a short description and a Guide link.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.1/plus-tab-03229d49.png)

Ask any agent to search the web, summarize a YouTube video or read an X post. It works in Claude, OpenCode and now Codex, with nothing to set up. ([#5155](https://github.com/logancyang/obsidian-copilot/pull/5155), [#5157](https://github.com/logancyang/obsidian-copilot/pull/5157), [#5159](https://github.com/logancyang/obsidian-copilot/pull/5159), [#5160](https://github.com/logancyang/obsidian-copilot/pull/5160), [#5161](https://github.com/logancyang/obsidian-copilot/pull/5161), [#5172](https://github.com/logancyang/obsidian-copilot/pull/5172), @zeroliu)

![A Codex chat finds a YouTube video comparing quartz and butcher block counters with Copilot web search, reads its transcript, and lists the three main points.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.1/codex-web-youtube-785a3b26.png)

### AI chat status

An agent asks you a question, you read it, and then you forget to answer. With Plus, Copilot now spots chats that are waiting for you and keeps them at the top of the home until you reply or mark them as done. ([#5145](https://github.com/logancyang/obsidian-copilot/pull/5145), @zeroliu)

![The home says 2 need you. A chat about contractor quotes ends with "Draft his acceptance email?" and has a sparkles icon with the message "Copilot detects this chat needs you".](https://images.brevilabs.com/newsletters/copilot-releases/4.2.1/ai-chat-status-e3d38ffd.png)

## ✨ Enhancements

- Select a project on the Copilot home to see your previous project chats, with the project's files and settings one click away. ([#5126](https://github.com/logancyang/obsidian-copilot/pull/5126), [#5017](https://github.com/logancyang/obsidian-copilot/pull/5017), [#5165](https://github.com/logancyang/obsidian-copilot/pull/5165), [#5099](https://github.com/logancyang/obsidian-copilot/pull/5099), @zeroliu)
  ![The home asks "What's next for Kitchen renovation?" and lists only that project's chats, with one that needs you first, chats from two weeks ago below, and the project's Archive at the end.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.1/project-home-c890597c.png)
- Chat with the default Copilot agent even when you have teammates. **Copilot** is always at the top of the teammate menu, and new chats start with it unless you have set a default teammate. ([#5153](https://github.com/logancyang/obsidian-copilot/pull/5153), @zeroliu)
  ![The teammate menu on the home with Copilot first and selected, then Maya the travel planner and Venkat the project manager.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.1/copilot-default-9ca5cb59.png)
- Copilot settings are shorter and easier to scan. When an agent can't run, its tab says what is wrong and has the button to fix it. ([#5174](https://github.com/logancyang/obsidian-copilot/pull/5174), [#5171](https://github.com/logancyang/obsidian-copilot/pull/5171), [#5173](https://github.com/logancyang/obsidian-copilot/pull/5173), [#5175](https://github.com/logancyang/obsidian-copilot/pull/5175), [#5176](https://github.com/logancyang/obsidian-copilot/pull/5176), [#5177](https://github.com/logancyang/obsidian-copilot/pull/5177), [#5178](https://github.com/logancyang/obsidian-copilot/pull/5178), [#5179](https://github.com/logancyang/obsidian-copilot/pull/5179), [#5181](https://github.com/logancyang/obsidian-copilot/pull/5181), [#4350](https://github.com/logancyang/obsidian-copilot/pull/4350), @zeroliu, @logancyang)
  ![The Agents section in Copilot settings. The OpenCode tab says OpenCode isn't installed, next to an Install OpenCode button.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.1/agent-settings-20b6503d.png)
- Right-click a link in a reply to open it in your browser or copy it. Right-click an image to copy it or open it. ([#4994](https://github.com/logancyang/obsidian-copilot/pull/4994), [#4998](https://github.com/logancyang/obsidian-copilot/pull/4998), [#4999](https://github.com/logancyang/obsidian-copilot/pull/4999), @zeroliu)
  ![A right-click menu on a video link in a chat reply, with Open in default browser and Copy link.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.1/reply-link-menu-446ab239.png)
- Typing in the chat box lags less. Obsidian does about 90% less styling work after each change, down from 49 ms to 5 ms in the vault we measured. ([#4996](https://github.com/logancyang/obsidian-copilot/pull/4996), @logancyang)
- Agents can now see large Excalidraw drawings, so they can check their own edits. ([#5053](https://github.com/logancyang/obsidian-copilot/pull/5053), @zeroliu)
- Images and PDFs work with more custom models in Copilot Chat. Copilot now reads what each model accepts from your server's model list. ([#5033](https://github.com/logancyang/obsidian-copilot/pull/5033), @zeroliu)
- When a model provider stops answering an OpenCode chat, the reply shows the error while it retries, so you know why you are waiting. ([#5034](https://github.com/logancyang/obsidian-copilot/pull/5034), @zeroliu)

## 🛠️ Bug Fixes

- You can type in Copilot Chat on iPhone again. The chat stays visible above the keyboard in Obsidian 1.16. ([#5152](https://github.com/logancyang/obsidian-copilot/pull/5152), @zeroliu)
- LM Studio and Ollama models you turned on for OpenCode stay on when you open Obsidian before starting their server. ([#5032](https://github.com/logancyang/obsidian-copilot/pull/5032), @zeroliu)
- Rename a chat's note, and Copilot keeps saving to it after you reopen the chat. ([#5044](https://github.com/logancyang/obsidian-copilot/pull/5044), @zeroliu)
- OpenCode no longer fails to edit a drawing with an `ECONNRESET` error when Obsidian is busy. ([#5031](https://github.com/logancyang/obsidian-copilot/pull/5031), @zeroliu)
- An open image, audio, video or `.tex` file now shows above the message box before you send, so you can remove it. ([#5042](https://github.com/logancyang/obsidian-copilot/pull/5042), @zeroliu)
- If Miyo can't add your vault, Copilot tells you why. ([#5069](https://github.com/logancyang/obsidian-copilot/pull/5069), @logancyang)
- The Copilot home and the teammate face picker display correctly in the Velocity theme. ([#5009](https://github.com/logancyang/obsidian-copilot/pull/5009), @zeroliu)

## ⚠️ Compatibility Notes

- If you have Plus, this update turns on **Premium web search**, **AI chat status** and **AI boost search**, even if you had turned web search or AI boost off. AI chat status sends the end of each agent reply to Brevilabs. With Miyo connected, AI boost sends your search with excerpts from matching notes. You can turn each one off in the **Plus** tab. See [what each feature shares](https://docs.obsidiancopilot.com/copilot-plus-and-self-host/#what-each-plus-feature-shares). ([#5155](https://github.com/logancyang/obsidian-copilot/pull/5155), [#5157](https://github.com/logancyang/obsidian-copilot/pull/5157), [#5145](https://github.com/logancyang/obsidian-copilot/pull/5145), @zeroliu)
- Web search, YouTube and X are no longer in the **Skills** tab. Each now has one switch for all agents, and YouTube or X stays off if you had turned it off for every agent. ([#5155](https://github.com/logancyang/obsidian-copilot/pull/5155), [#5161](https://github.com/logancyang/obsidian-copilot/pull/5161), @zeroliu)
- If you use your own search provider, web searches in Claude and Codex now go to that provider instead of Copilot Plus. ([#5155](https://github.com/logancyang/obsidian-copilot/pull/5155), @zeroliu)
- To send images or PDFs to a custom provider you already added, open **BYOK**, edit the provider and save it once. ([#5033](https://github.com/logancyang/obsidian-copilot/pull/5033), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.2.0 - Teammates & Connectors Now in Plus; Copilot Search & a New Home

[![Demo video: Obsidian Copilot 4.2.0: New Home, Teammates & Connectors for Plus Subscribers](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/github-thumbnail-3ad40361.png)](https://youtube.com/shorts/JRV1t5h2_gw)

All our Supporter previews are graduating. **Copilot Teammates** and **Connectors** are moving to **Plus**. Ask Venkat, your project management teammate, to prepare your weekly review using your notes and upcoming Todoist tasks. ([#4954](https://github.com/logancyang/obsidian-copilot/pull/4954), [#4958](https://github.com/logancyang/obsidian-copilot/pull/4958), @zeroliu)

**Copilot Navigator has become the new home for Copilot Chat. It’s free for everyone.** On desktop, **Copilot search** is also free, with optional **AI boost** for Plus.

## 🏠 The new Copilot home

When you come back to five conversations, you shouldn’t have to open all five to see who’s waiting for you. We’ve redesigned the whole Copilot home so you can manage your chats in one place.

Chats that need your attention now sit in the middle of the home screen, so you can catch up on unread replies, answer questions and review approval requests. Your pinned and recent chats are right below.

![Venkat has a weekly review request in the message box. Two chats need you, with Pinned and Recent chats and their last replies below.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/home-09823467.png)

If you use Copilot Teammates, you can choose who to work with above the message box and set a favorite as your default. ([#4927](https://github.com/logancyang/obsidian-copilot/pull/4927), [#4912](https://github.com/logancyang/obsidian-copilot/pull/4912), [#4913](https://github.com/logancyang/obsidian-copilot/pull/4913), @zeroliu)

You can also switch chats without going back home. Open **Chats** at the top of any conversation to see what else needs you and jump straight to another chat. For older conversations, filter **All chats** by project or teammate. ([#4963](https://github.com/logancyang/obsidian-copilot/pull/4963), [#4938](https://github.com/logancyang/obsidian-copilot/pull/4938), [#4940](https://github.com/logancyang/obsidian-copilot/pull/4940), [#4924](https://github.com/logancyang/obsidian-copilot/pull/4924), [#4917](https://github.com/logancyang/obsidian-copilot/pull/4917), @zeroliu)

![The Chats switcher is open over a kitchen renovation chat. A Kyoto restaurants reply needs you, with a pinned itinerary and recent chats showing their last replies below.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/switcher-1b55abd5.png)

## 🔍 Copilot search

You remember a tip about beating the crowds in Kyoto. Was it in a note or a chat? With **Copilot search**, you can now find a note, a chat, a project or a teammate in one place.

On desktop, click the **magnifying glass** at the top right of the Copilot Chat home screen, or run **Open Copilot search** from the command palette.

![The magnifying glass at the top right of Copilot Chat home shows the Open Copilot search tooltip.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/entry-df40bd0d.png)

Search for “Kyoto” and you can spot the tip right in the preview, alongside matching notes and chats. ([#4937](https://github.com/logancyang/obsidian-copilot/pull/4937), [#4948](https://github.com/logancyang/obsidian-copilot/pull/4948), [#4964](https://github.com/logancyang/obsidian-copilot/pull/4964), [#4968](https://github.com/logancyang/obsidian-copilot/pull/4968), @zeroliu)

![A search for Kyoto shows notes and chats beside a preview of a spring itinerary with cherry blossoms, a pagoda and a tip for visiting the Philosopher’s Path.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/search-a4a580ef.png)

Copilot searches file names and the text of Markdown notes on your device. With Miyo installed and connected, you can also find notes by meaning, even when you can’t remember the exact words.

### AI boost for Copilot Plus

With Copilot Plus, you can turn on **AI boost** for your Miyo searches to bring the most relevant notes to the top and see how closely each one matches. ([#4931](https://github.com/logancyang/obsidian-copilot/pull/4931), [#4964](https://github.com/logancyang/obsidian-copilot/pull/4964), [#4975](https://github.com/logancyang/obsidian-copilot/pull/4975), [#4976](https://github.com/logancyang/obsidian-copilot/pull/4976), @zeroliu)

![The AI boost dialog shows Release dates moving to the top for the question “When do we launch?” and explains what Brevilabs receives for scoring and that it does not retain the data.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/boost-95f99f43.png)

## ✨ Enhancements

- Press **Cmd+F** on Mac or **Ctrl+F** on Windows and Linux to open **Find in chat**. Use **Enter** and **Shift+Enter** to move between matches, even in older messages. ([#4869](https://github.com/logancyang/obsidian-copilot/pull/4869), @zeroliu)
  ![Find in chat shows 1 of 6 for Stonecraft. The current match is orange and the next one is yellow.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/find-9b5f3c50.png)
- Select text in a **Live Preview table** or a **PDF** and choose **Add to chat** to comment on it. Click the quote in chat to jump back to the highlighted passage and edit your comment. ([#4898](https://github.com/logancyang/obsidian-copilot/pull/4898), [#4942](https://github.com/logancyang/obsidian-copilot/pull/4942), [#4896](https://github.com/logancyang/obsidian-copilot/pull/4896), [#4944](https://github.com/logancyang/obsidian-copilot/pull/4944), @zeroliu)
  ![The comment “Backsplash included?” appears on the $6,400 table cell and in the chat input.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/table-245d79d3.png)
  ![The comment “How much extra?” points to the highlighted PDF line “Backsplash quoted separately.” Both comments are ready in chat.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/pdf-18c9234f.png)
- You can also comment on LaTeX source by selecting a line in a `.tex` file in **LaTeX Live** and choosing **Add to chat**. ([#4897](https://github.com/logancyang/obsidian-copilot/pull/4897), @zeroliu)
  ![Add to chat above the selected budget formula in a LaTeX Live source file.](https://images.brevilabs.com/newsletters/copilot-releases/4.2.0/latex-0818fea5.png)
- You can now turn on **GPT-6.3 Astra** in the model settings for Codex. ([#4949](https://github.com/logancyang/obsidian-copilot/pull/4949), @zeroliu)
- Copilot asks before stopping work when you archive an active chat. A late reply won’t bring it back out of the archive. ([#4961](https://github.com/logancyang/obsidian-copilot/pull/4961), @zeroliu)
- Prefer chat tabs? Turn on **Enable tab management** in Copilot settings → **Advanced** to keep a tab for each chat you open. ([#4984](https://github.com/logancyang/obsidian-copilot/pull/4984), @zeroliu)

## 🛠️ Bug Fixes

- You can open links in a reply while the agent is still writing it. ([#4951](https://github.com/logancyang/obsidian-copilot/pull/4951), @zeroliu)
- When you change a teammate’s model, it will take effect immediately in the next task. ([#4966](https://github.com/logancyang/obsidian-copilot/pull/4966), @zeroliu)
- The Claude Code models you turn on stay selected when Claude changes which version a name points to. ([#4962](https://github.com/logancyang/obsidian-copilot/pull/4962), @zeroliu)
- Quoted passages in notes and chat replies are easier to see in dark mode. ([#4900](https://github.com/logancyang/obsidian-copilot/pull/4900), @zeroliu)

## ⚠️ Compatibility Notes

- **AI boost** is off by default, even if you used the preview. Turning it on sends your search and [details and excerpts from matching notes](https://docs.obsidiancopilot.com/copilot-search/#what-gets-shared) to Brevilabs for ranking. ([#4964](https://github.com/logancyang/obsidian-copilot/pull/4964), @zeroliu)
- If Copilot installed Codex for you, it updates the Codex adapter to 2.14.1 automatically. Your own installation stays as it is. ([#4949](https://github.com/logancyang/obsidian-copilot/pull/4949), @zeroliu)
- Copilot now reads the context size reported by each **Ollama** model. If you added Ollama before this update, re-add it using the Ollama template to get the correct size. ([#4711](https://github.com/logancyang/obsidian-copilot/pull/4711), @paulosincos)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.1.2 - Comments on notes, Copilot search, Activity view

[![Demo video: Obsidian Copilot 4.1.2: Comment on Notes, Copilot Search, Activity View](https://images.brevilabs.com/newsletters/copilot-releases/4.1.2/wyneKfQhtas-horizontal-addf9caf.png)](https://www.youtube.com/shorts/wyneKfQhtas)

Talking to an agent about part of a note used to mean copying the text and pasting it into the message box. Now you select the passage, choose **Add to chat**, and write your comment right on it. The passage stays highlighted in your note, so you can see what you added and click it to change your comment.

Supporters also get three previews that help you find things faster. **Copilot search** finds a note by what it is about, without waiting on a chat. **Copilot Navigator** now opens right inside the chat, and the new **Activity** view shows which chats need you. Claude and Codex chats also get short titles written by the agent.

## 💬 Comments on notes

Select any passage in a note and choose **Add to chat** on the toolbar with the Copilot logo. Add a comment to say what you want the agent to do with it, or leave it blank. Add as many passages as you need and send them together. Each comment stays next to its passage, so the agent knows exactly which part you mean.

![The Kitchen renovation plan note with three highlighted passages, a comment box open on the Stonecraft quartz quote asking whether the backsplash slab is included, and three matching quote badges above the Copilot message box](https://images.brevilabs.com/newsletters/copilot-releases/4.1.2/A-note-quotes-c68c0df7.png)

Every passage you add stays highlighted in the note until you send. Click a highlight to change its comment, or click its badge in the message box to scroll back to it. Quotes from agent replies work the same way now: the quoted text stays highlighted in the reply, and a click reopens its comment. ([#4844](https://github.com/logancyang/obsidian-copilot/pull/4844), [#4847](https://github.com/logancyang/obsidian-copilot/pull/4847), [#4848](https://github.com/logancyang/obsidian-copilot/pull/4848), [#4849](https://github.com/logancyang/obsidian-copilot/pull/4849), [#4852](https://github.com/logancyang/obsidian-copilot/pull/4852), [#4802](https://github.com/logancyang/obsidian-copilot/pull/4802), [#4892](https://github.com/logancyang/obsidian-copilot/pull/4892), @zeroliu)

## 🧪 Supporter previews

These features are previews for Supporters.

- Find a note by what it is about, even when you don't remember its name. Describe it in **Copilot search**, and AI puts the best matches first, with a preview of each one. Open it from the new search button at the top of Copilot Chat. ([#4771](https://github.com/logancyang/obsidian-copilot/pull/4771), [#4792](https://github.com/logancyang/obsidian-copilot/pull/4792), [#4808](https://github.com/logancyang/obsidian-copilot/pull/4808), [#4810](https://github.com/logancyang/obsidian-copilot/pull/4810), [#4811](https://github.com/logancyang/obsidian-copilot/pull/4811), [#4812](https://github.com/logancyang/obsidian-copilot/pull/4812), [#4862](https://github.com/logancyang/obsidian-copilot/pull/4862), [#4864](https://github.com/logancyang/obsidian-copilot/pull/4864), [#4870](https://github.com/logancyang/obsidian-copilot/pull/4870), [#4875](https://github.com/logancyang/obsidian-copilot/pull/4875), [#4881](https://github.com/logancyang/obsidian-copilot/pull/4881), [#4885](https://github.com/logancyang/obsidian-copilot/pull/4885), [#4890](https://github.com/logancyang/obsidian-copilot/pull/4890), [#4895](https://github.com/logancyang/obsidian-copilot/pull/4895), @zeroliu)
  ![Copilot search ranks the Renovation budget note first at 84% for "how far over our 38k target is the kitchen", and its preview shows the $48,400 total and the line that it is $10,400 over the $38,000 target.](https://images.brevilabs.com/newsletters/copilot-releases/4.1.2/E-copilot-search-451efd67.png)
- Every chat is one click away. Copilot Navigator now opens inside Copilot Chat from the button at the top, and your chat tabs stay where they were. ([#4845](https://github.com/logancyang/obsidian-copilot/pull/4845), [#4846](https://github.com/logancyang/obsidian-copilot/pull/4846), [#4886](https://github.com/logancyang/obsidian-copilot/pull/4886), [#4887](https://github.com/logancyang/obsidian-copilot/pull/4887), @zeroliu)
  ![Copilot Navigator open as a panel inside Copilot Chat with the chat tabs still visible, listing a pinned Kyoto April itinerary chat, a Kitchen renovation project chat, and recent chats with bells on unread ones](https://images.brevilabs.com/newsletters/copilot-releases/4.1.2/C-navigator-bbfae842.png)
- See which chats need you. Press the bell in the Navigator for **Activity**: each chat is a card with its last reply, its images and the notes it changed, with the latest reply on top. A chat waiting for your approval stays marked until you answer. ([#4747](https://github.com/logancyang/obsidian-copilot/pull/4747), [#4748](https://github.com/logancyang/obsidian-copilot/pull/4748), [#4749](https://github.com/logancyang/obsidian-copilot/pull/4749), [#4752](https://github.com/logancyang/obsidian-copilot/pull/4752), [#4753](https://github.com/logancyang/obsidian-copilot/pull/4753), @zeroliu)
  ![The Activity view in the Navigator: a Kyoto and Nara packing list chat waiting for approval to edit files, a renovation charts chat with two chart thumbnails and new-file chips, an offsite follow-up checklist chat with file chips, and a kitchen plan review with its last reply](https://images.brevilabs.com/newsletters/copilot-releases/4.1.2/D-activity-f6a99a9b.png)

## ✨ Enhancements

- Claude and Codex chats are named by the agent, such as "Kyoto April itinerary", instead of by your first message cut off mid-sentence. ([#4871](https://github.com/logancyang/obsidian-copilot/pull/4871), @zeroliu)
  ![A long first message about a Kyoto trip beside the Navigator, where the chat is titled "Kyoto April itinerary" and other Claude and Codex chats have short titles such as "Contractor quotes vs renovation budget" and "Create offsite follow-up checklist"](https://images.brevilabs.com/newsletters/copilot-releases/4.1.2/F-agent-titles-799ec4c9.png)
- Select cards, groups or connections in a Canvas to attach them to the chat. ([#4797](https://github.com/logancyang/obsidian-copilot/pull/4797), @zeroliu)
  ![The Kitchen walkthrough canvas with the Order cabinets and Rough-in + inspection cards selected around their "before" connection, and one Selection badge in the Copilot message box](https://images.brevilabs.com/newsletters/copilot-releases/4.1.2/G-canvas-selection-18697ba3.png)
- One blue dot marks a chat that needs you, in the same corner everywhere: chat tabs, the Navigator button, Home's recent chats and chat history. ([#4880](https://github.com/logancyang/obsidian-copilot/pull/4880), @zeroliu)
- A chat without a tab shuts down after an hour idle, so its agent stops using memory; open it again to pick up where you left off. ([#4882](https://github.com/logancyang/obsidian-copilot/pull/4882), @zeroliu)
- Copilot Chat has a header with **Copilot settings** one click away. Inside a project, the project's info, settings and folder sit in one menu under its name. ([#4845](https://github.com/logancyang/obsidian-copilot/pull/4845), @zeroliu)
- Chats start right away with connectors set up, instead of after 10 to 18 seconds in a vault with a slow service such as Airtable. ([#4806](https://github.com/logancyang/obsidian-copilot/pull/4806), @zeroliu)
- The first time you turn on Claude or Codex, only the newest model of each line is switched on, and model lists are grouped by line with the newest first. ([#4783](https://github.com/logancyang/obsidian-copilot/pull/4783), [#4785](https://github.com/logancyang/obsidian-copilot/pull/4785), @zeroliu)

## 🛠️ Bug Fixes

- Agents no longer call themselves "Obsidian Copilot" in their replies. ([#4798](https://github.com/logancyang/obsidian-copilot/pull/4798), @zeroliu)
- **Add to chat** appears for text you select in every popout window, not only the first one open when Obsidian starts. ([#4876](https://github.com/logancyang/obsidian-copilot/pull/4876), @zeroliu)
- No more extra or double tooltips. Tooltips now appear after a short delay. ([#4817](https://github.com/logancyang/obsidian-copilot/pull/4817), [#4853](https://github.com/logancyang/obsidian-copilot/pull/4853), [#4854](https://github.com/logancyang/obsidian-copilot/pull/4854), [#4859](https://github.com/logancyang/obsidian-copilot/pull/4859), [#4874](https://github.com/logancyang/obsidian-copilot/pull/4874), [#4884](https://github.com/logancyang/obsidian-copilot/pull/4884), @zeroliu)
- **Add to bookmarks** stays in the chat menu on Obsidian 1.16. ([#4843](https://github.com/logancyang/obsidian-copilot/pull/4843), @zeroliu)
- Copilot settings open without the tab names flashing over each other, and the tabs fit again when you resize settings in their own window. ([#4873](https://github.com/logancyang/obsidian-copilot/pull/4873), @zeroliu)
- Notes in your Copilot project folders show up in Miyo results. For a vault you added to Miyo before this release, include the Copilot `projects` folder in Miyo's folder settings. ([#4800](https://github.com/logancyang/obsidian-copilot/pull/4800), @zeroliu)

## ⚠️ Compatibility Notes

- Selecting text in a note no longer attaches it to the chat by itself, in Copilot Chat or Quick Chat. Use **Add to chat** on the selection, in the right-click menu, or as the **Add note selection to chat** command, which keeps your old hotkey; turn the toolbar off in Copilot settings → General → **Note selection toolbar**. ([#4849](https://github.com/logancyang/obsidian-copilot/pull/4849), [#4852](https://github.com/logancyang/obsidian-copilot/pull/4852), @zeroliu)
- Quick Chat's `@memory` and its conversation memory are gone, so starting a new chat no longer sends your last chat to the model to summarize. Your memory files stay in your vault, and teammates keep their own memory. ([#4801](https://github.com/logancyang/obsidian-copilot/pull/4801), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.1.1 - Quote and comment on chat replies, pin teammates

[![Demo video: Obsidian Copilot 4.1.1: Quote, Comment, Pin Teammates](https://images.brevilabs.com/newsletters/copilot-releases/4.1.1/4.1.1-demo-video-a2a111cc.png)](https://youtube.com/shorts/ttCeLlZ7NZk)

When an agent sends you a long response, or when you want to provide feedback on a specific part of the agent response, you no longer have to copy-paste it manually in the new version. You can select the text you want and add a comment directly on it. Collect as many comments as you need and send them together. Each comment stays attached to its passage, so the agent knows which point you mean.

Your favorite teammates can now stay up front: pin them to the start of the row. Claude chats can also work in your browser with Claude in Chrome, and Miyo stops searching your vault for questions that have nothing to do with your notes.

## ✨ Enhancements

- Reply to exactly the part you mean. Select text in a chat reply and choose **Quote** or **Comment**, and send several at once without typing anything else. A message made only of attached notes or folders sends too. ([#4696](https://github.com/logancyang/obsidian-copilot/pull/4696), [#4695](https://github.com/logancyang/obsidian-copilot/pull/4695), @zeroliu)
  ![A Copilot Chat with Claude's three-point Lisbon weekend plan, the third point selected with a Quote and Comment popover above it, and a comment badge reading "Go to Sintra instead?" in the empty message box](https://images.brevilabs.com/newsletters/copilot-releases/4.1.1/4.1.1-quote-comment-c0d75f5e.png)
- Keep the teammates you talk to most up front. **Pin** a teammate from its profile, or right-click its face on the start screen, and it stays right after Copilot in the row and the `@` menu. ([#4683](https://github.com/logancyang/obsidian-copilot/pull/4683), @zeroliu)
  ![The Copilot start screen with Nora and Leo pinned right after Copilot, a thin divider, then June, Kai and Maya, and a menu with Pin and Edit profile open under Maya's face](https://images.brevilabs.com/newsletters/copilot-releases/4.1.1/4.1.1-pin-teammates-b2258a9e.png)
- Claude chats can open pages and work in Chrome. Turn on **Claude in Chrome** in Copilot settings → Claude, with the Claude in Chrome extension connected to Claude Code. ([#4691](https://github.com/logancyang/obsidian-copilot/pull/4691), @zeroliu)
  ![Copilot's Claude settings with Claude in Chrome switched on, described as "Let Claude use your Chrome browser. Requires the Claude in Chrome extension." with a link to the extension, between Show extended thinking and Auto memory](https://images.brevilabs.com/newsletters/copilot-releases/4.1.1/4.1.1-claude-in-chrome-02678c5f.png)
- Copilot Chat fits in half a sidebar. In a short pane the teammate row folds into one line you can open to switch teammates, so the message box and your recent chats stay in view. ([#4777](https://github.com/logancyang/obsidian-copilot/pull/4777), [#4772](https://github.com/logancyang/obsidian-copilot/pull/4772), @zeroliu)
- If your Claude or ChatGPT login expires mid-chat, sign in again right from the failed reply. ([#4686](https://github.com/logancyang/obsidian-copilot/pull/4686), @zeroliu)
- Miyo search stays out of the way when you aren't asking about your notes. ([#4680](https://github.com/logancyang/obsidian-copilot/pull/4680), @zeroliu)
- Ask an agent to rename a column in a base and the header changes. ([#4678](https://github.com/logancyang/obsidian-copilot/pull/4678), @zeroliu)
- When an agent cites your notes, it links the section it means, so the link opens the note at that heading. ([#4784](https://github.com/logancyang/obsidian-copilot/pull/4784), @zeroliu)
- Still told to update an agent after you updated it? The card now reminds you to check for a second, older install and takes you to the path setting. ([#4774](https://github.com/logancyang/obsidian-copilot/pull/4774), @zeroliu)

## 🛠️ Bug Fixes

- If Copilot can't read its settings file when it starts, it no longer replaces your settings with defaults. It tries again, and if the file stays unreadable, it keeps a backup copy and tells you where. ([#4788](https://github.com/logancyang/obsidian-copilot/pull/4788), @zeroliu)
- OpenCode chats keep Copilot's tools, such as Miyo search, connectors and teammates, after you leave them idle for an hour. ([#4690](https://github.com/logancyang/obsidian-copilot/pull/4690), @zeroliu)
- Dragging a tab over the Copilot chat moves or splits it again, instead of showing the file drop area. ([#4786](https://github.com/logancyang/obsidian-copilot/pull/4786), @zeroliu)
- Opening a synced vault on a device without your license key, such as a phone, no longer signs out your other devices. ([#4775](https://github.com/logancyang/obsidian-copilot/pull/4775), @zeroliu)
- Copilot models you turn off stay off after updates, restarts and syncs. ([#4744](https://github.com/logancyang/obsidian-copilot/pull/4744), @zeroliu)
- Connectors such as ClickUp and Canva work behind antivirus software or a company proxy, and a connector that can't be reached no longer leaves OpenCode chats stuck loading. ([#4745](https://github.com/logancyang/obsidian-copilot/pull/4745), [#4685](https://github.com/logancyang/obsidian-copilot/pull/4685), @zeroliu)
- Agents can finish slow Obsidian searches on large vaults, and no longer take a cut-off result for the full answer. ([#4682](https://github.com/logancyang/obsidian-copilot/pull/4682), @zeroliu)
- Clicking a shape in an Excalidraw drawing adds it to the chat again after you update Copilot from Settings in its own window. ([#4607](https://github.com/logancyang/obsidian-copilot/pull/4607), @zeroliu)
- The **Report this to the Copilot team?** card no longer asks you to report failures of commands the agent ran on its own. ([#4687](https://github.com/logancyang/obsidian-copilot/pull/4687), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.1.0 - Copilot Teammates

[![Demo video: Copilot Teammates: The First AI Team Built Into Obsidian](https://images.brevilabs.com/newsletters/copilot-plugin/copilot-teammates/teammates-video-play-7008237f.webp)](https://www.youtube.com/watch?v=Ri4YB0qR-Go)

Personal assistant products like Claude Duets, Grok Bot, and OpenAI's Dots each ask you to move in, use their model, and build your instructions and memory inside their closed ecosystem. When you want to try the next one, you start over.

Those instructions, memories, and context take months to build. They're your core digital asset, and they should live in files you own, not locked inside a vendor's app.

That's why we built **Copilot Teammates**. Manage your own AI team locally, with every teammate's instructions and long-term memory stored as plain files in your vault. Swap models or agents anytime, and share the same team with any app that reads your files.

Models and apps come and go. Your team stays yours.

Copilot Teammates is out today for Supporters. For Black Friday, [Supporter and the first year of annual Plus are 20% off](https://www.obsidiancopilot.com/en/pricing) through December 6. [Learn more in the docs](https://docs.obsidiancopilot.com/copilot-teammates/).

## 🤝 Copilot Teammates

![Four tiles from Copilot Chat. Create a teammate: Coco's New teammate draft card for Maya, a writing editor. It remembers what you teach it: Maya's chat, where a Maya remembered card saves that the meal-planning app is for busy parents. Chat with any teammate: the row of teammate faces from Copilot to Socrates. Get a second opinion: in Maya's chat, the user tells @Socrates they keep going in circles on a newsletter, and Socrates sends back three questions about what readers would care about](https://images.brevilabs.com/newsletters/copilot-releases/4.1.0/teammates-bento-f8c0cf1b.png)

- **Own your team as vault files.** Every teammate's instructions and long-term memory are Markdown files in your vault, portable across models, agents, and apps.
- **Give each teammate a real role.** Set up teammates for distinct parts of your life, like finance, family, or learning, each with its own instructions, memory, and scope.
- **Pull teammates in with `@`.** Planning a summer trip with your family teammate? `@` your finance teammate to check your cashflow before you book, or bring in another teammate for a second opinion.
- **Create and teach from chat.** Describe the teammate you need and Copilot drafts it for you. As you work together, it remembers what you teach it so you stop repeating yourself.

## ✨ Enhancements

- Codex users can pick OpenAI's GPT-6.2 Sol and GPT-6.2 Astra, with effort from Low to Ultra. Turn them on in Codex's settings tab. ([#4488](https://github.com/logancyang/obsidian-copilot/pull/4488), @zeroliu)
- Archive the chat you're reading from **More actions**. An archived chat says so at the top, with **Unarchive** one click away. ([#4506](https://github.com/logancyang/obsidian-copilot/pull/4506), @zeroliu)
- Small edits no longer slip past you. Every change an agent makes gets a bar in the margin of its diff, so a one-letter edit is easy to spot. ([#4372](https://github.com/logancyang/obsidian-copilot/pull/4372), @zeroliu)
- Drag a folder from the file explorer into the chat to point the agent at it. Folders you add with **Add context** now reach the agent too. ([#4367](https://github.com/logancyang/obsidian-copilot/pull/4367), @zeroliu)
- A note you mention with `@` or `[[` shows once, in your message, instead of also as a badge above it. Those menus also stop suggesting Copilot's own files, such as saved chats and commands. ([#4375](https://github.com/logancyang/obsidian-copilot/pull/4375), [#4458](https://github.com/logancyang/obsidian-copilot/pull/4458), @zeroliu)
- Text you select in a note stays highlighted while you type in the chat, so you can see what you attached. ([#4553](https://github.com/logancyang/obsidian-copilot/pull/4553), @zeroliu)
- File cards in a chat show the file's name instead of its full path, so the name isn't cut off in a narrow pane. ([#4554](https://github.com/logancyang/obsidian-copilot/pull/4554), @zeroliu)
- Answering several questions from an agent takes half the clicks. Picking an answer to a pick-one question moves straight to the next. ([#4524](https://github.com/logancyang/obsidian-copilot/pull/4524), @zeroliu)
- Claude can publish claude.ai artifacts and upload to Claude Docs from Copilot, as it does in the terminal. It asks your permission first. ([#4421](https://github.com/logancyang/obsidian-copilot/pull/4421), @zeroliu)
- Podwise joins **Browse connectors**, and custom connectors that use a browser login offer **Log in** instead of asking for an API key. ([#4366](https://github.com/logancyang/obsidian-copilot/pull/4366), [#4418](https://github.com/logancyang/obsidian-copilot/pull/4418), @zeroliu)

## 🛠️ Bug Fixes

- Approving a Claude plan goes back to the mode you were working in, or **Auto** if the chat started in **Plan**, instead of switching to **Safe**. ([#4444](https://github.com/logancyang/obsidian-copilot/pull/4444), @zeroliu)
- After you send your first message from the start screen, the cursor stays in the message box so you can keep typing. ([#4595](https://github.com/logancyang/obsidian-copilot/pull/4595), @zeroliu)
- Copilot offers to report a failed reply only when the Copilot team can fix it. Errors from your model provider, your agent's own tools or a connected service show alone. ([#4485](https://github.com/logancyang/obsidian-copilot/pull/4485), @zeroliu)

## ⚠️ Compatibility Notes

- Agent Chat is now called **Copilot Chat** in its tab, the ribbon and the command palette. Your hotkeys keep working.
- `@claude`, `@codex` and `@opencode`, which sent one message to several agents at once, are removed. To get another view on your work, `@` a teammate.
- If Copilot installed Codex for you, it updates to 2.7.0 the next time the plugin loads. ([#4488](https://github.com/logancyang/obsidian-copilot/pull/4488), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.20 - Project Files tab, continue a chat from any reply, approved rules

[![Demo video: Obsidian Copilot 4.0.20: Project Files, Branch Any Chat](https://images.brevilabs.com/newsletters/copilot-releases/4.0.20/github-thumbnail-97d4e013.png)](https://youtube.com/shorts/4EaHfVt2PpM)

Projects get a big update. You can now see every file in a project, along with the notes, folders and tags you linked to it, right from the new **Files** tab.

Agent Chat is easier to steer too. When a chat drifts, branch off from any earlier reply and carry on in a new chat, with a different agent if you like. Take back any "always allow" you gave an agent. And chats with days of history now reopen with about 96% less memory.

## 🗂️ Projects

A project now opens on a **Files** tab, so you can see what is in it without digging through your vault. The project folder shows as a tree, and whatever your agents write lands at the top of it, ready to open with a click or drag into a message.

![The Files tab of a project home in Agent Chat, showing the Project folder tree with the research folder expanded, a Linked section with a folder, a note, the #launch tag with 5 notes, the property status: active with 4 notes and a web link, and Link context at the bottom](https://images.brevilabs.com/newsletters/copilot-releases/4.0.20/project-files-4330f033.png)

Give a project more to work from by linking notes, folders, tags, properties and web links with **Link context**, or by dropping notes and folders on the tab. A linked tag or property always shows the notes it covers right now. Agents also read the project's description, so they start each chat knowing what the project is for. ([#4058](https://github.com/logancyang/obsidian-copilot/pull/4058), [#4061](https://github.com/logancyang/obsidian-copilot/pull/4061), [#4068](https://github.com/logancyang/obsidian-copilot/pull/4068), [#4076](https://github.com/logancyang/obsidian-copilot/pull/4076), [#4077](https://github.com/logancyang/obsidian-copilot/pull/4077), [#4321](https://github.com/logancyang/obsidian-copilot/pull/4321), [#4281](https://github.com/logancyang/obsidian-copilot/pull/4281), [#4054](https://github.com/logancyang/obsidian-copilot/pull/4054), [#4078](https://github.com/logancyang/obsidian-copilot/pull/4078), [#4294](https://github.com/logancyang/obsidian-copilot/pull/4294), [#4302](https://github.com/logancyang/obsidian-copilot/pull/4302), [#4322](https://github.com/logancyang/obsidian-copilot/pull/4322), [#4324](https://github.com/logancyang/obsidian-copilot/pull/4324), @zeroliu)

## ✨ Enhancements

- A chat that went off track no longer means starting over. Choose **Continue from here in a new chat** under any reply to branch off from that point, and switch the new chat to another agent from the model picker. ([#4313](https://github.com/logancyang/obsidian-copilot/pull/4313), [#4314](https://github.com/logancyang/obsidian-copilot/pull/4314), [#4342](https://github.com/logancyang/obsidian-copilot/pull/4342), @zeroliu)
  ![A Claude reply in Agent Chat listing three tagline ideas, with the Continue from here in a new chat button hovered under it and its tooltip showing the label](https://images.brevilabs.com/newsletters/copilot-releases/4.0.20/continue-chat-ba95de12.png)
- Changed your mind about an "always allow"? **Edit approved rules** on each agent's settings tab lists everything you let Claude Code, Codex or OpenCode do without asking. Remove any rule in one click. ([#4150](https://github.com/logancyang/obsidian-copilot/pull/4150), [#4155](https://github.com/logancyang/obsidian-copilot/pull/4155), [#4165](https://github.com/logancyang/obsidian-copilot/pull/4165), [#4166](https://github.com/logancyang/obsidian-copilot/pull/4166), @zeroliu)
  ![The Approved rules page for Claude in Copilot settings, with a Back button, a search box, and five saved rules such as Bash(git status) and WebFetch(domain:docs.obsidian.md), each with the file it is saved in and a Remove button](https://images.brevilabs.com/newsletters/copilot-releases/4.0.20/approved-rules-09601a0c.png)
- Clean up your chat list in seconds. Cmd-click (Ctrl-click on Windows) or Shift-click chats in **Recent chats** or the Copilot Navigator, then archive or delete them together. ([#4298](https://github.com/logancyang/obsidian-copilot/pull/4298), @zeroliu)
  ![Recent chats on the Agent Chat start screen with three chats selected and outlined, and a right-click menu offering Archive 3 chats and Delete 3 chats](https://images.brevilabs.com/newsletters/copilot-releases/4.0.20/select-chats-7943aa68.png)
- See and control what Claude remembers. **Auto memory** on Claude's settings tab turns Claude's memory on or off for the vault, and **Memory files** opens what it has saved. ([#4296](https://github.com/logancyang/obsidian-copilot/pull/4296), @zeroliu)
  ![Claude's settings in Copilot with the Auto memory dropdown set to On and, below it, a Memory files row with an Open button](https://images.brevilabs.com/newsletters/copilot-releases/4.0.20/auto-memory-5aa0c54f.png)
- Drag files from other apps straight into chat, such as a PDF from a WeChat conversation. ([#4267](https://github.com/logancyang/obsidian-copilot/pull/4267), @zeroliu)
- Reopening a long Agent Chat got a huge performance boost. In our test a chat with days of history loaded with about 96% less memory: 40 MB, down from 1.1 GB. ([#4260](https://github.com/logancyang/obsidian-copilot/pull/4260), [#4264](https://github.com/logancyang/obsidian-copilot/pull/4264), @zeroliu)
- Pick up a chat on another computer without losing the thread. Your messages keep the notes and web pages you attached, and the agent knows which files earlier replies read and changed, can open the images you sent, and gets about four times more of a long chat's history. ([#4309](https://github.com/logancyang/obsidian-copilot/pull/4309), [#4310](https://github.com/logancyang/obsidian-copilot/pull/4310), [#4311](https://github.com/logancyang/obsidian-copilot/pull/4311), [#4336](https://github.com/logancyang/obsidian-copilot/pull/4336), @zeroliu)
- More connectors: Mercury joins **Browse connectors**, and Airtable now connects as expected. ([#4318](https://github.com/logancyang/obsidian-copilot/pull/4318), [#4319](https://github.com/logancyang/obsidian-copilot/pull/4319), [#4236](https://github.com/logancyang/obsidian-copilot/pull/4236), @zeroliu)
- Agent edits are easier to review. When an agent rewrites a sentence, its diff tab shows the old sentence and then the new one as two clean pieces. ([#4323](https://github.com/logancyang/obsidian-copilot/pull/4323), @zeroliu)
- Jump straight to a note an agent changed by clicking its name in the reply's list of changed files. ([#4325](https://github.com/logancyang/obsidian-copilot/pull/4325), @zeroliu)
- OpenCode runs each connector and MCP tool as its own step, so you see and approve every call separately. ([#4234](https://github.com/logancyang/obsidian-copilot/pull/4234), @zeroliu)
- Agent Chat's home keeps **Recent chats** and **Projects** while the Copilot Navigator is open. ([#4261](https://github.com/logancyang/obsidian-copilot/pull/4261), @zeroliu)
- Agents on Windows waste fewer turns on PowerShell commands that fail. ([#4303](https://github.com/logancyang/obsidian-copilot/pull/4303), @zeroliu)

## 🛠️ Bug Fixes

- A chat you reopen keeps the model and effort it last ran on, and shows the images and notes you attached. ([#4285](https://github.com/logancyang/obsidian-copilot/pull/4285), [#4337](https://github.com/logancyang/obsidian-copilot/pull/4337), @zeroliu)
- Agent chats ask you to **Reload** only when their settings changed. ([#4286](https://github.com/logancyang/obsidian-copilot/pull/4286), @zeroliu)
- A saved chat appears once in chat history after its project folder is renamed. ([#4287](https://github.com/logancyang/obsidian-copilot/pull/4287), @zeroliu)
- Models from the Perplexity provider reply in Quick Chat. ([#4266](https://github.com/logancyang/obsidian-copilot/pull/4266), @zeroliu)
- In Agent Chat on OpenCode, Perplexity Sonar Pro replies finish and GitHub Copilot models can read PDFs. ([#4280](https://github.com/logancyang/obsidian-copilot/pull/4280), @zeroliu)
- OpenCode installs more reliably on Windows while antivirus scans the download. ([#4271](https://github.com/logancyang/obsidian-copilot/pull/4271), @zeroliu)
- Agents see the Copilot Plus web, YouTube and X skills only while your Plus membership is active. ([#4242](https://github.com/logancyang/obsidian-copilot/pull/4242), @zeroliu)
- Copilot offers to report a failed reply only for problems the Copilot team can fix. A reply your model provider rejected shows its error alone. ([#4245](https://github.com/logancyang/obsidian-copilot/pull/4245), [#4275](https://github.com/logancyang/obsidian-copilot/pull/4275), @zeroliu)
- Cleaned up **Advanced** settings by removing the **API key storage** row, which is no longer needed. ([#4187](https://github.com/logancyang/obsidian-copilot/pull/4187), @zeroliu)

## ⚠️ Compatibility Notes

- Projects no longer use file-type patterns or **Ignore files** exclusions. If a project relied on them, link the notes, folders, tags or properties you want with **Link context** on the **Files** tab, and use the Project instructions to keep the agent out of a folder. ([#4079](https://github.com/logancyang/obsidian-copilot/pull/4079), @zeroliu)
- If Copilot installed OpenCode for you, it updates to 2.2.7 the next time the plugin loads. ([#4280](https://github.com/logancyang/obsidian-copilot/pull/4280), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.19 - Connectors preview

[![Demo video: Obsidian Copilot 4.0.19: Connect Notion, Linear and More](https://images.brevilabs.com/newsletters/copilot-releases/4.0.19/connectors-hub-a3fb3a04.webp)](https://youtube.com/shorts/gDEfqUwzTm0)

Connectors bring the work you do in other services into Copilot. Click **Connect** on a service such as Notion, Linear, Jira or Todoist. Claude Code, Codex and OpenCode can then read and update it from your chats. Copilot supports 36 services at launch. Connectors is a preview for Supporters on desktop.

This release also lets you drop any file into Agent Chat. Replies are now easier to read as they stream in. The Copilot Navigator makes it easier to see which chat needs you.

## ✨ Enhancements

- Connect any of 36 services from **Settings → Copilot → Connectors → Browse connectors**, including Notion, Linear, Atlassian (Jira and Confluence), Todoist, Granola, Readwise, Airtable and Stripe. ([#4118](https://github.com/logancyang/obsidian-copilot/pull/4118), [#4119](https://github.com/logancyang/obsidian-copilot/pull/4119), [#4120](https://github.com/logancyang/obsidian-copilot/pull/4120), [#4121](https://github.com/logancyang/obsidian-copilot/pull/4121), [#4124](https://github.com/logancyang/obsidian-copilot/pull/4124), [#4125](https://github.com/logancyang/obsidian-copilot/pull/4125), [#4126](https://github.com/logancyang/obsidian-copilot/pull/4126), [#4129](https://github.com/logancyang/obsidian-copilot/pull/4129), [#4130](https://github.com/logancyang/obsidian-copilot/pull/4130), [#4173](https://github.com/logancyang/obsidian-copilot/pull/4173), @zeroliu)
  ![Copilot settings with Linear connected and its 70 tools, Browse connectors listing services such as Airtable, Atlassian and Canva, and a Connect Notion card under an agent's reply in a chat](https://images.brevilabs.com/newsletters/copilot-releases/4.0.19/connectors-2a928041.png)
- If you run a local MCP server or use a service that isn't in **Browse connectors**, click **Add custom connector** and paste its config to give every agent its tools. ([#4145](https://github.com/logancyang/obsidian-copilot/pull/4145), [#4146](https://github.com/logancyang/obsidian-copilot/pull/4146), [#4147](https://github.com/logancyang/obsidian-copilot/pull/4147), @zeroliu)
- Replies are easier to read as they stream in, with each new word fading in smoothly. ([#4202](https://github.com/logancyang/obsidian-copilot/pull/4202), @zeroliu)
  ![A Codex reply in Agent Chat streaming in word by word, with new words fading in](https://images.brevilabs.com/newsletters/copilot-releases/4.0.19/streaming-abaf82c2.gif)
- The Copilot Navigator makes it easier to see which chat needs your attention. ([#4216](https://github.com/logancyang/obsidian-copilot/pull/4216), [#4223](https://github.com/logancyang/obsidian-copilot/pull/4223), @zeroliu)
  ![Copilot Navigator with dimmed projects, a Claude chat waiting for permission, an OpenCode chat with a new result, and the current Codex chat, each row showing its agent's logo](https://images.brevilabs.com/newsletters/copilot-releases/4.0.19/navigator-32a11784.png)
- Drop any file, such as a PDF or CSV, into Agent Chat for the agent to read. You can also pick one from **Add context → Files**. Files from outside the vault are copied to your attachment folder. ([#4084](https://github.com/logancyang/obsidian-copilot/pull/4084), @zeroliu)
- Agents draw Mermaid diagrams more reliably. A chart in a reply appears once it is fully drawn. ([#4212](https://github.com/logancyang/obsidian-copilot/pull/4212), [#4210](https://github.com/logancyang/obsidian-copilot/pull/4210), @zeroliu)
- Copilot settings tabs stay on one row in a narrow window, with the rest in a **…** menu. ([#4222](https://github.com/logancyang/obsidian-copilot/pull/4222), @zeroliu)
- An agent's diff tab opens on its first change. ([#4106](https://github.com/logancyang/obsidian-copilot/pull/4106), @zeroliu)
- Long Agent Chats scroll smoothly. ([#4092](https://github.com/logancyang/obsidian-copilot/pull/4092), @zeroliu)
- Long commands wrap in the permission card. You can also select and copy its text. ([#4144](https://github.com/logancyang/obsidian-copilot/pull/4144), @zeroliu)
- OpenCode uses the context window your custom provider's endpoint reports for each model. ([#4090](https://github.com/logancyang/obsidian-copilot/pull/4090), @zeroliu)
- OpenCode steps that run your connectors and other MCP tools show each tool's name instead of only **Execute**. ([#4231](https://github.com/logancyang/obsidian-copilot/pull/4231), @zeroliu)

## 🛠️ Bug Fixes

- Copilot detects the commands and agents you installed more reliably. ([#4149](https://github.com/logancyang/obsidian-copilot/pull/4149), [#4158](https://github.com/logancyang/obsidian-copilot/pull/4158), @zeroliu)
- Claude chats strictly follow the permission mode the **Mode** picker shows. ([#4157](https://github.com/logancyang/obsidian-copilot/pull/4157), @zeroliu)
- **Stop** gives the chat back right away. ([#4159](https://github.com/logancyang/obsidian-copilot/pull/4159), @zeroliu)
- Clicking **Reload** in a chat keeps that chat selected while its agent restarts, so your next message goes to it. ([#4172](https://github.com/logancyang/obsidian-copilot/pull/4172), @zeroliu)
- Agent Chat on OpenCode uses the key you verified on the BYOK tab. It also sends images to vision models on custom providers such as DashScope. ([#4148](https://github.com/logancyang/obsidian-copilot/pull/4148), [#4152](https://github.com/logancyang/obsidian-copilot/pull/4152), @zeroliu)
- Miyo search, Relevant Notes and document reading work when Miyo indexes your vault under a different name. ([#4085](https://github.com/logancyang/obsidian-copilot/pull/4085), @zeroliu)
- Resumed Claude subagents show as finished when they end. ([#4154](https://github.com/logancyang/obsidian-copilot/pull/4154), @zeroliu)
- Code in Copilot replies stays as written when Dataview is on. ([#4083](https://github.com/logancyang/obsidian-copilot/pull/4083), @zeroliu)
- Saved chat notes keep replies that start with a chart, heading, list or table intact. ([#4211](https://github.com/logancyang/obsidian-copilot/pull/4211), @zeroliu)
- A renamed chat shows its new title in **Recent chats** right away. ([#4088](https://github.com/logancyang/obsidian-copilot/pull/4088), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.18 - Copilot Navigator preview, selections from drawings, PDFs and diffs, revoke agent changes

[![Demo video: Obsidian Copilot 4.0.18: Navigator, Selections, Revoke](https://images.brevilabs.com/newsletters/copilot-releases/4.0.18/navigator-lift-d8d13b92.webp)](https://youtube.com/shorts/K4c38ZDOMrI)

Copilot Navigator makes it easier to manage many agent chats. Your project chats and regular chats sit together in one list in Obsidian's sidebar, so you can find any of them and switch to it from one place. Navigator is a preview for Supporters on desktop.

This release also lets you show the agent exactly what you mean. Select shapes in an Excalidraw drawing, text in a PDF, or a change in an agent's diff, and Copilot attaches it to your next message. You can also revoke an agent's changes from its diff, one stretch at a time or the whole note at once.

## ✨ Enhancements

- Open **Copilot Navigator** from the sidebar icon beside the Agent Chat tabs or with the **Open Copilot Navigator** command. It replaces the tabs while it is open and stays fast with thousands of chats. ([#3936](https://github.com/logancyang/obsidian-copilot/pull/3936), [#3939](https://github.com/logancyang/obsidian-copilot/pull/3939), [#3941](https://github.com/logancyang/obsidian-copilot/pull/3941), [#3947](https://github.com/logancyang/obsidian-copilot/pull/3947), [#3970](https://github.com/logancyang/obsidian-copilot/pull/3970), [#4039](https://github.com/logancyang/obsidian-copilot/pull/4039), @zeroliu)
  ![Copilot Navigator in the left sidebar with a pinned chat, three Projects, a running chat inside Grant proposal, and a chat waiting for permission under Recents](https://images.brevilabs.com/newsletters/copilot-releases/4.0.18/copilot-navigator-3e0f74a9.png)
- Start chats and Projects, search chat titles, and pin, rename, archive or delete chats from the Navigator. Drag pinned chats and Projects to put them in your order. ([#3938](https://github.com/logancyang/obsidian-copilot/pull/3938), [#3940](https://github.com/logancyang/obsidian-copilot/pull/3940), [#3950](https://github.com/logancyang/obsidian-copilot/pull/3950), @zeroliu)
- Chats saved on another device appear in the Navigator and **Recent chats**, and continue from their saved turns. ([#3974](https://github.com/logancyang/obsidian-copilot/pull/3974), @zeroliu)
- Select shapes in an Excalidraw drawing, text in a PDF, or text in an agent's diff tab, and Copilot attaches it to your next message, so you can ask the agent to "make these red" or "why did you change this?". A diff selection tells the agent which words were removed and which were added. ([#3905](https://github.com/logancyang/obsidian-copilot/pull/3905), [#3976](https://github.com/logancyang/obsidian-copilot/pull/3976), [#4003](https://github.com/logancyang/obsidian-copilot/pull/4003), [#3908](https://github.com/logancyang/obsidian-copilot/pull/3908), @zeroliu)
  ![Three selections, each attached to the chat as a Selection badge: two shapes in an Excalidraw drawing, a paragraph in a PDF, and a removed and an added line in an agent's diff](https://images.brevilabs.com/newsletters/copilot-releases/4.0.18/selection-context-f0b5b073.png)
- **Revoke** a stretch of an agent's changes from its diff tab, or **Revoke all** to put the note back as it was before the turn, including a note the agent created or deleted. ([#4002](https://github.com/logancyang/obsidian-copilot/pull/4002), [#4004](https://github.com/logancyang/obsidian-copilot/pull/4004), @zeroliu)
  ![Diff tab for Spring launch plan with Revoke on the hovered Goal change and Revoke all in the header](https://images.brevilabs.com/newsletters/copilot-releases/4.0.18/diff-revoke-e5301a82.png)
- Archive Agent Mode chats and Projects you are done with, and bring them back from **View archived**. Nothing is deleted. ([#3932](https://github.com/logancyang/obsidian-copilot/pull/3932), [#3934](https://github.com/logancyang/obsidian-copilot/pull/3934), @zeroliu)
  ![Archiving a Project from its row on the Agent Chat home screen, archiving a chat from its More actions menu, and the View archived window listing archived Projects and chats with an unarchive icon](https://images.brevilabs.com/newsletters/copilot-releases/4.0.18/archive-cf54ca09.png)
- Claude asks before running Copilot tools that change something, such as creating an Excalidraw drawing or publishing an OpenArtifacts page, following the chat's mode. ([#3935](https://github.com/logancyang/obsidian-copilot/pull/3935), @zeroliu)
- Claude Code, Codex and OpenCode can work with the running Obsidian app, such as your open tabs, backlinks and daily notes, when **Command line interface** is on in Obsidian's **Settings → General**. ([#4041](https://github.com/logancyang/obsidian-copilot/pull/4041), @zeroliu)
- The Agent Mode model picker marks models your own OpenCode config turns off as **Blocked by your OpenCode settings**. ([#4040](https://github.com/logancyang/obsidian-copilot/pull/4040), @zeroliu)
- A Copilot link to a note that is already open switches to its tab instead of opening a second one. ([#3907](https://github.com/logancyang/obsidian-copilot/pull/3907), @zeroliu)
- **Open chat note** in a chat's **More actions** menu opens the note the chat is saved in. ([#3918](https://github.com/logancyang/obsidian-copilot/pull/3918), @zeroliu)
- Middle-click an agent chat tab to close it. ([#3910](https://github.com/logancyang/obsidian-copilot/pull/3910), @zeroliu)
- When a reply fails because of your provider account or connection, such as a used-up quota, a rate limit, a low balance or a refused connection, or because you are not signed in, Copilot shows the error without offering a report. Codex's usage-limit message now shows in full. ([#3945](https://github.com/logancyang/obsidian-copilot/pull/3945), [#3946](https://github.com/logancyang/obsidian-copilot/pull/3946), [#3972](https://github.com/logancyang/obsidian-copilot/pull/3972), [#4001](https://github.com/logancyang/obsidian-copilot/pull/4001), [#4029](https://github.com/logancyang/obsidian-copilot/pull/4029), [#4030](https://github.com/logancyang/obsidian-copilot/pull/4030), [#4038](https://github.com/logancyang/obsidian-copilot/pull/4038), @zeroliu)

## 🛠️ Bug Fixes

- Quick Ask and Quick Command fit on phone screens, and you can move and resize them by touch. ([#3913](https://github.com/logancyang/obsidian-copilot/pull/3913), [#3914](https://github.com/logancyang/obsidian-copilot/pull/3914), @zeroliu)
- Agents group icons with their shapes when they create an Excalidraw drawing. ([#3973](https://github.com/logancyang/obsidian-copilot/pull/3973), @zeroliu)
- **New Copilot Quick Chat** from the command palette or a hotkey opens a new Quick Chat again when its tab is behind another sidebar tab. ([#4032](https://github.com/logancyang/obsidian-copilot/pull/4032), @zeroliu)
- The active web tab you attach gives the agent the page you are looking at, including apps such as Outlook that change the page address without reloading. ([#4033](https://github.com/logancyang/obsidian-copilot/pull/4033), [#4042](https://github.com/logancyang/obsidian-copilot/pull/4042), @zeroliu)
- **Open sign-in page** for Claude and Codex opens in your system browser, so Google sign-in works when Obsidian's Web Viewer opens external links. ([#4037](https://github.com/logancyang/obsidian-copilot/pull/4037), @zeroliu)
- Codex and OpenCode keep Copilot's built-in skills after they update themselves when Obsidian starts, and agents no longer try to load a skill that is not installed. ([#4020](https://github.com/logancyang/obsidian-copilot/pull/4020), [#4031](https://github.com/logancyang/obsidian-copilot/pull/4031), @zeroliu)
- Agent Chat on OpenCode works with AIHubMix, Cohere, and custom Anthropic or Google base URLs. ([#4034](https://github.com/logancyang/obsidian-copilot/pull/4034), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.17 - Excalidraw integration, Miyo search control

[![Demo video: Obsidian Copilot 4.0.17: Excalidraw Drawings, Send Now, Miyo Limits](https://images.brevilabs.com/newsletters/copilot-releases/4.0.17/video-thumbnail-25ea4ac7.png)](https://youtube.com/shorts/ZYazABOaBMk)

Copilot now understands, draws, and edits Excalidraw drawings. With the Excalidraw plugin enabled, agents in Copilot build cleaner diagrams, with labels and arrows that stay attached, using fewer tokens and less time than the same agent outside Copilot. In our test, Codex drew a diagram with 60% fewer tokens in 23% less time.

This release also lets you send messages right away in Claude agents and adds Miyo settings for how much an agent's search returns.

## ✨ Enhancements

- Copilot agents can now create beautiful Excalidraw drawings, and read and edit the drawings you already have. A Copilot card in the chat shows each drawing they work on. ([#3889](https://github.com/logancyang/obsidian-copilot/pull/3889), [#3893](https://github.com/logancyang/obsidian-copilot/pull/3893), [#3896](https://github.com/logancyang/obsidian-copilot/pull/3896), [#3898](https://github.com/logancyang/obsidian-copilot/pull/3898), [#3900](https://github.com/logancyang/obsidian-copilot/pull/3900), @zeroliu)
  ![Excalidraw flowchart of the six customer onboarding steps, color-coded by owner with a legend, drawn by an agent](https://images.brevilabs.com/newsletters/copilot-releases/4.0.17/excalidraw-drawing-08f8f5bf.png)
  ![Agent Chat with the request to draw the onboarding steps and a Drew in Excalidraw card for Customer onboarding](https://images.brevilabs.com/newsletters/copilot-releases/4.0.17/excalidraw-card-b42ac789.png)
- Interrupt Claude's current reply and send your queued messages right away with **Send now**. ([#3884](https://github.com/logancyang/obsidian-copilot/pull/3884), @zeroliu)
  ![Two messages waiting under The agent reads these at its next step, with Send now on the right](https://images.brevilabs.com/newsletters/copilot-releases/4.0.17/send-now-queued-54aaa772.png)
- Set **Maximum results** and **Search variants** in **Settings → Copilot → Miyo** to keep agent searches small, and ask an agent to search only a folder you name. ([#3832](https://github.com/logancyang/obsidian-copilot/pull/3832), [#3839](https://github.com/logancyang/obsidian-copilot/pull/3839), @zeroliu, @wenzhengjiang)
  ![Miyo settings with Maximum results and Search variants sliders](https://images.brevilabs.com/newsletters/copilot-releases/4.0.17/miyo-search-limits-5a355dfc.png)
- Relevant Notes shows each note's folder under its title. ([#3853](https://github.com/logancyang/obsidian-copilot/pull/3853), @zeroliu)
  ![Relevant Notes listing two notes named Full Guide to Building MCP Servers, one in notes and one in sources](https://images.brevilabs.com/newsletters/copilot-releases/4.0.17/relevant-notes-folders-4f5f0ba4.png)
- When an Agent Chat reply fails, the **Report this to the Copilot team?** card offers a report with the error filled in. ([#3852](https://github.com/logancyang/obsidian-copilot/pull/3852), [#3869](https://github.com/logancyang/obsidian-copilot/pull/3869), @zeroliu)
- Your message no longer jumps to the top of the chat when you send it, so the reply you were reading stays in view. ([#3829](https://github.com/logancyang/obsidian-copilot/pull/3829), @zeroliu)
- A Claude chat stays running until its background subagents finish. ([#3830](https://github.com/logancyang/obsidian-copilot/pull/3830), @zeroliu)

## 🛠️ Bug Fixes

- GPT-6 models on your OpenAI API key work in Quick Chat's Copilot Plus mode. ([#3843](https://github.com/logancyang/obsidian-copilot/pull/3843), @zeroliu)
- Agents write math inside tables and `$$` display math that Obsidian renders, and keep backup copies out of your vault. ([#3870](https://github.com/logancyang/obsidian-copilot/pull/3870), @zeroliu)
- Codex can now safely use the Obsidian CLI skill. ([#3878](https://github.com/logancyang/obsidian-copilot/pull/3878), @zeroliu)
- The agent model picker no longer shows greyed-out Copilot Plus models when you already have a Copilot license. ([#3855](https://github.com/logancyang/obsidian-copilot/pull/3855), @zeroliu)
- An OpenCode chat opened on another computer starts on your model and shows its full context window. ([#3875](https://github.com/logancyang/obsidian-copilot/pull/3875), @zeroliu)
- Quick Chat's input in the mobile sidebar sits right above the keyboard on iPhone and iPad. ([#3892](https://github.com/logancyang/obsidian-copilot/pull/3892), @zeroliu)
- Clicking a PDF page citation in a chat opens that page at its top. ([#3895](https://github.com/logancyang/obsidian-copilot/pull/3895), @Eric0610-2026)
- Removed the deprecated built-in Copilot models that the plugin no longer uses. ([#3851](https://github.com/logancyang/obsidian-copilot/pull/3851), @zeroliu)

## ⚠️ Compatibility Notes

- The Excalidraw tools need the Excalidraw plugin 2.29 or newer. ([#3889](https://github.com/logancyang/obsidian-copilot/pull/3889), @zeroliu)
- Copilot now installs OpenCode 2.0.32, so models you turn on from a custom provider, such as a local model, stay on after Obsidian restarts. Copilot-managed installs download it the next time Copilot loads. ([#3899](https://github.com/logancyang/obsidian-copilot/pull/3899), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.16 - Background tasks in Claude chats, compact, Miyo search and OpenArtifacts improvements

[![Demo video: Obsidian Copilot 4.0.16: Background Tasks in Claude Chats](https://images.brevilabs.com/newsletters/copilot-releases/4.0.16/github-thumbnail-6a06171f.png)](https://youtube.com/shorts/4B04T53tiYk)

In Agent Chat, Claude now runs subagents and long commands in the background and replies again when each one finishes. Messages you send while it works reach it at its next step, so you can change course without stopping it.

This release also adds `/compact` command to Agent Chat, improves Miyo search experience and quality, and lets agents publish private OpenArtifacts pages and manage them for you.

## ✨ Enhancements

- Claude runs subagents and long commands in the background, so you can keep chatting while they work and stop any one of them on its own. ([#3767](https://github.com/logancyang/obsidian-copilot/pull/3767), [#3772](https://github.com/logancyang/obsidian-copilot/pull/3772), [#3774](https://github.com/logancyang/obsidian-copilot/pull/3774), @zeroliu)
- Send Claude a message while it works to change course without stopping it. ([#3768](https://github.com/logancyang/obsidian-copilot/pull/3768), [#3770](https://github.com/logancyang/obsidian-copilot/pull/3770), @zeroliu)
- Type `/compact` in Agent Chat to summarize a long chat so the agent can keep going. ([#3601](https://github.com/logancyang/obsidian-copilot/pull/3601), [#3606](https://github.com/logancyang/obsidian-copilot/pull/3606), [#3607](https://github.com/logancyang/obsidian-copilot/pull/3607), [#3608](https://github.com/logancyang/obsidian-copilot/pull/3608), @zeroliu)
- Miyo search results are highlighted with a new card, and you can see which notes Miyo found. Agents also read long PDFs and EPUBs in full through Miyo. ([#3648](https://github.com/logancyang/obsidian-copilot/pull/3648), [#3784](https://github.com/logancyang/obsidian-copilot/pull/3784), [#3649](https://github.com/logancyang/obsidian-copilot/pull/3649), [#3726](https://github.com/logancyang/obsidian-copilot/pull/3726), @zeroliu)
- With Copilot Plus, ask an agent to publish a note to OpenArtifacts as a private page, share it with people you name, or update it to address their comments. ([#3790](https://github.com/logancyang/obsidian-copilot/pull/3790), @logancyang)
- Agents get Obsidian links, Bases, and Canvas files right more often. ([#3653](https://github.com/logancyang/obsidian-copilot/pull/3653), @zeroliu)
- Agent edits are easier to review, because the diff looks like your note in reading view. ([#3815](https://github.com/logancyang/obsidian-copilot/pull/3815), [#3810](https://github.com/logancyang/obsidian-copilot/pull/3810), [#3651](https://github.com/logancyang/obsidian-copilot/pull/3651), @zeroliu)
- Turn off **Auto-attach active note** in **Settings → Copilot → Basic** to start new chats without the open note. ([#3750](https://github.com/logancyang/obsidian-copilot/pull/3750), @zeroliu)

## 🛠️ Bug Fixes

- Saved agent chats pick up where they left off on another computer. ([#3654](https://github.com/logancyang/obsidian-copilot/pull/3654), @zeroliu)
- Each agent chat's history saves to a single note, even after the agent restarts. ([#3743](https://github.com/logancyang/obsidian-copilot/pull/3743), @zeroliu)
- The API keys Copilot stores in Obsidian's Keychain have stable, readable names that stay the same on every device that syncs Copilot's settings. ([#3627](https://github.com/logancyang/obsidian-copilot/pull/3627), @zeroliu)
- Agents save new notes to an `outputs/` folder only in project chats. ([#3802](https://github.com/logancyang/obsidian-copilot/pull/3802), @zeroliu)

## ⚠️ Compatibility Notes

- If you sync Copilot's settings across devices, update Copilot on all of them. A device still on 4.0.15 can lose its saved API keys. ([#3627](https://github.com/logancyang/obsidian-copilot/pull/3627), @zeroliu)
- Claude chats need Claude Code 2.1.281 or newer. Copilot no longer creates `CLAUDE.md` files, because Claude now reads `AGENTS.md` directly. ([#3740](https://github.com/logancyang/obsidian-copilot/pull/3740), @zeroliu)
- Miyo search, Miyo document reading, and OpenArtifacts publishing are now built into Copilot, so they no longer appear as skills in **Settings → Copilot → Skills**. ([#3677](https://github.com/logancyang/obsidian-copilot/pull/3677), [#3726](https://github.com/logancyang/obsidian-copilot/pull/3726), [#3790](https://github.com/logancyang/obsidian-copilot/pull/3790), @zeroliu, @logancyang)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.15 - Review agent edits, pin and bookmark chats, and report issues from Agent Chat

[![Demo video: Obsidian Copilot 4.0.15: Review Agent Edits, Pin and Bookmark Chats](https://images.brevilabs.com/newsletters/copilot-releases/4.0.15/IH6EvcazpgA-horizontal-fdf439fd.png)](https://youtube.com/shorts/IH6EvcazpgA?feature=share)

See exactly what an agent changed in your vault. When Claude Code, Codex, or OpenCode edits notes in Agent Chat, the reply ends with a list of the changed files. Open one to read the note the way Obsidian renders it, so you can check the agent's work at a glance and spot an edit you didn't want before you move on.

This release also lets you pin and bookmark chats, and the agent can offer a drafted report when something goes wrong.

## ✨ Enhancements

- When an agent edits your notes, its reply ends with a **Files changed** card that lists each file with the lines added and removed, and marks files the agent created or deleted. ([#3289](https://github.com/logancyang/obsidian-copilot/pull/3289), [#3596](https://github.com/logancyang/obsidian-copilot/pull/3596), @zeroliu)

  ![Agent Chat reply ending with a Files changed (3) card that lists three edited notes with added and removed line counts](https://images.brevilabs.com/newsletters/copilot-releases/4.0.15/files-changed-card-48beb031.png)

- Click a file to see the whole note with deletions struck through and additions highlighted. In long notes, the arrows in the header step through each change. ([#3289](https://github.com/logancyang/obsidian-copilot/pull/3289), [#3603](https://github.com/logancyang/obsidian-copilot/pull/3603), [#3604](https://github.com/logancyang/obsidian-copilot/pull/3604), @zeroliu)

  ![Diff tab for a note with an added sentence highlighted in green, a removed bullet struck through in red, a new bullet in green, change marks along the left edge, and 1 of 6 arrows in the header](https://images.brevilabs.com/newsletters/copilot-releases/4.0.15/file-diff-tab-aec89ff7.png)

- Open the new **⋯** menu on a chat in Recent Chats to pin it to the top, add it to Obsidian's bookmarks, and more. ([#3576](https://github.com/logancyang/obsidian-copilot/pull/3576), [#3579](https://github.com/logancyang/obsidian-copilot/pull/3579), [#3581](https://github.com/logancyang/obsidian-copilot/pull/3581), [#3592](https://github.com/logancyang/obsidian-copilot/pull/3592), @zeroliu)

  ![Recent Chats with pinned chats above a divider and the More actions menu open, showing Unpin chat, Open source note, Rename, Copy chat link, Add to bookmarks, and Delete](https://images.brevilabs.com/newsletters/copilot-releases/4.0.15/recent-chats-menu-9ec476a9.png)

  ![Obsidian's Bookmarks pane listing two Copilot chats, with the selected chat open in the Copilot Agent view beside it](https://images.brevilabs.com/newsletters/copilot-releases/4.0.15/chat-bookmarks-pane-6908d5f8.png)

- When something goes wrong in Agent Chat, the agent can offer a drafted report for the Copilot team, which you review before you send it. ([#3566](https://github.com/logancyang/obsidian-copilot/pull/3566), [#3594](https://github.com/logancyang/obsidian-copilot/pull/3594), @zeroliu)

  ![Report this to the Copilot team? card under an Agent Chat reply, with a summary, the quoted complaint, and Don't offer again, Dismiss, and Review & report buttons](https://images.brevilabs.com/newsletters/copilot-releases/4.0.15/feedback-card-1fd8e6f7.png)

- **Report an Issue** can attach a screenshot of the whole Obsidian window. ([#3594](https://github.com/logancyang/obsidian-copilot/pull/3594), @zeroliu)
- Choose **Report error** in a chat's **⋯** menu to open **Report an Issue** with that chat's details already filled in. ([#3616](https://github.com/logancyang/obsidian-copilot/pull/3616), @zeroliu)

## 🛠️ Bug Fixes

- Claude asks before it writes or edits a note in Safe mode. ([#3573](https://github.com/logancyang/obsidian-copilot/pull/3573), @zeroliu)
- Agent Chat autosave keeps the properties you add to a chat note and the title you give it. ([#3589](https://github.com/logancyang/obsidian-copilot/pull/3589), @zeroliu)
- Deleted Agent chats stay deleted after a reload. ([#3567](https://github.com/logancyang/obsidian-copilot/pull/3567), @logancyang)
- A denied or failed edit shows **Didn't edit** on its card. ([#3574](https://github.com/logancyang/obsidian-copilot/pull/3574), @zeroliu)

## ⚠️ Compatibility Notes

- **Breaking:** Copilot Plus document parsing is retired. Miyo now reads your documents on your computer, and you can turn it on or off with **Miyo document processing** in **Settings → Copilot → Miyo**. ([#3578](https://github.com/logancyang/obsidian-copilot/pull/3578), [#3580](https://github.com/logancyang/obsidian-copilot/pull/3580), [#3582](https://github.com/logancyang/obsidian-copilot/pull/3582), @zeroliu)

  ![Miyo settings with the Miyo document processing switch turned on and its description, Miyo parses PDF and EPUB files on your computer](https://images.brevilabs.com/newsletters/copilot-releases/4.0.15/miyo-document-processing-6431940e.png)

- **Breaking:** The Copilot folder can no longer be a hidden folder such as `.copilot`. Obsidian doesn't index hidden folders, so supporting them made Copilot larger and less reliable. If yours is hidden, Copilot moves it to the same name without the dot. ([#3619](https://github.com/logancyang/obsidian-copilot/pull/3619), [#3620](https://github.com/logancyang/obsidian-copilot/pull/3620), @zeroliu)
- Agent Chat projects no longer fetch your saved web and YouTube links ahead of time. The agent reads them when you ask about them. ([#3583](https://github.com/logancyang/obsidian-copilot/pull/3583), @zeroliu)
- Copilot now installs Codex (codex-acp) 2.2.2, the version that works best for reviewing Codex edits. ([#3572](https://github.com/logancyang/obsidian-copilot/pull/3572), [#3275](https://github.com/logancyang/obsidian-copilot/pull/3275), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.14 - Web page context in Agent Chat, improved Miyo scope control, and stability improvements

[![Demo video: Copilot 4.0.14: Web Pages, Miyo Folders, and Automations](https://images.brevilabs.com/newsletters/copilot-releases/4.0.14/demo-video-obsidian-copilot-4-0-14-49219052.png)](https://www.youtube.com/shorts/yVl0pULi36A)

Bring the web page you are reading into Agent Chat. Open a YouTube video or an article in Obsidian's Web Viewer, and Agent Chat includes it as context.

This release also gives you more control over which Miyo folders Copilot searches, a first look at Miyo Automations, and many stability improvements.

## ✨ Enhancements

- Agent Chat includes the page open in Web Viewer, and any text you highlight on it, as context. ([#3563](https://github.com/logancyang/obsidian-copilot/pull/3563), @zeroliu)

  ![Agent Chat in the right sidebar with the open Wikipedia page attached as a Current chip](https://images.brevilabs.com/newsletters/copilot-releases/4.0.14/agent-chat-with-the-open-wikipedia-page-as-a-current-chip-2f3d191a.png)

- Try Miyo Automations (alpha), new in Miyo 0.3.1: ask Claude Code, Codex, or OpenCode to do something on a repeat, such as adding yesterday's unfinished tasks to today's daily note, and Miyo runs it on schedule. Tell us what you think in Discord. ([Miyo 0.3.1](https://github.com/Brevilabs/miyo-releases/releases/tag/v0.3.1))

  ![Miyo's Automations tab, marked Alpha, listing a task that runs through Claude Code on weekdays at 9:00 AM and saves to Daily](https://images.brevilabs.com/newsletters/copilot-releases/4.0.14/miyo-automations-tab-alpha-2b4549f7.png)

- Choose other Miyo folders to search along with your vault, such as a research folder or your synced ChatGPT chats, under **Search scope** in **Settings → Copilot → Miyo**. ([#3525](https://github.com/logancyang/obsidian-copilot/pull/3525), [#3526](https://github.com/logancyang/obsidian-copilot/pull/3526), @wenzhengjiang)

  ![Miyo Search scope set to Current vault with Research and ChatGPT ticked under Also search these Miyo folders](https://images.brevilabs.com/newsletters/copilot-releases/4.0.14/miyo-search-scope-with-research-and-chatgpt-ticked-670fb725.png)

- Each provider in an agent's model settings shows how many of its models you turned on. ([#3505](https://github.com/logancyang/obsidian-copilot/pull/3505), @zeroliu)

  ![OpenCode model settings with provider groups showing selected-model count badges](https://images.brevilabs.com/newsletters/copilot-releases/4.0.14/provider-groups-with-selected-model-counts-8f4ffd29.png)

- The active note stays in Agent Chat's context until you remove it. ([#3564](https://github.com/logancyang/obsidian-copilot/pull/3564), @zeroliu)
- Reopened Claude and OpenCode chats show the agent's tool calls and thinking as they appeared live. ([#3394](https://github.com/logancyang/obsidian-copilot/pull/3394), [#3512](https://github.com/logancyang/obsidian-copilot/pull/3512), [#3565](https://github.com/logancyang/obsidian-copilot/pull/3565), @zeroliu)
- Mention PDFs with `[[` or `@` in any chat. ([#3550](https://github.com/logancyang/obsidian-copilot/pull/3550), @zeroliu)
- Agent tool call rows are dimmer so the reply reads first. ([#3520](https://github.com/logancyang/obsidian-copilot/pull/3520), [#3544](https://github.com/logancyang/obsidian-copilot/pull/3544), @zeroliu)

## 🛠️ Bug Fixes

- Codex shows its questions as cards you can answer in Default and Auto modes. ([#3554](https://github.com/logancyang/obsidian-copilot/pull/3554), @zeroliu)
- Copied chat links open their chat, including in vaults with a space in the name. ([#3530](https://github.com/logancyang/obsidian-copilot/pull/3530), [#3546](https://github.com/logancyang/obsidian-copilot/pull/3546), @zeroliu)
- Wide tables in chat replies scroll inside their own box, so the rest of the chat stays in place. ([#3521](https://github.com/logancyang/obsidian-copilot/pull/3521), @zeroliu)
- Typing stays responsive on mobile with a photo attached. ([#3561](https://github.com/logancyang/obsidian-copilot/pull/3561), @zeroliu)
- OpenCode on Copilot Plus uses each model's full context window, such as 1M tokens for DeepSeek V4 Pro. ([#3516](https://github.com/logancyang/obsidian-copilot/pull/3516), @brevilabs-agent-bot[bot])
- OpenCode no longer suggests saving your work outside your vault. ([#3556](https://github.com/logancyang/obsidian-copilot/pull/3556), @zeroliu)

## ⚠️ Compatibility Notes

- Searching other Miyo folders and Miyo Automations need Miyo 0.3.1 or newer. With an older Miyo, Copilot searches your vault only. ([#3525](https://github.com/logancyang/obsidian-copilot/pull/3525), [#3526](https://github.com/logancyang/obsidian-copilot/pull/3526), @wenzhengjiang)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.13 - Codex Safe mode and custom command default model

[![Demo video: Obsidian Copilot 4.0.13: Codex asks before it edits](https://github.com/user-attachments/assets/adeab3df-bd00-4425-8dc2-bc39146669b8)](https://youtube.com/shorts/VNH0E_hcrMQ?feature=share)

Codex now asks before it changes your vault in Safe mode. Approve or reject each edit from Agent Chat, the same way you do with Claude and OpenCode.

Commands also get their own default model, and you can run a command again straight from its result window. This release installs OpenCode 2.0.22 and Codex 2.0.1.

## ✨ Enhancements

- Codex in Safe mode now asks before each edit to your vault. Approve the edit to apply it, or reject it to keep your notes unchanged. ([#3447](https://github.com/logancyang/obsidian-copilot/pull/3447), @zeroliu)
- Codex chats can use GPT-6.1 Sol. Pick it from the model picker once Copilot installs Codex 2.0.1. ([#3447](https://github.com/logancyang/obsidian-copilot/pull/3447), @zeroliu)
- Choose a default model for commands in **Settings → Copilot → Command**. Saved commands, Quick Command, and Quick Ask use it unless a command names its own model. ([#3443](https://github.com/logancyang/obsidian-copilot/pull/3443), @zeroliu)
- Click **Run again** in a command's result window to rerun the same command, for example after switching to another model. ([#3443](https://github.com/logancyang/obsidian-copilot/pull/3443), @zeroliu)
- Copy Chat Link also works on a chat you have not saved. Copilot saves the chat as a note, then copies a link that reopens it. ([#3392](https://github.com/logancyang/obsidian-copilot/pull/3392), @zeroliu)
- Agents use their own web search, page fetch, and PDF reading by default. Turn the Copilot web search, web fetch, and read PDF skills on in **Settings → Agents → Skills → Built-in Skills**. ([#3500](https://github.com/logancyang/obsidian-copilot/pull/3500), @zeroliu)

## 🛠️ Bug Fixes

- OpenCode chats start on your default model and offer only the models you enabled for OpenCode. ([#3498](https://github.com/logancyang/obsidian-copilot/pull/3498), @zeroliu)
- The model picker shows **Loading models…** while any agent chat starts. ([#3503](https://github.com/logancyang/obsidian-copilot/pull/3503), @zeroliu)
- Open chats keep their model and effort when the agent restarts. ([#3323](https://github.com/logancyang/obsidian-copilot/pull/3323), @zeroliu)
- The OpenCode model picker shows the provider and model names you set for a custom OpenAI-compatible endpoint. ([#3497](https://github.com/logancyang/obsidian-copilot/pull/3497), @zeroliu)
- On Windows, web search, web fetch, YouTube transcript, and the other relay skills return non-English text correctly. ([#3488](https://github.com/logancyang/obsidian-copilot/pull/3488), @logancyang)
- Quick Ask shows a single divider above its bottom row. ([#3489](https://github.com/logancyang/obsidian-copilot/pull/3489), @zeroliu)

## ⚠️ Compatibility Notes

- Copilot now installs OpenCode 2.0.22 and Codex (codex-acp) 2.0.1. Copilot-managed installs download the new versions the next time Copilot loads. Custom binaries need OpenCode 2.0.21 or newer and codex-acp 2.0.0 or newer; open the agent's **Configure** dialog to switch to the Copilot-managed version. ([#3498](https://github.com/logancyang/obsidian-copilot/pull/3498), [#3447](https://github.com/logancyang/obsidian-copilot/pull/3447), @zeroliu)
- The Copilot web search, web fetch, and read PDF skills are off on existing installs too. In Self-Host Mode with OpenCode, turn on `copilot-web-search` to keep web search. ([#3500](https://github.com/logancyang/obsidian-copilot/pull/3500), @zeroliu)
- Commands that inherited the chat model now use the command default model. If you have not set one, the command asks you to choose one in **Settings → Copilot → Command**. ([#3443](https://github.com/logancyang/obsidian-copilot/pull/3443), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.12 - OpenCode 2 in your vault

[![Demo video: OpenCode 2 in Your Vault: Obsidian Copilot 4.0.12](https://github.com/user-attachments/assets/76f592d9-74ce-43cc-85f9-a8312fe16fc9)](https://www.youtube.com/shorts/IjjXVFNFO0k)

OpenCode, the agent runtime behind Copilot Plus and your own model providers, is getting a major update. It will allow Copilot to better control model context, permissions, and tool executions. More improvements to OpenCode will come soon.

## ✨ Enhancements

- Link back to a saved Quick Chat or Agent conversation from your notes. Click **Copy Chat Link** beside New Chat, then paste the link into a note to reopen the conversation. ([#3369](https://github.com/logancyang/obsidian-copilot/pull/3369), @zeroliu)

  ![Copy Chat Link beside New Chat in the chat composer](https://github.com/user-attachments/assets/d8f285a5-6ee0-4338-8ff3-a458d5030d53)

- Copilot agent is fine-tuned to work better with your frontier AI agent with our up-to-date system prompts. ([#3366](https://github.com/logancyang/obsidian-copilot/pull/3366), @zeroliu)
- Copilot is now fully compatible with OpenCode 2. ([#3365](https://github.com/logancyang/obsidian-copilot/pull/3365), @zeroliu)
- Use the new Copilot button in the note header to quickly access Agent Chat with the note attached. ([#3363](https://github.com/logancyang/obsidian-copilot/pull/3363), @zeroliu)

  ![Copilot icon in the top-right corner of the note header](https://github.com/user-attachments/assets/6adba14e-c049-452b-9080-3b5486b5ad14)

- Agent responses now auto-scroll. You can still scroll up to read at your own pace. ([#3358](https://github.com/logancyang/obsidian-copilot/pull/3358), @zeroliu)

  ![Agent Chat automatically follows a streaming reply](https://github.com/user-attachments/assets/7d4f5626-71a7-452d-963f-ae1ff3dec6e4)

- See what Codex installation is doing, with elapsed connection time, downloaded bytes, and named setup stages. ([#3361](https://github.com/logancyang/obsidian-copilot/pull/3361), @zeroliu)

## 🛠️ Bug Fixes

- Selected note text now reliably shows up as chat context. ([#3368](https://github.com/logancyang/obsidian-copilot/pull/3368), @zeroliu)

## ⚠️ Compatibility Notes

OpenCode users need version 2.0.3 or newer. OpenCode 1 and earlier 2.0.x versions no longer run; open OpenCode **Configure** and choose the Copilot-managed 2.0.3 version. Newer custom versions remain selectable, but affected releases can omit configured models when a chat starts. ([#3365](https://github.com/logancyang/obsidian-copilot/pull/3365), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.11 - Plan together with Codex

Work through an approach with Codex before it changes your notes. Plan mode now brings the plan back for your review, and Codex questions appear directly in Agent Chat so you can guide the next step.

## ✨ Enhancements

- Streaming replies do less rendering work in long Agent Chats. A 30-message streaming benchmark on macOS measured 47.1% less renderer scripting time. ([#3349](https://github.com/logancyang/obsidian-copilot/pull/3349), @zeroliu)
- Use gpt-6-sol and gpt-6-luna with Codex. Copilot now manages codex-acp 1.13.0. ([#3337](https://github.com/logancyang/obsidian-copilot/pull/3337), @zeroliu)
- Review Codex's plan before it starts making changes. Choose Plan to collaborate on the approach, then approve the inline plan card to continue in Auto. ([#3345](https://github.com/logancyang/obsidian-copilot/pull/3345), @zeroliu)
- Answer Codex questions inside Agent Chat. Choose an option or write your own answer when Codex needs your input, in Safe, Plan, or Auto mode. ([#3340](https://github.com/logancyang/obsidian-copilot/pull/3340), @zeroliu)
- See which chats still have an open agent session in Recent Chats and Chat History. Use Close session to release one while keeping the saved conversation. ([#3213](https://github.com/logancyang/obsidian-copilot/pull/3213), @zeroliu)
- Custom Codex and OpenCode binary setup now explains compatibility risks and recommends the version managed by Copilot. ([#3341](https://github.com/logancyang/obsidian-copilot/pull/3341), @zeroliu)
- Updated how Copilot starts OpenCode in preparation for OpenCode 2. ([#3342](https://github.com/logancyang/obsidian-copilot/pull/3342), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.10 - Recover from an outdated agent

A Copilot update can move the version your coding agent needs, and an agent that fell behind used to leave Agent Chat stuck: saved models greyed out, a single button that only ran a managed download, and no way back to the conversation you were in. An agent that needs updating now stays usable. Its saved models stay selectable, and picking one is held until the update lands, so your conversation and unsent text survive the trip. Agent settings and the chat status card both name the version Copilot needs and offer **Configure**, which opens the dialog where a managed download and your own binary are both available. ([#3281](https://github.com/logancyang/obsidian-copilot/pull/3281), [#3283](https://github.com/logancyang/obsidian-copilot/pull/3283), [#3284](https://github.com/logancyang/obsidian-copilot/pull/3284), [#3285](https://github.com/logancyang/obsidian-copilot/pull/3285), @zeroliu)

![Copilot agent settings showing opencode marked Incompatible version with its required version and a Configure action](https://github.com/user-attachments/assets/be6ea58e-1c2e-4507-afef-e57432024298)

## ✨ Enhancements

- An agent that needs updating keeps its saved models in the picker. Choosing one is held until you finish the update, and the chat you were in stays open behind it with its unsent text. ([#3285](https://github.com/logancyang/obsidian-copilot/pull/3285), [#3283](https://github.com/logancyang/obsidian-copilot/pull/3283), @zeroliu)
- **Configure** replaces **Upgrade** on the agent status card and in settings, and opens the configuration dialog instead of starting a download. Both **Managed by Copilot** and **My own binary** are available there. ([#3284](https://github.com/logancyang/obsidian-copilot/pull/3284), @zeroliu)
- Managed downloads now fetch opencode 1.18.31 and codex-acp 1.12.0, which bundles Codex CLI 0.154.0. ([#3286](https://github.com/logancyang/obsidian-copilot/pull/3286), @zeroliu)
- Agent installs no longer race each other. Install work for one agent runs in order, and opening a chat waits for it, so a new session starts on the installation you just applied. ([#3282](https://github.com/logancyang/obsidian-copilot/pull/3282), @zeroliu)
- Mention one agent other than the chat's main agent and only that agent answers, with no extra summary of its single reply. ([#3263](https://github.com/logancyang/obsidian-copilot/pull/3263), @logancyang)
- OpenArtifacts pages show the note's title in the page itself, so readers keep the note's identity when a browser tab truncates it. ([#3264](https://github.com/logancyang/obsidian-copilot/pull/3264), @logancyang)

## 🛠️ Bug Fixes

- Stopping a turn returns queued follow-ups to the message box instead of deleting them, along with the notes and images attached to them. ([#3266](https://github.com/logancyang/obsidian-copilot/pull/3266), @zeroliu)
- Diagnostic logs containing a very long email address or Basic credential are redacted correctly and are included in issue reports again. ([#3261](https://github.com/logancyang/obsidian-copilot/pull/3261), @logancyang)

## ⚠️ Compatibility Notes

- Managed and custom agent installs now share one support floor: the managed release version. A custom opencode below 1.18.31, or a custom Codex adapter below 1.12.0, reports as unsupported and will not run, and Copilot names the version it needs. An outdated but genuine Codex adapter is reported as needing an update and keeps its recorded path, instead of being offered a first-time install. ([#3287](https://github.com/logancyang/obsidian-copilot/pull/3287), [#3281](https://github.com/logancyang/obsidian-copilot/pull/3281), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.9 - Use remote Miyo in Copilot

![Latest Miyo settings showing the connected Local server, Remote server setup, and Semantic search for agents](https://raw.githubusercontent.com/logancyang/obsidian-copilot/5a7041a3268eef309d4763147ac7d472efeb0e82/release-media/4.0.9/miyo-dark-atom.png)

Keep your notes indexed on one computer and connect to that Miyo server from Copilot on another. The new Miyo settings make it easier to choose your server and check the connection, and a new tutorial walks you through remote setup. ([#3232](https://github.com/logancyang/obsidian-copilot/pull/3232), [#3233](https://github.com/logancyang/obsidian-copilot/pull/3233), [#3241](https://github.com/logancyang/obsidian-copilot/pull/3241), @brevilabs-agent-bot)

Open **Copilot settings → Miyo**, choose **Remote server**, enter your server address, and click **Connect**. The **Connected** badge shows which server you are using, so you can check another connection option without switching away from it. ([#3232](https://github.com/logancyang/obsidian-copilot/pull/3232), [#3233](https://github.com/logancyang/obsidian-copilot/pull/3233), @brevilabs-agent-bot)

Follow the [remote Miyo tutorial](https://docs.obsidiancopilot.com/miyo-remote-setup/) to set up a shared host through Tailscale. It covers the host and desktop-client requirements, the address to use on each device, and how to check your setup. ([#3241](https://github.com/logancyang/obsidian-copilot/pull/3241), @brevilabs-agent-bot)

## Report issues without assembling attachments

On desktop, open **Copilot settings → Advanced → Report an issue**, describe the problem, and choose which attachments to include. **Prepare report** packs them into one ZIP and shows what was included or could not be collected. ([#3238](https://github.com/logancyang/obsidian-copilot/pull/3238), [#3244](https://github.com/logancyang/obsidian-copilot/pull/3244), @Emt-lin, @logancyang)

Review the contents before choosing **Upload & open issue**. The bundle is uploaded privately, and GitHub opens a prefilled issue with its report ID, ready for you to submit. ([#3238](https://github.com/logancyang/obsidian-copilot/pull/3238), @Emt-lin)

![Describe an issue, choose attachments, and review the prepared report before uploading](https://github.com/user-attachments/assets/b15cc010-f69b-428e-a569-51b2c4911aa3)

## Copilot Plus update

The paid plan adds **GLM-5.3-Flash**, **DeepSeek V4.1 Flash**, and **MiniMax M3** to the model lineup. **MiniMax M2.7** is no longer available; GLM-5.2 and DeepSeek V4 Flash 0731 remain available alongside the additions. ([Model catalog](https://models.brevilabs.com/v1/models), [#3253](https://github.com/logancyang/obsidian-copilot/pull/3253), @zeroliu)

The Plus model list now refreshes from the service in the background, so future lineup updates no longer require a plugin update. Your existing model enable/disable choices are preserved. ([#3253](https://github.com/logancyang/obsidian-copilot/pull/3253), @zeroliu)

If your saved Agent default is no longer available and another enabled model has credentials, new chats use that model and tell you about the switch. You can also preview Plus models before signing in, with locked entries that link to plan details. ([#3254](https://github.com/logancyang/obsidian-copilot/pull/3254), [#3257](https://github.com/logancyang/obsidian-copilot/pull/3257), @zeroliu)

## 📝 Add selected text to Agent Chat

Select a passage in your note, then ask Agent Chat to explain it, rewrite it, or help you develop the idea. Your selection appears as its own context badge, so you can see the excerpt you are asking about alongside the current note and remove either badge when you do not need it. ([#3228](https://github.com/logancyang/obsidian-copilot/pull/3228), [#3230](https://github.com/logancyang/obsidian-copilot/pull/3230), @zeroliu)

![Selected passage in a note behind the Agent Chat composer, with the matching selected-text context badge highlighted](https://raw.githubusercontent.com/logancyang/obsidian-copilot/2425c85c99d466506d2a810ed97f6bc7e1fd7d67/release-media/4.0.9/selected-context-dark-atom.png)

## ✨ More improvements

- Routine agent configuration changes offer **Reload** instead of restarting an open conversation automatically, letting a running turn finish first. Privacy changes still apply immediately. ([#3256](https://github.com/logancyang/obsidian-copilot/pull/3256), @zeroliu)
- Get started with the new [Miyo setup guide](https://docs.obsidiancopilot.com/miyo-setup/) and [Relevant Notes guide](https://docs.obsidiancopilot.com/relevant-notes/). ([#3220](https://github.com/logancyang/obsidian-copilot/pull/3220), @zeroliu)
- Clearer chat prompts and recovery messages make the next action easier to find. ([#3201](https://github.com/logancyang/obsidian-copilot/pull/3201), [#3188](https://github.com/logancyang/obsidian-copilot/pull/3188), [#3189](https://github.com/logancyang/obsidian-copilot/pull/3189), @brevilabs-agent-bot)

## 🛠️ Bug Fixes

- Unchanged provider syncs no longer trigger an agent refresh, and unsent drafts survive backend restarts. ([#3252](https://github.com/logancyang/obsidian-copilot/pull/3252), @zeroliu)
- Manually saved Agent Chats keep recording new turns when Autosave is off. ([#3226](https://github.com/logancyang/obsidian-copilot/pull/3226), @logancyang)
- Relevant Notes remains available in chat when its separate panes are hidden. ([#3237](https://github.com/logancyang/obsidian-copilot/pull/3237), @brevilabs-agent-bot)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.8 - Live Relevant Notes in Agent Chat

![Copilot 4.0.8: Find the notes that refine your questions, with an open notebook and an orange thread](https://github.com/user-attachments/assets/9ce36e3a-25a7-4ba3-8958-d640eb19d5d8)

You start typing a question, and a note you had forgotten helps you ask a more specific one. With **Live** on, Relevant Notes now follows your Agent Chat draft and conversation, bringing related notes into view as you think. Read a suggestion, add it to your chat context, and use what you found to refine your prompt. ([#3152](https://github.com/logancyang/obsidian-copilot/pull/3152), [#3153](https://github.com/logancyang/obsidian-copilot/pull/3153), @zeroliu)

## Refine your prompt as you write

Turn on **Live** in Relevant Notes, then start typing a question in Agent Chat. Related notes appear as you write, reminding you of useful details you may have forgotten. ([#3152](https://github.com/logancyang/obsidian-copilot/pull/3152), [#3153](https://github.com/logancyang/obsidian-copilot/pull/3153), @zeroliu)

See something useful? Read the note and click **Add to Chat**. Use what you find to make your question more specific before you send it. ([#3152](https://github.com/logancyang/obsidian-copilot/pull/3152), @zeroliu)

![Live Relevant Notes suggests workshop notes as a prompt is typed, then the user reads and attaches notes and refines the question](https://github.com/user-attachments/assets/d1f5ceaf-7d34-4cab-8ebb-9113c3539a68)

[Watch the full-resolution video](https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/releases/4.0.8/relevant-notes-demo-20260910.mp4).

Chat-based suggestions require a connected Miyo version that supports chat recommendations. Older Miyo versions keep editor-note suggestions; turning Live off also keeps Relevant Notes tied to the editor note. ([#3152](https://github.com/logancyang/obsidian-copilot/pull/3152), [#3153](https://github.com/logancyang/obsidian-copilot/pull/3153), @zeroliu)

## Choose which built-in skills your agents use

Open **Copilot settings → Skills** to see **Your Skills** and **Built-in Skills** separately. In a built-in skill's menu, choose **Disable skill** to turn it off for every agent, or use its agent buttons to choose which available agents can use it. ([#3172](https://github.com/logancyang/obsidian-copilot/pull/3172), [#3173](https://github.com/logancyang/obsidian-copilot/pull/3173), [#3174](https://github.com/logancyang/obsidian-copilot/pull/3174), @zeroliu)

Your choices survive restarts and skill refreshes, so unwanted built-ins stay disabled. Use **View SKILL.md** to read the bundled instructions in a read-only preview. ([#3172](https://github.com/logancyang/obsidian-copilot/pull/3172), [#3173](https://github.com/logancyang/obsidian-copilot/pull/3173), [#3174](https://github.com/logancyang/obsidian-copilot/pull/3174), @zeroliu)

![Your Skills and Built-in Skills in Copilot settings, with per-agent controls and copilot-youtube-transcript disabled](https://github.com/user-attachments/assets/3b5a42e1-51c6-499d-bbaa-db7bcaedde97)

## Enhancements

- **Quick Chat follows your vault instructions.** With no saved prompt selected, Quick Chat uses your vault-root AGENTS.md by default, and a selected saved prompt still overrides it. ([#3212](https://github.com/logancyang/obsidian-copilot/pull/3212), @zeroliu)
- **Know when a Copilot update is available.** Obsidian shows a notice once per new release at startup, with a **View release notes** button. ([#3181](https://github.com/logancyang/obsidian-copilot/pull/3181), @zeroliu)
- **Send an image without filler text.** Agent Chat accepts image-only messages with Send or Enter when the selected model supports images. ([#3169](https://github.com/logancyang/obsidian-copilot/pull/3169), @brevilabs-agent-bot)
- **Choose Quick Chat models on mobile.** Basic settings now includes the default-model picker and enabled-model list. ([#3166](https://github.com/logancyang/obsidian-copilot/pull/3166), @zeroliu)
- **Check whether your providers are reachable.** Opening BYOK or saving provider changes refreshes verification, with badges for missing keys, rejected credentials, and failed checks. ([#3164](https://github.com/logancyang/obsidian-copilot/pull/3164), @zeroliu)
- **A consistent setup for every agent.** OpenCode now uses the same Configure UI as Claude and Codex in Copilot settings. ([#3162](https://github.com/logancyang/obsidian-copilot/pull/3162), @zeroliu)
- **A quieter place to start writing.** Chat and instruction fields show fixed hints instead of continuously typing and erasing examples. ([#3170](https://github.com/logancyang/obsidian-copilot/pull/3170), @zeroliu)

## Fixes

- **Quick Chat no longer stops early at its tool-call limit.** Tool loops now run up to 32 steps, so longer vault tasks finish instead of halting after four. ([#3211](https://github.com/logancyang/obsidian-copilot/pull/3211), @logancyang)
- **Uploaded images stay in saved chats.** Quick Chat and Agent Chat transcripts embed images beside their messages and save the files using your vault's attachment setting. ([#3165](https://github.com/logancyang/obsidian-copilot/pull/3165), @zeroliu)
- **Reopened Quick Chats keep saving to the original note.** Continuing a renamed conversation preserves new turns in the same history entry. ([#3158](https://github.com/logancyang/obsidian-copilot/pull/3158), @zeroliu)
- **Stop also clears queued follow-ups.** Sending a new message afterward keeps its timer and Stop button visible while that turn runs. ([#3167](https://github.com/logancyang/obsidian-copilot/pull/3167), @zeroliu)
- **Less jumping when the iPhone keyboard opens.** Quick Chat no longer shifts farther than needed, and the phone sidebar avoids extra keyboard spacing. ([#3171](https://github.com/logancyang/obsidian-copilot/pull/3171), @zeroliu)
- **Keyless LM Studio works in Quick Chat.** Endpoints configured without an API key no longer fail with a missing-credentials error. ([#3168](https://github.com/logancyang/obsidian-copilot/pull/3168), @brevilabs-agent-bot)
- **Windows Codex detection finds custom npm installations.** Auto-detect recognizes supported adapters installed in custom directories on PATH. ([#3156](https://github.com/logancyang/obsidian-copilot/pull/3156), @brevilabs-agent-bot)
- **Notes with large embedded images export without overflowing image validation.** Existing image formats and document limits stay the same. ([#3155](https://github.com/logancyang/obsidian-copilot/pull/3155), @brevilabs-agent-bot)
- **New Agent Chat tabs check for Copilot updates again.** An open pane no longer keeps its first release result indefinitely. ([#3160](https://github.com/logancyang/obsidian-copilot/pull/3160), @zeroliu)
- **Miyo setup no longer reports success for an unregistered vault.** If a folder name or overlap causes a conflict, Copilot verifies that this vault is registered before connecting. ([#3178](https://github.com/logancyang/obsidian-copilot/pull/3178), @brevilabs-agent-bot)
- **Relevant Notes distinguishes a missing vault from a disconnected Miyo.** It names the unregistered vault and points you to local folder settings or the machine hosting Miyo. ([#3179](https://github.com/logancyang/obsidian-copilot/pull/3179), @brevilabs-agent-bot)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.7 - GPT-6 Astra, meet your notes

![GPT-6 Astra galaxy artwork with OpenAI and Copilot logos](https://github.com/user-attachments/assets/b801ff23-cc12-41c3-924e-0b70bec698bc)

GPT-6 Astra is here, and we want you to try it where your ideas already live. To celebrate, we've given Codex in Copilot a major setup upgrade: install it inside Obsidian, sign in through your browser, and choose your model and reasoning effort without a wall of duplicate entries. Bring a question you've been saving, a draft that needs another pass, or a folder of research. See what Astra can do with your notes. (https://developers.openai.com/api/docs/models/gpt-6-astra)

## Install Codex and sign in

Open Codex's **Configure** dialog and choose **Managed by Copilot** to download Codex and its adapter, with no Node.js, npm, or terminal setup required. Click **Sign in** to continue in your browser, or choose **My own binary** to keep using an installation you manage yourself. ([#3125](https://github.com/logancyang/obsidian-copilot/pull/3125), [#3117](https://github.com/logancyang/obsidian-copilot/pull/3117), @zeroliu)

![Configure Codex with Managed by Copilot, Download & install, and sign-in status](https://github.com/user-attachments/assets/6e4d3ba4-4b7a-440d-b7ba-0b828cc0da39)

## Choose your model and how deeply it thinks

Codex now shows one entry per model, with a separate choice of the reasoning efforts your adapter supports. Pick GPT-6 Astra when it's available to your account, choose an effort, and get to work; your saved enabled models and default selection carry forward when you upgrade. ([#2766](https://github.com/logancyang/obsidian-copilot/pull/2766), [#2767](https://github.com/logancyang/obsidian-copilot/pull/2767), @zeroliu)

![Codex model picker with GPT-6 Astra selected and a separate reasoning-effort slider](https://github.com/user-attachments/assets/359b323b-a07e-4b81-ae25-e083ff434b70)

## Publish notes from Agent Chat again

Publishing a note to OpenArtifacts from Agent Chat works again, including on Windows. Ask Claude Code, Codex, or OpenCode to publish a note: the agent writes the page as an HTML file, tells you where it is so you can open it in your browser, and uploads it only after you say so. Nothing else needs to be installed, and notes you shared earlier keep their page and update in place. ([#3157](https://github.com/logancyang/obsidian-copilot/pull/3157), [#3122](https://github.com/logancyang/obsidian-copilot/pull/3122), @logancyang)

## Enhancements

- **Browse all your projects in one place.** Search project names and descriptions inline, then keep scrolling to reach older projects. ([#3119](https://github.com/logancyang/obsidian-copilot/pull/3119), @logancyang)
- **Keep relevant notes visible while you chat.** The **Open in Separate Pane** button in Relevant Notes opens them in their own view, so you can keep them visible while chatting with the agent. ([#3130](https://github.com/logancyang/obsidian-copilot/pull/3130), @brevilabs-agent-bot[bot])

## Fixes

- **Codex updates preserve running installations.** A replacement is verified before Copilot selects it, and previous downloads remain available to sessions already using them. ([#3126](https://github.com/logancyang/obsidian-copilot/pull/3126), @zeroliu)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.6 - Note indexing with Miyo and Relevant Note upgrade

![Relevant Notes in Obsidian, with a separate Powered by Miyo logo below the screenshot](https://github.com/user-attachments/assets/d3086fac-635a-46c5-b12b-bb4b4d4a1830)

Copilot’s note search gets an upgrade with Miyo. **Live** updates in Relevant Notes bring related notes into view as you write, so you can build on ideas from across your vault without stopping to search. ([#3097](https://github.com/logancyang/obsidian-copilot/pull/3097), [#3092](https://github.com/logancyang/obsidian-copilot/pull/3092), [#2991](https://github.com/logancyang/obsidian-copilot/pull/2991), @zeroliu)

[Check out a live demo for the Live updates in Relevant Notes.](https://github.com/user-attachments/assets/eff26bdc-74cb-46fa-a25f-b30139fc9850).

## Enhancements

- **See why a note is missing.** Relevant Notes tells you when Miyo is disconnected and explains why a note is not available for search. ([#2992](https://github.com/logancyang/obsidian-copilot/pull/2992), [#3088](https://github.com/logancyang/obsidian-copilot/pull/3088), @zeroliu)

- **A smaller plugin download.** Copilot 4.0.6 saves about **140 KB** compared with 4.0.5. The retired indexing system is gone, and Copilot cleans up recognized old index files automatically, preserving your notes. ([#3091](https://github.com/logancyang/obsidian-copilot/pull/3091), [#3092](https://github.com/logancyang/obsidian-copilot/pull/3092), [#3094](https://github.com/logancyang/obsidian-copilot/pull/3094), @zeroliu)

## Fixes

- **New opencode chats use your chosen default model.** A leftover thinking-effort setting no longer makes a new chat fall back to a different model. ([#3098](https://github.com/logancyang/obsidian-copilot/pull/3098), @logancyang)
- **Codex setup uses its bundled login tool.** The setup instructions now use `codex-acp cli login`, fixing the login path for users who installed the adapter without a separate Codex CLI. ([#3081](https://github.com/logancyang/obsidian-copilot/pull/3081), @zeroliu)
- **Chat prompts respect reduced motion.** When your system requests less animation, the empty composer shows a steady hint instead of rotating suggestions. ([#3079](https://github.com/logancyang/obsidian-copilot/pull/3079), @zeroliu)

## Breaking Changes

- **Keep the folder rules you set in Miyo.** Miyo becomes the source of truth that decides which notes to embed. When adding a new vault, review its folder rules there, since Copilot's old search exclusions are no longer copied into new Miyo connections. ([#3100](https://github.com/logancyang/obsidian-copilot/pull/3100), @zeroliu)
- **Vault QA has been retired.** Quick chat now only include the free chat and copilot plus mode. ([#3093](https://github.com/logancyang/obsidian-copilot/pull/3093), @zeroliu). We are actively working on a new quick chat mode to level up the experience in the upcoming releases.

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.5 - See what's new in Copilot without leaving Obsidian

![Copilot's update notice and the release notes dialog inside Obsidian](https://github.com/user-attachments/assets/20bb1f1f-ff8a-47d6-90d2-6eec3a43cfbc)

Copilot now tells you when a newer version is available. Read the full release notes inside Obsidian, then go straight to Community Plugins to update. ([#3007](https://github.com/logancyang/obsidian-copilot/pull/3007), @zeroliu)

## Fix skill warnings with Copilot Agent

![Skill warnings in Copilot settings with the Fix with Agent dialog](https://github.com/user-attachments/assets/8995d171-d751-4da3-9cdf-f07e3dbeddda)

Copilot now catches `SKILL.md` format problems and shows which files need attention and why. With **Fix with Agent**, the Copilot Agent you already use can fix those warnings for you. ([#3037](https://github.com/logancyang/obsidian-copilot/pull/3037), [#3038](https://github.com/logancyang/obsidian-copilot/pull/3038), [#3051](https://github.com/logancyang/obsidian-copilot/pull/3051), @brevilabs-agent-bot)

## Publishing moves to OpenArtifacts

Symposium is now [OpenArtifacts](https://openartifacts.ai). Every new page your agent publishes goes to OpenArtifacts, and the pages you published on Symposium before redirect to their new OpenArtifacts address, so existing links keep working and you can still update or withdraw those pages from the same note. Older Copilot versions can no longer publish, so update to keep publishing. ([#3071](https://github.com/logancyang/obsidian-copilot/pull/3071), @logancyang)

- **Your agent's publishing Skill follows along.** `symposium-publish` becomes `openartifacts-publish` on the next start, keeps the agents you enabled it for, and ships a `research-memo` report theme it applies by default. ([#3071](https://github.com/logancyang/obsidian-copilot/pull/3071), @logancyang)
- **Publish history moves to `.openartifacts`.** The hidden `.symposium` folder in your vault is renamed once, with its history intact. ([#3071](https://github.com/logancyang/obsidian-copilot/pull/3071), @logancyang)

## ✨ Enhancements

- **Quick Chat now has two clear modes.** Chat (free) answers from context you attach, while Copilot Plus can search your vault with Miyo when it is enabled or keyword search when it is disabled. The retired Vault QA mode now opens as Chat (free), and Free Chat and Copilot Plus remain separate experiences. (@zeroliu)
- **Old Copilot index files are cleaned up automatically.** Copilot no longer keeps settings or files for its retired local embedding index. On upgrade, it removes only recognized index artifacts and leaves every other vault and Obsidian configuration file alone. (@zeroliu)
- **Browse all Recent Chats in one place.** The searchable list now loads older chats as you scroll instead of opening a second **View all chats** window. ([#3040](https://github.com/logancyang/obsidian-copilot/issues/3040), [#3041](https://github.com/logancyang/obsidian-copilot/pull/3041), @logancyang)
- **Questions and permission requests stay in view.** Agent Chat keeps actions above the composer even when you are reading earlier output, and concurrent Claude chats no longer show another session's request. ([#2948](https://github.com/logancyang/obsidian-copilot/issues/2948), [#3067](https://github.com/logancyang/obsidian-copilot/pull/3067), @brevilabs-agent-bot)

## 🛠️ Bug Fixes

- **Stopped turns keep their last usage reading.** A new Agent session starts with an empty context ring instead of a misleading zero, and stopping a later turn no longer erases the last valid reading. ([#2975](https://github.com/logancyang/obsidian-copilot/issues/2975), [#3069](https://github.com/logancyang/obsidian-copilot/pull/3069), @zeroliu)
- **Agent activity summaries match their details.** Grouped activity now counts every command and edited file, while completed reasoning keeps the same duration shown in the expanded steps. ([#3066](https://github.com/logancyang/obsidian-copilot/pull/3066), @zeroliu)
- **Codex mode switching works again.** Copilot now uses the current `@agentclientprotocol/codex-acp` adapter and sends the mode names it supports. Users of the old `@zed-industries/codex-acp` package should follow the updated setup instructions and run Auto-detect again. ([#2916](https://github.com/logancyang/obsidian-copilot/issues/2916), [#3016](https://github.com/logancyang/obsidian-copilot/pull/3016), @brevilabs-agent-bot)
- **Codex no longer shortens your skills.** Copilot now gives Codex a proper context budget, so ordinary skill catalogs load in full instead of being truncated behind a hidden warning. ([#3020](https://github.com/logancyang/obsidian-copilot/pull/3020), @logancyang)
- **Copilot fits under Obsidian Sync Standard's 5 MB limit again.** The production bundle is back below the per-file limit, and the build now prevents future releases from crossing it. ([#3008](https://github.com/logancyang/obsidian-copilot/pull/3008), [#3070](https://github.com/logancyang/obsidian-copilot/pull/3070), @brevilabs-agent-bot)
- **Agent Home times stay clear of the scrollbar.** Relative times and hover actions in Recent Chats and Projects are no longer clipped when a shelf scrolls. ([#3017](https://github.com/logancyang/obsidian-copilot/issues/3017), [#3034](https://github.com/logancyang/obsidian-copilot/pull/3034), @logancyang)
- **Under the hood.** Unused components, exports, and API layers pruned, test infrastructure hardened, and documentation visits are now measured without identifying readers. (@brevilabs-agent-bot, @zeroliu, @logancyang)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# v4.0.4 - A chime when your agent is ready

![Notification and sound settings in Copilot, with Marimba selected](https://github.com/user-attachments/assets/a6d2084e-84cf-4f19-aeea-8fd08decc9e3)

Copilot can now play a short chime when an agent finishes a long-running task, so you can work elsewhere without checking the chat for progress. When you hear it, return to review the result, handle an error, or approve the next tool call. Copilot stays quiet while you are already in that chat, and you can choose **Piano key**, **Marimba**, **Bell**, or **Doorbell**, or turn notifications off in **Settings → Copilot → Basic → Agents**. ([#2988](https://github.com/logancyang/obsidian-copilot/pull/2988), [#2997](https://github.com/logancyang/obsidian-copilot/pull/2997), [#3003](https://github.com/logancyang/obsidian-copilot/pull/3003), @zeroliu)

## ✨ Enhancements

- **Know what to do next in multi-question prompts.** The **Ask Me Questions** card now guides you through each question with a **Next** button, then switches to **Submit** on the final question. ([#2981](https://github.com/logancyang/obsidian-copilot/pull/2981), @zeroliu)
- **See more chats, projects, and Relevant Notes from Agent Home.** Recent Chats and Projects now show up to ten items, Relevant Notes has more room, and **View all** stays pinned to the bottom only when a list overflows. ([#3005](https://github.com/logancyang/obsidian-copilot/pull/3005), @zeroliu)

## 🛠️ Bug Fixes

- **Custom Commands work again in Quick Chat.** Sending one now expands it to the full saved prompt in your chat history, including any extra instructions you add. ([#2960](https://github.com/logancyang/obsidian-copilot/issues/2960), [#2990](https://github.com/logancyang/obsidian-copilot/pull/2990), @zeroliu)

## ⚠️ Compatibility Notes

- **Agent paths may need to be entered again.** If you migrated from 4.0.0, re-enter them because of the vault storage migration. ([#3002](https://github.com/logancyang/obsidian-copilot/pull/3002), @brevilabs-agent-bot)

## 🧰 Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v4.0.3 🛠️

Models on your own API key answer in Quick Chat again, web search runs through the provider you actually picked, and the documentation finally lives somewhere that stays current.

- 🌙 **Models on your own API key answer in Quick Chat again.** Moonshot Kimi and other BYOK models came back with "Connection error." on every message, because Copilot was forcing a temperature those models refuse. Copilot now sends no temperature, top_p, or frequency_penalty at all and lets each provider apply its own defaults. When a provider does reject a request you see its actual message instead of a dead connection, and the doomed request is no longer sent four times. (@zeroliu)
- 🔎 **Bring your own web search provider.** Self-Host mode adds Exa and Parallel alongside Firecrawl and Perplexity Sonar, each with its own key, and switching providers never sends another provider's credential. Agent Chat on opencode now routes web search through whichever provider you selected instead of falling back to Copilot Plus or opencode's built-in search. (@logancyang)
- 📚 **Copilot has a documentation site of its own.** The guides in the plugin repo now build and deploy directly, so a docs fix is live in minutes instead of waiting for a hand-run sync into another repo. The content is rebuilt around Agent Chat, every Settings tab gets a reference page, and the site carries the proper Copilot mark and favicon. (@logancyang)
- 🎚️ **The thinking-effort menu matches what the model can do.** Copilot Plus models now list the effort levels they really support, published by the service, instead of a fixed Low / Medium / High guessed from the model's name. Two settings no longer produce an identical reply, a model's hardest setting is no longer missing, and a model that grades nothing shows no effort control at all. (@zeroliu)
- 🔑 **An invalid license key no longer inherits your old plan.** Pasting a garbage key over a working Lifetime key left the badge reading Lifetime, opened the "Thanks for being a Copilot Plus user" modal, and kept every paid gate open for roughly two more weeks. A refused key is now reported as invalid and access closes. A genuine outage still keeps the access you already had. (@zeroliu)
- 🔧 **Agent Mode's debug log is owner-only now.** Its directories and files are created private, permissive ones left by older builds are narrowed on first use, and anything squatting the path is refused instead of written through. (@Emt-lin)
- 🗂️ **Miyo search in Agent Chat respects your vault scope.** With search scope set to Current vault, Agent Chat now passes the exact active vault to Miyo across opencode, Claude, and Codex, in both normal and Project chats. Tightening the scope mid-turn refreshes the running turn immediately. (@logancyang)
- 📄 **Very long messages fold up.** A user message taller than 12 lines shows a 12-line preview with **Show more**, so a pasted stack trace or note excerpt no longer fills the whole sidebar and pushes the reply out of view. Copy, Edit, and selection still use the complete message. (@zeroliu)
- ✅ **Agent questions cannot be submitted half answered.** An untouched multi-select question counted as answered and went out as an empty string, so you could send an incomplete answer set without noticing. Submit now stays disabled until every question has a selection or a non-empty Other. (@zeroliu)
- 🧹 **Azure OpenAI is removed.** It could not be configured in V4: the configure dialog collects none of the resource instance name, deployment id, or dated API version it requires, and Agent Mode never routed it, so a model set up there could not run. Re-add the same endpoint and key as a custom OpenAI-compatible provider and the requests are identical. If Azure was your embedding model, the selection falls back to the default and your vault needs re-indexing. Copilot Plus models are unaffected. (@zeroliu)
- 🛡️ **Under the hood.** Dead source files, unreferenced assets, and two unused dependencies removed; the BYOK migration module made greppable again by writing a raw NUL byte as an escape sequence; and the whole `.env` family added to `.gitignore` so a local key file cannot be committed by accident. (@zeroliu)

More details in the changelog:

### Improvements

- #2925 Show only the effort levels a Copilot Plus model really has @zeroliu
- #2934 Remove Azure OpenAI chat and embedding support @zeroliu
- #2936 Write the BYOK migration group-key separator as an escape sequence @zeroliu
- #2939 Ignore the whole .env family, not just .env.test @zeroliu
- #2940 [Native docs site] - Step 1: Publish the standalone docs site @logancyang
- #2942 [Native docs site] - Step 2: Center documentation on Agent Chat @logancyang
- #2950 Scope Agent Miyo search to the active vault @logancyang
- #2951 Consolidate the Copilot docs site under docs @logancyang
- #2952 Add Exa and Parallel to Self-Host web search @logancyang
- #2953 Use Copilot branding on the docs site @logancyang
- #2954 Route Agent Chat web search through Self-Host providers @logancyang
- #2962 Collapse very long user messages behind a Show more control @zeroliu
- #2965 Remove verified dead files and assets @zeroliu

### Bug Fixes

- #2848 Restrict the Agent Mode frame log to its owner in the OS temp folder @Emt-lin
- #2955 Clear the previous license when an invalid key is applied @zeroliu
- #2958 Collapse long Agent Chat user messages @logancyang (superseded, reverted by #2972)
- #2961 Stop sending sampling parameters and let provider errors through @zeroliu
- #2966 Require answers for multi-select agent questions @zeroliu
- #2972 Revert "Collapse long Agent Chat user messages" @zeroliu

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v4.0.2 🛠️

Answers run as long as they need again, local and keyless model servers are easy to add, and Agent Mode stops hanging on startup.

- 🖥️ **Agent Mode no longer hangs on "Loading agent models…".** Agent binaries and shell wrappers that print colors or window titles to their output were corrupting the startup handshake. Those decorations are stripped before Copilot reads the reply. (@zeroliu)
- 🔑 **Reset Settings keeps your API keys.** The confirmation dialog always promised your keys were safe, but confirming wiped them along with the providers and custom models that used them. Reset now restores preferences only. (@Emt-lin)
- 📝 **Long answers run to the end.** Copilot no longer caps a response at 6,000 tokens, so the model writes until it is finished. The "Response Truncated" card that pointed at a Token Limit setting V4 had already removed is gone with it. (@zeroliu)
- 🔌 **Local and keyless model servers just work.** A **Model ID** field now sits at the top of the model list, so you can type an exact ID when a server has no model discovery, and an API key is optional for custom OpenAI-compatible endpoints. LM Studio and oMLX setups that used to be unsavable now save. (@logancyang)
- 💬 **Quick Chat stops warning you about a retirement that is not happening.** The "V3 Chat is retiring soon" line that many people read as "Quick Chat is going away" is gone, and so are the generic suggested prompts. An empty Quick Chat now makes one offer: switch to Copilot Agent Chat. The tab reads "Copilot (Quick Chat)" so the two chats are easy to tell apart. (@zeroliu)
- 🧹 **Amazon Bedrock no longer offers models it cannot run.** Bedrock could not be made to work in V4: no region field, no credential test, no model list, and a client that was never finished. It is removed from the provider list, along with any Bedrock rows and keys saved in your vault. Claude is still there through Anthropic directly. (@zeroliu)
- 🛡️ **Under the hood.** Dead V3 model-import code removed, a deprecated Obsidian API swapped out, and regression coverage added around opencode's install-state refresh. (@zeroliu, @logancyang)

More details in the changelog:

### Improvements

- #2879 Seed Web Tab tracking from getMostRecentLeaf @zeroliu
- #2880 Drop Bedrock streaming and route every request through requestUrl @zeroliu
- #2887 Delete dead v3 model-import code orphaned by the v4 settings rewrite @zeroliu
- #2896 Support manual and keyless OpenAI-compatible models @logancyang
- #2910 Leave the answer's length to the model instead of capping it at 6,000 @zeroliu
- #2923 Rework the empty Quick Chat around a Copilot Agent Chat invitation @zeroliu
- #2924 Guard opencode install-state refresh scope @logancyang
- #2929 Remove Amazon Bedrock chat provider support @zeroliu

### Bug Fixes

- #2847 Preserve API keys and their provider rows through Reset Settings @Emt-lin
- #2909 Strip terminal escape sequences from agent stdout before parsing @zeroliu
- #2914 Cover the full CSI parameter-byte range when stripping agent escape sequences @zeroliu

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v4.0.1 🛠️

The first patch since the V4 launch, squashing the bugs reported in 4.0.0's first week and adding plan usage caps to the agent meter, alongside a large Obsidian community-review compliance pass.

- 📊 **Plan usage caps in the agent meter** — Claude Code, Codex, and Copilot Plus sessions now show how much of your plan window you've used and when it resets, right in the usage meter tooltip. (@logancyang)
- 🦙 **Local Ollama Quick Chat is back** — A CORS header bug was blocking every direct Ollama request in Quick Chat; that's fixed, and the **Enable CORS** switch is restored for other OpenAI-compatible endpoints that need it. (@logancyang, @zeroliu)
- 🕘 **Reopened agent chats show their history again** — Opening an opencode or Codex chat from Chat History showed an empty landing page even though the conversation had survived; the transcript now rebuilds properly. (@Emt-lin)
- ⌨️ **Escape plays nice with CJK input methods** — Dismissing an IME candidate window while typing in the chat composer no longer throws focus into the note editor. (@zeroliu)
- 📁 **Reuse a folder that already has notes as your Copilot folder** — Applying a folder with existing Markdown now shows a clear warning instead of blocking the change outright. (@logancyang)
- 🧹 **More V3 leftovers cleared out** — the legacy vault index gets its off switch back, Quick Chat drops its old Projects mode (Agent Mode owns Projects now) and the defunct GitHub Copilot provider, and V3 Chat now points users toward opencode. (@zeroliu, @logancyang)
- 🛡️ **A big Obsidian community-review compliance pass** — LangChain upgraded to 1.x with deprecated APIs migrated off, console logging routed through the project logger, `!important` and `:has()` removed from the stylesheet, DOM built through Obsidian's `createEl` helpers, Node imports guarded for mobile, device-local state moved off `localStorage`, and dependency advisories resolved. (@zeroliu)
- 🤫 **Quieter, more accurate status messages** — Miyo chat search now reports ready instead of "Not set up" when sync is idle, and Codex's internal skills-budget notice no longer shows up as a chat warning. (@logancyang)

⚠️ **Bundle size note:** `main.js` grew ~92 KB this cycle to 5.08 MB, now just over Obsidian's 5 MB Sync Standard threshold. A bundle-reduction pass is planned for a future release.

More details in the changelog:

### Improvements

- #2808 Show only the working Buy Me a Coffee button @logancyang
- #2809 Correct v4 Agent Mode and paid-plan documentation @logancyang
- #2811 Send license-check triggers from Copilot @zeroliu
- #2815 Replace the deprecated lucide Youtube icon with SquarePlay @zeroliu
- #2817 Remove dotenv to clear the scorecard dependency warning @zeroliu
- #2818 Resolve npm audit advisories with semver-compatible lockfile bumps @zeroliu
- #2820 Route production console logging through the project logger @zeroliu
- #2821 Remove every !important from the plugin stylesheet @zeroliu
- #2823 Upgrade LangChain to latest 1.x and migrate off deprecated message APIs @zeroliu
- #2824 Persist device-local state through Obsidian's vault-scoped storage API @zeroliu
- #2825 Upgrade diff and remove the unused Electron package @zeroliu
- #2827 Remove :has() selectors and the mobile CSS overrides they anchored @zeroliu
- #2829 Guard eager Node imports for mobile compatibility @zeroliu
- #2832 Send plugin versions with Copilot Plus requests @zeroliu
- #2833 Add AGENTS.md examples to the documentation @logancyang
- #2842 Allow non-empty Copilot folders with a warning @logancyang
- #2851 Update the plugin description for V4 discovery @zeroliu
- #2852 Show Claude Code plan usage caps @logancyang
- #2853 Show Copilot Plus plan usage caps @logancyang
- #2855 Recenter documentation on the Copilot V4 Agent experience @logancyang
- #2856 Show Codex plan usage caps @logancyang
- #2859 Guard remaining Node imports for mobile compatibility @zeroliu
- #2861 Remove GitHub Copilot as a Quick Chat provider @zeroliu
- #2862 Build DOM through Obsidian's createEl helpers @zeroliu
- #2863 Drop deprecated OpenRouter tool_calls kwargs @zeroliu
- #2865 Remove Quick Chat's legacy Projects mode @zeroliu
- #2867 Scope type-aware ESLint rules by excluding TypeScript @zeroliu
- #2870 Route logger console output through allow-listed console methods @zeroliu
- #2872 Guide V3 Chat users to opencode @logancyang
- #2874 Refresh the deployed gallery stylesheet during test:vault @zeroliu

### Bug Fixes

- #2816 Keep Escape inside the chat composer without blocking IME @zeroliu
- #2822 Route Jina embeddings through requestUrl to fix CORS failures @zeroliu
- #2826 Log rejections from async UI handlers and make plugin unload synchronous @zeroliu
- #2835 Report idle Miyo chat search as ready @logancyang
- #2839 Rebuild an ACP chat's transcript when it is reopened from history @Emt-lin
- #2849 Restore Quick Chat CORS compatibility control @zeroliu
- #2854 Restore local Ollama Quick Chat @logancyang
- #2857 Hide Codex skills-budget warning @logancyang
- #2864 Restore an off switch for the legacy vault index @zeroliu
- #2868 Restore the gallery build so component stories can be verified @zeroliu

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot v4.0.0 — The Official V4 Release 🎉

Copilot has been rewritten end to end. Instead of a single built-in assistant, frontier agents — **Claude Code**, **Codex**, and **opencode** — now run natively inside Obsidian: they plan, search your vault by meaning, use tools, and write results back to your notes in fluent Obsidian — wikilinks, canvases, Markdown.

Huge thanks to every Believer who ran the six preview builds since June and filed the reports that shaped this release. 🙏

## ✨ Highlights

### 🤖 Run Claude Code, Codex, and opencode inside Obsidian

Real agents tuned for your links and structure, working like they belong in your vault:

- **Tabs, like a browser.** Open a different agent in each tab and work several threads at once.
- **Project Mode.** Give an agent its own scoped project, with a per-project `AGENTS.md` that steers how it behaves there.
- **Multi-agent collaboration** _(Plus)_. Mention `@claude @codex @opencode` in one prompt and each agent works it in parallel, then Copilot combines their answers into one result.
- **One skill, every agent.** Set up a skill once, then enable it for opencode, Claude Code, or Codex with a click.

> **Note:** Agent Mode is **desktop-only** for now. On mobile, Copilot keeps working with the classic chat experience (now called **Quick Chat**).

### 🔑 Bring the subscription you already pay for

Copilot is free and open source — bring your own AI:

| You have                                                      | Copilot runs    |
| ------------------------------------------------------------- | --------------- |
| Claude subscription                                           | **Claude Code** |
| ChatGPT subscription                                          | **Codex**       |
| API keys or local models (OpenAI, Google, Ollama, LM Studio…) | **opencode**    |

Prefer zero setup? The new [**Lite**](https://www.obsidiancopilot.com/en/pricing) plan runs opencode on Copilot-hosted models with enterprise-grade privacy for $7.99/month.

### 🔍 Miyo — local semantic search and document understanding, free for everyone

Ask in half-remembered language and Copilot finds the note by meaning, powered by [Miyo](https://miyo.md/), our local indexing engine. Your index stays on your machine — and with Miyo as your Document Processor, PDFs and EPUBs are parsed locally too, so nothing leaves your computer.

### 🌐 OpenArtifacts — agent-first publishing _(Plus and above)_

Run **Publish file to OpenArtifacts** from the command palette to publish a note as a clean webpage, update it after edits, or withdraw it — all without leaving Obsidian. Or just tell your agent _"publish this note"_: it builds the page and shows you a preview and a confirmation before anything goes public. Learn more at [OpenArtifacts](https://openartifacts.ai/).

### And a lot more from the preview cycle

Quick Ask inline panel (assign a hotkey — we recommend `Ctrl/Cmd+K`), redesigned Settings, per-agent default models, a context and cost meter in the composer, an in-app Report an Issue button, and built-in cross-agent skills like web search, PDF reading, YouTube transcripts, and X capture _(Plus)_.

## ⚠️ Upgrading from V3 — read this first

V4 arrives as a normal plugin update. Your settings, custom prompts, and license carry over, and Copilot runs a one-time migration on first launch that ends with a summary of everything it did. A few things to know:

- **Back up your vault before updating.** The migration is automatic, but this is a major architectural change and a backup is cheap insurance.
- **Your old chat is now "Quick Chat."** Agent Mode is the new main view on desktop. The classic V3 chat is still here — open the command palette and run **"New Copilot Quick Chat"** — and it remains the chat experience on mobile. Quick Ask and vault QA keep working as before.
- **One `copilot` folder for everything.** Conversations, custom prompts, skills, memory, system prompts, and projects now live under a single parent folder (default: `copilot`, configurable in settings). Existing files are moved automatically; if you had customized any of those paths, a one-time notice lists the old and new locations.
- **API keys move to the Obsidian keychain.** For security, keys are migrated out of `data.json`, with a backup saved in your plugin folder.

## 📦 Install

Update Copilot from **Obsidian → Community Plugins**. On the V4 preview via BRAT? Keep the beta repo — the official v4.0.0 is released there as well, so you'll get it through BRAT too.

---

Report issues on [GitHub](https://github.com/logancyang/obsidian-copilot/issues) · [Docs & plans](https://www.obsidiancopilot.com/) · [Privacy](https://www.obsidiancopilot.com/en/privacy) · [Full changelog](https://github.com/logancyang/obsidian-copilot/compare/3.3.3...4.0.0)

---

# Copilot for Obsidian - Release v3.3.3 🛠️

This patch brings a fresh Gemini model, squashes a nasty Copilot Plus freeze, and makes it much easier to verify your dev build is actually loaded in Obsidian. Thanks to @logancyang and @zeroliu for the quick turnaround!

- 💡 **Gemini 3.5 Flash is now a built-in model** — Google's latest generally-available Gemini model (`gemini-3.5-flash`) is now available out of the box, enabled by default with Vision and Reasoning support. It replaces the old `gemini-3-flash-preview` entry. Your existing default model (`google/gemini-2.5-flash` on OpenRouter) is unchanged — this is an additional option. (@logancyang)
- 🛠️ **Copilot Plus no longer freezes when you apply your license key** — Applying a Plus license key was causing Obsidian to freeze indefinitely. The root cause was a chain-rebuild loop: multiple concurrent initializations were each capturing the chain type, then writing it back after awaiting the model switch, bouncing the state between `LLM_CHAIN` and `COPILOT_PLUS_CHAIN` and triggering endless rebuilds. This is now fixed — applying your key fires a single clean rebuild and the UI stays responsive. (@zeroliu)
- 🔧 **New `npm run test:vault` command for developers** — A single command now builds the plugin and hot-reloads it directly into your test vault via the Obsidian CLI. It also stamps the loaded build's name with the current git branch and timestamp, so you can glance at Obsidian's Community plugins list to confirm you're running the build you think you are. (@zeroliu)

More details in the changelog:

### Improvements

- #2477 Add npm run test:vault for fast worktree-to-vault plugin reload @zeroliu
- #2492 feat(models): add GA gemini-3.5-flash builtin @logancyang

### Bug Fixes

- #2478 fix(chain): stop writing chainType back inside setChain (apply-Plus freeze) @zeroliu

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.3.2 🛠️

This patch is all about stability and speed. **Claude Opus 4.7+ now works correctly with adaptive thinking** on both direct Anthropic and AWS Bedrock, project-mode file ingestion is fixed, Quick Ask no longer crashes on `@`-mention, and the plugin is 75 KB lighter thanks to a clean dependency deduplication. Kudos to @logancyang and @zeroliu for the focused clean-up!

- 🧠 **Claude Opus 4.7+ adaptive thinking is fixed** — Adding `claude-opus-4-7` (or any Opus 4.7+) as a model and enabling reasoning used to return a 400 error because the plugin was sending the legacy `thinking.type=enabled` shape, which Opus 4.7+ no longer accepts. It now correctly sends `thinking.type=adaptive` and requests a summarized display so the thinking block appears in chat. Both the direct Anthropic and AWS Bedrock code paths are fixed. (@logancyang)
- 📂 **Project-mode file ingestion is fixed** — PDFs, images, audio files, and Office docs added to a project's source files were silently failing to upload because Obsidian's CORS-bypass path can't handle native `FormData` streams. The upload path now uses `requestUrl` with a manually-constructed multipart body, matching how the rest of the plugin talks to Brevilabs. (@zeroliu)
- 💬 **Quick Ask no longer crashes on `@`-mention** — Opening the Quick Ask panel and typing `@` to mention a note was crashing with "useApp() called outside of AppContext.Provider". Fixed by wrapping the panel's React root in the same `AppContext` that the main chat view uses. (@zeroliu)
- ⚡ **75 KB smaller bundle** — `@langchain/community` is dropped (Jina embeddings now run against a hand-rolled Obsidian-native client), and `openai` is bumped to v6 to eliminate a duplicate copy of the SDK that was sneaking in alongside `@langchain/openai`. The plugin is now around 3.3 MB. (@zeroliu)
- 🔴 **Clearer error when a Bedrock model ID is missing its inference-profile prefix** — If you configure a bare regional Bedrock model ID (e.g. `anthropic.claude-sonnet-4-6` without a `global.`, `us.`, etc. prefix), the error used to surface as raw JSON. It now shows a plain-English message pointing you to Settings → Models and listing the four valid prefix forms. (@logancyang)
- 🧹 **React state management cleanup** — 56 `setState`-in-`useEffect` anti-patterns were replaced with idiomatic React patterns across 21 files: derived state via `useMemo`, `useSyncExternalStore` for external stores, and `key`-prop resets where appropriate. Side effects include: the token-count badge in chat now updates correctly after regeneration, chain/setting toggles in ChatInput no longer flash stale state, and the draggable quick-command modal no longer resets your resize when content grows. (@zeroliu)

More details in the changelog:

### Improvements

- #2460 chore(deps): remove unused deps and dead code to shrink bundle @zeroliu
- #2463 chore(deps): drop @langchain/community + bump openai to v6 to dedupe SDKs @zeroliu
- #2467 chore(react): centralize React root creation via createPluginRoot helper @zeroliu
- #2469 Remove dead ChainFactory and chain validation helpers @zeroliu
- #2470 style(css): expand #ccc to 6-digit hex format for consistency @zeroliu

### Bug Fixes

- #2399 fix(brevilabs): rewrite uploads via requestUrl multipart (W8/9) @zeroliu
- #2454 chore(lint): fix no-direct-set-state-in-use-effect violations @zeroliu
- #2466 fix(quick-ask): provide AppContext to overlay panel @zeroliu
- #2471 fix(anthropic+bedrock): adaptive thinking + summarized display for claude-opus-4-7+ @logancyang
- #2472 fix(bedrock): explain inference-profile requirement when AWS rejects on-demand model ID @logancyang

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.3.1 🔐

This release is all about keeping your API keys safe and your plugin running smoothly everywhere. **API keys can now be stored in Obsidian's built-in Keychain** so they never touch `data.json`, the encryption toggle is removed (it was more trouble than it was worth), and a wave of reliability fixes ensures chat works correctly on mobile, in popout windows, and with Plus mode. Underneath, **@zeroliu landed nineteen back-to-back PRs of code-quality work** — tightening ESLint, eliminating ~395 `any` types, swapping out unmaintained dependencies, and modernizing the React layer. Huge thanks to both @Emt-lin (Keychain) and @zeroliu (codebase hardening) for carrying this release. 🙌

> ⚠️ **Requires Obsidian 1.11.4+.** The `minAppVersion` is bumped from 1.7.2 to 1.11.4 because the Keychain feature relies on Obsidian's `app.secretStorage` API, which only exists in 1.11.4 and later.

- 🔐 **API keys now live in the Obsidian Keychain** — Fresh installs automatically store all API keys in Obsidian's vault-scoped Keychain instead of `data.json`. Existing users can opt in at any time via the new "API Key Storage" section in Advanced Settings. A guided migration wizard walks you through the move, and keys are stripped from `data.json` the moment migration completes. Each device has its own Keychain, so re-entering keys on a new device is expected. (@Emt-lin)
  - The Advanced Settings panel shows your current storage mode and surfaces a clear warning if a synced vault arrives on a device whose Keychain is empty (so you know exactly why chat isn't working yet).
  - A "Delete All Keys" option in Advanced Settings purges secrets from both the Keychain and `data.json` in one go.
  - The Reset Settings button no longer touches API keys. Use "Delete All Keys" if you want them gone.
- 🚫 **Encryption toggle removed in favor of the Keychain** — With API keys moving to the Obsidian Keychain, the standalone "Enable Encryption" toggle is no longer needed and has been retired. It also didn't survive a sync to mobile cleanly, which caused intermittent chat failures for some users. Migrate to the Keychain for proper secret storage; existing encrypted blobs are still decrypted transparently on read so nothing breaks. (@logancyang)
  - Mobile users whose vault contained desktop-encrypted keys now see a startup notice listing exactly which fields need to be re-entered, rather than a confusing 401 error mid-chat.
- 📱 **Image send on mobile is fixed** — Sending images was broken for all mobile users since 3.3.0 due to a missing Buffer polyfill. Fixed. (@logancyang)
- ⌨️ **Quick Command shortcuts and icons restored** — The Cmd+Enter (Replace) and Cmd+Shift+Enter (Insert) shortcuts in the Quick Command result modal were broken if any global Obsidian hotkey was bound to Cmd+Enter. Fixed, and the inline shortcut glyphs next to the Insert/Replace buttons are back too. (@zeroliu)
- 🧠 **Plus mode: no more surprise getFileTree calls** — When you have a note attached in context and ask "what's this note about?", the planner no longer fires a `getFileTree` tool call first. It now knows the content is already in context and answers directly. Explicit "list folders" or "find other notes" requests still trigger the tool as expected. (@logancyang)
- 🏷️ **Settings version chip and Reset button are visible again** — Obsidian's own CSS was hiding the version chip and Reset Settings button at the top of the settings panel. Fixed by swapping the `<h1>` for a semantically equivalent `<div>` that Obsidian's styles don't suppress. (@logancyang)
- 🛡️ **Supply-chain attestations for release assets** — Release artifacts (`main.js`, `manifest.json`, `styles.css`) are now cryptographically signed and published to Sigstore's transparency log. You can verify any release asset with `gh attestation verify`. (@logancyang)
- 🧹 **Major codebase hardening pass** — @zeroliu landed a sustained ESLint and type-safety campaign across the repo: ~395 `any` types removed, dozens of type-aware rules turned on, unsafe assignments/returns/member-access/arguments locked down, floating promises explicitly handled, deprecated dependencies swapped, dead CSS removed, the global `app` reference replaced with a `useApp()` hook, and a long tail of smaller wins. See the full PR list below.

More details in the changelog:

### Improvements

- #2364 feat(keychain): migrate API key storage to Obsidian Keychain @Emt-lin
- #2431 ci(release): publish artifact attestations for release assets @logancyang
- #2448 refactor(react): replace global `app` with useApp() hook @zeroliu

### Bug Fixes

- #2457 fix(plus): planner skips getFileTree when active note is attached @logancyang
- #2455 fix(keychain): empty-keychain banner, reset modal copy, lifecycle reset @logancyang
- #2446 fix(encryption): deprecate encryption toggle; fix mobile chat failure on desktop-encrypted keys @logancyang
- #2445 fix(settings): restore version chip + reset button hidden by Obsidian h1 CSS @logancyang
- #2443 fix(mobile): import Buffer from the polyfill so image send works on mobile @logancyang
- #2442 fix(quick-command): restore Cmd+Enter shortcut and shortcut hint icons @zeroliu

### Code Quality (@zeroliu)

- #2453 chore(lint): fix no-array-index-key and other React lint warnings
- #2452 chore(eslint): enable no-explicit-any; fix ~395 violations
- #2451 chore(styles): drop dead CSS, reduce !important, fix duplicate selectors
- #2450 chore(lint): fix deprecation and template-literal lint warnings
- #2449 chore(icons): drop deprecated lucide Youtube icon; reuse Globe
- #2447 chore(deps): swap unmaintained/legacy deps per e18e module-replacements
- #2444 chore(types): tighten any types and fix langchain getType deprecation
- #2441 chore(eslint): enable no-unnecessary-type-assertion and no-misused-promises
- #2440 chore(eslint): enable @typescript-eslint/no-unsafe-argument and fix violations
- #2439 chore(eslint): enable @typescript-eslint/unbound-method
- #2438 chore(eslint): enable no-unsafe-member-access; fix 124 violations
- #2437 chore(eslint): enable @typescript-eslint/no-floating-promises
- #2436 chore(eslint): enable @typescript-eslint/no-unsafe-return
- #2435 chore(test): type test mocks to satisfy @typescript-eslint/no-unsafe-call
- #2434 chore(eslint): enable no-unsafe-assignment for tests
- #2433 chore(eslint): remove redundant non-TS rule overrides
- #2424 chore(lint): enable 4 type-aware quick-win rules and fix violations

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.3.0 🚀

The headline of this release is a big one: **your projects now live as notes in your vault**, not buried in `data.json`. Update and your existing projects migrate automatically. Everything else in this release is quality and polish: a 1.8 MB bundle reduction, mobile support declared official, fresh built-in models, and a wave of reliability fixes for Korean/CJK input, Miyo, Ollama, popout windows, and more!

- 📁 **Projects are now vault notes** — Project configurations are migrated out of the plugin's `data.json` and into your vault as regular markdown files. On first launch after the update, Copilot reads your existing projects and writes them to vault files automatically. You can see, edit, and version-control your project configs like any other note! Any projects that can't be migrated are backed up to an `unsupported/` subfolder so nothing is lost. (@Emt-lin)
- 📱 **Mobile support is now official** — Copilot is no longer desktop-only in the plugin manifest. Chat, Vault QA, and Plus modes all work on Obsidian Mobile, and the plugin now properly declares `minAppVersion: 1.7.2` so users on older Obsidian builds get a clear message rather than a cryptic runtime error. (@logancyang)
- ⚡ **Bundle shrinks by 1.8 MB** — Cohere and Mistral models now route through OpenAI-compatible endpoints instead of their own SDKs, trimming the plugin from ~5 MB down to ~3.3 MB. Faster loads, especially on mobile! Note: if you had a custom `baseUrl` saved for a Cohere model, clear it in the model settings so Cohere falls back to the correct compatibility endpoint. (@logancyang)
- 💡 **Latest built-in models (May 2026)** — Built-in model list updated: GPT-5.5, GPT-5.4-mini, Claude Opus 4.7, Gemini 3.1 Flash-Lite (now GA), and Grok 4.3 are all available out of the box. Click "Refresh Built-in Models" in settings if you don't see them yet. (@logancyang)
- 🔧 **GitHub Copilot codex models use the Responses API** — Codex-family models accessed through GitHub Copilot now correctly route to the `/responses` endpoint. Previously they were hitting `/chat/completions` and failing with HTTP 400. (@Keryer)
- ⌨️ **Enter key delay fixed for Korean/CJK input** — A 100ms timeout in the IME composition handler was making Enter feel sluggish when confirming Korean, Japanese, or Chinese input. Removed. (@octo-patch)
- 🗑️ **Deleted files respect your trash preference** — When Copilot deletes a chat history file, project file, system prompt, or custom command, it now uses Obsidian's trash setting (system trash / vault `.trash` / permanent) instead of always deleting permanently. Recoverable! (@zeroliu)
- 🛤️ **Miyo path fixes for cross-vault and remote setups** — Two Miyo fixes ship together: vault-folder-prefixed paths are now sent to the related-notes endpoint (fixing cross-device disambiguation), and the vault folder-name prefix is stripped from indexed paths (fixing broken links in "List Indexed Files"). (@wenzhengjiang)
- 🌐 **Ollama respects the CORS setting** — Ollama requests now route through `safeFetch` when "Enable CORS" is toggled, matching what every other OpenAI-compatible provider does. Fixes mobile (WKWebView) requests to `http://` Ollama hosts. (@zeroliu)
- 🪟 **Popout window reliability** — Chat in a popout window now creates DOM nodes in the correct window. Typing into the chat input after dragging the leaf between windows works without reopening the view. Pills, typeahead menus, the Quick Ask overlay, and inline citation links all render correctly in popouts. (@zeroliu)
- 🧠 **Think-section rendering fix** — A bug where indented code blocks inside `<think>` sections consumed the closing `</div>` tag and displayed it as literal text has been fixed. Affects models like `google/gemma-4-31b-it` that use indented bullet-point reasoning. (@trulyshelton)

More details in the changelog:

### Improvements

- #2324 feat: migrate project storage from data.json to vault files @Emt-lin
- #2402 perf(deps): route Cohere & Mistral through OpenAI-compat (-1.8 MB bundle) @logancyang
- #2396 chore(models): bump built-in models to latest (May 2026) @logancyang
- #2425 chore(manifest): bump minAppVersion to 1.7.2 and declare mobile support @logancyang
- #2406 fix(popout): document ownership and selection listener fixes (W4/9) @zeroliu
- #2405 fix(vault): respect user trash preference via FileManager.trashFile (W7/9) @zeroliu
- #2404 chore(providers): adopt non-deprecated LangChain APIs + type cleanup @zeroliu
- #2403 chore(types): tighten types and replace TFile/TFolder casts @zeroliu
- #2401 chore(popout): window-global API swaps for timers, globalThis, base64 @zeroliu
- #2400 chore(styles): replace element.style with Tailwind + CSS vars @zeroliu
- #2398 chore(deps): bump deps ahead of scorecard cleanup @zeroliu
- #2358 docs(ai): unify AGENTS.md and CLAUDE.md @capyBearista

### Bug Fixes

- #2393 fix(miyo): send portable folder-prefixed path to related-notes endpoint @wenzhengjiang
- #2390 fix(miyo): strip vault folder-name prefix from indexed paths @wenzhengjiang
- #2382 fix(ollama): route through safeFetch when enableCors is set @zeroliu
- #2367 fix: remove 100ms IME timeout that delayed Enter key for Korean/CJK input @octo-patch
- #2343 fix: prevent </div> from being consumed by indented code blocks in think sections @trulyshelton
- #2320 fix: use /responses for GitHub Copilot codex models @Keryer
- #2408 fix: broken tests @zeroliu
- #2407 chore(promises): explicit handling of floating promises @zeroliu

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Prerelease v3.2.9-beta.0 🧪

This is a beta release for testing the project storage migration, mobile support declaration, and a wave of reliability fixes before they ship in 3.2.9. Please report any issues in the Discord member channel with the version number in your report title.

- 📁 **Projects now live in your vault, not data.json** — Project configurations are migrated from the plugin's `data.json` into your vault as regular markdown files. Your projects and their settings transfer automatically on first load. This is a significant storage change — testers please verify your projects come through intact and project chat history loads correctly. (@Emt-lin)
- 📱 **Mobile support is now officially declared** — Copilot is no longer desktop-only. The plugin now works on Obsidian Mobile (minAppVersion 1.7.2). If you're a mobile user, now is the time to test! (@logancyang)
- ⚡ **Bundle shrinks by 1.8 MB** — Cohere and Mistral models now route through the OpenAI-compatible endpoint instead of their own SDKs, cutting the plugin bundle from ~5 MB down to ~3.3 MB. Faster loads, especially on mobile. (@logancyang)
- 🔧 **GitHub Copilot codex models use the Responses API** — Models like `gpt-4.1` and `o4-mini` accessed through GitHub Copilot now use the `/responses` endpoint as required. (@Keryer)
- ⌨️ **Enter key delay fixed for Korean/CJK input** — A 100ms IME timeout was causing a noticeable delay when confirming input with Enter in Korean, Japanese, and Chinese. Removed. (@octo-patch)
- 🛤️ **Miyo path portability fixes** — Two Miyo fixes land together: vault-folder-prefixed paths are now sent to the related-notes endpoint (fixing cross-vault disambiguation), and the vault folder-name prefix is stripped from indexed paths (fixing search result links). (@wenzhengjiang)
- 🌐 **Ollama respects CORS setting for all requests** — Ollama requests now go through `safeFetch` when `enableCors` is set, matching the intended behavior for custom Ollama setups. (@zeroliu)
- 🧠 **Think-section `</div>` parsing fix** — A bug where `</div>` tags were consumed by indented code blocks inside think sections has been fixed. (@trulyshelton)
- 🛡️ **Codebase quality hardening** — A large wave of ESLint rule enablements (Obsidian API rules, security rules, type-aware rules) and corresponding fixes landed across the W0-W9 scorecard series. No behavior changes for users, but the codebase is now significantly more defensively typed and free of unsafe patterns. (@zeroliu)

## What to Test

- **Project migration**: Open the plugin after updating. Confirm all your projects appear in the Projects list and project chat history loads. Check that project files appear as notes in your vault.
- **Mobile**: If you use Obsidian Mobile, install the prerelease and confirm basic chat, model switching, and search all work.
- **Korean/CJK input**: Confirm Enter key no longer has a 100ms lag when confirming IME input in the chat box.
- **Miyo**: If you use Miyo, test related-notes and search to confirm paths resolve correctly.
- **Ollama with CORS**: If you run Ollama with `enableCors: true`, confirm requests still go through correctly.
- **Bundle size**: Confirm Cohere and Mistral models still work correctly after the SDK routing change.

## How to Install the Prerelease

1. Download `main.js`, `manifest.json`, and `styles.css` from this prerelease's GitHub release page.
2. Replace the same three files in your vault's `.obsidian/plugins/copilot/` folder.
3. Reload the plugin (Settings → Community Plugins → toggle Copilot off and back on, or restart Obsidian).
4. Report issues with the prerelease version number `3.2.9-beta.0` in the title so we can track them.

To return to the stable release: reinstall the plugin from Obsidian's community-plugin browser.

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel with `3.2.9-beta.0` in the title!

---

# Copilot for Obsidian - Release v3.2.8 🔍

A small but handy patch release adding a **global search toggle for Miyo** so you can search across everything you've indexed, not just your current vault!

- 🔍 **Search everything in Miyo, not just your vault** — A new "Search everything in Miyo" toggle (on by default) lets Miyo search across all indexed content instead of scoping results to your current vault folder. When you turn it off, searches are scoped to your vault and you'll see the folder identifier displayed so you know exactly what's being searched. (@wenzhengjiang)

More details in the changelog:

### Improvements

- #2353 feat(miyo): add toggle to search all indexed content @wenzhengjiang

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.2.7 🔧

A focused patch release with **Miyo server compatibility fixes** and a small **debug table cleanup**!

- 🔧 **Miyo now uses your vault name — not the full path** — Copilot sends your Obsidian vault folder name (instead of the absolute local path) when talking to Miyo, making it work correctly whether your Miyo server is local or remote. The outdated "Remote Vault Folder" setting has been removed since it's no longer needed. (@wenzhengjiang)
- 📁 **Miyo API alignment: folder names and relative paths** — Internal Miyo requests now use `folder_name` (matching the updated server API) and send vault-relative file paths for document indexing, keeping Copilot in sync with the Miyo server protocol. (@wenzhengjiang)
- 🛠️ **Cleaner search debug table** — The redundant row-index column has been removed from the search results debug log, and columns are now ordered more usefully: path, index type, modified time, score, explanation. (@logancyang)

More details in the changelog:

### Bug Fixes

- #2342 Use vault name for Miyo requests @wenzhengjiang
- #2348 refactor(miyo): rename folderPath to folderName and fix parse-doc path @wenzhengjiang
- #2349 refactor(miyo): rename folder_path to folder_name @wenzhengjiang
- #2344 fix(debug): remove idx column from search results debug table @logancyang

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.2.6 🛠️

A solid patch release focused on **Miyo remote server improvements** and a handy **OpenRouter prompt caching toggle**!

- 🧠 **Miyo remote server support, polished** — Several improvements land together for users running Miyo on a remote machine. You can now set a **Remote Vault Folder** path so Copilot sends the correct path to your remote server (instead of your local path). The settings UI is cleaner too: "Vault Name" is now "Remote Vault Path (Optional)" and "Custom Miyo Server URL" is now "Remote Miyo Server URL (Optional)", both defaulting to blank so local users see no change. An indicator under the Enable Miyo toggle shows you the effective vault path and whether it resolves as local or remote. (@wenzhengjiang)
- 📱 **Miyo stays off on mobile without a remote server** — On mobile, where local service discovery is unavailable, Miyo now quietly disables itself unless you've configured a Remote Miyo Server URL. No more silent failures! (@wenzhengjiang)
- 🔁 **Miyo folder API refactor** — Under the hood, Miyo integration now uses the new folder-based API, using your vault path as the folder root and translating paths back to vault-relative paths. Index refreshes now notify you that the folder index is refreshing in Miyo. (@wenzhengjiang)
- ⚙️ **OpenRouter: per-model prompt caching toggle** — If you use an OpenRouter endpoint that doesn't support `cache_control` headers (like Zero Data Retention endpoints), you can now turn off prompt caching per model in the model edit dialog. Prompt caching stays on by default for everyone else. (@logancyang)

More details in the changelog:

### Improvements

- #2334 feat(miyo): add remote vault folder path override for remote servers @wenzhengjiang
- #2326 feat(miyo): rename vault name to remote vault path and align with server API @wenzhengjiang
- #2318 feat(openrouter): add per-model toggle for prompt caching @logancyang

### Bug Fixes

- #2331 Refactor Miyo integration for folder API @wenzhengjiang
- #2328 feat(miyo): disable miyo on mobile without a remote server URL @wenzhengjiang

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.2.5 🛠️

A packed patch release with **Composer V2 editing**, **Azure provider unification**, **drag-to-insert wikilinks**, **Obsidian Bases support**, **LM Studio Responses API**, and a wave of agent, search, and UI improvements!

- ✏️ **Composer V2: smarter file editing** — The new `editFile` tool replaces `replaceInFile` as the primary targeted-edit tool, bringing more reliable and precise in-file edits when Copilot modifies your notes. (@wenzhengjiang)
- 🔗 **Drag relevant notes into your editor** — You can now drag notes and sources from the Copilot chat panel directly into any editor to insert wikilinks instantly. Great for building connections while researching! (@logancyang)
- ☁️ **Azure OpenAI and Azure Foundry unified** — Both Azure providers are now merged into a single, cleaner Azure provider. No more confusion about which Azure to use! (@logancyang)
- 🗂️ **Obsidian Bases support** — Copilot's agent now has a `base:create` command and can read `.base` active notes, with a new read-only `obsidianBases` CLI tool for querying your Bases. (@logancyang)
- ⚡ **LM Studio: Responses API with KV cache reuse** — LM Studio models now use the Responses API for stateful KV cache reuse, giving you faster, more efficient conversations with local models. (@logancyang)
- 💡 **Gemini Embedding 2 preview support** — Gemini Embedding 2 preview is now available as an embedding model option. (@logancyang)
- 🤖 **GitHub Copilot Chat supports tool calling** — The GitHub Copilot Chat model now supports native tool calling, unlocking agent mode with it! (@Emt-lin)
- 🗺️ **Automatic file renaming to match topic titles** — When Copilot generates a topic title for a chat, the file is now automatically renamed to match. (@somethingSTRANGE)
- 💾 **OpenRouter prompt caching** — OpenRouter models now support `cache_control` for prompt caching, saving tokens on repeated context. (@logancyang)
- 🧠 **Miyo improvements** — Customizable vault name setting, remote backend mobile re-indexing support, and license auth header for Miyo requests. (@wenzhengjiang)
- 📅 **CLI tool upgrades** — Daily/random read tools, reasoning summaries, enhanced instructions from obsidian-skills reference, and daily note template workflow fixes for past/future dates. (@logancyang)
- 🛠️ **Agent & search fixes** — Improved inline citations, query deduplication, answer source priority, expanded search limits for time-range/tag queries, and removed `returnAll` to prevent token spikes. (@logancyang)
- 🎨 **UI & UX polish** — Quick Ask panel positioning overhaul, LaTeX rendering fix, Ollama numCtx config, "None" system prompt option, clickable citations, and more. (@Emt-lin, @logancyang)
- 🔧 **Local model fixes** — Stripped leaked special tokens from local model responses; agent tool paths now use `vault.read` instead of `cachedRead` for reliability. (@logancyang, @yu-zou)
- 🎬 **YouTube transcript fix** — Both classic and modern YouTube transcript panel DOM structures are now supported. (@Emt-lin)
- 🔒 **Tiktoken CDN timeout fix** — Defense-in-depth overrides prevent tiktoken CDN timeouts in Plus mode. (@logancyang)

More details in the changelog:

### Improvements

- #2305 Composer V2: Replace replaceInFile with editFile as the primary targeted-edit tool @wenzhengjiang
- #2311 feat(miyo): add customizable vault name setting @wenzhengjiang
- #2306 feat(lm-studio): use Responses API for stateful KV cache reuse @logancyang
- #2303 feat(tools): add base:create command and .base active note support @logancyang
- #2265 feat: add obsidianBases CLI tool (read-only) @logancyang
- #2299 feat: add Gemini Embedding 2 preview model support @logancyang
- #2291 feat: unify Azure OpenAI and Azure Foundry into single Azure provider @logancyang
- #2288 feat: drag relevant notes and sources into editor to insert wikilinks @logancyang
- #2279 feat(openrouter): enable prompt caching via cache_control @logancyang
- #2242 feat: refactor GitHubCopilotChatModel to support tool calling @Emt-lin
- #2301 feat: enhance CLI tool instructions from obsidian-skills reference @logancyang
- #2181 Add Obsidian CLI daily/random read tools and reasoning summaries @logancyang
- #2312 feat: add PR pricing agent @logancyang
- #2260 Add license auth header to Miyo requests @wenzhengjiang

### Bug Fixes

- #2313 fix(ui): show enabled models without API keys as disabled in dropdown @logancyang
- #2308 fix(search): allow remote backends to re-index on mobile when disableIndexOnMobile is enabled @wenzhengjiang
- #2307 refactor(tools): remove daily note append/prepend CLI commands @logancyang
- #2304 fix(tools): daily note template workflow for past/future dates @logancyang
- #2300 fix(agent): improve inline citations, query dedup, and answer source priority @logancyang
- #2295 fix: restore expanded search limits for time-range and tag queries @logancyang
- #2293 fix: add "None" option to system prompt dropdown in chat settings @logancyang
- #2287 fix: agent loop improvements, clickable citations, and UI fixes @logancyang
- #2286 fix: support both classic and modern YouTube transcript panel DOM structures @Emt-lin
- #2285 fix: strip leaked special tokens from local model responses @logancyang
- #2283 fix: defense-in-depth overrides to prevent tiktoken CDN timeout in Plus mode @logancyang
- #2278 fix: Quick Ask/Command panel positioning overhaul @Emt-lin
- #2276 fix: command UI improvements, LaTeX rendering, and Ollama numCtx config @Emt-lin
- #2274 fix(tools): replace cachedRead with vault.read in agent/tool paths @yu-zou
- #2273 fix: remove returnAll from agent-facing search tools to prevent token spikes @logancyang
- #2269 fix: pass timeRange to Miyo search path @logancyang
- #2240 fix(rename): Add automatic file renaming to match generated topic titles @somethingSTRANGE

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.2.4

A patch release with **Gemini stability fixes**, **Miyo improvements**, and **mobile/UI polish**.

- 🛠️ **Gemini fixes** — Fixed streaming crash and agent loop silently stopping mid-conversation. If Gemini was cutting out on you, this should fix it! (@logancyang)
- 🛠️ **Fix: "Connection error" for Copilot Plus users** — Resolved TLS certificate errors that caused connection failures on some systems. (@logancyang)
- 🧠 **Miyo improvements** — Custom server URL for remote setups, confirmation dialog before clearing index, and smoother enable flow. (@wenzhengjiang)
- 📱 **Mobile & UI fixes** — Floating layers close properly on mobile, tables render correctly in chat, and stale selected text no longer bleeds into follow-up messages. (@Emt-lin)
- ⚡ **Infinite scroll in chat history** — Chat history now loads progressively as you scroll. Much snappier for long histories! (@logancyang)
- 🔧 **Misc fixes** — System prompt reset, template syntax hints, Qwen 3.5 search compatibility, Ctrl+Enter shortcut, custom model button layout. (@logancyang)
- 📝 Minor: User-facing documentation added (@logancyang), improved web tabs test coverage (@somethingSTRANGE)

More details in the changelog:

### Improvements

- #2251 Add infinite scroll pagination to ChatHistoryPopover @logancyang
- #2229 Add custom Miyo server URL setting for remote deployments @wenzhengjiang
- #2211 Add confirmation dialog before clearing Miyo index @wenzhengjiang
- #2256 Add automated release workflow on PR merge @logancyang
- #2254 Add user-facing documentation @logancyang
- #2252 Rename docs to designdocs and nest todo folder @logancyang
- #2239 Improve test coverage for context webTabs parsing @somethingSTRANGE

### Bug Fixes

- #2255 Fix: use safeFetch for Copilot Plus to bypass browser TLS errors @logancyang
- #2249 Fix: upgrade @langchain/google-genai to fix Gemini streaming crash @logancyang
- #2247 Fix: prevent silent agent loop termination with Gemini @logancyang
- #2246 Fix: allow resetting default system prompt to built-in @logancyang
- #2245 Fix: improve system prompt template syntax hints @logancyang
- #2243 Fix: normalize string booleans in localSearch schema for Qwen 3.5 @logancyang
- #2234 Fix: Add Custom Chat Model action button crowding @logancyang
- #2228 Fix: skip redundant eligibility check when enabling Miyo @wenzhengjiang
- #2226 Fix: chat panel table rendering and third-party plugin compatibility @Emt-lin
- #2223 Fix: close Radix portaled layers when mobile drawer hides @Emt-lin
- #2222 Fix: exclude non-recoverable segments from L2 promotion @Emt-lin
- #2220 Fix: restore Ctrl+Enter text-replacement shortcut in command modal @logancyang

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.2.3 🚀🚀🚀

A quick fix for **Miyo on Windows**, **converted doc output**, and **CORS fixes**.

- 🖥️ **Cross-platform Miyo service discovery** — Miyo now works on **Windows** (Local + Roaming AppData fallback) (@wenzhengjiang)
- 📂 **Configurable output folder for converted docs** — New setting "Store converted markdown at" lets you save PDF/doc conversions as `.md` files in your vault. Great for reviewing what Copilot parsed and let Miyo index them for search! Enable it under Document Processor (Copilot settings -> Plus). (@logancyang)
- 🛠️ **Fix: CORS errors on license & API calls** — Resolved intermittent CORS failures by routing BrevilabsClient through Obsidian's native request layer. If you saw license validation errors, this should fix it. (@logancyang)
- 🩺 **Fix: Miyo health check logging** — Non-"ok" health statuses (e.g. "degraded") are now properly logged instead of failing silently, making troubleshooting much easier. (@wenzhengjiang)
- 📝 Minor: Fixed broken FAQ link in README (@somethingSTRANGE), updated Miyo messaging from "upcoming" to "our desktop app" (@logancyang)

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.2.2 🚀🚀🚀

**Miyo** - our new desktop app has landed!!! **Self-Host Mode** gets even more powerful! This release brings a powerful semantic search engine running on your desktop (Miyo), self-host web search & YouTube support, and major indexing stability improvements.

- 🧠 **Miyo Integration** — A brand new semantic index backend for smarter, faster search! (thanks to months of hard work by @wenzhengjiang 🔥🔥🔥)
  - ✨ **Backend + retriever integration**: Miyo powers a next-gen retrieval pipeline for Copilot.
  - 📄 **Document parsing & PDF support**: Miyo document parsing with built-in PDF parse-doc integration.
  - 🔒 **Privacy, dedup & architecture hardening**: Comprehensive review findings addressed for a production-ready Miyo experience.
- 🌐 **Self-Host Web Search & YouTube** — Bring your own **Firecrawl**/**Perplexity** for web search and **Supadata** for YouTube processing, fully self-hosted! No more reliance on external services for these features. (@logancyang)
- 💡 gemini-3 preview models no longer throw "This model does not support images" for image inputs (@logancyang)
- 🥷 Support saving chat in hidden folders (@logancyang)
- 🎨 **Improved badge UI**: Close button moved to a clean left icon overlay on hover, addressing our user feedback. (@zeroliu)
- ⚡ **`streamUsage` config** for 3rd-party OpenAI-format providers — enables token usage tracking for compatible providers. (@wotan-allfather)

Some latest models are added to the builtin model list such as gemini 3.1 pro, don't forget to click "Refresh Built-in Models" to get them!

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.2.1

A patch release with search improvements and bug fixes.

- **Improved vault search**: Better tag matching with hierarchical support (e.g. searching `#project` also matches `#project/alpha`) and a cleaner, faster search pipeline. (@loganyang)
- **New in-chat indexing progress**: Indexing progress now shows as a card inside Copilot Chat with a progress bar and pause/resume/stop controls, instead of a popup notice. No more phantom re-indexing on mode switch. (@loganyang)

### Bug Fixes

- #2176 Fix ENAMETOOLONG error when Composer creates files with long names @logancyang
- #2174 Fix insert/replace at cursor accidentally including agent reasoning blocks @logancyang
- #2173 Fix phantom re-indexing on mode switch @logancyang
- #2172 Fix search recall for tag queries and short terms @logancyang

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.2.0 💪💪💪

The first version of **Self-Host Mode** is finally here! You can simply toggle it on at the bottom of Plus settings, and **your reliance on the Copilot Plus backend is gone** (Believer required)!

In the next iterations, self-host mode will let you configure your own web search and YouTube services, and integrate with our new standalone desktop app for more powerful features, stay tuned!

- 🚀 **Autonomous Agent Evolution** — The agent experience gets a major upgrade this release!
  - ✨ **New reasoning block**: The new reasoning block replaces the old tool call banners for a cleaner and smoother UI in agent mode!
  - 🔧 **Native tool calling**: We moved to native tool calling from the XML-based approach for a more reliable tool call experience. Nowadays more and more models support native tool calling, even local models!
- Brand new **Editor "Quick Ask" Floating Panel**! Select text in the editor and get an inline AI floating panel for quick questions — with **persistent selection highlights** so you never lose your place! (@wyh)
- **Twitter/X thread processing**: Mention a tweet thread URL in chat and Copilot will fetch the entire thread! (@loganyang)
- **Modular context compaction architecture** — a cleaner, more extensible design for how Copilot manages long contexts. (@loganyang)
- **LM Studio and Ollama reasoning/thinking token support** — thinking models in LM Studio and Ollama now display reasoning output properly. (@loganyang)
- Major **search improvements**: better recall with note-diverse top-K scoring, and a new **"Build Index" button** replacing the warning triangle in Relevant Notes for a clearer UX. (@loganyang)

👨‍💻 **Known Limitations**: Agent mode performance varies by model, recommended models: Gemini Pro/Flash (copilot-plus-flash), Claude 4.5+ models, GPT 5+ and mini, grok 4 and fast. Many OpenRouter open source models work too but the performance can vary a lot.

More details in the changelog:

### Improvements

- #2139 Add Editor "Quick Ask" Floating Panel with Persistent Selection Highlights @Emt-lin
- #2146 Address quick ask refinements @logancyang
- #2149 Agent UI/UX Improvements @logancyang
- #2123 Migrate to native tool call in Plus and Agent modes @logancyang
- #2159 Implement modular context compaction architecture @logancyang
- #2155 Miyo Integration Phase 1: abstract semantic index backend @wenzhengjiang
- #2161 Add twitter4llm support for Twitter/X URL processing @logancyang
- #2151 Add reasoning/thinking token support for LM Studio @logancyang
- #2141 Add PatternListEditor component for include/exclude settings @Emt-lin
- #2164 Audit context envelope, tag alignment, artifact dedup, and logging @logancyang
- #2166 Update builtin models to latest versions across all providers @logancyang
- #2167 Remove HyDE query rewriting from HybridRetriever @logancyang
- #2168 Replace warning triangle with Build Index button in Relevant Notes @logancyang
- #2147 Update Ollama support @logancyang
- Show Self-Host Mode section to all users with disabled toggle for non-lifetime @logancyang

### Bug Fixes

- #2117 Fix: increase grep limit for larger vaults and unify chunking @logancyang
- #2137 Fix: prevent arrow keys from getting stuck in typeahead with no matches @ZeroLiu
- #2140 Fix: GitHub Copilot mobile CORS bypass and auth UX improvements @Emt-lin
- #2153 Fix LM Studio chat with only ending think tag @logancyang
- #2157 Fix: improve mobile keyboard/navbar CSS scoping and platform detection @Emt-lin
- #2160 Fix: remove tiktoken remote fetch from critical LLM path @logancyang
- #2165 Fix search recall with note-diverse top-K and chunk-aware scoring @logancyang

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.1.5 🔥

Our first release in 2026 has some long-awaited upgrades!

- Copilot can **read web tabs in Obsidian** now!! 🚀 With the new builtin **YouTube and web clipper slash commands** (use "generate default" button under the Commands settings tab), you can get beautiful clips with mindmap with just one prompt! 🤯
- We now have a new **custom system prompt system** where every system prompt is **stored as a markdown file**. You can add and **switch your custom system prompt** in the Advanced settings tab or just above the chat input via the new gear icon!
- As requested, we now have a new **side-by-side diff view** for composer edits! You can toggle between the inline diff view and side-by-side when a diff is displayed.
- New **auto compact** when the context attached is too long and overflows your model's context window. You can set the token threshold, default is 128k tokens. If you want it to be less aggressive, set it to 1M tokens.
- **OpenRouter embedding models** are supported! You can simply add them using the **OpenRouter provider** in the embedding model table.

There are a lot more upgrades, including a significant improvement in index-free search, better sorting of chat history and projects, composer auto-accept toggle in the chat input menu (the 3 dots), a new LLM provider "GitHub Copilot", etc. Huge shoutout to @Emt-lin for the significant contributions!

More details in the changelog:

### Improvements

- #2110 Add GitHub Copilot integration with improved robustness @Emt-lin
- #2113 Add streaming support for GitHub Copilot @Emt-lin
- #1969 Add comprehensive system prompt management system @Emt-lin
- #2098 Enhance Model Settings with Local Services and Curl Command Support @Emt-lin
- #2096 Add Web Viewer bridge for referencing open web tabs in chat @Emt-lin
- #2112 Support OpenRouter embeddings @logancyang
- #2106 Implement compaction with adjustable threshold and loading messages @logancyang
- #2108 Simplify diff views to side-by-side and split modes with word-level highlighting @wenzhengjiang
- #2087 Add file status and think block state indicators @Emt-lin
- #2077 Add recent usage sorting for chat history and project list @Emt-lin
- #2076 Add auto-accept edits toggle in chat control setting @wenzhengjiang
- #2003 Refactor model API key handling and improve model filtering @Emt-lin
- #2073 Bring back toggle for inline citation @logancyang
- #2081 Update ApiKeyDialog layout for better visibility @Pleasurecruise
- #2115 Adjust settings @logancyang

### Bug Fixes

- #2114 Fix default indicator and slash command @Emt-lin
- #2109 Fix dependencies @logancyang
- #2099 Always process think blocks regardless of current model selection @Emt-lin
- #2100 Fix view-content padding for different display modes @Emt-lin
- #2101 Fix search v3 ranking @logancyang

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Copilot for Obsidian - Release v3.1.4 🔥

**It's our 100th release!!** 🚀 This release includes

- Fixed a critical bug that makes the UI laggy when there's a long conversation
- A major Relevant Notes algorithm improvement
- Big step toward self-host mode by deprecating several modules and moving forward

More details in the changelog:

### Improvements

- #2073 Bring back toggle for inline citation @logancyang
- #2071 Clean up dead code and update readme for privacy disclosure @logancyang
- #2070 Enhance error handling in BaseChainRunner @logancyang
- #2069 Deprecate IntentAnalyzer @logancyang
- #2063 Improve new user onboarding by removing notice on missing api key @logancyang
- #2052 Improve relevant note search algorithm @zeroliu
- #2049 Add path to variable_note format and reorder elements @wenzhengjiang

### Bug Fixes

- #2072 Prevent orphaned spinners in agent @logancyang
- #2038 Revert "Improve onboarding by removing the popups … #2015" @logancyang

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Please report any issue you see in the member channel!

---

# Release v3.1.3

This release includes

- Significant enhancements to AWS Bedrock support
- A new automatic text selection to chat context feature (default to off under Basic setting)
- Better user experience with composer - skip confirmation with an explicit instruction
- Reduced popups during onboarding

More details in the changelog:

## Improvements

- #2023 Enable agent by default @logancyang
- #2018 Add auto selection to context setting @logancyang
- #2017 Implement auto context inclusion on text selection @logancyang
- #2015 Improve onboarding by removing the popups @logancyang
- #2011 Update bedrock model support @logancyang
- #2008 Add anthropic version required field for bedrock @logancyang
- #2010 Multiple UX improvement @zeroliu
- #2002 Enhance writeToFile tool with confirmation option @wenzhengjiang
- #2014 Update log file @logancyang
- #2007 Add AWS Bedrock cross-region inference profile guidance @vedmichv

## Bug Fixes

- #2016 Fix thinking model verification @logancyang
- #2024 Do not show thinking if reasoning is not checked @logancyang
- #2012 Fix bedrock model image support @logancyang
- #2001 Fix template note processing @zeroliu

---

# Release v3.1.2

Release time again 🎉 We are ramping up to reach our big goals sooner! Some major changes

- 🫳 Drag-n-drop files from file navbar to Copilot Chat as context!
- 🧠 Revamped context management system that saves tokens by maximizing token cache hit
- 📂 Better context note loading from saved chats
- ↩️ New setting under Basic tab to set the send key - Enter / Shift + Enter
- 🔗 Embedded note `![[note]]` now supported in context

More details in the changelog:

### Improvements

- #1996 Support Tasks codeblock in AI response @logancyang
- #1995 Support embedded note in context @logancyang
- #1988 Update Corpus-in-Context and web search tool guide @logancyang
- #1979 Add SiliconFlow support for chat and embedding models @qychen2001
- #1982 Simplify log file @logancyang
- #1968 Add configurable send shortcut for chat messages @Emt-lin
- #1973 Integrate ProjectChainRunner and ChatManager with new layered context @logancyang
- #1971 Context revamp - Introduces layered context handling @logancyang
- #1964 Support drag-n-drop files from file navbar @zeroliu
- #1962 Prompt Improvement: Use getFileTree to explore ambiguous notes and folders @wenzhengjiang
- #1963 Stop condensing history in plus nonagent route @logancyang

### Bug Fixes

- #1997 Enhance local search guidance prompt @logancyang
- #1994 Fixes rendering issues in saved chat notes when model names contain special characters @logancyang
- #1992 Fix HyDE calling the wrong model @logancyang
- #1976 Fix ENAMETOOLONG @logancyang
- #1975 Fix indexing complete UI hanging @logancyang
- #1977 Fix thinking block duplication text for openrouter thinking models @logancyang
- #1987 Focus on click copilot chat icon in left ribbon @logancyang
- #1986 Focus to chat input on opening chat window command @logancyang

---

# Release v3.1.1

This patch release 3.1.1 packs a punch 💪 with some significant upgrades and critical bug fixes.

- OpenRouter thinking models are supported now! As long as "Reasoning" is checked for a reasoning model from OpenRouter, the thinking block will render in chat. If you don't want to see it, simply uncheck "Reasoning" to hide it.
- Copilot can see Dataview results in the active note! 🔥🔥🔥 Simply add the active note with dataview queries to context, and the LLM will see the executed results of those queries and use them as context!
- New model provider Amazon Bedrock added! (We only support API key and region settings for now, other ways of Bedrock access are not supported)

More details in the changelog:

### Improvements

- #1955 Add bedrock provider @logancyang
- #1954 Enable Openrouter thinking tokens @logancyang
- #1942 Improve custom command @zeroliu
- #1931 Improve error handling architecture across chain runners @Emt-lin
- #1929 Add CRUD to Saved Memory @wenzhengjiang
- #1928 Enhance canvas creation spec with with JSON Canvas Spec @wenzhengjiang
- #1923 Turn autosaveChat ON by default @wenzhengjiang
- #1922 Sort notes in typeahead menu by creation time @zeroliu
- #1919 Implement tag list builtin tool @logancyang
- #1918 Support dataview result in active note @logancyang
- #1914 Turn on memory feature by default @wenzhengjiang

### Bug Fixes

- #1957 Fix ENAMETOOLONG error on chat save @logancyang
- #1956 Enhance error handling @logancyang
- #1950 Fix new note (renamed) not discoverable in Copilot chat @logancyang
- #1947 Stop rendering dataview result in AI response @logancyang
- #1927 Properly render pills in custom command @zeroliu

---

# Copilot for Obsidian - Release v3.1.0 🔥

3.1.0 finally comes out of preview!! 🎉🎉🎉 This release introduces significant advancements in chat functionality and memory management, alongside various improvements and bug fixes.

## New Features

- **Brand New Copilot Chat Input:** A completely redesigned chat input! This is a huge update we introduced after referencing all the industry-leading solutions.
  - **Enhanced Context Referencing:** A new typeahead system allows direct referencing of notes, folders, tags, URLs, and tools using familiar syntax like `@`, `[[`, `#`, and `/`.
  - **Interactive "Pills":** Referenced items appear as interactive pills for a cleaner interface and easier management. No tripping over typos again!
- **Long-Term Memory (plus):** A major roadmap item, this feature allows Copilot to reference recent conversations and save relevant information to long-term memory. Memories are saved as `.md` files in the `copilot/memory` directory by default (configurable), allowing for inspection and manual updates.
  - Major item on the roadmap, making its debut
  - Enable "Reference Recent Conversation" and "Reference Saved Memory" in Plus settings
  - AI can see a summary of recent chats
  - AI can save and reference relevant info to long-term memory on its own
  - Option to manually trigger save by asking the agent or using the new `@memory` tool
  - Memories saved as md files under copilot/memory by default
  - Users can inspect or update memories as they like
- **Note Read Tool (plus agent mode):** A new built-in agentic tool that can read linked notes when necessary.
- **Token Counter:** Displays the number of tokens in the current chat session's context window, resetting with each new chat.
- **Max-Token Limit Warning:** Alerts users when AI output is cutoff due to low token limits in user setting.
- **YouTube Transcript Automation (plus):** YouTube transcripts are now fetched automatically when a YouTube URL is entered in the chat input. A new command, `Copilot: Download YouTube Transcript`, is available for raw transcript retrieval.
- **Projects Mode Enhancements (plus):** Includes a new Chat History Picker and an enhanced progress bar.
- **Backend & Tooling:**
  - Optimized agentic tool calls for smoother operation
  - Migration of backend model services.
  - Better search coverage when Semantic Search toggle is on.
  - Better agent debugging infra

## Breaking Changes

- The `@pomodoro` and `@youtube` tools have been removed from the tool picker.
- (plus) Sentence and word autocomplete features are temporarily disabled due to unstable performance, with plans to reintroduce them with user-customizable options.

## Bug Fixes

- Fix random blank screen on Copilot Chat UI

* Addressed issues with extracting response text, mobile typeahead menu size, chat crashes, tool call UI freezes, and chat saving.
* Fixed illegal saved chat file names and improved image passing with `copilot-plus-flash`.
* Avoided unnecessary index rebuilds upon semantic search toggle changes.
* Ensured autonomous agent workflows use consistent tool call IDs and helper orchestration.
* Resolved issues with dropdown colors, badge borders, search result numbers, folder context, and spaces in typeahead triggers.
* Fix model addition in "Set Keys" window. "Verification" no longer required
* Fix verification of certain Claude models (was complaining about top p -1 before, now it works)

## Troubleshoot

- If models are missing, navigate to Copilot settings -> Models tab and click "Refresh Built-in Models".
- Users are encouraged to report any issues in the pre-release channel.

---

# Release v3.0.3

This release has some big changes despite being a patch version. Notable changes:

- Introducing **Inline Citations**! Now any vault search response has inline citations and a collapsible sources section below the AI response. You have the option to toggle it off in QA settings. (This feature is experimental, if it's not working please report back!)
- Implement **Log File**, now you can share Copilot Log in the Advanced Setting, no more dev console!
- Removed User / Bot icons to save space in the Copilot Chat UI
- Add OpenRouter GPT 4.1 models and grok-4-fast to Projects mode
- Now AI-generated title for saved chats is optional, it's a toggle in the Basic setting
- Add new default `copilot/` parent folder for saved conversations and custom prompts
- Embedding model picker is no longer hidden under QA settings tab

Detailed changelog:

### Improvements

- #1838 Update sources styling @logancyang
- #1837 Drop user and bot icons to save space and add shade to user message @logancyang
- #1813 Add mobile-responsive components for settings @Emt-lin
- #1832 Add OpenRouter GPT-4.1 models to projects mode @logancyang
- #1831 Refactor active note inclusion and index event handling to respect setting @logancyang
- #1821 Implement inline citation @logancyang
- #1829 Agent Mode: Map copilot `@command` to builtin agent tools @wenzhengjiang
- #1817 Conditionally initialize VectorStoreManager @logancyang
- #1816 Ensure nested folder paths exist when enhancing folder management @logancyang
- #1811 Make AI chat title optional @logancyang
- #1810 Move context menu and markdown image handling settings @logancyang
- #1809 Show embedding model @logancyang
- #1805 Add search explanation table in log @logancyang
- #1804 Implement log file @logancyang
- #1788 Only scroll to bottom when user messages are added @zeroliu

### Bug Fixes

- #1840 Adjust vertical positioning in ModelTable component @logancyang
- #1830 Ensure proper QA exclusion on copilot data folders @logancyang
- #1827 Fix chat crash issue @zeroliu
- #1796 Support creating new folders in composer tools @wenzhengjiang
- #1795 Add safe area bottom padding to view content @Emt-lin
- #1793 Fix mobile embedded image passing @logancyang
- #1787 Improve loading state management in project context updates @Emt-lin
- #1786 Optimize modal height and close button display on mobile @Emt-lin
- #1778 Improve regex for composer codeblock @wenzhengjiang

---

### Improvements

- #1775 Switch to the new file when creating files with composer tools. @wenzhengjiang

### Bug Fixes

- #1776 Fix url processing with image false triggers @logancyang
- #1770 Fix chat input responsiveness @zeroliu
- #1773 Fix canvas parsing in writeToFile tool @wenzhengjiang

---

# Quick Hotfixes

- Fix a critical bug that stopped `[[note]]` reference from working in the free chat mode after introducing the context menu in v3.
- Optimize the replace writer tool
- Add a MSeeP security badge

---

# Copilot for Obsidian v3.0.0!

We are thrilled to announce the official release of Copilot for Obsidian v3.0.0! After months of hard work, this major update brings a new era of intelligent assistance to your Obsidian vault, focusing on enhanced AI capabilities, a new search system, and significant user experience improvements.

## 🏞️ Image Support and Chat Context Menu

Image support and the chat context menu are available for free users now! As long as your model supports vision, you can check the vision box and send image(s) to it.

## 🔥 Copilot Vault Search v3 - Index-Free & Optional Semantic Search

We've completely reimagined how Copilot finds notes in your vault, making the search feature significantly more intelligent, robust, and efficient.

- **Smart Index-Free Search**: Search now works out-of-the-box without requiring an index build, eliminating index corruption issues.
- **Enhanced Relevance**: Copilot leverages keywords from titles, headings, tags, note properties, Obsidian links, co-citations, and parent folders to find relevant notes.
- **Optional Semantic Engine**: For semantic understanding, you can enable Semantic Search under QA settings, which uses an embedding index same as before.
- **Memory Efficient**: Uses minimal RAM, you can tune it under QA settings.
- **Privacy First**: The search infrastructure remains **local**; no data leaves your device unless you use an online model provider.
- **New QA Settings**:
- The embedding model is moved here from the Basic tab.
- **Lexical Search RAM Limit**: Control RAM usage for index-free search, allowing optimization for performance or memory constraints.

## ⌘ Introducing Inline Quick Command

Transform your inline editing workflow with the brand new "Copilot: trigger quick command." This feature replaces the legacy "apply adhoc custom prompt" and allows you to insert quick prompts to edit selected blocks inline, integrating seamlessly with your custom command workflow. Assigning it to a hotkey like `Cmd (Ctrl) + K` is highly recommended!

## 🚀 Autonomous Agent (Plus Feature)

Experience a new level of AI interaction with the Autonomous Agent. When enabled in Plus settings, your Copilot can now automatically trigger tool calls based on your queries, eliminating the need for explicit `@tool` commands.

- **Intelligent Tool Calling**: The agent can automatically use tools like vault search, web search, composer and YouTube processing to fulfill your requests.
- **Tool Call Banner**: See exactly which tools the agent used and their results with expandable banners.
- **Configurable Tools**: Gain fine-grained control by enabling or disabling specific tools that the agent can call (Local vault search, Web search, Composer operations, YouTube processing) in the Plus settings.
- **Max Iterations Control**: Adjust the agent's reasoning depth (4-8 iterations) for more complex queries.
- **Supported Models**: Optimized for `copilot-plus-flash` (Gemini 2.5 models), Claude 4, GPT-4.1, GPT-4.1-mini, and now GPT-5 models. (Note: Agent mode performs best with Gemini models, followed by Claude and GPT. (Performance can vary a lot if you choose other models)
- **Control Remains Yours**: For more control, turn the agent toggle off. vault search and web search are conveniently available as toggle buttons below the chat input.

## ✨ Other Key Improvements

- **Tool Execution Banner**: Visual feedback when the agent uses tools.
- **Better Tool Visibility**: Tool toggle buttons in chat input when the agent is off (vault search, web search, composer).
- **Improved Settings UI**: Dedicated "Agent Accessible Tools" section with clear framing.
- **ChatGPT-like Auto-Scroll**: Chat messages now auto-scroll when a new user message is posted.
- **Image Support**: Improved embedded image reading, no longer requiring "absolute path" setting for same-title disambiguation. Supports markdown-style embedded image links `![](link)`.
- **AI Message Regeneration**: Fixed issues with AI message regeneration.
- **Tool Result Formatting**: Enhanced formatting for tool results.
- **UI Responsiveness**: Better UI responsiveness during tool execution.
- **Context Menu**: Moved context menu items to a dedicated "Copilot" submenu.
- **Model Parameters**: Top P, frequency penalty, verbosity, and reasoning effort model parameters are now optional and can be toggled manually.
- **Project Mode Context UI**: A new progress bar indicates when project context is loading, with status visible via the context status icon.
- **Embedding Models**: Gemini embedding 001 is added as a built-in embedding model. The embedding model picker is now under the QA tab.
- **OpenRouter**: Now the top provider in settings.

## 🙏 Thanks

Huge thanks to all our contributors and users, Copilot for Obsidian is nothing without its community! Please provide feedback if you encounter any issues.

---

# Release v2.9.5

Adding GPT-5 series models as built-in models, fresh out of the oven! Supports the new parameters `reasoning_effort` and `verbosity`. To see them, you may have to click "Refresh Builtin Models" under your chat model table in Copilot settings.

<img width="644" height="184" alt="SCR-20250808-itdy" src="https://github.com/user-attachments/assets/158323ce-8643-489b-824c-a457ea71fd4c" />

<img width="942" height="125" alt="SCR-20250808-jaok" src="https://github.com/user-attachments/assets/91d56c8d-9886-4d0e-b275-c251d62fec6b" />

You can also add openrouter GPT-5 models such as `openai/gpt-5-chat` as a Custom Model with the OpenRouter provider.

This is an unscheduled release to add GPT-5. **Copilot v3** is under construction and will be released officially very soon, stay tuned!

---

# Release v2.9.4

Yet another quick release fixing a few bugs: fix composer canvas codeblock, update copilot-plus-small (it hasn't been stable recently, should be stable now after a complete reindex)

#### PRs

- #1621 Exclude copilot folders from indexing by default @logancyang
- #1620 Disallow file types in context @logancyang
- #1619 Fix copilot-plus-small @logancyang
- #1617 Fix composer canvas codeblock @wenzhengjiang

## Troubleshoot

- If you find models missing in any model table or dropdown, go to Copilot settings -> Models tab, find "**Refresh Built-in Models**" and click it. If it doesn't help, please report back!
- For `@Believer` and `@poweruser` who are on a preview version, now you can use BRAT to install official versions as well!

---

# Copilot for Obsidian - Release v2.9.3

Another quick one fixing a default model reset issue introduced in v2.9.2.

Fixed a `/` command mistrigger issue, it now requires a preceding space to trigger.

Added rate limit to our Projects mode file conversion due to heavy load (some users have been passing 10k-100k pages of pdfs repeatedly), right now the limit is set to (50 or 100MB of non-markdown docs) per 3 hours per license key.

## PRs

- #1603 Add Projects rate limit UI change @logancyang
- #1602 Update file upload guidelines and rate limit information @logancyang
- #1600 Fix slash trigger @logancyang
- #1599 Fix default model reset @logancyang

## Troubleshoot

- If you find models missing in any model table or dropdown, go to Copilot settings -> Models tab, find "**Refresh Built-in Models**" and click it. If it doesn't help, please report back!

---

# Copilot for Obsidian - Release v2.9.2

A quick patch on top of v2.9.1. Now you don't need to manually `@youtube` to get the transcript, simply include the youtube url(s) in your chat message and their transcripts will be available in the context. (`@youtube <url>` for the transcript still works). Another critical fix is for free users - no more license key check popup if you happen to have autocomplete on.

Small UX improvement from our community contributor: improved message editing; autosave on current chat at every message to avoid loss of data in case of an app crash.

Added `(free)` to free modes.

### PRs

- #1594 Implement auto youtube tool @logancyang
- #1589 Improved message editing UX by adding Escape key cancellation and removing auto-save on blur @Mathieu2301
- #1593 Fix auto index trigger @logancyang
- #1592 Disable autocomplete by default and prevent license key popup for free user @logancyang

## Troubleshoot

- If you find models missing in any model table or dropdown, go to Copilot settings -> Models tab, find "**Refresh Built-in Models**" and click it. If it doesn't help, please report back!
- For `@Believer` and `@poweruser` who are on a preview version, please backup your current `<vault>/.obsidian/plugins/copilot/data.json`, reinstall the plugin and copy the data.json back to safely migrate to this update

---

# Copilot for Obsidian - Release v2.9.1

One big change in this release is the **migration of Copilot custom commands**, they are now saved as notes, same as custom prompts. We are unifying both into one system. Now you can edit them in Copilot settings under the Commands tab, or directly in the note, to enable them in the right-click menu or via `/` slash commands in chat. Please let us know if you have any issues with this migration!

## Other Significant Improvements

- **OpenRouter Gemini 2.5 models** added as builtin models, available in Projects mode as well! (Please click "Refresh Builtin Models" under the model table if you don't see them)
- Every model is configurable with its **own parameters** such as temperature, max tokens, top P, frequency penalty. Global params are removed to avoid confusion.
- Projects mode now has a **new context UI**! It's much easier to set and check the files under a project now!
- Introduced a new Copilot command "**Add Selection to Chat Context**" that adds the selected text to the chat context menu in Copilot Chat. It's also available in the right-click menu. (If you are familiar with Cursor, you can also assign this command with `cmd + shift + L` shortcut)
- Files such as PDFs and EPUBs that are converted to markdown in Projects mode are **cached as markdown** now, find them under `<vault>/.copilot/file-content-cache/`. (Moving them out into the vault makes them indexable by Copilot, but keep in mind it may blow up your index size!)
- Slash command `/` can be **triggered anywhere** in the chat input now (used to only trigger when input is empty), even mid-text!
- Various bug fixes.

### PRs

- #1584 Enable model params for copilot-plus-flash @logancyang
- #1580 Update max token default description in setting page @wenzhengjiang
- #1576 Add support for selected text context in chat component @logancyang
- #1575 Implement slash command detection and replacement in ChatInput @logancyang
- #1572 Update file cache to use markdown instead of json @logancyang
- #1571 Update ChatModels and add new OpenRouter models @logancyang
- #1570 Update dependencies and enhance project context modal @logancyang
- #1566 Enhance abort signal in chains @logancyang
- #1562 Support editing all parameters individually for each model @Emt-lin
- #1551 Support project context preview @Emt-lin
- #1549 Merge custom command with custom prompts @zeroliu
- #1581 Composer: fix compose block for empty note @wenzhengjiang
- #1568 Fix word completion triggers @logancyang
- #1560 Remove think tag for insert into note @logancyang
- #1552 Fix: Custom model verification, api key errors @Emt-lin

## Troubleshoot

- v2.9.1 has a custom commands migration, please find those custom commands that failed the migration in your under an "unsupported" subfolder in your custom prompt folder. Please review the reason it failed and update properly to keep them supported.
- If you find models missing in any model table or dropdown, go to Copilot settings -> Models tab, find "**Refresh Built-in Models**" and click it. If it doesn't help, please report back!
- For `@Believer` and `@poweruser` who are on a preview version, please backup your current `<vault>/.obsidian/plugins/copilot/data.json`, reinstall the plugin and copy the data.json back to safely migrate to this update

---

# Creating the AI Environment for Thinkers and Writers

Massive update to Copilot Plus!!🔥🔥🔥

Announcing our "3 milestones" (previously in believer-exclusive preview) in the brand new v2.9.0:

## Projects mode (alpha)

A new Plus mode where you can define a combo of your custom instruction, model, parameters and context as individual workspaces, powered by models with a 1M-token context window and context caching.

This is different from @vault, you can ask much more abstract questions here such as "find common patterns/most important insights"
Supports 20+ file types including PDF, EPUB, PPTX, DOCX, CSV, and many more.

(Since it's still in Alpha, the models still require your own API key, so keep an eye on your model provider's dashboard to avoid a surprise bill! The context processing is on us by our servers, we process those papers and books for you to have them ready for AI consumption.)

## Composer

Edit or create notes by just chatting with Copilot. Trigger it by explicitly including `@composer` in your message. The AI will suggest an edit, you click Preview/Apply, and a **diff view** shows up for you to accept the edits by line or in bulk.

Composer supports canvas, too!

## Autocomplete

Suggests the next words based on the content in your vault (toggle Allow Additional Context in Plus mode to allow more relevant context in your vault), supports most languages

- Sentence completion: suggests possible next words
- Word completion: completes partial words based on existing words in your vault

You can toggle them on or off separately, e.g. have only word completion if you find sentence completion distracting.
New Plus tab in Copilot settings

## Others

- Implement chat history picker button, render Save Chat as Note conditionally when Autosave is off
- Toggle to always include current file in the context by default (Plus setting tab)
- Autocomplete settings, customizable key binding
- A new Refresh Built-in Models button below the Models table
- Claude 4 and 3.7 sonnet thinking tokens support
- Add "Force rebuild index" to the 3-dots menu at the top right of the chat input
- "Save Chat as Note" does not open the saved note automatically anymore, as requested by users
- New Chat is now a copilot command assignable with a hotkey
- Quick add for models in the API key setting page, now it grabs the list of all available models from provider for you to pick from.
- Custom Prompts Sort Strategy in Advanced settings

## Troubleshoot

If you find models missing in any model table or dropdown, go to Copilot settings -> Models tab, find "**Refresh Built-in Models**" and click it. If it doesn't help, please report back!

## Acknowledgements

This is a joint effort by the Copilot team: @wenzhengjiang @zeroliu @Emt-lin @logancyang. It's impossible to achieve without the support and awesome feedback from our great community. We have a lot more upgrades coming in our pipeline, with some massive changes to the free features as well. Please stay tuned!

---

# Release v2.8.9

GPT 4.1 models and o4-mini are supported, and xAI is added as a provider! Another big update is canvas support! You can add canvas in your context by either a direct reference `[[]]` or the `+` button in your chat context menu! Copilot can even understand the group structure!

### Improvements

- #1461 Implement canvas adaptor @logancyang
- #1459 Support gpt 4.1 series, o4-mini and grok 3 @logancyang
- #1463 Switch insert and copy buttons and add more spacing @logancyang
- #1460 Add a toggle to turn custom prompt templating off @logancyang
- #1421 Ollama ApiKey support @sargreal
- #1441 refactor: Optimize some user experiences. @Emt-lin
- #1446 Improve custom command (v3) @zeroliu
- #1436 Pass project state to broca call @wenzhengjiang
- #1415 Add update notification @zeroliu
- #1414 Update broca requests @zeroliu

### Bug Fixes

- #1385 Fix Azure OpenAI chat model baseURL construction logic. @doin4
- #1450 fix: Add a new line when press the Enter key on mobile. @Emt-lin
- #1457 Fix image in note logic @logancyang

---

# Release v2.8.8

In this release, multimodal LLMs can see the images in your note context! Official DeepSeek is added as a chat model provider, and streaming of its thinking tokens is supported as well! There are some other usability upgrades and bug fixes as well, check the change log for more details.

### Improvements

- #1404 Add DeepSeek official API provider and support thinking stream @logancyang
- #1398 Implement passing of images in note to LLM @logancyang
- #1391 Fix wikilinks in codeblocks @logancyang
- #1348 Improve command usability @zeroliu

### Bug Fixes

- #1405 Encrypt embedding model api keys @logancyang
- #1397 Fix custom prompt with dash in its title @logancyang
- #1396 Fix gemini table generation and index integrity delay @logancyang
- #1351 Use simplified File Tree when it's larger than 0.5MB @wenzhengjiang
- #1380 Add plus-exclusive and believer-exclusive checks in embeddingManager @logancyang

---

# Release v2.8.7

Introducing **User Custom Inline Commands**! You can find them in the new **Command** tab in Copilot settings. Once you add your own commands, they appear in your right-click menu!

<img width="410" alt="SCR-20250305-nkhk" src="https://github.com/user-attachments/assets/32743c64-6e96-4b68-bdc4-5a62a79aeb90" />
<img width="401" alt="SCR-20250305-nkoo" src="https://github.com/user-attachments/assets/c449f28a-efea-40f2-9334-fd6241951406" />

We decided to remove the old 2-level "Translate" and "Tone" commands since it's impossible to make the same prompt work for all models. You are encouraged to make your own commands using the builtin commands as examples. For example, for translation it's better to make your own command for the particular languages you need.
(Note: this is inline-focused and is separate from **Custom Prompts**, you can still use custom prompts with slash or copilot commands same as before).

This release also has many UI/UX improvements: a chat input with better "generating" and "stop" display, better Relevant Notes display, better vault structure understanding in Plus mode, better vault search support for partial match on note titles, etc.

### Improvements

- #1332 Implement replace at cursor @logancyang
- #1329 Update auto index logic @logancyang
- #1328 Search improvements @logancyang
- #1327 Add description to custom command @zeroliu
- #1316 Enhance custom command @zeroliu
- #1298 Enhancement: Add file counts to file tree and remove file list from large file trees @wenzhengjiang
- #1284 File Tree: support exclusion and inclusion rules and simplify JSON structure @wenzhengjiang
- #1321 Add tooltip when exclusion/inclusion text overflows @zeroliu
- #1319 Improve relevant note UI @zeroliu
- #1318 Improve chat input UI @zeroliu
- #1305 Some UX optimizations @Emt-lin

### Bug Fixes

- #1330 Add async mutex for thread-safe database upsert operations @logancyang
- #1306 Fix: Replacing Node's Buffer with npm's buffer package. Improves mobile compatibility @Emt-lin
- #1331 Fix: Do not stringify tool_output if it is already a string @wenzhengjiang
- #1320 Fix plus mode check @zeroliu
- #1303 Fix Azure OpenAI Instance Name not used for URL @tacticsiege

---

# Release v2.8.6

- Copilot Chat now has a collapsible block for the thought process of thinking models! 🔥
- Copilot Plus can answer questions about your **vault structure** starting from this release!
- A new UI for QA inclusion/exclusion filters. It helps avoid malformed inputs and provides a more streamlined experience.
- Copilot Plus should work on Android devices without issue now!

### Improvements

- #1266 Add support for rendering `<think>` sections and fix RAG with reasoning models @logancyang
- #1249 Implement getFileTree intent @wenzhengjiang
- #1261 Enhance inclusion/exclusion patterns settings @zeroliu
- #1264 Optimize the style of model item display. @Emt-lin

### Bug Fixes

- #1275 Refactor note reference and fix dupe title issue @logancyang
- #1274 Show Vault Too Large notice @logancyang
- #1273 Refresh index should reindex files missing embeddings @logancyang
- #1272 Fix Azure OpenAI chat model @logancyang
- #1262 Remove language-specific prompt in command prompts @zeroliu
- #1260 Fix the issue of the safeFetch method not work on Android. @Emt-lin
- #1254 Fix the provider that requires verification. @Emt-lin

---

# Release v2.8.5

OpenAI O1-mini and O3-mini are added as built-in models! 🔥 You can add other O series models with "OpenAI" provider as well (Please confirm your tier with OpenAI and check if you have access to their O series API).

And we have a much better model table in the setting where you can add your own "display name" to your model, mark their capabilities "vision", "reasoning", "websearch", and drag-and-drop reorder them as you like! Thanks to @Emt-lin for the implementation!

## ⚠️ Announcement for Believers

For those who used `copilot-plus-large` to index their vault must do a force re-index to keep it working. We found the provider unstable so we switched to another provider. As the product matures there won't be such changes anymore. Sorry for the disruption 🙏

### Improvements

- #1225 Support custom model displayNames and reorderable Model list. @Emt-lin
- #1232 Adding support for Mistral as an LLM provider @o-mikhailovskii
- #1240 Add configurable batch size, update embedding requests per min @logancyang
- #1239 Add ModelCapability enum and capability detection @logancyang
- #1223 feat: update Gemini model names to v2.0 @anpigon
- #1238 Add openai o-series support @logancyang
- #1220 refactor: Improve source links formatting and rendering. @iinkov
- #1207 refactor: optimize the switching experience of the model. @Emt-lin
- #1242 Reduce binary size @zeroliu

### Bug Fixes

- #1243 Fixed apikey not switching in custom model form @Emt-lin
- #1245 Remove custom base URL fallback in YouTube transcript retrieval @logancyang
- #1237 Update copilot-plus-large @logancyang
- #1227 Fix max tokens passing @logancyang
- #1226 fix: Handle undefined activeEmbeddingModels in settings sanitization @logancyang

---

# Release v2.8.4

Gemini 2.0 Flash is fresh out of the oven, and our copilot-plus-flash is using it! Covered by your license key! 🔥

### Improvements

- #1153 Use [title](app://obsidian.md/url) format for note titles @iinkov
- #1045 Some user experience optimizations @Emt-lin

### Hot Fixes

- #1206 Add believer exclusive model copilot-plus-large @logancyang
- #1205 Fix button focus color @zeroliu
- #1204 Do not trigger reindexing with matching index. Reenable plus welcome dialog @zeroliu
- #1203 Disable welcome modal @zeroliu
- #1197 Fix non-string tag crashing issue @zeroliu
- #1202 Stop waiting for license check onload @zeroliu

---

# Release v2.8.3

Our FIRST Plus chat model is here!! 🔥🔥🔥 `copilot-plus-flash` covered by your plus license key. Now, we have a plus chat model and 3 plus-exclusive embedding models available, a truly work-out-of-box experience without the need to bring your own API key! 🚀

### Improvements

- #1150 Add Copilot Plus Flash model for Plus users @logancyang
- #1194 Show newest version at the top of settings @logancyang
- #1193 Implement PDF cache @logancyang
- #1160 Improve Plus user onboarding @zeroliu
- #1157 Add fallback mechanism for YouTube transcript retrieval @logancyang
- #1154 Debounce settings input @zeroliu
- #1151 Catch and show invalid license key error @logancyang
- #1145 Improve test cases for time range @wenzhengjiang
- #1122 Attach plugin version to request headers @wenzhengjiang

### Bug Fixes

- #1148 Avoid full vault scan on incremental indexing @zeroliu
- #1133 Fix UI issues with the textArea component @Emt-lin
- #1125 Fix button color @zeroliu
- #1145 Improve test cases for time range @wenzhengjiang
- #1151 Catch and show invalid license key error @logancyang

---

# Release v2.8.2

Enjoy much better image support! Now you can copy and paste images into the chat input in plus mode! And web images are also passed to the model if you include the URLs. A SOTA embedding model `copilot-plus-large` is added for plus users!

And note that the web search endpoint has been updated, please update to v2.8.2, or your web search `@web` won't work!

### Improvements

- #1116 Support different kinds of images (web url, local) @logancyang
- #1115 Enable image input for gemini flash 2.0 @logancyang
- #1095 Support copy-paste image @zeroliu
- #1107 Add copilot-plus-large embedding model @logancyang
- #1105 Update websearch endpoint @logancyang
- #1104 Update prompts for Copilot commands @logancyang
- #1096 Add file path to context suggestion @zeroliu

### Bug Fixes

- #1108 Fix user message formatting and wrap codeblock for long lines @logancyang
- #1106 Add time tool tests @logancyang

---

# Release v2.8.1

Chat UI revamp as we move towards a more extensible design to clear the way for more features in the next iterations! Drag-and-drop images to chat input for Plus mode!

### Improvements

- #1074 Chat UI revamp @zeroliu
- #1085 Support drag-and-drop image @zeroliu
- #1059 Add support for customizable conversation filenames @Emt-lin
- #1076 Optimize Embedding model setting UX @Emt-lin
- #1055 Remove old settings UI @Emt-lin
- #1077 Update local copilot instructions for macOS @joshmedeski

### Bug Fixes

- #1090 Fix onboarding db issue and more @logancyang
  - Some new users reported that they see "fatal error" index doesn't exist, this should be fixed now. Just make sure you switch embedding model to openai and provide the openai API key!
  - "Edit custom prompt" command was lost in 2.8.0 but it's back now!
- #1093 Update default conversation filename @logancyang
- #1091 Update settings @logancyang
- #1081 Fix time expressions @logancyang

---

# Release v2.8.0

Another massive update as we are fast approaching the official launch of Copilot Plus!! Completely revamped new Settings page with multiple tabs, a new inline editing experience with Copilot commands! You can also find some handy Copilot commands in your right-click menu!

### Improvements

- #955 New Settings UI @Emt-lin
  <img width="600" alt="SCR-20250115-qqfz" src="https://github.com/user-attachments/assets/3868b56c-38bd-4518-9009-772599ad21b7" />

- #1006 Include context in posted user message @zeroliu
  <img width="600" alt="SCR-20250115-qqsz" src="https://github.com/user-attachments/assets/0478d102-1c32-4523-9507-2cac4e5ee308" />

- #1039 Add inline edit dialog @zeroliu
  <img width="600" alt="SCR-20250115-qqkf" src="https://github.com/user-attachments/assets/9f65e417-4847-4d63-8e83-a2ac5ed2f588" />

- #1051 Bump max sources for chunks to 128 @logancyang

### Bug Fixes

- #1053 Show invalid license key only at 403 @logancyang
- #1052 Fix web image display @logancyang
- #1037 Fix youtube tool call @zeroliu
- #1035 Enforce deps check @zeroliu
- #1034 Fix cross platform encryption @logancyang
  - If you find your API key not working across desktop and mobile, please re-enter them this time. They should be working cross-platform in the future!

---

# Release v2.7.15

Further address the performance issue in Relevant Notes, and show image and clickable note links in AI response. NaN scores from vault search are handled through reranking.

### Improvements

- #1018 Use reranking on NaN chunks @logancyang
- #1017 Handle note and image links in AI response @logancyang
- #1014 Enable react eslint @zeroliu

### Bug Fixes

- #1013 Improve relevant note performance @zeroliu
- #1015 Listen to active note changes @zeroliu
- #1016 Handle NaN scores @logancyang

---

# Release v2.7.14

This is a quick one to address the performance issue in Relevant Notes, and add a new copilot-plus-multilingual embedding model for Plus users

### Improvements

- #1001 Add copilot plus multilingual embedding model @logancyang
  - This enhancement introduces a multilingual embedding model to improve the versatility and accuracy of the copilot's suggestions across different languages.
- #998 Throttle number of links returned @zeroliu
  - This fix addresses the issue of excessive link returns, optimizing the performance and relevance of the links provided by the copilot.

---

# Release v2.7.13

HUGE first release in 2025, a New Year gift for all Copilot users - introducing **Relevant Notes in Copilot Chat**! You can now see the collapsible **Relevant Notes** section at the top of the chat UI. It uses the same Copilot index you create for Vault QA. "Relevance" is determined by Copilot's own special algorithm, not just vector similarity. The entire feature is developed by our great @zeroliu, one of our top contributors 💪. Enjoy!

### Improvements

- #981 Relevant note new UI @zeroliu, a huge milestone for the Copilot plugin 🚀
- #989 Inspect index @logancyang, new command "Inspect Copilot index by note paths" to check the actual index JSON entries.
- #979 Clean up function args @zeroliu
- #980 Update tailwind color config @zeroliu

### Bug Fixes

- #996 Fix large input scroll @logancyang
- #988 Fix tags in indexing filter @logancyang

---

# Release v2.7.12

- Fix a critical issue in the index partitioning logic.
- Disable auto version check for now.

---

# Release v2.7.11

Happy holidays everyone! Thanks for your support in 2024! The highlight of this update is a MUCH faster indexing process with batch embedding, and a strong (stronger than openai embedding large) but small embedding model exclusive for Plus users called `copilot-plus-small`, it just works with a Plus license key! Let me know how it goes!

## Improvements

- #969 Enable batch embedding and add experimental `copilot-plus-small` embedding model for Plus users @logancyang
- #964 Increase the number of partitions. Skip empty files during indexing @logancyang
- #958 Update system prompt to better treat user language and latex equations @logancyang

## Bug Fixes

- #961 Fix Radix portal @zeroliu
- #967 Fix lost embeddings critical bug @logancyang
- #952 Add a small delay to avoid race conditions @logancyang

---

# Release v2.7.10

**A BIG update incoming!**

- A more robust indexing module is introduced. Partitioned indexing can handle extremely large vaults now!
- LM Studio has been added as an embedding provider, it's lightning-fast!
- A "Verify Connection" button is added when you add a Custom Model, so you can check if it works before you add it! (This was first implemented by @Emt-lin, updated by @logancyang)

Check out the details below!

# Improvements

- Big upgrade of indexing logic to have a more robust UX
- Enable incremental indexing. Now "refresh index" respects inclusion/exclusion filters
- Implement partitioning logic for large vaults
  <img width="600" alt="SCR-20241219-ocfs" src="https://github.com/user-attachments/assets/4185364a-bc02-4ff5-9ee4-745c04875b1a" />

- Inclusion filters no longer eclipses exclusion filters.
- Add Stop indexing button
  <img width="250" alt="SCR-20241219-ocmt" src="https://github.com/user-attachments/assets/6b9637a2-a26c-46a5-855f-43d3217c0fd7" />

- Add the "Remove files from Copilot index" command that takes in the same list format from "List indexed files"
  <img width="450" alt="SCR-20241219-ocud" src="https://github.com/user-attachments/assets/6f29a7b6-28d7-40f1-aadd-96057acff9e6" />

- Add confirmation modal for actions in settings that lead to reindexing
  <img width="450" alt="SCR-20241219-ocxs" src="https://github.com/user-attachments/assets/55c38dfc-f05f-4fc1-b8c0-5269bde4de40" />

- Add LM Studio to embedding providers
  <img width="500" alt="SCR-20241219-odeh" src="https://github.com/user-attachments/assets/b3115e4d-1c42-495e-a5b5-508dc2a6430b" />

- Add **Verify Connection** button for adding custom models.
  <img width="500" alt="SCR-20241219-odhv" src="https://github.com/user-attachments/assets/74fc539a-ee65-420d-a9cb-1ea2796d6e59" />

- Update the max sources setting to 30 per user request. Be warned: a large number of sources may lead to bad answer quality with weaker chat models
  <img width="600" alt="SCR-20241219-odph" src="https://github.com/user-attachments/assets/99b181ca-b71d-4ee4-a8e6-f0ff6d45c9a4" />

- Add metadata to context, now you can directly ask "what files did i create/modified in (time period)"

# Bug Fixes

- Fix safeFetch for 3rd party API with CORS on, including moonshot API and perplexity API, etc.
- Fix time-based queries for some special cases

---

# [Plus] Quick Fixes

- Enhance vault search with current time info
- Fix file already exists error for list indexed files
- Fix web search request (safeFetch GET)

---

# Improvements

- #916 Refresh VectorStoreManager at setting changes @logancyang

# Bug fixes

- #918 Brevilabs CORS issue @logancyang
- #917 Clear chat context on new chat @logancyang

---

# Improvements

- #908 Add setting to exclude copilot index in obsidian sync @logancyang
- #906 Update current note in context at change @logancyang

# Bug fixes

- #913 Validate or invalidate current model when api key is updated @logancyang
- #912 Fix Index not loaded, add better index checks for a fresh install @logancyang
- #911 Avoid using jotai default store @zeroliu

---

## Critical Bug Fix

- #893 New users could not load the plugin @logancyang

---

# Release v2.7.5

Great news, no more "Save and Reload" thanks to @zeroliu ! Settings now save automatically! 🚀🚀🚀

## Improvements

- #890 Implement indexing checkpointing @logancyang
- #886 UX improvements (Fix long titles in context menu, chat error as AI response, etc.) @logancyang
- #882 Add user message shade @logancyang
- #881 Copilot command: list all indexed files in a markdown note @logancyang
- #874 Auto save settings @zeroliu
  - Settings now automatically save after changes without requiring manual save and reload!!
- #872 Add New chat confirm modal, restructure components dir @logancyang
- #851 Support certain providers to customize the base URL @Emt-lin
- #850 Fix system message handling for o1-xx models, convert systemMessage to aiMessage for compatibility @Emt-lin
- #880 Append user system prompt instead of override @logancyang

## Bug fixes

- #846 Fix disappearing note in context menu @logancyang
- #845 Make open window command focus active view @zeroliu
- #887 Fix note cannot be removed bug @logancyang
- #873 Fixed URL mention behavior in Chat mode @logancyang

---

# Improvements

- #824 Improve settings and chat focus @zeroliu
- #843 Implement Copilot command "list indexed files" @logancyang

# Bug fixes

- #842 Fix system message for non-openai models @logancyang
- #843 Alpha quick fixes @logancyang
  - Fix message edit
  - Unblock saveDB
  - Skip rerank call if max score is 0
  - Fix double indexing trigger at mode switch

---

# Improvements

Copilot Plus Alpha is here! I've been working on this for a long time! Test license key is on its way to project sponsors and early supporters.

- **Time-based Queries**: Ask questions like `Give me a recap of last week @vault` or `List all highlights from my daily notes in Oct @vault`. Copilot Plus understands time!
- **Cursor-like Context Menu**: Enjoy a more intuitive and streamlined context menu specifically designed for Plus Mode. It not only shows note titles but also PDF files and URLs!
- **URL Mention Capability**: Quickly reference URLs in your chat input. Copilot Plus can grab the webpage in the background!
- **Vault Search with Cmd + Shift + Enter**: Search your vault with a simple keyboard shortcut, this is equivalent to having `@vault` in your query.
- **Dynamic Note Reindexing**: Copilot index is updated at note modify event under Copilot Plus mode (this is not the case in Vault QA basic mode), ensuring your data is always up-to-date.
- **Image Support in Chat**: Add and send image(s) in your chat for any LLMs with vision support.
- **PDF Integration in Chat Context**: Easily incorporate PDF file or notes with embedded PDF in your chat context.
- **Web Search Functionality**: Access the web directly from your Copilot Plus Mode with `@web`.
- **YouTube Transcript**: Easy access to video transcript with `@youtube video_url` in chat.

<img width="788" alt="SCR-20241122-pqqv" src="https://github.com/user-attachments/assets/3092ac2d-c92f-4b98-ad8a-4fb1cfaddda6">
<img width="789" alt="SCR-20241122-pqyk" src="https://github.com/user-attachments/assets/a337d05c-4f63-48ca-b261-63e3228b6f08">

- #839 Add Copilot Plus suggested prompts @logancyang
- #838 Return YouTube transcript directly without LLM for long transcripts @logancyang
- #835 Introduce Copilot Plus Alpha to testers @logancyang

# Bug fixes

- #826 Fix delete message in memory @logancyang
- #825 Fix "index not loaded" @logancyang
- #812 Fix model and mode menu side offset @logancyang

---

## Improvements

- Implement Cursor style chat input @logancyang
  <img width="764" alt="SCR-20241113-mxog" src="https://github.com/user-attachments/assets/c14786fa-d825-4204-b5c4-cabeb0680147">

- Add setting to optionally disable index loading on mobile to save resources @logancyang
  <img width="834" alt="SCR-20241113-mycf" src="https://github.com/user-attachments/assets/c1b24080-ffb8-491d-9ff2-3b29938b7690">

- Add default open area settings @zeroliu
  <img width="233" alt="SCR-20241113-mxvc" src="https://github.com/user-attachments/assets/4f3060d7-f0ce-48eb-9c54-c617e3660fbc">

- Use Lucide icons to replace custom SVG icons @zeroliu
- Refactor chat control tooltips @zeroliu
- Sample 2 vault QA prompts for vault QA mode without replacement @logancyang

## Bug fixes

- Fix suggested prompts responsiveness @zeroliu
- Fix upsert error @logancyang

---

## Improvements

- #774 Optimize model setting style for mobile devices @Emt-lin 🚀
  <img width="250" alt="SCR-20241105-mrkz" src="https://github.com/user-attachments/assets/f17eae11-c2d0-475c-a70a-96a5c8c91f79">

- #768 Add suggested prompts @zeroliu 🎉
  <img width="500" alt="SCR-20241105-mpvu" src="https://github.com/user-attachments/assets/a3dbb60f-7333-4aa8-8212-84a1626db77f">

- #777 Implement QA Inclusions filter @logancyang
  <img width="800" alt="SCR-20241105-mthk" src="https://github.com/user-attachments/assets/0bb4bd8e-1696-42ee-baa0-06a02b8bb70a">

- #750 Allow entering [[ anywhere in the prompt @zeroliu
- #778 Avoid Gemini SAFETY blocks @logancyang

## Bug fixes

- #781 Fix garbage collection command @logancyang
- #779 Fix Ollama embedding context length with truncation @logancyang
- Fix issue where user's setting exclusion files are not excluded when calculating tokens @Emt-lin

---

# Improvements

- #723 Support exclude files from indexing by name pattern @Emt-lin
- #706 Add default mode in settings so it keeps your mode selection
- #702 Migrate from PouchDB to Orama.
  - Now we don't have any dependency that blocks mobile!
  - Your new index file is at `.obsidian/copilot-index-<hash>.json`
- Remove Long Note QA mode and Send Note(s) to Prompt button in Chat mode since they are legacy features that are covered by new experience: Vault QA with note title mention, slash command and templating

# Bug fixes

- #707
- #699

---

# Release v2.6.11

Indexing improvements

- Added rate limiting in settings, and 429 notice banner
  <img width="738" alt="SCR-20241003-nwcs" src="https://github.com/user-attachments/assets/511cb9a5-85d2-4ba5-b423-289fb94d0dee">
  <img width="349" alt="SCR-20241002-tipa" src="https://github.com/user-attachments/assets/b53aa275-0b37-4408-9406-92a2d02d5452">

- Added button for pausing and resuming indexing that also shows the exclusion setting
  <img width="328" alt="SCR-20241002-tihp" src="https://github.com/user-attachments/assets/72aeb586-0353-4a9c-ad3f-05c12adef8f7">

- Added support for exclusion by tags (must be in note property, not the content body, similar to how custom prompt templating works)
  <img width="857" alt="SCR-20241003-njcg" src="https://github.com/user-attachments/assets/2716e789-62c1-4de1-b61b-1ac5c1d4909f">

---

# Release v2.6.10

Improved QA in this release! Significant upgrades to Vault QA mode coming soon.

- Implement HyDE for Vault QA mode #645
- Add Google embedding model and update langchain https://github.com/logancyang/obsidian-copilot/pull/651 by @o-mikhailovskii
- Bug fixes
  - System prompt in QA modes #692
  - Fix new chat not stopping streaming @Emt-lin
  - Fix language identification for changing tone command @Emt-lin
  - Fix AI message wrapping

---

# Release v2.6.9

- @Emt-lin: enable Perplexity API with CORS on https://github.com/logancyang/obsidian-copilot/pull/673. Related issues:
  - #424
  - #431
  - #661
- Fixes #670
- Internal improvement: pass note to LLM in md format
- Fixes #663

---

# Release v2.6.8

- Had to put in a quick bug fix #667
- Implement Delete button for every message #668
  <img width="703" alt="SCR-20240923-twtg" src="https://github.com/user-attachments/assets/b23ba483-79b3-454d-8738-efb2aa994939">

---

# Release v2.6.7

- #665 Messages now have timestamps! Saved conversations have timestamps too.
  - A saved conversation uses its first message's timestamp
  - The loading conversations modal now sorts the chat history in descending order.
    <img width="718" alt="SCR-20240923-ppqq" src="https://github.com/user-attachments/assets/5b93662c-fa92-47da-912e-db550d1ce91c">

- #656 @Emt-lin now our custom prompts are sorted with most recently used first
- #659 @logicsec we can tag saved conversations in Copilot setting
- Bug fix for mobile not loading

---

# Release v2.6.6

Some UX improvements

- Enable renaming of custom prompt in Edit Custom Prompt command modal https://github.com/logancyang/obsidian-copilot/pull/635
- Revert auto-scroll as it streams behavior to scroll to bottom only when streaming is done, avoid jittery auto-scrolling, and fix up and down arrow key navigation for some corner cases https://github.com/logancyang/obsidian-copilot/pull/632
- Fix a bug where cursor is not focused in chat input when Copilot Chat pane is toggled on https://github.com/logancyang/obsidian-copilot/pull/593

Welcome first-time contributor @Emt-lin

---

# Release v2.6.5

Another big one!

<img width="580" alt="SCR-20240909-ssvc" src="https://github.com/user-attachments/assets/02693aea-95ab-42a2-bdfa-e645f4f682e9">

- Custom prompt template support in Chat!! Now you can just type `/` and bring up the list of custom prompts you have. Selecting one fills it into the chat input box!
- `{activeNote}` added to custom prompt template! Many people have been asking for this.
- Up and down arrow keys now navigate your user messages! (not persisted, clears at reload)
- Cohere API setting now in API settings section instead of QA settings, because we have Command R and R+ as builtin chat models!
- Some UX improvements
  - When autosave for conversation is on, saved convo doesn't open at plugin reloads, a notice banner shows up instead.
  - When deleting a default model, the default is reset to gpt-4o, the "grand default".

# PRs

- #619
- #620
- #621
- #626
- #629

---

# Release v2.6.4

Bug fixes

- #608
- #609
- Cohere embedding model name issue
- Add custom prompt without folder created
- Update local copilot guide for new settings

---

# ALERT

We are migrating off of PouchDB for better Obsidian Sync and mobile support. In this release, your existing custom prompts must be dumped to markdown using the command "Copilot: Dump custom prompts to markdown files". After running it you should be able to use your Add/Edit/Apply/Delete custom prompts as usual.

Please make sure you run it, or you will lose all your old prompts when PouchDB is removed!

# New Features

- Load Copilot Chat conversation via new command "Copilot: Load Copilot Chat conversation".
- New setting toggle for chat autosave, automatically save your chat whenever you click new chat or reload the plugin.
- Custom prompts saved in markdown

# Bug Fixes

A self-hosted Ollama issue. #598

# PRs

- #600
- #602
- #604

---

# Release v2.6.2

Implemented new chat buttons, now:

- User has Copy, Edit
- AI has Copy, Insert to note at cursor, Regenerate

Note that editing user message will trigger regenerate automatically when done.

<img width="677" alt="SCR-20240904-sqls" src="https://github.com/user-attachments/assets/1b21ab3a-1b00-4bed-abbf-fb085892a7bc">

And bug fixes.

- #585
- #586
- #588
- #594

---

# Release v2.6.1

Quick bug fixes

- #581
- #582

---

# Release v2.6.0

- Huge thanks to our awesome [@gianluca-venturini](https://github.com/gianluca-venturini) for his incredible work on mobile support! Now you can use Copilot on your phone and tablet! 🎉🎉🎉

- Complete rehaul of how models work in Copilot settings. Now you can add any model to your model picker provided its name, model provider, API key and base url! No more waiting for me to add new models!
  <img width="798" alt="SCR-20240827-mwpm" src="https://github.com/user-attachments/assets/19bb1883-cde8-46e4-8656-0c886d4d032f">
  <img width="779" alt="SCR-20240831-peid" src="https://github.com/user-attachments/assets/832c254e-2e7c-44c6-90f4-2722cd154e76">

- Say goodbye to CORS errors for both chat models and embedding! The new model table in settings now lets you turn on "CORS" for individual chat models if you see CORS issue with them.
  - Embedding models are immune to CORS errors by default!
  - Caveat: this is powered by Obsidian API's `requestUrl` which does not support "streaming" of LLM responses. So streaming is disabled whenever you have CORS on in Copilot settings. Please upvote [this feature request](https://forum.obsidian.md/t/support-streaming-the-request-and-requesturl-response-body/87381) to let Obsidian know your need for streaming!

---

# Release v2.5.5

Another long-awaited major update: message styling revamp, plus math and code syntax highlighting support! 🎉🎉🎉
<img width="1107" alt="SCR-20240824-uddc" src="https://github.com/user-attachments/assets/3ab99187-27cd-4eea-ad67-693abc1a2209">
<img width="1103" alt="SCR-20240824-udgm" src="https://github.com/user-attachments/assets/6f33f442-fc1e-4bd0-b981-665588437f8f">

- Now the messages are more compact and clean, with better math, code and table support.
- The Send button turns to Stop button when it's streaming, old Stop button is gone.
- Some housekeeping and minor tweaks
  - Refactored Settings components
  - Added prettier and husky for formatting pre-commit hook
  - Show default system prompt as placeholder for better visibility
  - Bug fix: find notes by path corner case
  - Community contribution: @pontabi 's first ever PR, aligns Copy button at the bottom right of messages

---

# Release v2.5.4

We have some awesome updates this time!

- No more CORS errors for any OpenAI replacement API! Now you can use any 3rd party OpenAI replacement without CORS issue with the new toggle in Advanced settings. Big thanks to @Ebonsignori! #495
  <img width="417" alt="SCR-20240810-ksva" src="https://github.com/user-attachments/assets/9a300a6b-9a7f-4117-be70-1c87f9ee3d1a">

- GEMINI 1.5 PRO and GEMINI 1.5 FLASH added! Thanks to @anpigon #497
  <img width="198" alt="SCR-20240810-ktrb" src="https://github.com/user-attachments/assets/7154d95c-4cce-4452-8481-4c9e5ad32d55">

- Custom model fields added for OpenAI and Google. Note that when OpenAI proxy base URL is present, the override logic is: proxy model name > custom model name (this addition) > model dropdown. #499
  <img width="510" alt="SCR-20240810-ktwk" src="https://github.com/user-attachments/assets/e154a367-75e4-4f59-8324-ac9aa5d2bdd1">
  <img width="491" alt="SCR-20240810-ktxf" src="https://github.com/user-attachments/assets/e444cf41-50e1-4245-b9b0-6653587e50cf">

- Add setting to turn built-in Copilot commands on and off to reduce command menu clutter #500
  <img width="400" alt="SCR-20240810-kuxz" src="https://github.com/user-attachments/assets/033b41c6-bff4-4679-ae38-3c929438fa50">

- Fix 2 long time bugs where user messages are duplicated in saved note, and custom prompt commands missing when note not focused #501 #502
- GPT-3 models are removed since GPT-4o-mini is superior in every way.
- When switching models, the actual model name used in the API call is shown in the Notice banner, better for debugging.

---

# Release v2.5.3

Sorry for the delay folks, I was afk for quite a while but am back now!

- GPT 4o and mini are added.
- "Claude 3" renamed to just "Claude" and defaults to the new best `claude-3-5-sonnet-20240620` model (reset or manual input required)
- Fix a bug where source link is broken when vault name has spaces
- Groq is added
- OpenAI organization id added
- Summarize Selection added to context menu
- fish cors example

Big thanks to all community contributions!! #482, #446, #445, #441, #436

---

# Release v2.5.2

- Fixed a bug where frontmatter parsing was failing
- Fix missing command https://github.com/logancyang/obsidian-copilot/issues/353
- Add exclude filter for indexing https://github.com/logancyang/obsidian-copilot/issues/334
- Implement a first iteration of the custom retriever https://github.com/logancyang/obsidian-copilot/issues/331
- Implement note title mention in Chat and Vault QA mode
  - Now if you type `[[` it will trigger a modal for a list of all note titles to pick from
  - In Chat mode, a direct `[[]]` note title mention sends the note content in the prompt in the background, similar to how custom prompts work.
  - In Vault QA mode, a direct `[[]]` note title mention ensures that the retriever puts that note at the top of the source notes

---

# Release v2.5.1

Bug fixes

- https://github.com/logancyang/obsidian-copilot/issues/347
- https://github.com/logancyang/obsidian-copilot/issues/342
- https://github.com/logancyang/obsidian-copilot/issues/332

Re-indexing for Vault QA is recommended!

---

# Release v2.5.0

- Brand new Vault QA (BETA) mode! This is a highly-anticipated feature and is a big step forward toward the vision of this plugin. Huge shoutout to @AntoineDao for working with me on this! https://github.com/logancyang/obsidian-copilot/pull/285
  - Implement more sophisticated chunking and QA flow
  - Rename current QA to Long Note QA
  - Fix Long Note QA logic
  - Add a list of clickable "Source Notes" titles below AI responses
  - Show the chunks retrieved in debug info.
  - Add command to Index Vault for QA
  - Refresh Index button
  - Add another one Force complete re-index for Vault QA
  - Add notice banner for indexing progress
  - Local embedding integration with Ollama
  - Add max sources setting
  - Add strategy ON_MODE_SWITCH, calls refresh index on mode switch
  - Add count total token of vault command, and language in settings for cost estimation.
- Claude 3 integration. You can set the actual Claude 3 model variant in the setting. Default is `claude-3-sonnet-20240229`

---

# Release v2.4.18

- Fix a bug where chat context is not set correctly @Lisandra-dev https://github.com/logancyang/obsidian-copilot/pull/304
- Enable model name, embedding provider url, embedding model name overrides for various OpenAI drop-in replacement providers like one-api etc. https://github.com/logancyang/obsidian-copilot/pull/305
- Add encryption for API keys https://github.com/logancyang/obsidian-copilot/pull/306
- Update Ollama context window setting instruction https://github.com/logancyang/obsidian-copilot/pull/307

---

# Release v2.4.17

- Add filter notes by tags in "Set note context in Chat mode" command https://github.com/logancyang/obsidian-copilot/pull/291
- Add filter notes by tags in Advanced Custom Prompt https://github.com/logancyang/obsidian-copilot/pull/296
- (Chore) Remove all the different Azure model choices and leave one AZURE OPENAI to avoid confusion. The actual Azure model is set in the settings.
- Fix a bug where model switch fails after copilot commands https://github.com/logancyang/obsidian-copilot/pull/298

<img width="598" alt="SCR-20240213-ugbm" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/84a421c0-8952-48ad-86df-7e7f19160873">

<img width="585" alt="SCR-20240216-nsht" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/fc36dcbc-2990-4d37-b805-c4b7217db5ba">

---

# Release v2.4.16

- Introducing advanced custom prompt! Now custom prompts don't require a text selection, and you can compose long and complex prompts by referencing a note or a folder of notes! https://github.com/logancyang/obsidian-copilot/pull/281
  <img width="500" alt="SCR-20240206-lvsy" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/a4c9247c-f1ed-4fc9-b248-529fd31fc41f">

- Enable setting the full LM Studio URL instead of just the port https://github.com/logancyang/obsidian-copilot/pull/283
  <img width="698" alt="SCR-20240206-lwbg" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/c6092d92-58ee-40ae-9bfc-dc4169ffd2fa">

---

# Release v2.4.15

- Allow sending multiple notes to the prompt with one click in Chat mode! You can specify the note context using the new Copilot command `Set note context for Chat mode` https://github.com/logancyang/obsidian-copilot/pull/265
- Add ad-hoc custom prompt for selection. Thanks to @SeardnaSchmid https://github.com/logancyang/obsidian-copilot/pull/264

---

# Release v2.4.14

Bug fixes

- Only init embedding manager when switching to QA mode
- Avoid OpenAI key error when it's empty but the model or embedding provider is not set as OpenAI
- Add back Azure embedding deployment name setting

---

# Release v2.4.13

- Add the new OpenAI models announced today
- 2 new embedding models small and large. Small is better than ada v2 but 1/5 the cost! Large is slightly more expensive than the old ada v2 but has much better quality.
  - Now you can set them in the QA settings section
    <img width="467" alt="SCR-20240125-pqya" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/6a349236-35c4-45d4-98dc-3952ad080915">

- New `gpt-4-turbo-preview` alias that's pointing to `gpt-4-0125-preview`, and new `gpt-3.5-turbo-0125` (already covered by alias `gpt-3.5-turbo`.
- For more details check the [OpenAI announcement page](https://openai.com/blog/new-embedding-models-and-api-updates)

---

# Release v2.4.12

- Use LCEL for both Chat and QA chains, and use multi-query retriever to increase recall
- Add running dots indicator when loading AI messages since conversational QA with LCEL and multi-query retriever is a bit slower. Show the user it's not stuck, just loading
  <img width="550" alt="SCR-20240124-odxf" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/934f3236-75bc-44eb-9b44-c4f6daa0b749">

---

# Release v2.4.11

- Implement new Copilot settings components
- Add custom Ollama base URL
  <img width="745" alt="SCR-20240120-qshf" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/80876f86-0740-4325-90cd-07624f386d96">
  <img width="749" alt="SCR-20240120-qsir" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/5e2ffd64-4d33-4690-9ea9-3c9817207630">
  <img width="736" alt="SCR-20240120-qsjx" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/889162f4-3c39-4e76-97d5-980c47b7bf71">
  <img width="729" alt="SCR-20240120-qskz" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/cd7e45a6-45bc-46ed-ac3c-9d6653c35899">
  <img width="737" alt="SCR-20240120-qslx" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/4068f0fb-6fd3-4ba2-8994-64ec3d8cd9f2">

---

# Release v2.4.10

- Change `Conversation` mode to `Chat` mode, and `QA: Active Note` to just `QA` to prepare for **QA over the whole vault** mode.
- Add a button to send the active note directly into the prompt in Chat mode. This button shows only in Chat mode, and it becomes the index button in QA mode.
  ![chat-note-prompt](https://user-images.githubusercontent.com/4860545/297923242-b9108634-300a-4f1d-b428-ddf626bedad9.gif)

---

# Release v2.4.9

- Add OpenRouterAI as a separate option in model dropdown. You can specify the actual model in the setting. OpenRouter serves free and uncensored LLMs! Visit their site to check the models available https://openrouter.ai/
  <img width="590" alt="SCR-20240112-ifwi" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/6f2fb27c-ab7a-4515-aefb-faf827b1a2d1">
  <img width="790" alt="SCR-20240112-igae" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/3fd95b69-61b8-46b8-bad7-e8a8c1d81c65">

- Bumped max tokens to 10000, and max conversation turns to 30

---

# Release v2.4.8

- Add LM Studio and Ollama as two separate options in the model dropdown
- Add [setup guide](https://github.com/logancyang/obsidian-copilot/blob/master/local_copilot.md)
- Remove LocalAI option

---

# Release v2.4.7

- Add google api key in settings

<img width="719" alt="Screenshot 2024-01-07 at 7 22 34 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/7dd42902-2cfd-4267-9ef0-2cf45072c42e">

- Add Gemini Pro model
  - I find that this model hallucinates quite a lot if you have a high temperature. Set the temperature close to 0 for better results.
    - Temperature 0.7:
      <img width="554" alt="Screenshot 2024-01-07 at 7 19 27 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/9a89951a-e793-4eeb-bf3d-10b0c6e8c96c">
      <img width="727" alt="Screenshot 2024-01-07 at 7 19 38 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/e414ab91-027e-4de7-9be7-a30f4402ab7e">

    - Temperature 0.1:
      <img width="561" alt="Screenshot 2024-01-07 at 7 23 17 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/2f5070b7-527d-423a-9a73-f7f8ed97e559">

---

# Release v2.4.6

- Add Save and Reload button to avoid manually toggling the plugin on and off every time settings change. Now, clicking on either button triggers a plugin reload to let the new settings take effect
  <img width="750" alt="Screenshot 2024-01-01 at 9 59 50 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/7f5b8737-4f38-4df4-8508-0d4788943c32">

- Fix error handling
  - No more "model_not_found" when the user has no access to the model, now it explicitly says you have no access
  - Shows the missing API key message when the chat model is not properly initialized
  - Shows model switch failure when Azure credentials are not provided
- Show the actual model name and chain type used in debug messages
- Make `gpt-4-turbo` the default model

---

# Release v2.4.5

- Upgraded langchainJS to v0.0.212
- Fix bugs and UX issues
  - IME for east Asian languages now does not send on Enter
  - OpenAI proxy base URL also overrides for the embedding model https://github.com/logancyang/obsidian-copilot/issues/211
  - Clearing vector store should not affect new instance creation

---

# Release v2.4.4

- Add the new shiny GPT-4 TURBO model that has 128K context length! (I noticed that this new model is now very fast and the older ones including GPT-3 are becoming slower. Not sure if it's just me. Let me know if this happens to you too!)

---

# Release v2.4.3

- Add default folder for saved conversations
  <img width="727" alt="Screenshot 2023-08-14 at 4 21 13 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/84de47cf-940e-454b-b0a7-661a55e2ee89">

---

# Release v2.4.2

- Implement cross-session local vector store using PouchDB
- Add a command to clear the local vector store
  <img width="623" alt="Screenshot 2023-08-10 at 4 57 06 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/67debd22-e836-4701-93f8-a53d6a7525be">

- Add TTL setting and doc removal at plugin load time
  <img width="720" alt="Screenshot 2023-08-10 at 4 56 15 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/23fa9100-a965-477d-8dc1-ed040af5c024">

---

# Release v2.4.1

- Thanks to @Sokole1's contribution, Local Copilot does not need a proxy server and can just use the OpenAI Proxy Base URL setting. Pls check the [updated setup guide](https://github.com/logancyang/obsidian-copilot/blob/master/localai_setup.md)!

---

# Release v2.4.0

- Add proxy server for LocalAI
- Implement local model access
- Add LocalAI as an embedding provider
- Add a [step-by-step guide](https://github.com/logancyang/obsidian-copilot/blob/master/localai_setup.md) for LocalAI setup for Apple Silicon and Windows WSL
- Created [youtube demo video](https://www.youtube.com/watch?v=3yPVDI8wZcI) for v2.4.0

---

# Release v2.3.6

- Add support for 3rd party OpenAI proxy (mainly for users who cannot access OpenAI directly) https://github.com/logancyang/obsidian-copilot/pull/113
  <img width="792" alt="Screenshot 2023-07-19 at 6 13 24 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/2dbc14b0-103a-4b95-ab46-cd140989d072">

---

# Release v2.3.5

- Add command "Toggle Copilot Chat Window in Note Area" to toggle the Chat UI in the main note area. Good for consumption with smaller screens. https://github.com/logancyang/obsidian-copilot/issues/102, https://github.com/logancyang/obsidian-copilot/issues/5

<img width="1575" alt="Screenshot 2023-07-13 at 3 45 50 PM" src="https://github.com/logancyang/obsidian-copilot/assets/4860545/78511cf0-6877-4595-a592-aa9d454ee716">

---

# Release v2.3.4

- Fix system prompt bug https://github.com/logancyang/obsidian-copilot/issues/104
- Set AI chat font size using global font size setting in Obsidian. The chat font is always 2px smaller than the global font size. https://github.com/logancyang/obsidian-copilot/issues/92

---

# Release v2.3.3

- Fix Stop Streaming in QA mode https://github.com/logancyang/obsidian-copilot/issues/54
- Add Azure gpt35 16k https://github.com/logancyang/obsidian-copilot/issues/101
- Add Azure OpenAI as an embedding provider https://github.com/logancyang/obsidian-copilot/issues/81

---

# Release v2.3.2

- Fix default model not respected bug

---

# Release v2.3.1

- Added gpt-3.5-turbo-16k, gpt-4-32k and Azure OpenAI ones
- Force index rebuild when the button is clicked
- Add the new models to settings
- Fix UI issue where narrow chat view makes buttons inaccessible

---

# Release v2.2.4

- Add CohereAI as an embedding provider, it is FREE and stable!
- Use contextual compression retriever for QA
- Fix a bug where Rebuild Index button does not switch note context on first click

---

# Release v2.2.3

- Add "Edit custom prompt" command. Note that Title cannot be edited!
- Turn on mobile support to test it out.

---

# Release v2.2.2

Fix bug where plugin fails to load silently without OpenAI key

---

# Release v2.2.1

- Fix bug where copilot commands output in English when the source language is not English

---

# Release v2.2.0

- User custom prompt! Now you can create your own prompt as a command, the only limit is your imagination!
- To avoid confusion, the "Chain Selection" dropdown is renamed to "Mode Selection", and the "Use Active Note as Context" button is renamed to "Rebuild index for active note". It is not necessary to click this button every time before switching to "QA: Active Note" mode. And the button is moved to the right side of the dropdown.
- Local PouchDB integration to support local prompt library.

---

# Release v2.1.0

The biggest release yet!

- LangchainJS integration: allow more chain types to be used.
- In-memory vectordb powered QA, unlimited context for active note!
- Use sliders to set temperature, max token and conversation turns to avoid form input issues on different platforms.
- New token count command

---

# Release v2.0.0

- Migrate to LangChainJS to enable a lot more potential features and upgrades!

---

# Release v1.2.4

- Add flag `isVisible` to show chat messages optionally
- Fix "Use Active Note as Context" functionality

---

# Release v1.2.3

- Auto focus on the chat window's input text area when the window is toggled on
- Add user custom system prompt advanced setting
- Use toggle instead of dropdown for streaming and debugging mode settings

---

# Release v1.2.2

- Fix CSS conflicts with default styling

---

# Release v1.2.1

- Add better OpenAI error messages
- Fix typo for the "table of contents" command
- Add community plugin installation guide in readme

---

# Release v1.2.0

- Add a number of commands
  - summarization
  - eli5
  - change tone
  - fix grammar and spelling
  - generate table-of-contents
  - generate glossary
  - press release
  - make longer and shorter
  - a number of new languages in translation suggestions
- Add new dev mode setting

---

# Release v1.1.1

- Add `requestUrl` from Obsidian API for non-streaming option
- Re-implemented streaming using SSE
- Various fixes including stop streaming and new chat handling

---

# Release v1.1.0

Add new commands for selection

- Simplify
- Emojify
- Remove URLs
- Translate
- Rewrite into tweet/thread

---

# Release v1.0.2

Fix css li specificity bug that causes li marker problems in note reading mode.

---

# Release v1.0.1

Initial release.
