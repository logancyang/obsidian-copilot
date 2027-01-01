# AI chat status

An agent often ends its reply with a question, then can't continue until you answer. Once you've read that reply, the chat looks the same as a finished one, and the question is easy to forget.

AI chat status spots these chats. Copilot marks them with a sparkles icon and keeps them with the chats that need you, even after you've read the reply. It requires Plus and is on by default.

![A chat marked with the sparkles icon, whose last reply asks whether to email Priya the new numbers](https://images.brevilabs.com/newsletters/copilot-docs/ai-chat-status/marked-chat-a5ce3875.png)

## Why Copilot marked a chat

When an agent finishes, Copilot reads the end of its reply and marks the chat if the agent is waiting for you to:

- **Answer a question**: "Who should this email go to?"
- **Choose or approve something**: "Option A or option B?"
- **Accept a next step**: "Want me to add this to your weekly note?"
- **Do something yourself**: "Sign in to Notion, then tell me to continue."

To see what the agent is waiting for, open the chat and read the end of its last reply. A reply that finishes the work and asks for nothing isn't marked.

A red question icon means something else: the agent has stopped mid-task for your approval or answer.

## Clear the mark

- **Reply in the chat.** Copilot checks the agent's next reply afresh.
- **Nothing left to do, or Copilot got it wrong?** Point at the chat and click **Mark as done**, the check mark.

Marked chats come first on the [Copilot Chat home](saved-chats.md#chats-on-the-copilot-chat-home) and in **Chats**, and the count on **Chats** includes them.

## Turn it on or off

Open **Settings → Copilot → Plus** and turn **AI chat status** on or off. With it off, a chat leaves the group as soon as you read its reply.

## What's shared with Copilot

When an agent finishes a reply, Copilot sends the last 1,500 characters of that reply to Brevilabs, which uses TypeSafe AI's Jev to check whether the chat waits on you. Nothing else from the chat is sent. This happens with every agent, including Claude Code and Codex. Brevilabs doesn't keep the text after returning the result, or use it to train models.

Turn off **AI chat status** to stop sending it.

See [what each Plus feature shares](copilot-plus-and-self-host.md#what-each-plus-feature-shares).
