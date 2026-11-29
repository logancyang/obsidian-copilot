import { connectInProcess } from "@/agentMode/session/host/inProcessTransport";
import { SessionHost } from "@/agentMode/session/host/SessionHost";
import { NO_COMMAND_HOST } from "@/agentMode/session/host/chatCommands";
import { NO_HOST_TABS } from "@/agentMode/session/host/testing/fakeTabsManager";
import {
  FakeHostChat,
  FakeHostChats,
  FakeHostSlice,
} from "@/agentMode/session/host/testing/fakeHostChats";
import { EMPTY_PICKER_CATALOG } from "@copilot/protocol/pickerCatalog";
import { AgentSession, type AgentTask } from "@/agentMode/session/AgentSession";
import type {
  AgentChatMessage,
  BackendProcess,
  LiveChatClient,
  LiveChatMessage,
  SessionEvent,
  SessionUpdateHandler,
} from "@/agentMode/session/types";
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

function saved(id: string, isVisible = true): AgentChatMessage {
  return { id, sender: "user", message: id, timestamp: null, isVisible };
}

let liveSessions = 0;

function liveSession(): { session: AgentSession; emit: (update: SessionEvent["update"]) => void } {
  let handler: SessionUpdateHandler | null = null;
  const backend = {
    registerSessionHandler: (_id: string, h: SessionUpdateHandler) => {
      handler = h;
      return () => {};
    },
    prompt: () => new Promise<never>(() => {}),
    isSetSessionModelSupported: () => true,
  } as unknown as BackendProcess;
  const session = new AgentSession({
    backend,
    backendSessionId: "acp-1",
    internalId: `chat-${++liveSessions}`,
    backendId: "claude",
  });
  session.completeResume(null);
  return { session, emit: (update) => handler!({ sessionId: "acp-1", update }) };
}

interface LandingFrame {
  landing: boolean;
  chatHasVisibleMessage: boolean;
}

function renderLanding(session: AgentSession): LandingFrame[] {
  const { client } = connectInProcess(
    new SessionHost(
      new FakeHostChats({ [session.internalId]: session }),
      NO_COMMAND_HOST,
      new FakeHostSlice(EMPTY_PICKER_CATALOG),
      NO_HOST_TABS
    )
  );
  const frames: LandingFrame[] = [];
  function Pane() {
    const { messages } = useAgentChatRuntimeState(session.internalId);
    frames.push({
      landing: messages.length === 0,
      chatHasVisibleMessage: session.hasUserVisibleMessages(),
    });
    return null;
  }
  render(<Pane />, { wrapper: withClient(client) });
  return frames;
}

const CONVERSATION: LandingFrame = { landing: false, chatHasVisibleMessage: true };
const LANDING: LandingFrame = { landing: true, chatHasVisibleMessage: false };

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
      const { client } = connectInProcess(
        new SessionHost(
          new FakeHostChats({ "chat-1": chat }),
          NO_COMMAND_HOST,
          new FakeHostSlice(EMPTY_PICKER_CATALOG),
          NO_HOST_TABS
        )
      );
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

    describe("whether the chat has a visible message, which picks the landing screen or the conversation", () => {
      afterEach(() => jest.useRealTimers());

      it("shows a new chat as landing on its first render", () => {
        const frames = renderLanding(liveSession().session);

        expect(frames.length).toBeGreaterThan(0);
        expect(frames).toEqual(frames.map(() => LANDING));
      });

      it("never renders the landing screen over a first message, from the send through the streamed reply", () => {
        jest.useFakeTimers();
        const { session, emit } = liveSession();
        const frames = renderLanding(session);
        const beforeSend = frames.length;

        act(() => {
          session.sendPrompt("Hi");
        });
        for (const text of ["Hel", "lo"]) {
          act(() => {
            emit({ sessionUpdate: "agent_message_chunk", content: { type: "text", text } });
            jest.runOnlyPendingTimers();
          });
        }

        const sent = frames.slice(beforeSend);
        expect(frames.slice(0, beforeSend)).toEqual(frames.slice(0, beforeSend).map(() => LANDING));
        expect(sent.length).toBeGreaterThan(2);
        expect(sent).toEqual(sent.map(() => CONVERSATION));
      });

      it("shows a chat reopened with its saved messages as a conversation from its first render", () => {
        const { session } = liveSession();
        session.loadDisplayMessages([saved("Earlier question")]);

        const frames = renderLanding(session);

        expect(frames.length).toBeGreaterThan(0);
        expect(frames).toEqual(frames.map(() => CONVERSATION));
      });

      it("shows a conversation on the first render after a shown chat loads its saved messages", () => {
        const { session } = liveSession();
        const frames = renderLanding(session);
        const beforeLoad = frames.length;

        act(() => session.loadDisplayMessages([saved("Earlier question")]));

        expect(frames.slice(0, beforeLoad)).toEqual(frames.slice(0, beforeLoad).map(() => LANDING));
        expect(frames.slice(beforeLoad)).toEqual([CONVERSATION]);
      });

      it("keeps a chat whose only messages are hidden on the landing screen", () => {
        const { session } = liveSession();
        const frames = renderLanding(session);

        act(() =>
          session.loadDisplayMessages([saved("hidden-1", false), saved("hidden-2", false)])
        );

        expect(frames).toEqual(frames.map(() => LANDING));
        expect(session.store.getMessages()).toHaveLength(2);
      });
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
