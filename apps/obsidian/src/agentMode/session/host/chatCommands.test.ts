import { runChatCommand } from "@/agentMode/session/host/chatCommands";
import { fakeCommandChat } from "@/agentMode/session/host/testing/fakeCommandChat";
import { writePermissionRequest } from "@/agentMode/session/testing/permissionPrompts";
import type { AskUserQuestionPrompt, CurrentPlan } from "@/agentMode/session/types";
import { logError } from "@/logger";
import type { ChatCommand } from "@copilot/protocol/commands";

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

const REJECT_PLAN: ChatCommand = { name: "resolvePlan", proposalId: "plan-1", decision: "reject" };

const NOT_PENDING = { ok: false, code: "not_pending" };
const INVALID = { ok: false, code: "invalid" };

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
});
