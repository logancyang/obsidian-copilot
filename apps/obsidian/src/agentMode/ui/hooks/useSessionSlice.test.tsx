import {
  SessionClientContext,
  useChatCommand,
  useClientView,
  useHostCommand,
  useHostSlice,
  useLiveChatState,
  useSessionSlice,
  useViewReader,
} from "@/agentMode/ui/hooks/useSessionSlice";
import { fakeSessionClient } from "@/agentMode/ui/testing/fakeSessionClient";
import { SessionHost } from "@/agentMode/session/host/SessionHost";
import { NO_COMMAND_HOST } from "@/agentMode/session/host/chatCommands";
import { NO_HOST_TABS } from "@/agentMode/session/host/testing/fakeTabsManager";
import {
  FakeHostChat,
  FakeHostChats,
  FakeHostSlice,
} from "@/agentMode/session/host/testing/fakeHostChats";
import type { LiveChatClient } from "@/agentMode/session/types";
import { SessionClient } from "@copilot/protocol/client";
import type { ChatCommand } from "@copilot/protocol/commands";
import type { ClientFrame } from "@copilot/protocol/frames";
import { EMPTY_PICKER_CATALOG, type PickerCatalog } from "@copilot/protocol/pickerCatalog";
import type { PlanUsage } from "@copilot/protocol/planUsage";
import type { SessionUsage } from "@copilot/protocol/sessionUsage";
import { logWarn } from "@/logger";
import { act, renderHook } from "@testing-library/react";
import * as React from "react";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));

const usage = (usedTokens: number): SessionUsage => ({ usedTokens, updatedAt: 1 });
const PLAN_USAGE: PlanUsage = {
  windows: [{ id: "weekly", label: "Weekly", percent: 4 }],
  updatedAt: 1,
};

const REJECT_PLAN: ChatCommand = { name: "resolvePlan", proposalId: "plan-1", decision: "reject" };

const CATALOG: PickerCatalog = { defaultAgent: "claude", agents: [] };
const LATER_CATALOG: PickerCatalog = { defaultAgent: "codex", agents: [] };

function withClient(client: LiveChatClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <SessionClientContext.Provider value={client}>{children}</SessionClientContext.Provider>;
  };
}

