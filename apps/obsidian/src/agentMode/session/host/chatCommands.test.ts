import {
  defineChatExtension,
  INVALID_CARD_ARGS,
  type ChatStateKey,
} from "@/agentMode/session/chatExtension";
import { actOnChatCard, runChatCommand } from "@/agentMode/session/host/chatCommands";
import { fakeCommandChat } from "@/agentMode/session/host/testing/fakeCommandChat";
import { fakeChat } from "@/agentMode/session/testing/fakeChat";
import { writePermissionRequest } from "@/agentMode/session/testing/permissionPrompts";
import type { AskUserQuestionPrompt, CurrentPlan } from "@/agentMode/session/types";
import { logError } from "@/logger";
import type { ChatCommand } from "@copilot/protocol/commands";
import type { AgentTask } from "@copilot/protocol/tasks";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));

const QUESTION: AskUserQuestionPrompt = {
  sessionId: "acp-1",
  requestId: "q-1",
  questions: [
    { question: "Which tone?", options: [{ label: "Warm" }, { label: "Plain" }] },
    { question: "Length?", answerKey: "length", options: [{ label: "Short" }] },
  ],
};

const PENDING_PLAN: CurrentPlan = {
  id: "plan-1",
  revision: 1,
  body: "# Plan",
  title: "Plan",
  permissionGated: true,
  pendingToolCallId: "plan-call",
  decision: "pending",
};

function task(taskId: string, status: AgentTask["status"]): AgentTask {
  return { taskId, toolCallId: `call-${taskId}`, kind: "command", description: "Build", status };
}

const COUNTER: ChatStateKey<number> = Object.freeze({ id: "counter", initial: 0 });

const COUNTER_CARD = defineChatExtension({
  key: COUNTER,
  actions: {
    add: (count, args) => {
      const by = (args as { by?: unknown } | null)?.by;
      return typeof by === "number" ? count + by : INVALID_CARD_ARGS;
    },
  },
});

const REJECT_PLAN: ChatCommand = { name: "resolvePlan", proposalId: "plan-1", decision: "reject" };

const NOT_PENDING = { ok: false, code: "not_pending" };
const INVALID = { ok: false, code: "invalid" };
const UNSUPPORTED = { ok: false, code: "unsupported" };

