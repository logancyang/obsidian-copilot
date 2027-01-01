# Run Copilot on a local model with LM Studio

LM Studio is an app for downloading and running AI models on your own computer. Connect it to Copilot and ask about your notes with no API key and no usage bill. You need Obsidian on desktop.

Comfortable with a terminal? [Ollama](ollama.md) works too.

## 1. Install LM Studio

1. Go to [lmstudio.ai/download](https://lmstudio.ai/download) and scroll to **Download LM Studio**. LM Studio Bionic, at the top of the page, is a different app.
2. Install it, open it and click **Get Started**.

![The LM Studio download page, with Download LM Studio below LM Studio Bionic](https://images.brevilabs.com/newsletters/copilot-docs/lm-studio/download-d90a7faa.png)

## 2. Download a model

1. Open **Model Search** and choose **Qwen4 35B A3B**. On a smaller computer, pick from the table below.
2. Check that it says **Full GPU Offload Possible**, then click **Download**.

![Qwen4 35B A3B in LM Studio's Model Search, with its Download button](https://images.brevilabs.com/newsletters/copilot-docs/lm-studio/model-search-e2be2add.png)

| Your computer                               | Model         | Download    | Context length |
| ------------------------------------------- | ------------- | ----------- | -------------- |
| Mac with 48 GB, or 48 GB of graphics memory | Qwen4 35B A3B | 32 to 37 GB | 262144         |
| Mac with 32 GB, or 24 GB of graphics memory | Qwen3.8 27B   | 16 to 18 GB | 65536          |
| Mac with 16 GB, or 12 GB of graphics memory | Qwen3.5 9B    | 6 to 7 GB   | 65536          |

To choose another model, look for the hammer icon, which means **Tool Use**. Copilot's agent needs tools to read and edit your notes.

## 3. Raise the context length

The context length is how much text the model can read at once. LM Studio starts at 8,192 tokens, which is too short for Copilot's first message.

1. Click the gear in the bottom left and open **Model Defaults**.
2. Under **Default Context Length**, set **Custom value** to the number for your model in the table above: **262144** for Qwen 4, **65536** for the smaller models.

![Model Defaults in LM Studio with a custom context length of 262144](https://images.brevilabs.com/newsletters/copilot-docs/lm-studio/context-length-330b7504.png)

LM Studio warns that a longer context takes more memory. If the model doesn't load, try half the number.

## 4. Start the server

1. Open **Model Server**.
2. Turn on the switch beside **Status**. It changes to **Running**.
3. Click **Load Model** and choose your model.

![LM Studio's Model Server running with the Qwen 4 model loaded](https://images.brevilabs.com/newsletters/copilot-docs/lm-studio/server-f636b6aa.png)

Keep LM Studio open while you use Copilot.

## 5. Set up OpenCode

OpenCode is the agent that works in your vault with your local model. If you don't have it yet, [set up OpenCode](getting-started.md#2-set-up-opencode).

## 6. Add LM Studio to Copilot

1. Open **Settings → Copilot → BYOK** and click **Add a provider**.
2. Under **Self-host**, choose **LM Studio**.

![The Add a provider dialog, with Ollama and LM Studio under Self-host](https://images.brevilabs.com/newsletters/copilot-docs/getting-started/add-provider-952c32da.png)

3. Leave **API key** empty and keep the **Base URL**. Click **Test** and check for **Verified**.
4. Tick your model, then click **Save**.

![Configure LM Studio showing Verified, with the Qwen 4 model ticked](https://images.brevilabs.com/newsletters/copilot-docs/lm-studio/configure-lm-studio-c1e3ab19.png)

5. Open **Basic → Agents → OpenCode** and choose your model under **Default model**.

## 7. Ask about a note

Close Settings, open a note and click **Open Copilot Chat** in the left ribbon. Check that your model is under the message box. If it isn't, click the model name there and choose yours. Type a question and press **Enter**.

![The LM Studio model answering a question about the open note](https://images.brevilabs.com/newsletters/copilot-docs/lm-studio/reply-fdcdaafc.png)

The first reply is the slowest.

## If something goes wrong

### "The number of tokens to keep from the initial prompt is greater than the context length"

The model was loaded with a short context. Repeat [step 3](#3-raise-the-context-length). Then open **Model Server**, click **Eject** beside the model and load it again.

### Replies are very slow

Use a smaller model or a shorter context length.

### Test fails, or your model isn't listed

Check that LM Studio is open and **Model Server** says **Status: Running**. Then open the provider again.

### The model isn't in the chat's model list

If the chat shows **OpenCode settings changed**, click **Reload**.

## Related

- [Run Copilot on a local model with Ollama](ollama.md)
- [Let Copilot set up a local model](local-model-with-copilot.md)
- [API keys and local models](llm-providers.md)
- [Plans and privacy](copilot-plus-and-self-host.md)
