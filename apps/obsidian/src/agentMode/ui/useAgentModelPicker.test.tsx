import { act, renderHook } from "@testing-library/react";
import type { LiveChatState } from "@/agentMode/session/types";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import { fakeSessionClient } from "@/agentMode/ui/testing/fakeSessionClient";
import type { PickerAgent, PickerCatalog } from "@copilot/protocol/pickerCatalog";
import type { ChatModelState } from "@copilot/protocol/session";
import React from "react";
import { useAgentModelPicker } from "./useAgentModelPicker";

jest.mock("obsidian", () => ({
  Notice: jest.fn(),
  Modal: class {},
  App: class {},
}));

const LEVELS = [
  { value: "low", label: "Low" },
  { value: "high", label: "High" },
];

function agent(id: string, models: string[]): PickerAgent {
  return {
    id,
    displayName: id,
    routesCopilotModels: false,
    installKind: "ready",
    preload: "ready",
    selfHostWarning: false,
    enabledModels: models.map((baseModelId) => ({
      baseModelId,
      name: baseModelId,
      credentialState: "ok",
    })),
    modelCatalog: {
      availableModels: models.map((baseModelId) => ({
        baseModelId,
        name: baseModelId,
        effortOptions: LEVELS,
      })),
    },
    blockedModels: null,
    effortCatalog: null,
    defaultSelection: null,
    lockedPreview: [],
  };
}

const CATALOG: PickerCatalog = {
  defaultAgent: "claude",
  agents: [agent("claude", ["haiku", "sonnet"]), agent("codex", ["gpt-5"])],
};

function model(baseModelId: string, effort: string | null = "low"): ChatModelState {
  return {
    current: { baseModelId, effort },
    availableModels: [{ baseModelId, name: baseModelId, effortOptions: LEVELS }],
  };
}

function render(chat: Partial<LiveChatState>) {
  const fake = fakeSessionClient(
    { "chat-1": { backendId: "claude", canSwitchAgent: true, ...chat } },
    { pickerCatalog: CATALOG }
  );
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <SessionClientContext.Provider value={fake.client}>{children}</SessionClientContext.Provider>
  );
  const view = renderHook(() => useAgentModelPicker("chat-1"), { wrapper });
  return { fake, view };
}

const rowsOf = (models: { _backendId?: string; name: string }[]) =>
  models.map((entry) => `${entry._backendId}:${entry.name}`);

describe("useAgentModelPicker", () => {
  describe("useAgentModelPicker()", () => {
    it("builds the picker from the chat's client state and the host's catalog, and follows both", () => {
      const { fake, view } = render({ model: model("haiku") });
      const before = { value: view.result.current.value, rows: rowsOf(view.result.current.models) };

      act(() => fake.setState("chat-1", { model: model("sonnet", "high") }));
      act(() =>
        fake.setHostState({
          pickerCatalog: { ...CATALOG, agents: [agent("claude", ["haiku", "sonnet", "opus"])] },
        })
      );

      expect(before).toEqual({
        value: "claude:haiku|agent",
        rows: ["claude:haiku", "claude:sonnet", "codex:gpt-5"],
      });
      expect(view.result.current.value).toBe("claude:sonnet|agent");
      expect(view.result.current.effort?.value).toBe("high");
      expect(rowsOf(view.result.current.models)).toEqual([
        "claude:haiku",
        "claude:sonnet",
        "claude:opus",
      ]);
    });

    it("hides other agents' models once the chat cannot switch agent, and shows Loading models… while it starts", () => {
      const { fake, view } = render({ model: model("haiku") });

      act(() => fake.setState("chat-1", { canSwitchAgent: false }));
      const tied = rowsOf(view.result.current.models);
      act(() => fake.setState("chat-1", { isStarting: true }));

      expect(tied).toEqual(["claude:haiku", "claude:sonnet"]);
      expect(view.result.current.value).toBe("claude:__preload_pending__|agent");
    });

    it("disables model and effort switching as the chat reports", () => {
      const { fake, view } = render({ model: model("haiku"), canSwitchEffort: true });
      const before = view.result.current.effort?.disabled;

      act(() => fake.setState("chat-1", { canSwitchEffort: false }));

      expect(before).toBe(false);
      expect(view.result.current.effort?.disabled).toBe(true);
    });

    it("asks the chat for a model with its effort, or for an effort alone, through the session client", () => {
      const { fake, view } = render({ model: model("haiku") });

      act(() => view.result.current.commitSelection?.("claude:sonnet|agent", "high"));
      act(() => view.result.current.effort?.onChange("high"));

      expect(fake.commands).toEqual([
        {
          liveChatId: "chat-1",
          command: { name: "selectModel", baseModelId: "sonnet", effort: "high" },
        },
        { liveChatId: "chat-1", command: { name: "selectModel", effort: "high" } },
      ]);
    });

    it("asks the chat to switch to another agent's model, and saves the chat's own agent as the default before a plain pick of its model", () => {
      const { fake, view } = render({ model: model("haiku") });

      act(() => view.result.current.commitSelection?.("codex:gpt-5|agent", "low"));
      act(() => view.result.current.onChange("claude:sonnet|agent"));

      expect(fake.commands).toEqual([
        {
          liveChatId: "chat-1",
          command: { name: "switchAgent", backendId: "codex", baseModelId: "gpt-5", effort: "low" },
        },
        { liveChatId: "chat-1", command: { name: "selectModel", baseModelId: "sonnet" } },
      ]);
      expect(fake.hostCommands).toEqual([{ name: "setDefaultAgent", backendId: "claude" }]);
    });
  });
});
