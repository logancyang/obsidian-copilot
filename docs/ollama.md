# Run Copilot on a local model with Ollama

Ollama runs AI models on your own computer. Connect it to Copilot and ask about your notes with no API key and no usage bill. You need Obsidian on desktop.

Prefer LM Studio? Follow [Run Copilot on a local model with LM Studio](lm-studio.md). Already have Copilot Plus? [Let Copilot do steps 1 to 3 for you](local-model-with-copilot.md).

## 1. Install Ollama

1. Go to [ollama.com/download](https://ollama.com/download) and choose your operating system.
2. Click **Download manually**, or copy the install command into a terminal.
3. Open Ollama. Keep it running while you use Copilot.

![The Ollama download page with macOS, Linux and Windows tabs and the Download manually link](https://images.brevilabs.com/newsletters/copilot-docs/ollama/download-ddbe2515.png)

## 2. Download a model

Use Qwen 4 35B A3B if your computer can run it. It is a large model, but only a small part of it works on each word, so it answers quickly. On a smaller computer, pick the next one down.

| Your computer                               | Model           | Download | Context length |
| ------------------------------------------- | --------------- | -------- | -------------- |
| Mac with 48 GB, or 48 GB of graphics memory | `qwen4:35b-a3b` | 37 GB    | 256k           |
| Mac with 32 GB, or 24 GB of graphics memory | `qwen3.8:27b`   | 18 GB    | 64k            |
| Mac with 16 GB, or 12 GB of graphics memory | `qwen3.5:9b`    | 7 GB     | 64k            |

Open a terminal (**Terminal** on a Mac, **PowerShell** on Windows) and download it. For Qwen 4:

```bash
ollama pull qwen4:35b-a3b
```

To choose another model, look for the **tools** tag on [ollama.com](https://ollama.com/search?c=tools). Copilot's agent needs tools to read and edit your notes. Skip models tagged **cloud**: they run on Ollama's servers, not on your computer.

![The qwen4 page on ollama.com with its tools tag](https://images.brevilabs.com/newsletters/copilot-docs/ollama/model-page-eba62bd2.png)

## 3. Raise the context length

The context length is how much text the model can read at once. Ollama often starts at 4K, which is too short for Copilot's first message. Ollama cuts the message without an error, and the model answers as if you had asked nothing.

1. In Ollama, open **Settings**.
2. Move **Context length** to the value for your model in the table above: **256k** for Qwen 4, **64k** for the smaller models.

![The Context length slider in Ollama's Settings, set to 256k](https://images.brevilabs.com/newsletters/copilot-docs/ollama/context-length-c5853eb7.png)

On Linux, Ollama has no Settings window. Run `sudo systemctl edit ollama.service`, add these lines and save:

```ini
[Service]
Environment="OLLAMA_CONTEXT_LENGTH=262144"
```

Use `65536` for a smaller model. Then run `sudo systemctl daemon-reload` and `sudo systemctl restart ollama`.

## 4. Set up OpenCode

OpenCode is the agent that works in your vault with your local model. If you don't have it yet, [set up OpenCode](getting-started.md#2-set-up-opencode).

## 5. Add Ollama to Copilot

1. Open **Settings → Copilot → BYOK** and click **Add a provider**.
2. Under **Self-host**, choose **Ollama**.

![The Add a provider dialog, with Ollama and LM Studio under Self-host](https://images.brevilabs.com/newsletters/copilot-docs/getting-started/add-provider-952c32da.png)

3. Leave **API key** empty and keep the **Base URL**. Click **Test** and check for **Verified**.
4. Tick your model, then click **Save**.

![Configure Ollama showing Verified, with the Qwen 4 model ticked](https://images.brevilabs.com/newsletters/copilot-docs/ollama/configure-ollama-b5ff9504.png)

5. Open **Basic → Agents → OpenCode** and choose your model under **Default model**.

![The Default model setting with the Qwen 4 model chosen](https://images.brevilabs.com/newsletters/copilot-docs/ollama/default-model-f827f997.png)

## 6. Ask about a note

Close Settings, open a note and click **Open Copilot Chat** in the left ribbon. Check that your model is under the message box. If it isn't, click the model name there and choose yours. Type a question and press **Enter**.

![Qwen 4 answering a question about the open note](https://images.brevilabs.com/newsletters/copilot-docs/ollama/reply-08635e3e.png)

The first reply is the slowest, because Ollama has to load the model.

## If something goes wrong

### The reply ignores your question or your notes

The context length is too short. Right after a reply, run:

```bash
ollama ps
```

**CONTEXT** should be 262144, or 65536 for a smaller model. If it is lower, repeat [step 3](#3-raise-the-context-length).

### Replies are very slow

Run `ollama ps` and look at **PROCESSOR**. Anything other than **100% GPU** means the model doesn't fit in your graphics memory. Use a smaller model or a shorter context length.

### Test fails, or your model isn't listed

Check that Ollama is running and that `ollama list` shows your model. Then open the provider again.

### The model isn't in the chat's model list

If the chat shows **OpenCode settings changed**, click **Reload**.

### A long chat becomes slow

Start a new chat for each task. The longer a chat is, the longer your computer takes to read it.

## Related

- [Run Copilot on a local model with LM Studio](lm-studio.md)
- [Let Copilot set up a local model](local-model-with-copilot.md)
- [API keys and local models](llm-providers.md)
- [Plans and privacy](copilot-plus-and-self-host.md)
