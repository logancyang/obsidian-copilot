import { useNavigatorDrawer } from "@/agentMode/navigator/hooks/useNavigatorDrawer";
import { ChatViewEventTarget, EventTargetContext } from "@/context";
import { act, renderHook } from "@testing-library/react";
import React from "react";

function renderDrawerState(bus = new ChatViewEventTarget()) {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <EventTargetContext.Provider value={bus}>{children}</EventTargetContext.Provider>
  );
  return { bus, ...renderHook(() => useNavigatorDrawer(), { wrapper }) };
}

describe("useNavigatorDrawer", () => {
  describe("useNavigatorDrawer()", () => {
    it("starts closed, opens and closes from toggle, opens from show, and closes from close", () => {
      const { result } = renderDrawerState();
      expect(result.current.open).toBe(false);

      act(() => result.current.toggle());
      expect(result.current.open).toBe(true);
      act(() => result.current.toggle());
      expect(result.current.open).toBe(false);

      act(() => result.current.show());
      act(() => result.current.show());
      expect(result.current.open).toBe(true);
      act(() => result.current.close());
      expect(result.current.open).toBe(false);
    });

    it("opens when the Open Copilot Navigator command asks this chat view, whether the ask comes before or after the chat mounts, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1103", () => {
      const early = new ChatViewEventTarget();
      early.queueOpenNavigator();
      const mountedLate = renderDrawerState(early);
      expect(mountedLate.result.current.open).toBe(true);
      expect(early.consumePendingOpenNavigator()).toBe(false);

      const { bus, result } = renderDrawerState();
      act(() => bus.queueOpenNavigator());
      expect(result.current.open).toBe(true);
      expect(bus.consumePendingOpenNavigator()).toBe(false);
    });
  });
});