describe("useSessionSlice", () => {
  describe("useSessionSlice()", () => {
    it("returns the chat's slice from the client's replica", () => {
      const fake = fakeSessionClient({ "chat-1": { usage: usage(10), planUsage: PLAN_USAGE } });

      const { result } = renderHook(() => useSessionSlice("chat-1", "planUsage"), {
        wrapper: withClient(fake.client),
      });

      expect(result.current).toEqual(PLAN_USAGE);
    });

    it("returns the chat's slice on its very first render, so nothing paints a missing value first", () => {
      const fake = fakeSessionClient({ "chat-1": { usage: usage(10) } });
      const seen: (SessionUsage | null)[] = [];

      renderHook(
        () => {
          const value = useSessionSlice("chat-1", "usage");
          seen.push(value);
          return value;
        },
        { wrapper: withClient(fake.client) }
      );

      expect(seen[0]).toEqual(usage(10));
      expect(new Set(seen).size).toBe(1);
    });

    it("returns the new chat's slice on the first render after the chat changes", () => {
      const fake = fakeSessionClient({
        "chat-1": { usage: usage(1) },
        "chat-2": { usage: usage(2) },
      });
      const seen: (SessionUsage | null)[] = [];
      const { rerender } = renderHook(
        ({ chat }) => {
          const value = useSessionSlice(chat, "usage");
          seen.push(value);
          return value;
        },
        { initialProps: { chat: "chat-1" }, wrapper: withClient(fake.client) }
      );
      seen.length = 0;

      rerender({ chat: "chat-2" });

      expect(seen.length).toBeGreaterThan(0);
      expect(seen).toEqual(seen.map(() => usage(2)));
    });

    it("returns null for a chat the host holds no value for", () => {
      const fake = fakeSessionClient();

      const { result } = renderHook(() => useSessionSlice("chat-1", "usage"), {
        wrapper: withClient(fake.client),
      });

      expect(result.current).toBeNull();
    });

    it("returns the new value once an op changes the slice", () => {
      const fake = fakeSessionClient({ "chat-1": { usage: usage(10) } });
      const { result } = renderHook(() => useSessionSlice("chat-1", "usage"), {
        wrapper: withClient(fake.client),
      });

      act(() => fake.setState("chat-1", { usage: usage(42) }));

      expect(result.current).toEqual(usage(42));
    });

    it("does not re-render when only another slice of the chat changes", () => {
      const fake = fakeSessionClient({ "chat-1": { usage: usage(10) } });
      let renders = 0;
      renderHook(
        () => {
          renders++;
          return useSessionSlice("chat-1", "usage");
        },
        { wrapper: withClient(fake.client) }
      );
      const rendersBefore = renders;

      act(() => fake.setState("chat-1", { planUsage: PLAN_USAGE }));

      expect(renders).toBe(rendersBefore);
    });

    it("follows a new chat and releases the old one when the chat changes", () => {
      const fake = fakeSessionClient({
        "chat-1": { usage: usage(1) },
        "chat-2": { usage: usage(2) },
      });
      const { result, rerender } = renderHook(({ chat }) => useSessionSlice(chat, "usage"), {
        initialProps: { chat: "chat-1" },
        wrapper: withClient(fake.client),
      });
      expect(result.current).toEqual(usage(1));

      rerender({ chat: "chat-2" });

      expect(result.current).toEqual(usage(2));
      expect(fake.watchedLiveChats()).toEqual(["chat-2"]);
    });

    it("releases the chat when the component unmounts", () => {
      const fake = fakeSessionClient({ "chat-1": { usage: usage(1) } });
      const { unmount } = renderHook(() => useSessionSlice("chat-1", "usage"), {
        wrapper: withClient(fake.client),
      });

      unmount();

      expect(fake.watchedLiveChats()).toEqual([]);
    });

    it("throws when no session client is provided", () => {
      jest.spyOn(console, "error").mockImplementation(() => {});

      expect(() => renderHook(() => useSessionSlice("chat-1", "usage"))).toThrow(
        "useSessionSlice needs a SessionClientContext provider above it."
      );
    });
  });
  describe("useLiveChatState()", () => {
    it("returns the chat's whole state on its first render, transcript included", () => {
      const reply = {
        id: "reply-1",
        sender: "AI",
        message: "Hi",
        timestamp: null,
        isVisible: true,
      };
      const fake = fakeSessionClient({ "chat-1": { transcript: [reply], isTurnInFlight: true } });
      const seen: unknown[] = [];

      renderHook(
        () => {
          const state = useLiveChatState("chat-1");
          seen.push(state.transcript);
          return state;
        },
        { wrapper: withClient(fake.client) }
      );

      expect(seen[0]).toEqual([reply]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/611 asks the host for a newly shown chat once, however often React reads it before subscribing", () => {
      const chat = new FakeHostChat();
      chat.store.addMessage({
        id: "reply-1",
        sender: "AI",
        message: "Hi",
        timestamp: null,
        isVisible: true,
      });
      const host = new SessionHost(
        new FakeHostChats({ "chat-1": chat }),
        NO_COMMAND_HOST,
        new FakeHostSlice(EMPTY_PICKER_CATALOG),
        NO_HOST_TABS
      );
      const sent: ClientFrame["type"][] = [];
      const client: LiveChatClient = new SessionClient((frame) => {
        sent.push(frame.type);
        toHost(frame);
      });
      const toHost = host.connect((frame) => client.receive(frame)).receive;

      const { result } = renderHook(() => useLiveChatState("chat-1"), {
        wrapper: withClient(client),
      });

      expect(result.current.transcript.map((m) => m.id)).toEqual(["reply-1"]);
      expect(sent).toEqual(["subscribe", "unsubscribe", "subscribe"]);
    });

    it("returns a new state when any slice changes, the transcript included", () => {
      const fake = fakeSessionClient({ "chat-1": {} });
      const { result } = renderHook(() => useLiveChatState("chat-1"), {
        wrapper: withClient(fake.client),
      });
      const before = result.current;

      act(() => fake.setState("chat-1", { isReplyRunning: true }));

      expect(result.current).not.toBe(before);
      expect(result.current.isReplyRunning).toBe(true);
    });
  });

  describe("useHostSlice()", () => {
    it("returns the host's slice on its very first render and follows each op", () => {
      const fake = fakeSessionClient({}, { pickerCatalog: CATALOG });
      const seen: PickerCatalog[] = [];

      renderHook(
        () => {
          const value = useHostSlice("pickerCatalog");
          seen.push(value);
          return value;
        },
        { wrapper: withClient(fake.client) }
      );
      act(() => fake.setHostState({ pickerCatalog: LATER_CATALOG }));

      expect(seen[0]).toEqual(CATALOG);
      expect(seen.at(-1)).toEqual(LATER_CATALOG);
    });

    it("watches the host feed while mounted and releases it on unmount", () => {
      const fake = fakeSessionClient({}, { pickerCatalog: CATALOG });
      const { unmount } = renderHook(() => useHostSlice("pickerCatalog"), {
        wrapper: withClient(fake.client),
      });

      expect(fake.watchesHost()).toBe(true);
      unmount();
      expect(fake.watchesHost()).toBe(false);
    });

    it("throws when no session client is provided", () => {
      jest.spyOn(console, "error").mockImplementation(() => {});

      expect(() => renderHook(() => useHostSlice("pickerCatalog"))).toThrow(
        "useHostSlice needs a SessionClientContext provider above it."
      );
    });
  });
  describe("useClientView()", () => {
    it("returns the connection's view on its very first render, follows each op, and keeps the same object while nothing changed", () => {
      const fake = fakeSessionClient({}, {}, { shown: "chat-1", scopeId: "garden" });
      const seen: unknown[] = [];

      const { rerender } = renderHook(
        () => {
          const view = useClientView();
          seen.push(view);
          return view;
        },
        { wrapper: withClient(fake.client) }
      );
      rerender();
      act(() => fake.setView({ shown: "chat-2" }));

      expect(seen[0]).toEqual({ shown: "chat-1", scopeId: "garden" });
      expect(seen[1]).toBe(seen[0]);
      expect(seen.at(-1)).toEqual({ shown: "chat-2", scopeId: "garden" });
    });

    it("watches the view while mounted and releases it on unmount", () => {
      const fake = fakeSessionClient({}, {}, { shown: "chat-1" });
      const { unmount } = renderHook(() => useClientView(), { wrapper: withClient(fake.client) });

      expect(fake.client.getView()?.shown).toBe("chat-1");
      unmount();
      expect(fake.client.getView()).toBeNull();
    });
  });

  describe("useViewReader()", () => {
    it("reads the view the client holds at call time, and an empty view while nothing watches it", () => {
      const fake = fakeSessionClient({}, {}, { shown: "chat-1" });
      const { result } = renderHook(() => useViewReader(), { wrapper: withClient(fake.client) });
      expect(result.current()).toEqual({ shown: null, scopeId: "__global__" });

      const release = fake.client.watchView();
      act(() => fake.setView({ shown: "chat-2" }));

      expect(result.current()).toEqual({ shown: "chat-2", scopeId: "__global__" });
      release();
    });
  });

  describe("useChatCommand()", () => {
    beforeEach(() => jest.clearAllMocks());

    it("sends a command to the hook's live chat through the client and settles with its result", async () => {
      const fake = fakeSessionClient();
      const { result } = renderHook(() => useChatCommand("chat-1"), {
        wrapper: withClient(fake.client),
      });

      const outcome = await result.current(REJECT_PLAN);

      expect(outcome).toEqual({ ok: true });
      expect(fake.commands).toEqual([{ liveChatId: "chat-1", command: REJECT_PLAN }]);
      expect(logWarn).not.toHaveBeenCalled();
    });

    it("logs a refused command with its name, code and reason, and still hands the refusal back", async () => {
      const fake = fakeSessionClient();
      fake.answerCommands(() => ({ ok: false, code: "not_pending", message: "Already decided." }));
      const { result } = renderHook(() => useChatCommand("chat-1"), {
        wrapper: withClient(fake.client),
      });

      const outcome = await result.current(REJECT_PLAN);

      expect(outcome).toMatchObject({ ok: false, code: "not_pending" });
      expect(logWarn).toHaveBeenCalledWith(
        "[AgentMode] resolvePlan refused (not_pending): Already decided."
      );
    });

    it("keeps the same send function across renders of the same chat, and a new one for another chat", () => {
      const fake = fakeSessionClient();
      const { result, rerender } = renderHook(({ id }) => useChatCommand(id), {
        wrapper: withClient(fake.client),
        initialProps: { id: "chat-1" },
      });
      const first = result.current;

      rerender({ id: "chat-1" });
      expect(result.current).toBe(first);
      rerender({ id: "chat-2" });
      expect(result.current).not.toBe(first);
    });
  });

  describe("useHostCommand()", () => {
    beforeEach(() => jest.clearAllMocks());

    it("sends a host command through the client and settles with its result", async () => {
      const fake = fakeSessionClient();
      const { result } = renderHook(() => useHostCommand(), { wrapper: withClient(fake.client) });

      const outcome = await result.current({ name: "closeTab", liveChatId: "chat-1" });

      expect(outcome).toEqual({ ok: true });
      expect(fake.hostCommands).toEqual([{ name: "closeTab", liveChatId: "chat-1" }]);
      expect(logWarn).not.toHaveBeenCalled();
    });

    it("logs a refused host command with its name, code and reason, and still hands the refusal back", async () => {
      const fake = fakeSessionClient();
      fake.answerHostCommands(() => ({
        ok: false,
        code: "failed",
        message: "The host could not start a chat.",
      }));
      const { result } = renderHook(() => useHostCommand(), { wrapper: withClient(fake.client) });

      const outcome = await result.current({ name: "createChat" });

      expect(outcome).toMatchObject({ ok: false, code: "failed" });
      expect(logWarn).toHaveBeenCalledWith(
        "[AgentMode] createChat refused (failed): The host could not start a chat."
      );
    });

    it("throws when no session client is provided", () => {
      expect(() => renderHook(() => useHostCommand())).toThrow(
        "useHostCommand needs a SessionClientContext provider above it."
      );
    });
  });
});
