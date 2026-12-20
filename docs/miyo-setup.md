# Connect Miyo

Miyo is the companion app that powers Copilot's search by meaning. It finds relevant notes even when your question uses different words from the note. To learn what Miyo adds to Copilot, see [Miyo: search your notes by meaning](vault-search-and-indexing.md).

This guide connects the Obsidian vault on your computer to Miyo and walks you through your first search. To share one Miyo server across devices, see [remote Miyo setup with Tailscale](miyo-remote-setup.md).

## Before you connect Miyo

Use desktop Obsidian with Copilot 4.0.8 or newer. Download Miyo for your operating system from [miyo.md](https://www.miyo.md/) and open it. Use Miyo 0.2.27 or newer if you also want live suggestions while typing in Copilot Chat.

Miyo's desktop app and local-agent connection are free. You do not need Relay for this setup. Your chat model or subscription is a separate choice.

## 1. Open Miyo and finish the welcome screens

Click **Get started** when you first open Miyo.

![Miyo welcome screen with Get started](https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/miyo-welcome-a20177d8edae.png)

On the sources screen, you can choose **Continue** without adding a folder yet. You will register your vault from Copilot in the next step.

![Miyo setup: continue without adding a folder](https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/miyo-setup-sources-5377d71224c1.png)

The next screen separates on-device connections from remote access. Copilot uses the on-device connection for this guide; you do not need to sign in for Relay. Continue through setup, then return to Obsidian.

![Miyo setup: on-device connections and optional Relay](https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/miyo-setup-apps-e2a425328204.png)

## 2. Connect your vault

In Obsidian, open **Settings → Copilot → Miyo**, check that **Local** is selected, and click **Connect**.

If Copilot asks you to register the vault, check that it is the vault you want Miyo to search, then choose **Register & connect**. This adds the vault folder to Miyo and starts indexing its contents.

![Register the current Obsidian vault and connect to Miyo](https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/miyo-register-vault-75e305c96305.png)

If the vault is already registered, Copilot can connect directly. If it cannot find Miyo, make sure the app is running and try the connection again.

**What to look for:** **Connected** beside **Local** in Copilot's Miyo settings. A running Miyo app and a registered vault are both needed.

### Miyo connection status and buttons

The badge beside the connection you saved shows **Connected**, **Checking…** or **Offline**. Copilot checks Miyo when a feature needs it and when you open the Miyo settings tab, not in the background.

- **Check connection** checks the saved connection again.
- **Disconnect** turns Miyo off for Copilot and removes the agents' Miyo search tool.
- Choosing another connection or editing the server address keeps the current connection running until you click **Connect**.

### Connecting to a remote server

Choose **Remote server** to use Miyo on another computer. You don't need Miyo installed on the device running Copilot, and on a phone or tablet **Remote server** is the only option.

1. In **Settings → Copilot → Miyo**, select **Remote server**.
2. Enter the full HTTP or HTTPS address in **Server address**, including any path prefix your proxy uses, such as `https://your-server.example/miyo`.
3. Click **Connect**.

Copilot connects without registering this vault on the server, and it never sends this computer's folder path there. Add the vault in Miyo on the host. To set up a server with Tailscale, follow [Use one Miyo server from several devices](miyo-remote-setup.md).

## 3. Review which notes are included

Open Miyo and find your vault under its local folders. Review the folder's inclusion and exclusion settings, then let the initial scan finish.

To exclude a folder, open its **Folder settings**, choose **Add** under **Indexing → Exclusions**, select **Folder**, and search for the folder name. Select it, then choose **Save** when you want to apply the rule.

<video controls muted loop playsinline preload="metadata" aria-label="Choose a folder to exclude from Miyo indexing" style="width: 100%; height: auto;">
  <source src="https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/miyo-folder-exclusions-live-8565a84e34cc.mp4" type="video/mp4">
  <a href="https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/miyo-folder-exclusions-live-8565a84e34cc.mp4">Watch: Choose a folder to exclude from Miyo indexing</a>
</video>

Miyo controls which files it indexes, for every Copilot feature. Keep folders you do not want searched excluded.

When Copilot registers a vault, it starts Miyo's exclusions with the subfolders of Copilot's own folders, except `projects/`, and with the paths Obsidian ignores. Copilot never changes the rules after that. Exclusions name folder paths, so Miyo indexes an excluded folder after you move or rename it. Add a rule for its new path in Miyo.

**What to look for:** your vault is listed and its indexing status has finished. A large vault can take longer on its first scan. Miyo watches registered folders for later changes.

![Miyo shows the indexed vault with Watching status](https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/miyo-indexed-714dcce29ae0.png)

In this example, the vault has finished scanning and is marked **Watching**.

## 4. Check semantic search for agents

Return to **Settings → Copilot → Miyo** and check that **Semantic search for agents** is on.

This gives your Copilot agents access to Miyo search. Keep **Search scope** on **Current vault** if you only want results from the vault you are using.

This switch is desktop-only. A phone or tablet connects to a Miyo on your computer with the [remote setup guide](miyo-remote-setup.md).

![Semantic search switch and Current vault search scope highlighted in Copilot settings](https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/miyo-semantic-search-highlight-af74bfad26c5.png)

Check that the highlighted **Semantic search for agents** switch is on. Keep **Search scope** set to **Current vault**.

## 5. Try a question

Open Copilot Chat and ask about an idea you know you have written about. Describe it as you remember it, without copying a note title.

For example, if you have meeting notes, try:

> Use Miyo to find my notes about making meetings more useful. Show me the matching notes before summarizing them.

Read a returned note to check that it fits your question. Explicitly asking for Miyo makes this first test easier to recognize; you can then use it in your normal Copilot workflow.

**You're connected when:** Copilot uses Miyo search and returns a relevant indexed note from your vault.

## What a search can look like

In a recorded example, an agent searched for notes about using several short-lived AI helpers instead of one long conversation. Its keyword search read six files without finding the relevant file. Asked to try Miyo, it found the on-topic file in one search call.

![Agent search comparison: keyword search reads six files without a match; Miyo finds the related note in one search](https://pub-d0d5db63b5e446cc848d32b65229d622.r2.dev/copilot/2026-09/miyo-comparison-d25fc664fc25.png)

The discovered file was a stub, so this example demonstrates finding a file that keyword search missed. It does not measure answer quality or a token-saving percentage.

## If Miyo won't connect or misses a note

Keep Miyo running while you use these features. If Copilot can't connect, a vault or note is missing, or registration fails, see [Miyo is unavailable or search is not running](troubleshooting-and-faq.md#miyo-is-unavailable-or-search-is-not-running).

Local indexing happens on your computer. When you use a cloud chat model, the notes a search finds go to that model as context. Relay is a separate remote-access feature. See [What Miyo sends and keeps](vault-search-and-indexing.md#what-miyo-sends-and-keeps).
