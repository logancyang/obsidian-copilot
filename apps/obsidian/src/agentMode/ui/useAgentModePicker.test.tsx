import { act, renderHook } from "@testing-library/react";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import { fakeSessionClient } from "@/agentMode/ui/testing/fakeSessionClient";
import type { ChatModeState } from "@copilot/protocol/session";
import React from "react";
import { useAgentModePicker } from "./useAgentModePicker";

jest.mock("obsidian", () => ({
  Notice: jest.fn(),
  Modal: class {},
  App: class {},
}));

function modes(current: "default" | "plan"): ChatModeState {
  return {
    current,
    options: [
      { label: "Default", value: "default" },
      { label: "Plan", value: "plan" },
    ],
  };
}

describe("useAgentModePicker", () => {
  describe("useAgentModePicker()", () => {
    it("shows the chat's current mode from the session client, follows its changes, and asks that chat to switch", () => {
      const fake = fakeSessionClient({ "chat-1": { mode: modes("default") } });
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <SessionClientContext.Provider value={fake.client}>
          {children}
        </SessionClientContext.Provider>
      );
      const { result } = renderHook(() => useAgentModePicker("chat-1"), { wrapper });
      const before = result.current?.value;

      act(() => fake.setState("chat-1", { mode: modes("plan") }));
      act(() => result.current?.onChange("default"));

      expect(before).toBe("default");
      expect(result.current?.value).toBe("plan");
      expect(result.current?.options.map((option) => option.label)).toEqual(["Default", "Plan"]);
      expect(fake.commands).toEqual([
        { liveChatId: "chat-1", command: { name: "selectMode", mode: "default" } },
      ]);
    });

    it("disables the picker once the chat reports it cannot switch mode", () => {
      const fake = fakeSessionClient({ "chat-1": { mode: modes("default"), canSwitchMode: null } });
      const wrapper = ({ children }: { children: React.ReactNode }) => (
        <SessionClientContext.Provider value={fake.client}>
          {children}
        </SessionClientContext.Provider>
      );
      const { result } = renderHook(() => useAgentModePicker("chat-1"), { wrapper });
      const enabled = result.current?.disabled;

      act(() => fake.setState("chat-1", { canSwitchMode: false }));

      expect(enabled).toBe(false);
      expect(result.current?.disabled).toBe(true);
    });
  });
});
