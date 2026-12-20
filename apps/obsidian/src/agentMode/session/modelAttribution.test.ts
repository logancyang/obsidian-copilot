import {
  modelAttributionFromSelection,
  modelAttributionFromState,
} from "@/agentMode/session/modelAttribution";
import type { BackendState } from "@/agentMode/session/types";

function stateWithModel(
  current: { baseModelId: string; effort: string | null } | null,
  availableModels: readonly { baseModelId: string; name: string }[] = []
): BackendState {
  return { model: current ? { current, availableModels } : null } as unknown as BackendState;
}

describe("modelAttribution", () => {
  describe("modelAttributionFromState()", () => {
    it("https://github.com/logancyang/obsidian-copilot/issues/5049 returns nothing for a session that has reported no state, no model, or no selection", () => {
      expect(modelAttributionFromState(null)).toBeNull();
      expect(modelAttributionFromState(undefined)).toBeNull();
      expect(modelAttributionFromState({} as unknown as BackendState)).toBeNull();
      expect(modelAttributionFromState(stateWithModel(null))).toBeNull();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/5049 names the selected model the way the same state's list names it", () => {
      const attribution = modelAttributionFromState(
        stateWithModel({ baseModelId: "claude-sonnet-4-5", effort: "high" }, [
          { baseModelId: "claude-haiku-3", name: "Haiku 3" },
          { baseModelId: "claude-sonnet-4-5", name: "Sonnet 4.5" },
        ])
      );

      expect(attribution).toEqual({
        baseModelId: "claude-sonnet-4-5",
        displayName: "Sonnet 4.5",
        effort: "high",
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/5049 falls back to the model id when the state's list no longer names the selected model", () => {
      const attribution = modelAttributionFromState(
        stateWithModel({ baseModelId: "retired-model", effort: null }, [
          { baseModelId: "claude-haiku-3", name: "Haiku 3" },
        ])
      );

      expect(attribution).toEqual({
        baseModelId: "retired-model",
        displayName: "retired-model",
        effort: null,
      });
    });
  });

  describe("modelAttributionFromSelection()", () => {
    it("https://github.com/logancyang/obsidian-copilot/issues/5049 returns nothing while the chat has no selected model", () => {
      expect(modelAttributionFromSelection(null)).toBeNull();
      expect(modelAttributionFromSelection(undefined)).toBeNull();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/5049 keeps the selected effort and labels with the id when no model list is given", () => {
      expect(modelAttributionFromSelection({ baseModelId: "m-1", effort: "low" })).toEqual({
        baseModelId: "m-1",
        displayName: "m-1",
        effort: "low",
      });
      expect(modelAttributionFromSelection({ baseModelId: "m-1", effort: null }, [])).toEqual({
        baseModelId: "m-1",
        displayName: "m-1",
        effort: null,
      });
    });
  });
});
