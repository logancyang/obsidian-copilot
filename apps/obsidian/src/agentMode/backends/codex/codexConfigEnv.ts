interface CodexManagedConfig {
  developer_instructions: string;
  approval_policy: "on-request";
  approvals_reviewer: "user";
  sandbox_mode: "workspace-write";
}

// Codex budgets skill descriptions from its resolved context window. These ceilings give
// large-context models enough budget while Codex clamps them to each model's supported limits.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/322
const CODEX_DEFAULT_CONFIG = {
  model_context_window: 1_000_000,
  model_auto_compact_token_limit: 500_000,
};

function parseCodexConfig(value: string | undefined): Record<string, unknown> {
  if (!value?.trim()) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Codex CODEX_CONFIG must be a valid JSON object.");
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Codex CODEX_CONFIG must be a valid JSON object.");
  }
  return parsed as Record<string, unknown>;
}

export function mergeCodexConfigEnv(
  existing: string | undefined,
  developerInstructions: string
): string {
  const userConfig = parseCodexConfig(existing);
  const managed: CodexManagedConfig = {
    developer_instructions: developerInstructions,
    approval_policy: "on-request",
    approvals_reviewer: "user",
    sandbox_mode: "workspace-write",
  };
  return JSON.stringify({
    ...CODEX_DEFAULT_CONFIG,
    // Adapter 2.6.0 streams Codex's warning about the question feature below into a reopened chat's last reply.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/956
    suppress_unstable_features_warning: true,
    ...userConfig,
    // Codex gates structured questions in Default separately from permission modes.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/551
    features: {
      default_mode_request_user_input: true,
      // Connector tools that load after a chat starts reach Codex only when it acts on tools/list_changed.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1094
      mcp_tool_list_changed: true,
      ...(userConfig.features as Record<string, unknown> | undefined),
    },
    ...managed,
  });
}
