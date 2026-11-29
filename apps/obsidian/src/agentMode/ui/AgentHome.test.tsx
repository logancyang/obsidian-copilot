import { desktopChatViews, resolveDeleteSummary } from "@/agentMode/ui/AgentHome";
import type { TurnFileChange } from "@/agentMode/session/types";
import { closePlanPreview, openPlanPreview } from "@/agentMode/ui/PlanPreviewView";
import { openTurnDiff } from "@/agentMode/ui/TurnDiffView";
import { logError, logWarn } from "@/logger";
import type { App } from "obsidian";

jest.mock("@/agentMode/ui/TurnDiffView", () => ({ openTurnDiff: jest.fn() }));
jest.mock("@/agentMode/ui/PlanPreviewView", () => ({
  openPlanPreview: jest.fn(),
  closePlanPreview: jest.fn(),
}));
jest.mock("@/logger", () => ({
  ...jest.requireActual<Record<string, unknown>>("@/logger"),
  logError: jest.fn(),
  logWarn: jest.fn(),
}));

const APP = { workspace: {} } as unknown as App;
const CHANGE = { path: "Todo.md" } as TurnFileChange;
const PREVIEW = { proposalId: "plan-1", planMarkdown: "# Plan", liveChatId: "chat-1" };

describe("AgentHome", () => {
  beforeEach(() => jest.clearAllMocks());

  describe("desktopChatViews()", () => {
    it("opens a turn's diff and the plan preview in the app's workspace, and closes the plan's preview", () => {
      jest.mocked(openTurnDiff).mockResolvedValue(undefined);
      jest.mocked(openPlanPreview).mockResolvedValue(undefined);
      const views = desktopChatViews(APP);

      views.openTurnDiff(CHANGE, "turn-1");
      views.openPlanPreview(PREVIEW);
      views.closePlanPreview("plan-1");

      expect(openTurnDiff).toHaveBeenCalledWith(APP, CHANGE, "turn-1");
      expect(openPlanPreview).toHaveBeenCalledWith(APP, PREVIEW);
      expect(closePlanPreview).toHaveBeenCalledWith(APP, "plan-1");
    });

    it("logs a diff or preview that fails to open instead of rejecting into the clicked card", async () => {
      const diffFailure = new Error("no diff leaf");
      const previewFailure = new Error("no preview leaf");
      const diffOpening = Promise.reject(diffFailure);
      const previewOpening = Promise.reject(previewFailure);
      jest.mocked(openTurnDiff).mockReturnValue(diffOpening);
      jest.mocked(openPlanPreview).mockReturnValue(previewOpening);
      const views = desktopChatViews(APP);

      expect(views.openTurnDiff(CHANGE, "turn-1")).toBeUndefined();
      expect(views.openPlanPreview(PREVIEW)).toBeUndefined();
      await Promise.allSettled([diffOpening, previewOpening]);

      expect(logError).toHaveBeenCalledWith(
        "[AgentMode] failed to open the turn diff",
        diffFailure
      );
      expect(logWarn).toHaveBeenCalledWith(
        "[AgentMode] failed to open the plan preview",
        previewFailure
      );
    });
  });

  describe("resolveDeleteSummary()", () => {
    it("warns that the chat's agent may keep its own copy when the chat names a shipped agent", () => {
      expect(resolveDeleteSummary({ backendId: "claude" } as never)).toBe(
        "Delete this chat from Copilot? Claude Code may keep its own copy of this conversation on this computer."
      );
    });

    it("asks only about Copilot's copy when the chat names no agent or one Copilot no longer ships", () => {
      expect(resolveDeleteSummary({} as never)).toBe("Delete this chat from Copilot?");
      expect(resolveDeleteSummary({ backendId: "retired-agent" } as never)).toBe(
        "Delete this chat from Copilot?"
      );
    });
  });
});
