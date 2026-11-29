import type { AgentChatMessage } from "@/agentMode/session/types";
import { useTaskMessages } from "@/agentMode/ui/hooks/useTaskMessages";
import { act, renderHook } from "@testing-library/react";

const ISSUE_611 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/611";

function message(id: string): AgentChatMessage {
  return { id, sender: "AI", message: id, isVisible: true } as unknown as AgentChatMessage;
}

function fakeTaskBackend(initial: Record<string, readonly AgentChatMessage[]> = {}) {
  const listeners = new Set<() => void>();
  const tasks = new Map(Object.entries(initial));
  const backend = {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getTaskMessages: (toolCallId: string) => tasks.get(toolCallId) ?? [],
  };
  const setTask = (toolCallId: string, messages: readonly AgentChatMessage[]) => {
    tasks.set(toolCallId, messages);
    listeners.forEach((listener) => listener());
  };
  return { backend, setTask, listeners };
}

describe("useTaskMessages", () => {
  describe("useTaskMessages()", () => {
    it("returns the open task's messages from the backend", () => {
      const first = [message("t1-a")];
      const { backend } = fakeTaskBackend({ t1: first });
      const { result } = renderHook(() => useTaskMessages(backend, "t1"));
      expect(result.current).toBe(first);
    });

    it("returns the same frozen empty list on every render while no task is open", () => {
      const { backend } = fakeTaskBackend({ t1: [message("t1-a")] });
      const { result, rerender } = renderHook(() => useTaskMessages(backend, undefined));
      const empty = result.current;
      rerender();
      expect(empty).toEqual([]);
      expect(Object.isFrozen(empty)).toBe(true);
      expect(result.current).toBe(empty);
    });

    it(`shows new task output that arrives without a chat change (${ISSUE_611})`, () => {
      const { backend, setTask } = fakeTaskBackend({ t1: [message("t1-a")] });
      const { result } = renderHook(() => useTaskMessages(backend, "t1"));
      const next = [message("t1-a"), message("t1-b")];
      act(() => setTask("t1", next));
      expect(result.current).toBe(next);
    });

    it("follows the newly opened task when the task id changes", () => {
      const second = [message("t2-a")];
      const { backend } = fakeTaskBackend({ t1: [message("t1-a")], t2: second });
      const { result, rerender } = renderHook(
        ({ id }: { id: string | undefined }) => useTaskMessages(backend, id),
        { initialProps: { id: "t1" } }
      );
      rerender({ id: "t2" });
      expect(result.current).toBe(second);
    });

    it("moves its subscription to a new backend and reads the task from it", () => {
      const oldBackend = fakeTaskBackend({ t1: [message("old")] });
      const fresh = [message("new")];
      const newBackend = fakeTaskBackend({ t1: fresh });
      const { result, rerender } = renderHook(({ backend }) => useTaskMessages(backend, "t1"), {
        initialProps: { backend: oldBackend.backend },
      });
      rerender({ backend: newBackend.backend });
      expect(result.current).toBe(fresh);
      expect(oldBackend.listeners.size).toBe(0);
      expect(newBackend.listeners.size).toBe(1);
    });

    it("releases its backend subscription when unmounted", () => {
      const { backend, listeners } = fakeTaskBackend({ t1: [message("t1-a")] });
      const { unmount } = renderHook(() => useTaskMessages(backend, "t1"));
      expect(listeners.size).toBe(1);
      unmount();
      expect(listeners.size).toBe(0);
    });
  });
});
