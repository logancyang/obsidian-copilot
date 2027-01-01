# Let Copilot set up a local model

Ask Copilot to install Ollama and download Qwen 4 for you, then connect the model yourself. You need Obsidian on desktop.

This guide uses Copilot Plus. If you haven't set it up, [start here](plus-getting-started.md). An agent on your own account works too, such as [Codex or Claude](agents.md).

## 1. Check that your computer can run it

Qwen 4 35B A3B is a good fit for local use: it is a large model, but only a small part of it works on each word, so it answers quickly. You need:

- A Mac with 48 GB of memory, or a computer with 48 GB of graphics memory
- 37 GB of free disk space

On a smaller computer, choose a model from the [Ollama guide](ollama.md#2-download-a-model) and use its name and context length in the request below.

## 2. Ask Copilot to set it up

Click **Open Copilot Chat** in the left ribbon and start a new chat. Check that **copilot-plus-flash** is under the message box, then paste this and press **Enter**:

```text
Set up Qwen 4 on this computer with Ollama, so I can use it in Obsidian Copilot. Use as few commands as you can.

1. Check my memory and free disk space in one command. qwen4:35b-a3b is a 37 GB download and uses up to 33 GB of memory while it runs. If it won't fit, stop and tell me.
2. Install Ollama if it's missing, and make sure it's running.
3. Download qwen4:35b-a3b.
4. Make a copy named qwen4:35b-a3b-256k with a 256K context window (num_ctx 262144). It takes no extra disk space.
5. Send the copy a test message and tell me if it works. I'll connect it to Copilot myself.

Don't change my notes or delete any models.
```

![The setup request in Copilot Chat, with copilot-plus-flash under the message box](https://images.brevilabs.com/newsletters/copilot-docs/local-model-with-copilot/request-fe8e5172.png)

## 3. Approve the commands

1. Read each command before you allow it. Expect commands that check your computer, install or start Ollama, and download the model.
2. Copilot may stop replying while the download runs. To see if it is done, run `ollama list` in a terminal and look for **qwen4:35b-a3b**.
3. When it is done, send: **The download is finished. Continue with step 4.**
4. Allow the commands that make the copy and send it a test message.

If Copilot shows no progress for a few minutes, click **Stop** and send your message again.

![Copilot reporting that qwen4:35b-a3b-256k works](https://images.brevilabs.com/newsletters/copilot-docs/local-model-with-copilot/ready-bfed98bd.png)

## 4. Connect the model

If you use Codex or Claude, [set up OpenCode](getting-started.md#2-set-up-opencode) first. It is the agent that runs local models.

1. Open **Settings → Copilot → BYOK** and click **Add a provider**. Under **Self-host**, choose **Ollama**.
2. Leave **API key** empty and keep the **Base URL**. Click **Test** and check for **Verified**.
3. Tick **qwen4:35b-a3b-256k**, then click **Save**.

![Configure Ollama showing Verified, with qwen4:35b-a3b-256k ticked](https://images.brevilabs.com/newsletters/copilot-docs/local-model-with-copilot/configure-ollama-c7b6f7a3.png)

## 5. Try it

Open a note and start a new chat. Click the model name under the message box, choose **Ollama/qwen4:35b-a3b-256k** and ask a question about the note.

![The model list in Copilot Chat, with Qwen 4 under OpenCode](https://images.brevilabs.com/newsletters/copilot-docs/local-model-with-copilot/pick-model-d9dacc38.png)

To start every new chat with Qwen 4, choose it in **Settings → Copilot → Basic → Agents → OpenCode → Default model**.

If something goes wrong, see the [Ollama guide](ollama.md#if-something-goes-wrong).

## Related

- [Run Copilot on a local model with Ollama](ollama.md)
- [Run Copilot on a local model with LM Studio](lm-studio.md)
- [API keys and local models](llm-providers.md)
- [Permissions](permissions.md)
