import { connectInProcess } from "@/agentMode/session/host/inProcessTransport";
import { SessionHost } from "@/agentMode/session/host/SessionHost";
import { FakeHostChat, FakeHostChats } from "@/agentMode/session/host/testing/fakeHostChats";
import type { AgentTask } from "@/agentMode/session/AgentSession";
import type { LiveChatClient, LiveChatMessage } from "@/agentMode/session/types";
import { useAgentChatRuntimeState } from "@/agentMode/ui/hooks/useAgentChatRuntimeState";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import { fakeSessionClient } from "@/agentMode/ui/testing/fakeSessionClient";
import { act, render, renderHook } from "@testing-library/react";
import React, { memo } from "react";

const RUNNING_TASK: AgentTask = {
  taskId: "task-1",
  toolCallId: "call-1",
  kind: "subagent",
  description: "Count words",
  status: "running",
};

function msg(id: string, isVisible = true): LiveChatMessage {
  return { id, sender: "AI", message: id, timestamp: null, isVisible };
}

function withClient(client: LiveChatClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <SessionClientContext.Provider value={client}>{children}</SessionClientContext.Provider>;
  };
}

describe("useAgentChatRuntimeState", () => {
  describe("useAgentChatRuntimeState()", () => {
    it("returns the chat's messages, prompts, plan and flags from the client's replica", () => {
      const fake = fakeSessionClient({
        "chat-1": { transcript: [msg("a")], isStarting: true, tasks: [RUNNING_TASK] },
      });

      const { result } = renderHook(() => useAgentChatRuntimeState("chat-1"), {
        wrapper: withClient(fake.client),
      });

      expect(result.current.messages).toEqual([msg("a")]);
      expect(result.current.isStarting).toBe(true);
      expect(result.current.isTurnInFlight).toBe(false);
      expect(result.current.hasPendingPlanPermission).toBe(false);
      expect(result.current.currentPlan).toBeNull();
      expect(result.current.pendingToolPermissions).toEqual([]);
      expect(result.current.tasks).toEqual([RUNNING_TASK]);
    });

    it("lists only the visible messages, and the same list until the transcript changes", () => {
      const fake = fakeSessionClient({
        "chat-1": { transcript: [msg("a"), msg("hidden", false)] },
      });
      const { result, rerender } = renderHook(() => useAgentChatRuntimeState("chat-1"), {
        wrapper: withClient(fake.client),
      });
      const first = result.current.messages;

      rerender();

      expect(first).toEqual([msg("a")]);
      expect(result.current.messages).toBe(first);
    });

    it("shows an externally started plan implementation as running until the turn finishes (https://github.com/Brevilabs/obsidian-copilot-private/issues/41)", () => {
      const fake = fakeSessionClient({ "chat-1": {} });
      const { result } = renderHook(() => useAgentChatRuntimeState("chat-1"), {
        wrapper: withClient(fake.client),
      });

      act(() => fake.setState("chat-1", { isTurnInFlight: true }));
      expect(result.current.isTurnInFlight).toBe(true);

      act(() => fake.setState("chat-1", { isTurnInFlight: false }));
      expect(result.current.isTurnInFlight).toBe(false);
    });

    it("picks up a feature's chat state the moment the host sends it", () => {
      const fake = fakeSessionClient({ "chat-1": {} });
      const { result } = renderHook(() => useAgentChatRuntimeState("chat-1"), {
        wrapper: withClient(fake.client),
      });
      const states = { "feedback-offer": { status: "open" } };

      act(() => fake.setState("chat-1", { chatStates: states }));

      expect(result.current.chatStates).toBe(states);
    });

    it("renders a chat's messages on its first render, and the next chat's on the first render after the chat changes", () => {
      const fake = fakeSessionClient({
        "chat-1": { transcript: [msg("one")] },
        "chat-2": { transcript: [msg("two-a"), msg("two-b")] },
      });
      const seen: string[][] = [];
      const { rerender } = renderHook(
        ({ chat }) => {
          const { messages } = useAgentChatRuntimeState(chat);
          seen.push(messages.map((m) => m.id));
        },
        { initialProps: { chat: "chat-1" }, wrapper: withClient(fake.client) }
      );
      expect(seen[0]).toEqual(["one"]);
      seen.length = 0;

      rerender({ chat: "chat-2" });

      expect(seen.length).toBeGreaterThan(0);
      expect(seen).toEqual(seen.map(() => ["two-a", "two-b"]));
    });

    it("keeps every earlier message row from re-rendering while the last reply streams through the host", () => {
      const chat = new FakeHostChat();
      for (let i = 0; i < 3; i++) {
        chat.store.addMessage({
          id: `m-${i}`,
          message: "",
          sender: "AI",
          timestamp: null,
          isVisible: true,
          parts: [],
        });
      }
      const client = connectInProcess(new SessionHost(new FakeHostChats({ "chat-1": chat })));
      const rowRenders = new Map<string, number>();
      const Row = memo(function Row({ message }: { message: LiveChatMessage }) {
        rowRenders.set(message.id, (rowRenders.get(message.id) ?? 0) + 1);
        return <div>{message.message}</div>;
      });
      function Pane() {
        const { messages } = useAgentChatRuntimeState("chat-1");
        return (
          <>
            {messages.map((message) => (
              <Row key={message.id} message={message} />
            ))}
          </>
        );
      }
      const { container } = render(<Pane />, { wrapper: withClient(client) });
      rowRenders.clear();

      for (const chunk of ["Hel", "lo", " there"]) {
        act(() => {
          chat.store.appendAgentText("m-2", chunk);
          chat.notify();
        });
      }

      expect(container.textContent).toBe("Hello there");
      expect(rowRenders).toEqual(new Map([["m-2", 3]]));
    });

    it("releases the previous chat on a chat change and the last chat on unmount", () => {
      const fake = fakeSessionClient({ "chat-1": {}, "chat-2": {} });
      const { rerender, unmount } = renderHook(({ chat }) => useAgentChatRuntimeState(chat), {
        initialProps: { chat: "chat-1" },
        wrapper: withClient(fake.client),
      });
      expect(fake.watchedLiveChats()).toEqual(["chat-1"]);

      rerender({ chat: "chat-2" });
      expect(fake.watchedLiveChats()).toEqual(["chat-2"]);

      unmount();
      expect(fake.watchedLiveChats()).toEqual([]);
    });
  });
});