describe("chatCommands", () => {
  describe("runChatCommand()", () => {
    it("refuses a command for a chat that is not open as unknown_chat", async () => {
      await expect(runChatCommand(null, REJECT_PLAN)).resolves.toMatchObject({
        ok: false,
        code: "unknown_chat",
      });
    });

    it("answers a pending permission request with an option it offers", async () => {
      const { chat } = fakeCommandChat({ permissions: [writePermissionRequest()] });

      const result = await runChatCommand(chat, {
        name: "resolvePermission",
        toolCallId: "tc-write",
        optionId: "allow_once",
      });

      expect(result).toEqual({ ok: true });
      expect(chat.resolveToolPermission).toHaveBeenCalledWith("tc-write", "allow_once");
    });

    it("refuses a permission request that is no longer pending as not_pending, answering nothing", async () => {
      const { chat } = fakeCommandChat();

      const result = await runChatCommand(chat, {
        name: "resolvePermission",
        toolCallId: "tc-write",
        optionId: "allow_once",
      });

      expect(result).toMatchObject(NOT_PENDING);
      expect(chat.resolveToolPermission).not.toHaveBeenCalled();
    });

    it("refuses an option the permission request does not offer as invalid, answering nothing", async () => {
      const { chat } = fakeCommandChat({ permissions: [writePermissionRequest()] });

      const result = await runChatCommand(chat, {
        name: "resolvePermission",
        toolCallId: "tc-write",
        optionId: "allow_always",
      });

      expect(result).toMatchObject(INVALID);
      expect(chat.resolveToolPermission).not.toHaveBeenCalled();
    });

    it("answers a pending question with answers for its own keys, or with none to cancel it", async () => {
      const { chat } = fakeCommandChat({ questions: [QUESTION] });
      const answers = { "Which tone?": "Warm", length: "Short" };

      const answered = await runChatCommand(chat, {
        name: "answerQuestion",
        requestId: "q-1",
        answers,
      });
      const cancelled = await runChatCommand(chat, {
        name: "answerQuestion",
        requestId: "q-1",
        answers: {},
      });

      expect([answered, cancelled]).toEqual([{ ok: true }, { ok: true }]);
      expect(chat.resolveAskUserQuestion.mock.calls).toEqual([
        ["q-1", answers],
        ["q-1", {}],
      ]);
    });

    it("refuses a question that is no longer pending as not_pending, answering nothing", async () => {
      const { chat } = fakeCommandChat();

      const result = await runChatCommand(chat, {
        name: "answerQuestion",
        requestId: "q-1",
        answers: {},
      });

      expect(result).toMatchObject(NOT_PENDING);
      expect(chat.resolveAskUserQuestion).not.toHaveBeenCalled();
    });

    it.each([
      ["a key the question does not ask", { Mood: "Warm" }],
      ["an answer that is not text", { length: 3 }],
      ["answers that are not a record", ["Warm"]],
    ])("refuses answers with %s as invalid, answering nothing", async (_case, answers) => {
      const { chat } = fakeCommandChat({ questions: [QUESTION] });

      const result = await runChatCommand(chat, {
        name: "answerQuestion",
        requestId: "q-1",
        answers: answers as never,
      });

      expect(result).toMatchObject(INVALID);
      expect(chat.resolveAskUserQuestion).not.toHaveBeenCalled();
    });

    it("decides a plan waiting on its permission through the chat's plan decision and answers once that finishes", async () => {
      const { chat } = fakeCommandChat({ plan: PENDING_PLAN, planPermission: true });
      let finish = () => {};
      chat.resolvePlanProposal.mockImplementation(
        () => new Promise<undefined>((resolve) => (finish = () => resolve(undefined)))
      );
      const settled = jest.fn();

      const result = runChatCommand(chat, {
        name: "resolvePlan",
        proposalId: "plan-1",
        decision: "feedback",
        feedbackText: "Shorter",
      }).then(settled);
      expect(chat.resolvePlanProposal).toHaveBeenCalledWith("plan-1", "feedback", "Shorter");
      expect(settled).not.toHaveBeenCalled();
      finish();
      await result;

      expect(settled).toHaveBeenCalledWith({ ok: true });
    });

    it.each([
      [
        "another plan is current",
        { plan: { ...PENDING_PLAN, id: "plan-2" }, planPermission: true },
      ],
      [
        "the plan was decided",
        { plan: { ...PENDING_PLAN, decision: "rejected" }, planPermission: true },
      ],
      ["its permission request has not arrived", { plan: PENDING_PLAN, planPermission: false }],
      ["no plan is current", { plan: null, planPermission: true }],
    ] as const)(
      "refuses a plan decision as not_pending when %s, deciding nothing",
      async (_case, state) => {
        const { chat } = fakeCommandChat(state);

        const result = await runChatCommand(chat, {
          name: "resolvePlan",
          proposalId: "plan-1",
          decision: "reject",
        });

        expect(result).toMatchObject(NOT_PENDING);
        expect(chat.resolvePlanProposal).not.toHaveBeenCalled();
      }
    );

    it.each([
      ["an unknown decision", { decision: "maybe" }],
      ["feedback that is not text", { decision: "feedback", feedbackText: 7 }],
    ])("refuses a plan decision with %s as invalid, deciding nothing", async (_case, fields) => {
      const { chat } = fakeCommandChat({ plan: PENDING_PLAN, planPermission: true });

      const result = await runChatCommand(chat, {
        name: "resolvePlan",
        proposalId: "plan-1",
        ...fields,
      } as never);

      expect(result).toMatchObject(INVALID);
      expect(chat.resolvePlanProposal).not.toHaveBeenCalled();
    });

    it("stops a running background task", async () => {
      const { chat } = fakeCommandChat({ tasks: [task("task-1", "running")] });

      const result = await runChatCommand(chat, { name: "stopTask", taskId: "task-1" });

      expect(result).toEqual({ ok: true });
      expect(chat.stopTask).toHaveBeenCalledWith("task-1");
    });

    it("refuses to stop a task when the agent cannot stop tasks as unsupported", async () => {
      const { chat } = fakeCommandChat({ canStopTasks: false, tasks: [task("task-1", "running")] });

      const result = await runChatCommand(chat, { name: "stopTask", taskId: "task-1" });

      expect(result).toMatchObject(UNSUPPORTED);
      expect(chat.stopTask).not.toHaveBeenCalled();
    });

    it.each([
      ["has ended", [task("task-1", "completed")]],
      ["is unknown", [task("task-2", "running")]],
    ])("refuses to stop a task that %s as not_pending", async (_case, tasks) => {
      const { chat } = fakeCommandChat({ tasks });

      const result = await runChatCommand(chat, { name: "stopTask", taskId: "task-1" });

      expect(result).toMatchObject(NOT_PENDING);
      expect(chat.stopTask).not.toHaveBeenCalled();
    });

    it("withdraws a message waiting in the agent's queue", async () => {
      const { chat } = fakeCommandChat({ queued: [{ id: "p-1", text: "Also check the intro" }] });

      const result = await runChatCommand(chat, { name: "withdrawMessage", promptId: "p-1" });

      expect(result).toEqual({ ok: true });
      expect(chat.withdrawMessage).toHaveBeenCalledWith("p-1");
    });

    it("refuses to withdraw a message when the agent cannot withdraw as unsupported", async () => {
      const { chat } = fakeCommandChat({
        canWithdraw: false,
        queued: [{ id: "p-1", text: "Also check the intro" }],
      });

      const result = await runChatCommand(chat, { name: "withdrawMessage", promptId: "p-1" });

      expect(result).toMatchObject(UNSUPPORTED);
      expect(chat.withdrawMessage).not.toHaveBeenCalled();
    });

    it("refuses to withdraw a message that is no longer waiting as not_pending", async () => {
      const { chat } = fakeCommandChat();

      const result = await runChatCommand(chat, { name: "withdrawMessage", promptId: "p-1" });

      expect(result).toMatchObject(NOT_PENDING);
      expect(chat.withdrawMessage).not.toHaveBeenCalled();
    });

    it("sends the waiting messages now and answers once the chat has done so", async () => {
      const { chat } = fakeCommandChat();

      const result = await runChatCommand(chat, { name: "sendWaitingNow" });

      expect(result).toEqual({ ok: true });
      expect(chat.sendWaitingNow).toHaveBeenCalledTimes(1);
    });

    it("runs a chat card's action", async () => {
      const { chat, cards } = fakeCommandChat();

      const result = await runChatCommand(
        chat,
        { name: "actOnChatCard", cardKey: "counter", action: "add", args: { by: 2 } },
        [COUNTER_CARD]
      );

      expect(result).toEqual({ ok: true });
      expect(cards.readChatState(COUNTER)).toBe(2);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/611 reports a chat method that throws as failed without the error's text, which stays in the host's log", async () => {
      const { chat } = fakeCommandChat({ plan: PENDING_PLAN, planPermission: true });
      const error = new Error("ENOENT: no such file '/Users/someone/vault/Plan.md'");
      chat.resolvePlanProposal.mockRejectedValue(error);

      const result = await runChatCommand(chat, REJECT_PLAN);

      expect(result).toEqual({
        ok: false,
        code: "failed",
        message: "The host could not run this command.",
      });
      expect(logError).toHaveBeenCalledWith("[AgentMode] resolvePlan failed", error);
    });

    it("refuses a command name it does not know as invalid", async () => {
      const { chat } = fakeCommandChat();

      await expect(runChatCommand(chat, { name: "deleteChat" } as never)).resolves.toMatchObject(
        INVALID
      );
    });

    it.each([null, undefined])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/611 answers a frame whose command is %p with one invalid result instead of leaving its sender waiting",
      async (command) => {
        const { chat } = fakeCommandChat();

        await expect(runChatCommand(chat, command as never)).resolves.toMatchObject(INVALID);
      }
    );
  });

  describe("actOnChatCard()", () => {
    it("runs the card kind's named action on the chat's card state with the plain arguments", () => {
      const chat = fakeChat();

      const result = actOnChatCard(chat, { cardKey: "counter", action: "add", args: { by: 3 } }, [
        COUNTER_CARD,
      ]);

      expect(result).toEqual({ ok: true });
      expect(chat.readChatState(COUNTER)).toBe(3);
    });

    it.each([
      ["an unknown card key", { cardKey: "poll", action: "add", args: { by: 1 } }],
      ["an unknown action", { cardKey: "counter", action: "reset", args: undefined }],
      ["an action name only its prototype has", { cardKey: "counter", action: "toString" }],
      ["the prototype's own key as an action", { cardKey: "counter", action: "__proto__" }],
      ["the constructor as an action", { cardKey: "counter", action: "constructor" }],
      ["an action that is not text", { cardKey: "counter", action: 1 as unknown as string }],
      ["a card key that is not text", { cardKey: null as unknown as string, action: "add" }],
      [
        "arguments the card kind's action refuses",
        { cardKey: "counter", action: "add", args: { by: "1" } },
      ],
    ])("refuses %s as invalid and changes nothing", (_case, command) => {
      const chat = fakeChat();
      const before = chat.states;

      const result = actOnChatCard(chat, command, [COUNTER_CARD]);

      expect(result).toMatchObject(INVALID);
      expect(chat.states).toBe(before);
    });
  });
});
