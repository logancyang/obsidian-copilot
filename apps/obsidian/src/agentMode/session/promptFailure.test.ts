import { err2String } from "@/utils";
import { buildEmptyTurnMessage, formatPromptFailure } from "./promptFailure";

describe("promptFailure", () => {
  describe("buildEmptyTurnMessage()", () => {
    it("names the agent and stop reason of a turn that returned nothing, and suggests a retry", () => {
      expect(buildEmptyTurnMessage("opencode", "end_turn")).toBe(
        "opencode finished the turn without returning any assistant text or tool activity (stop reason: end_turn). Try again, or switch models if this repeats."
      );
    });
  });

  describe("formatPromptFailure()", () => {
    it("returns the error's own message when it carries no provider error", () => {
      expect(formatPromptFailure(new Error("socket closed"))).toBe("socket closed");
    });

    it("appends the provider error type and message found under the error's cause", () => {
      const error = Object.assign(new Error("stream error"), {
        cause: { data: { error: { type: "RateLimitError", message: "Try again later." } } },
      });

      const failure = formatPromptFailure(error);

      expect(failure.startsWith("stream error")).toBe(true);
      expect(failure.endsWith("\nRateLimitError: Try again later.")).toBe(true);
    });

    it("reads a provider error serialized as JSON inside a message field", () => {
      const error = Object.assign(new Error("Internal error"), {
        data: {
          message: JSON.stringify({
            error: { type: "invalid_request_error", message: "Upgrade Codex." },
          }),
        },
      });

      expect(formatPromptFailure(error)).toBe(
        "Internal error\ninvalid_request_error: Upgrade Codex."
      );
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/810 appends a plain-text message the agent put under the error's data", () => {
      const error = Object.assign(new Error("Internal error"), {
        data: {
          message: "You've hit your usage limit. Try again at 12:35 AM.",
          codexErrorInfo: "usageLimitExceeded",
        },
      });

      expect(formatPromptFailure(error)).toBe(
        "Internal error\nProviderError: You've hit your usage limit. Try again at 12:35 AM."
      );
    });

    it("finds a provider error in an errors list", () => {
      const error = Object.assign(new Error("failed"), {
        errors: [{ note: "unrelated" }, { error: { message: "quota exhausted" } }],
      });

      expect(formatPromptFailure(error)).toBe("failed\nProviderError: quota exhausted");
    });

    it("reports only the provider error type when the provider sent no message", () => {
      const error = Object.assign(new Error("failed"), { error: { type: "Overloaded" } });

      expect(formatPromptFailure(error)).toBe("failed\nOverloaded");
    });

    it("does not repeat a provider error the error's message already contains", () => {
      const error = Object.assign(new Error("Overloaded: busy"), {
        error: { type: "Overloaded", message: "busy" },
      });

      expect(formatPromptFailure(error)).toBe("Overloaded: busy");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1051 replaces an agent's raw usage-cap 429 with a clear message and the dashboard link", () => {
      const dashboard = "https://www.obsidiancopilot.com/en/dashboard/token-usage";
      const message =
        "Internal error: Provider request failed with HTTP 429: " +
        JSON.stringify({
          detail: {
            error: {
              type: "token_limit_error",
              cap_window: "5h",
              reset_at: 1795895999,
              dashboard_url: dashboard,
            },
          },
        });
      const error = Object.assign(new Error(message), { cause: new Error(message) });

      const failure = formatPromptFailure(error);

      expect(failure).toContain("You've reached your 5-hour usage cap. It resets at ");
      expect(failure).toContain(dashboard);
      expect(failure).not.toContain("Provider request failed");
      expect(failure).not.toContain("more message");
    });

    it("keeps the raw text of a 429 that is not a usage cap", () => {
      const error = new Error(
        'Internal error: Provider request failed with HTTP 429: {"detail":"slow down"}'
      );

      expect(formatPromptFailure(error)).toBe(err2String(error));
    });

    it("stops searching an error whose cause points back at itself", () => {
      const error = new Error("loop") as Error & { cause?: unknown };
      error.cause = error;

      expect(formatPromptFailure(error)).toBe(err2String(error));
    });
  });
});
