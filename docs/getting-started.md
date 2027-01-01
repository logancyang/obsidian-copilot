# Get started with your own API key or subscription

In a few minutes you'll be asking Copilot about your notes with a model you bring: an API key from a provider such as OpenAI, Anthropic or OpenRouter, or a model running on your computer with Ollama or LM Studio. Usage and billing stay with your provider. You need Obsidian on desktop.

Have a Copilot Plus license? Follow [Get started with Copilot Plus](plus-getting-started.md) instead. It needs no API key.

Already use Claude Code, or have a Codex or ChatGPT plan? Do step 1, then [use Claude Code or Codex instead](#use-claude-code-or-codex-instead).

On Windows, also see [Set up agents on Windows](agent-mode-windows-setup.md).

## 1. Install Copilot

1. Open **Obsidian Settings → Community plugins** and click **Browse**.
2. Search for **Copilot**, then click **Install** and **Enable**.

## 2. Set up OpenCode

OpenCode is the agent that works in your vault with the model you bring.

1. Close Settings and click **Open Copilot Chat** in the left ribbon. If the panel stays closed, click it again.

![The Open Copilot Chat icon in the left ribbon](https://images.brevilabs.com/newsletters/copilot-docs/plus-getting-started/open-copilot-a0290c6f.png)

2. Under **Select your agent**, choose **OpenCode** and click **Configure**.

![Select your agent with OpenCode picked and the Configure button](https://images.brevilabs.com/newsletters/copilot-docs/plus-getting-started/select-opencode-81a4bbee.png)

3. Keep **Managed by Copilot** and click **Download & install**. You don't need npm, Node or any other tool.

![Configure OpenCode with Managed by Copilot selected and the Download & install button](https://images.brevilabs.com/newsletters/copilot-docs/plus-getting-started/install-opencode-c3f77239.png)

4. When it says **Ready**, click **Done**. If you see **OpenCode ran into a problem**, click **Retry**.

## 3. Give OpenCode a model

Add your API key or your local model on the **BYOK** tab. Copilot turns on its models for OpenCode and Quick Chat.

### Your API key

1. Open **Settings → Copilot → BYOK** and click **Add a provider**.

![The Add a provider dialog with Recommended providers, Ollama and LM Studio under Self-host, and Add a custom provider](https://images.brevilabs.com/newsletters/copilot-docs/getting-started/add-provider-952c32da.png)

2. Choose your provider under **Recommended**, or search for it by name.
3. Paste your key under **API key**. To check it, click **Test**.
4. Tick the models you want. If a model isn't listed, type its ID under **Model ID** and click **Add**.
5. Click **Save**.

### A model on your computer

Never run a local model before? Follow the full guide for [Ollama](ollama.md) or [LM Studio](lm-studio.md).

1. Start Ollama or LM Studio, download a model there and raise its context length to 256K, or 64K on a smaller computer.
2. Open **Settings → Copilot → BYOK** and click **Add a provider**.
3. Under **Self-host**, choose **Ollama** or **LM Studio**. Copilot fills in the **Base URL**, and you don't need an API key.
4. Tick the models you want, then click **Save**.

To use another compatible server, choose **Add a custom provider** and enter its **Base URL** and model ID. See [Local and custom endpoints](llm-providers.md#local-and-custom-endpoints) for more.

### Choose a default model

1. Open **Settings → Copilot → Basic → Agents** and open the **OpenCode** tab.
2. Choose one of your models under **Default model**.

## 4. Send your first message

1. Close Settings and click **Open Copilot Chat** in the left ribbon.
2. If **Select your agent** appears, choose the **Installed** agent you set up and click **Start chat**.
3. Check that the model under the message box is the one you chose.
4. Type a request and press **Enter**. For example: "Review the unfinished tasks in this vault and make a short plan."

With **Safe** selected beside the message box, the agent asks before it changes anything.

A few more to try:

- "Turn this note into a checklist."
- "Which notes mention this client? Link them here."

## Use Claude Code or Codex instead

Claude and Codex use the account you already pay for, with its own models and limits. An API key on the **BYOK** tab doesn't sign you in to either one.

### Claude

You need Claude Code 2.1.281 or newer on your computer.

1. Click **Open Copilot Chat** in the left ribbon. Under **Select your agent**, choose **Claude** and click **Configure**. If Claude already shows **Installed**, it's ready: click **Start chat** instead.
2. Click **Auto-detect**, or enter the path to `claude` and click **Apply**. If Claude Code is missing, run the install command shown there first.
3. If you're signed out, click **Sign in with your browser**.

Then [send your first message](#4-send-your-first-message). Details are in [Claude](agents.md#claude).

### Codex

Codex works with your Codex or ChatGPT account.

1. Click **Open Copilot Chat** in the left ribbon. Under **Select your agent**, choose **Codex** and click **Configure**.
2. Under **Managed by Copilot**, click **Download & install**.
3. Click **Sign in with your browser** and finish there.

Then [send your first message](#4-send-your-first-message). Details are in [Codex](agents.md#codex).

## Next steps

- [Copilot Chat](agent-mode-and-tools.md): what an agent can do in your vault
- [API keys and local models](llm-providers.md): change providers, add models, and fix connection problems
- [Projects](projects.md): keep one topic's instructions, files and chats together
- [Skills](skills.md): teach every agent the same workflow
- [Quick Chat](chat-interface.md): short questions, also on mobile
