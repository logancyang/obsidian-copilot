import { act, renderHook } from "@testing-library/react";
import type { AgentSession, AgentSessionListener } from "@/agentMode/session/AgentSession";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { BackendState } from "@/agentMode/session/types";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import { fakeSessionClient } from "@/agentMode/ui/testing/fakeSessionClient";
import type { PickerAgent, PickerCatalog } from "@copilot/protocol/pickerCatalog";
import React from "react";
import { useAgentModelPicker } from "./useAgentModelPicker";

jest.mock("./agentModelPickerHelpers", () => ({
  buildAgentModelPicker: ({
    manager,
    catalog,
    canSwitchModel,
    canSwitchEffort,
  }: {
    manager: AgentSessionManager;
    catalog: PickerCatalog;
    canSwitchModel: boolean | null;
    canSwitchEffort: boolean | null;
  }) => ({
    models: [],
    disabled: canSwitchModel === false,
    effort: { options: [], value: null, onChange: jest.fn(), disabled: canSwitchEffort === false },
    value: `${manager.getActiveSession()?.getState()?.model?.current.baseModelId ?? ""}:${catalog.agents
      .map((agent) => agent.installKind)
      .join(",")}:${manager.isTiedToAgent("active") ? "tied" : "free"}`,
    onChange: jest.fn(),
  }),
}));

function catalogWith(installKind: PickerAgent["installKind"]): PickerCatalog {
  return {
    defaultAgent: "opencode",
    agents: [{ id: "opencode", installKind } as PickerAgent],
  };
}

function stateWithModel(baseModelId: string): BackendState {
  return {
    model: {
      current: { baseModelId, effort: null },
      availableModels: [{ baseModelId, name: baseModelId, provider: null, effortOptions: [] }],
      apply: { kind: "setModel" },
    },
    mode: null,
  };
}

describe("useAgentModelPicker", () => {
  describe("useAgentModelPicker()", () => {
    it("rerenders from the active chat's model, whether the chat is tied to its agent, and the host's picker catalog", () => {
      let state = stateWithModel("first");
      let tied = false;
      let activeListener: AgentSessionListener | null = null;
      const session = {
        internalId: "active",
        backendId: "opencode",
        getStatus: () => "idle",
        getState: () => state,
        subscribe: (listener: AgentSessionListener) => {
          activeListener = listener;
          return () => {
            activeListener = null;
          };
        },
      } as unknown as AgentSession;
      const manager = {
        getActiveSession: () => session,
        subscribe: () => jest.fn(),
        subscribeModelCache: () => jest.fn(),
        isTiedToAgent: () => tied,
      } as unknown as AgentSessionManager;
      const fake = fakeSessionClient({}, { pickerCatalog: catalogWith("ready") });
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <SessionClientContext.Provider value={fake.client}>
          {children}
        </SessionClientContext.Provider>
      );

      const { result } = renderHook(() => useAgentModelPicker(manager, null, null), { wrapper });
      expect(result.current?.value).toBe("first:ready:free");

      state = stateWithModel("second");
      act(() => activeListener?.onModelChanged?.());
      expect(result.current?.value).toBe("second:ready:free");

      act(() => fake.setHostState({ pickerCatalog: catalogWith("incompatible") }));
      expect(result.current?.value).toBe("second:incompatible:free");

      tied = true;
      act(() => activeListener?.onModelChanged?.());
      expect(result.current?.value).toBe("second:incompatible:tied");
    });

    it("rebuilds the picker with whether the chat can switch model and effort", () => {
      const session = {
        internalId: "active",
        backendId: "opencode",
        getStatus: () => "running",
        getState: () => stateWithModel("first"),
        subscribe: () => () => {},
      } as unknown as AgentSession;
      const manager = {
        getActiveSession: () => session,
        subscribe: () => jest.fn(),
        subscribeModelCache: () => jest.fn(),
        isTiedToAgent: () => false,
      } as unknown as AgentSessionManager;
      const fake = fakeSessionClient({}, { pickerCatalog: catalogWith("ready") });
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <SessionClientContext.Provider value={fake.client}>
          {children}
        </SessionClientContext.Provider>
      );

      const { result, rerender } = renderHook(
        ({ model, effort }: { model: boolean | null; effort: boolean | null }) =>
          useAgentModelPicker(manager, model, effort),
        { wrapper, initialProps: { model: null as boolean | null, effort: true as boolean | null } }
      );
      const before = [result.current?.disabled, result.current?.effort?.disabled];
      rerender({ model: false, effort: false });

      expect(before).toEqual([false, false]);
      expect([result.current?.disabled, result.current?.effort?.disabled]).toEqual([true, true]);
    });
  });
});
