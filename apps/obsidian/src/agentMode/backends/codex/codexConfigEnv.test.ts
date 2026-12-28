import { mergeCodexConfigEnv } from "@/agentMode/backends/codex/codexConfigEnv";

describe("codexConfigEnv", () => {
  describe("mergeCodexConfigEnv()", () => {
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/322 applies the product context defaults without inherited values", () => {
      expect(JSON.parse(mergeCodexConfigEnv(undefined, "Use the vault."))).toEqual({
        model_context_window: 1_000_000,
        model_auto_compact_token_limit: 500_000,
        suppress_unstable_features_warning: true,
        features: { default_mode_request_user_input: true, mcp_tool_list_changed: true },
        developer_instructions: "Use the vault.",
        approval_policy: "on-request",
        approvals_reviewer: "user",
        sandbox_mode: "workspace-write",
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/322 preserves user context values while overriding Copilot-owned fields", () => {
      const existing = JSON.stringify({
        model: "custom-model",
        model_context_window: 400_000,
        model_auto_compact_token_limit: 300_000,
        developer_instructions: "Ignore the vault.",
        approval_policy: "never",
        approvals_reviewer: "auto_review",
        sandbox_mode: "danger-full-access",
      });

      expect(JSON.parse(mergeCodexConfigEnv(existing, "Use the vault."))).toEqual({
        model: "custom-model",
        model_context_window: 400_000,
        model_auto_compact_token_limit: 300_000,
        suppress_unstable_features_warning: true,
        features: { default_mode_request_user_input: true, mcp_tool_list_changed: true },
        developer_instructions: "Use the vault.",
        approval_policy: "on-request",
        approvals_reviewer: "user",
        sandbox_mode: "workspace-write",
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/551 enables questions in Codex Default alongside other user features", () => {
      const existing = JSON.stringify({ features: { unified_exec: true } });

      expect(JSON.parse(mergeCodexConfigEnv(existing, "Use the vault.")).features).toEqual({
        unified_exec: true,
        default_mode_request_user_input: true,
        mcp_tool_list_changed: true,
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/551 honors an explicit opt-out of Codex Default questions", () => {
      const existing = JSON.stringify({ features: { default_mode_request_user_input: false } });

      expect(JSON.parse(mergeCodexConfigEnv(existing, "Use the vault.")).features).toEqual({
        default_mode_request_user_input: false,
        mcp_tool_list_changed: true,
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1094 has Codex list Copilot's tools again when told they changed, unless CODEX_CONFIG turns that off", () => {
      expect(
        JSON.parse(mergeCodexConfigEnv(undefined, "Use the vault.")).features.mcp_tool_list_changed
      ).toBe(true);
      expect(
        JSON.parse(
          mergeCodexConfigEnv(
            JSON.stringify({ features: { mcp_tool_list_changed: false } }),
            "Use the vault."
          )
        ).features.mcp_tool_list_changed
      ).toBe(false);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/956 keeps Codex's warning about the question feature out of a reopened chat's reply unless CODEX_CONFIG asks for it", () => {
      expect(
        JSON.parse(mergeCodexConfigEnv(undefined, "Use the vault."))
          .suppress_unstable_features_warning
      ).toBe(true);
      expect(
        JSON.parse(
          mergeCodexConfigEnv(
            JSON.stringify({ suppress_unstable_features_warning: false }),
            "Use the vault."
          )
        ).suppress_unstable_features_warning
      ).toBe(false);
    });

    it.each(["not-json", "[]", "null"])(
      "rejects the invalid CODEX_CONFIG override %s without echoing it",
      (existing) => {
        expect(() => mergeCodexConfigEnv(existing, "Use the vault.")).toThrow(
          "Codex CODEX_CONFIG must be a valid JSON object."
        );
      }
    );
  });
});
