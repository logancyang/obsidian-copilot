# Set up agents on Windows

Copilot Chat runs in the Obsidian desktop app. On Windows, start with **OpenCode** unless you already use Claude Code or Codex.

## 1. Install OpenCode with Copilot

1. Open **Settings → Copilot → Basic → Agents**.
2. Open the **OpenCode** tab.
3. Click **Install OpenCode**, choose **Managed by Copilot**, then select **Download & install**. Copilot downloads and manages the Windows executable outside your vault.
4. When the status shows **Ready**, choose a **Default model** and set **Default agent** to **OpenCode**.

The managed installation does not require a PowerShell command or PATH changes.

If OpenCode is already on your computer, click **Install OpenCode**, choose **My own installation**, then select **Auto-detect** or enter the absolute path to `opencode.exe` and select **Apply**.

If Copilot reports that your OpenCode version is unsupported, update OpenCode and run detection again.

## 2. Connect Claude Code

Claude uses the Claude Code installation and account already on your computer.

1. Open **Settings → Copilot → Basic → Agents → Claude** and select **Install Claude**, or **Configure** if Claude is already set up.
2. If Claude Code is installed, select **Auto-detect** under **Claude Code installation**.
3. If it is not installed, copy the current **Install it** command from the dialog and run it in PowerShell.
4. Return to **Configure Claude** and select **Auto-detect** again. If detection still fails, enter the absolute path to `claude.exe` and select **Apply**.
5. If the dialog shows **Sign in**, select it and complete the browser login.

You can also start the Claude Code login from PowerShell:

```powershell
claude auth login --claudeai
```

Copilot uses Claude Code's credentials. Do not add an Anthropic API key to this dialog. If Copilot reports that the installed version is unsupported, update Claude Code and detect it again.

## 3. Connect Codex

For manual installations, Codex needs a supported `@agentclientprotocol/codex-acp` adapter, which includes a compatible Codex CLI. Copilot checks compatibility in **Configure**. Managed downloads use Windows `tar.exe` to extract ZIP files. See [Codex installation details](agents.md#codex).

1. Open **Settings → Copilot → Basic → Agents → Codex** and select **Install Codex**.
2. Under **Managed by Copilot**, choose **Download & install**. Copilot downloads a verified native adapter and its Codex runtime. You do not need Node.js or npm.
3. Click **Sign in with your browser** and complete authentication in your browser. If the browser does not open, click **Open sign-in page**. Return to Obsidian to see the signed-in status.
4. To use your own supported adapter, choose **My own installation** and Auto-detect it or enter its path. Copilot keeps your installation and login when you uninstall managed downloads.

If a chat shows **Codex not signed in**, click **Sign in**. To sign in from a terminal, open **Configure**, follow **Sign in using a terminal instead** and run the command shown.

## Share Skills across agents

Open [**Settings → Copilot → Skills**](skills.md) and toggle the OpenCode, Claude, or Codex icons for each Skill. Copilot keeps one shared copy and creates folder links into `.opencode/skills/`, `.claude/skills/`, and `.agents/skills/`.

Windows may block creation of these links. Enable **Windows Settings → Privacy & security → For developers → Developer Mode**, or run Obsidian with administrator access, then toggle the affected agent off and on in the **Skills** tab.

If a sync service replaces a folder link and a Skill disappears from an agent, toggle that agent off and on again to recreate the link.

## Python scripts

Agents run Python in UTF-8 mode (`PYTHONUTF8=1`). To use a different value, set `PYTHONUTF8` in Windows or under the agent's **Environment variables** in Settings.

## Open Copilot Chat

Select the **Open Copilot Chat** ribbon icon or run **Open Copilot Chat window** from the command palette. Choose an installed agent and select **Start chat**.

For models, effort, permissions, and Projects, see [Copilot Chat](agent-mode-and-tools.md).
