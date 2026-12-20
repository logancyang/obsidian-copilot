# Set up your agents

An agent does the work in [Copilot Chat](agent-mode-and-tools.md). Set up one to start; you can add the others later. Agents run on desktop.

| Agent        | Choose it when                                        | Where models come from                                                                           |
| ------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **OpenCode** | You're not sure. It's the best start for most people. | [Premium models](premium-models.md) with Plus, [your API key or a local model](llm-providers.md) |
| **Claude**   | You already use Claude Code                           | Your Claude Code account                                                                         |
| **Codex**    | You already use Codex or have a ChatGPT plan          | Your Codex or ChatGPT account                                                                    |

Everything is under **Settings → Copilot → Basic → Agents**. Choose a **Default agent** there for new chats. In an empty chat, picking another agent's model switches that chat to that agent.

![The agent tabs, with OpenCode ready and Copilot Plus Flash as its default model](https://images.brevilabs.com/newsletters/copilot-docs/agents/agent-settings-bb8de88e.png)

On Windows, see [Set up agents on Windows](agent-mode-windows-setup.md) for PowerShell commands and folder links.

## OpenCode

1. In the **OpenCode** tab, click **Configure**.
2. Keep **Managed by Copilot** and click **Download & install**.
3. When it says **Ready**, click **Done** and choose a **Default model**.

You don't need npm, Node or any other tool.

Already have OpenCode 2.0.21 or newer? Choose **My own installation**, then **Auto-detect**, or enter the full path and click **Apply**. Copilot tests with its own version, so another version may not work as well.

To give OpenCode models, do one of these:

- **Plus:** [add your license](plus-getting-started.md#2-add-your-license). The premium models appear on their own.
- **Your API key:** [add a provider](llm-providers.md#bring-your-own-key-byok) on the **BYOK** tab.
- **A local model:** [add Ollama or LM Studio](llm-providers.md#local-and-custom-endpoints) on the **BYOK** tab.

## Claude

Claude uses the Claude Code app and account on your computer. Copilot needs Claude Code 2.1.281 or newer.

1. In the **Claude** tab, click **Configure**.
2. Click **Auto-detect**, or enter the path to `claude` and click **Apply**. If Claude Code is missing, run the install command shown there first.
3. If you're signed out, click **Sign in with your browser**. If the page doesn't open, click **Open sign-in page**. To use a terminal, follow **Sign in using a terminal instead**.

Billing and limits come from your Claude Code account. Models you add under **BYOK** don't appear in Claude.

These settings are in the **Claude** tab:

| Setting                    | Default     | What it does                                                                                                                                                                                                                            |
| -------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Auto mode permissions**  | **Auto**    | What Claude may do without asking in **Auto**. **Auto** lets Claude judge the risk and ask about sensitive work. **Accept edits** approves file edits only. **Bypass permissions** skips every check; use it only in a vault you trust. |
| **Show extended thinking** | Off         | Shows Claude's reasoning as it works. Uses more tokens.                                                                                                                                                                                 |
| **Claude in Chrome**       | Off         | Lets new chats read pages, click and type in Chrome. Install the [Claude in Chrome](https://claude.com/chrome) extension and connect it to Claude Code first. Browser actions ask for approval.                                         |
| **Auto memory**            | **Default** | Lets Claude remember what it learns about you and this vault in later chats. **Default** follows your Claude Code setting.                                                                                                              |

Claude keeps its memory files outside your vault. Once it has saved some, click **Open** under **Memory files** to review them. Deleting a chat doesn't remove what Claude saved from it.

## Codex

Codex uses your Codex or ChatGPT account.

1. In the **Codex** tab, click **Configure**.
2. Under **Managed by Copilot**, click **Download & install**. You don't need Node.js or npm.
3. Click **Sign in with your browser** and finish there. If the page doesn't open, click **Open sign-in page**.
4. Back in the **Codex** tab, choose a **Default model**.

To use your own `@agentclientprotocol/codex-acp` adapter, choose **My own installation**, then **Auto-detect** or enter its path. Copilot never updates your own copy. To sign in from a terminal, open **Configure**, follow **Sign in using a terminal instead** and run the command shown.

An OpenAI API key on the **BYOK** tab doesn't sign you in to Codex, and BYOK models don't appear in Codex.

If installation says `tar` is missing, install it and try again. On Windows, `tar.exe` comes with Windows 10 version 1803 and newer.

## Switch accounts

For Claude or Codex, open **Configure** and click **Sign out** beside your account, then sign in again. An API key set in your environment has to be removed there.

## Get a sound when an agent finishes

**Notification** is on by default. It plays when an agent finishes, hits an error or needs your approval, and stays quiet while you're in that chat. Choose **Piano key**, **Marimba**, **Bell** or **Doorbell** under **Sound**.

## Review what you always allow

When you choose an "always" option on a permission request, the agent saves a rule and stops asking. To take one back, click **Edit approved rules** in the agent's tab, then **Remove**. **Undo** brings it back until you leave the page.

A Codex chat that is already open keeps a removed rule; start a new chat.

## Set environment variables

Under **Environment variables** in an agent's tab, click **Add variable** to pass a value to that agent only, such as `HTTPS_PROXY`, `XDG_CONFIG_HOME`, `CLAUDE_CONFIG_DIR` or `CODEX_HOME`. Values are used exactly as typed, so `~` doesn't expand. Don't keep secrets here.

## Update an agent

Copilot updates OpenCode and Codex for you when it manages them. The download starts when Copilot loads, and that agent's chat opens when it's ready. Other agents keep working.

If an agent shows **Update required**, click **Update** in Copilot Chat or open **Configure**. If an update fails, click **Retry**. Copilot also tries again after 24 hours. You update your own installation and Claude Code yourself.

**Uninstall** in **Configure** removes the copy Copilot downloaded. It keeps your own installation, your login and your API keys.

## Related

- [Copilot Chat](agent-mode-and-tools.md)
- [Models, effort and permissions](models-and-parameters.md)
- [Set up agents on Windows](agent-mode-windows-setup.md)
