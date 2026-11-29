import { act, renderHook } from "@testing-library/react";
import type { AgentSession, AgentSessionListener } from "@/agentMode/session/AgentSession";
import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import type { BackendState } from "@/agentMode/session/types";
import { useAgentModePicker } from "./useAgentModePicker";

jest.mock("obsidian", () => ({
  Notice: jest.fn(),
  Modal: class {},
  App: class {},
}));

jest.mock("@/agentMode/backends/registry", () => ({
  backendRegistry: {},
  listBackendDescriptors: () => [],
  getActiveBackendDescriptor: () => undefined,
}));

function stateWithMode(current: "default" | "plan"): BackendState {
  return {
    model: null,
    mode: {
      current,
      options: [
        { label: "Default", value: "default" },
        { label: "Plan", value: "plan" },
      ],
      apply: { default: { kind: "setMode" }, plan: { kind: "setMode" } },
    },
  } as unknown as BackendState;
}

describe("useAgentModePicker", () => {
  describe("useAgentModePicker()", () => {
    it("rebuilds the picker with the new current mode when the active session's mode changes", () => {
      let state = stateWithMode("default");
      let activeListener: AgentSessionListener | null = null;
      const session = {
        internalId: "active",
        backendId: "codex",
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
      } as unknown as AgentSessionManager;

      const { result } = renderHook(() => useAgentModePicker(manager, null));
      expect(result.current?.value).toBe("default");
      expect(result.current?.options.map((option) => option.label)).toEqual(["Default", "Plan"]);

      state = stateWithMode("plan");
      act(() => activeListener?.onModelChanged?.());

      expect(result.current?.value).toBe("plan");
    });

    it("disables the picker once the chat reports it cannot switch mode", () => {
      const session = {
        internalId: "active",
        backendId: "codex",
        getStatus: () => "running",
        getState: () => stateWithMode("default"),
        subscribe: () => () => {},
      } as unknown as AgentSession;
      const manager = {
        getActiveSession: () => session,
        subscribe: () => jest.fn(),
        subscribeModelCache: () => jest.fn(),
      } as unknown as AgentSessionManager;

      const { result, rerender } = renderHook(
        ({ canSwitchMode }: { canSwitchMode: boolean | null }) =>
          useAgentModePicker(manager, canSwitchMode),
        { initialProps: { canSwitchMode: null as boolean | null } }
      );
      const enabled = result.current?.disabled;
      rerender({ canSwitchMode: false });

      expect(enabled).toBe(false);
      expect(result.current?.disabled).toBe(true);
    });
  });
});
