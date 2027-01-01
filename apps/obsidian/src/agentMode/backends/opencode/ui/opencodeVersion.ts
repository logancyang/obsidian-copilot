// Before bumping, check that opencodeCopilotPlugin.ts still matches OpenCode's
// temp-folder line, worktree hint, session_move tool and report skill: a
// reworded prompt makes the plugin silently stop removing it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/665
// Also check its edit, write and patch hooks still see each tool's file paths, or turn diffs
// quietly fall back to snapshots that a fast write can overtake.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/687
// Also check that a plugin's tool edits still run after MCP tools are registered, or a new chat
// with large connectors is compacted on its first message.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1181
// Older releases cut Perplexity replies short and fail PDF attachments on GitHub Copilot models.
// https://github.com/logancyang/obsidian-copilot/issues/2921
// https://github.com/logancyang/obsidian-copilot/issues/4116
export const OPENCODE_PINNED_VERSION = "2.2.7";

// Chat startup waits for the model catalog OpenCode sends after session/new, first sent in 2.0.21.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/625
export const OPENCODE_MIN_VERSION = "2.0.21";
