import { AgentChatUIState } from "@/agentMode/session/AgentChatUIState";
import { AgentSession } from "@/agentMode/session/AgentSession";
import type { BackendDescriptor } from "@/agentMode/session/descriptor";
import type { BackendProcess, SessionEvent, SessionUpdateHandler } from "@/agentMode/session/types";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));
jest.mock("@/settings/model", () => ({
  getSettings: jest.fn().mockReturnValue({ agentMode: {} }),
}));

describe("AgentChatUIState", () => {
  function liveChat(descriptor: Partial<BackendDescriptor>, extra: Partial<BackendProcess> = {}) {
    let handler: SessionUpdateHandler | undefined;
    const backend = {
      isRunning: () => true,
      onExit: () => () => undefined,
      registerSessionHandler: (_id: string, h: SessionUpdateHandler) => {
        handler = h;
        return () => undefined;
      },
      prompt: async () => undefined,
      ...extra,
    } as unknown as BackendProcess;
    const session = new AgentSession({
      backend,
      backendSessionId: "claude-session",
      internalId: "live",
      backendId: "claude",
      getDescriptor: () => descriptor as BackendDescriptor,
    });
    session.completeResume(null);
    const chat = new AgentChatUIState(session);
    const emit = (update: SessionEvent["update"], taskToolCallId?: string) =>
      handler!({ sessionId: "claude-session", update, taskToolCallId });
    return Object.assign(chat, { emit });
  }

  describe("acceptsMidTurnMessages()", () => {
    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 follows the backend's mid-turn delivery capability", () => {
      expect(liveChat({ midTurnDelivery: true }).acceptsMidTurnMessages()).toBe(true);
      expect(liveChat({}).acceptsMidTurnMessages()).toBe(false);
    });
  });

  describe("getTaskMessages()", () => {
    it("returns a task's own messages and notifies the UI as they grow (https://github.com/Brevilabs/obsidian-copilot-private/issues/749)", () => {
      const chat = liveChat({});
      chat.emit({
        sessionUpdate: "task_started",
        taskId: "task-1",
        toolCallId: "call-1",
        kind: "subagent",
        description: "Count words",
      });
      const listener = jest.fn();
      chat.subscribe(listener);

      chat.emit(
        { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "9 words." } },
        "call-1"
      );

      expect(chat.getTaskMessages("call-1")[0].parts).toEqual([{ kind: "text", text: "9 words." }]);
      expect(listener).toHaveBeenCalled();
    });
  });
});
