import {
  defineChatExtension,
  INVALID_CARD_ARGS,
  type ChatStateKey,
} from "@/agentMode/session/chatExtension";
import {
  actOnChatCard,
  NO_COMMAND_HOST,
  runChatCommand,
} from "@/agentMode/session/host/chatCommands";
import { FakeHostChat } from "@/agentMode/session/host/testing/fakeHostChats";
import { fakeChat } from "@/agentMode/session/testing/fakeChat";
import { writePermissionRequest } from "@/agentMode/session/testing/permissionPrompts";
import type {
  AskUserQuestionPrompt,
  CurrentPlan,
  LiveChatCommand,
} from "@/agentMode/session/types";
import { logError } from "@/logger";
import type { PickerAgent } from "@copilot/protocol/pickerCatalog";
import type { AgentTask } from "@copilot/protocol/tasks";
import { TFile } from "obsidian";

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

const PLAN_WAITING = { currentPlan: PENDING_PLAN, pendingPlanPermission: true };

const REJECT_PLAN: LiveChatCommand = {
  name: "resolvePlan",
  proposalId: "plan-1",
  decision: "reject",
};

const IMAGE = { type: "image", mimeType: "image/png", data: "AQID" } as const;

const makeNote = (path: string): TFile =>
  new (TFile as unknown as new (path: string) => TFile)(path);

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

    it.each<LiveChatCommand>([
      { name: "send", text: "Hi" },
      { name: "cancel" },
      { name: "takeWithdrawnPrompts" },
      { name: "selectModel", baseModelId: "sonnet" },
      { name: "selectMode", mode: "plan" },
      { name: "switchAgent", backendId: "codex", baseModelId: "gpt-5", effort: null },
    ])("refuses $name for a chat that is not open as unknown_chat", async (command) => {
      await expect(runChatCommand(null, command)).resolves.toMatchObject({
        ok: false,
        code: "unknown_chat",
      });
    });

    it("sends a message to the chat with each note turned back into the vault file at its path, keeping a note the vault no longer has under the path it was attached with (https://github.com/Brevilabs/obsidian-copilot-private/issues/612), and answers once that message's turn ends", async () => {
      const chat = new FakeHostChat();
      let endTurn = () => {};
      chat.sendPrompt.mockReturnValue({
        userMessageId: "user-1",
        turn: new Promise((resolve) => (endTurn = () => resolve("end_turn"))),
      });
      const plan = makeNote("Projects/Plan.md");
      const findNote = (path: string) => (path === plan.path ? plan : null);
      const settled = jest.fn();

      const result = runChatCommand(
        chat,
        {
          name: "send",
          text: "Summarize these",
          context: {
            notes: [
              { path: "Projects/Plan.md", basename: "Plan" },
              { path: "Gone.md", basename: "Gone" },
            ],
            urls: [],
            folders: ["Research"],
          },
          promptContent: [IMAGE],
        },
        { ...NO_COMMAND_HOST, findNote }
      ).then(settled);
      expect(chat.sendPrompt).toHaveBeenCalledWith(
        "Summarize these",
        { notes: [plan, { path: "Gone.md", basename: "Gone" }], urls: [], folders: ["Research"] },
        [IMAGE]
      );
      expect(chat.sendPrompt.mock.calls[0][1]?.notes[0]).toBe(plan);
      expect(settled).not.toHaveBeenCalled();
      endTurn();
      await result;

      expect(settled).toHaveBeenCalledWith({ ok: true });
    });

    it("answers a sent message whose turn fails as sent, leaving the failure in the host's log", async () => {
      const chat = new FakeHostChat();
      const error = new Error("ACP transport closed");
      chat.sendPrompt.mockReturnValue({ userMessageId: "user-1", turn: Promise.reject(error) });

      const result = await runChatCommand(chat, { name: "send", text: "Hi" });

      expect(result).toEqual({ ok: true });
      expect(logError).toHaveBeenCalledWith("[AgentMode] turn failed", error);
    });

    it("refuses a message whose text is not text as invalid, sending nothing", async () => {
      const chat = new FakeHostChat();

      const result = await runChatCommand(chat, { name: "send", text: 42 } as never);

      expect(result).toMatchObject(INVALID);
      expect(chat.sendPrompt).not.toHaveBeenCalled();
    });

    it("stops the chat's running reply and answers once the chat has", async () => {
      const chat = new FakeHostChat();

      const result = await runChatCommand(chat, { name: "cancel" });

      expect(result).toEqual({ ok: true });
      expect(chat.cancel).toHaveBeenCalledWith();
    });

    it("hands over the messages the agent withdrew before reading them", async () => {
      const chat = new FakeHostChat();
      const withdrawn = [{ id: "p-1", text: "Also check the intro" }];
      chat.takeWithdrawnPrompts.mockReturnValue(withdrawn);

      const result = await runChatCommand(chat, { name: "takeWithdrawnPrompts" });

      expect(result).toEqual({ ok: true, withdrawnPrompts: withdrawn });
    });

    it.each([
      [
        "send",
        (chat: FakeHostChat, error: Error) =>
          chat.sendPrompt.mockImplementation(() => {
            throw error;
          }),
      ],
      ["cancel", (chat: FakeHostChat, error: Error) => chat.cancel.mockRejectedValue(error)],
      [
        "takeWithdrawnPrompts",
        (chat: FakeHostChat, error: Error) =>
          chat.takeWithdrawnPrompts.mockImplementation(() => {
            throw error;
          }),
      ],
    ] as const)(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/611 reports %s on a chat that throws as failed without the error's text, which stays in the host's log",
      async (name, fail) => {
        const chat = new FakeHostChat();
        const error = new Error("Session is closed: /Users/someone/vault");
        fail(chat, error);

        const result = await runChatCommand(chat, { name, text: "Hi" });

        expect(result).toEqual({
          ok: false,
          code: "failed",
          message: "The host could not run this command.",
        });
        expect(logError).toHaveBeenCalledWith(`[AgentMode] ${name} failed`, error);
      }
    );

    it("answers a pending permission request with an option it offers", async () => {
      const chat = new FakeHostChat(null, null, { toolPermissions: [writePermissionRequest()] });

      const result = await runChatCommand(chat, {
        name: "resolvePermission",
        toolCallId: "tc-write",
        optionId: "allow_once",
      });

      expect(result).toEqual({ ok: true });
      expect(chat.resolveToolPermission).toHaveBeenCalledWith("tc-write", "allow_once");
    });

    it("refuses a permission request that is no longer pending as not_pending, answering nothing", async () => {
      const chat = new FakeHostChat();

      const result = await runChatCommand(chat, {
        name: "resolvePermission",
        toolCallId: "tc-write",
        optionId: "allow_once",
      });

      expect(result).toMatchObject(NOT_PENDING);
      expect(chat.resolveToolPermission).not.toHaveBeenCalled();
    });

    it("refuses an option the permission request does not offer as invalid, answering nothing", async () => {
      const chat = new FakeHostChat(null, null, { toolPermissions: [writePermissionRequest()] });

      const result = await runChatCommand(chat, {
        name: "resolvePermission",
        toolCallId: "tc-write",
        optionId: "allow_always",
      });

      expect(result).toMatchObject(INVALID);
      expect(chat.resolveToolPermission).not.toHaveBeenCalled();
    });

    it("answers a pending question with answers for its own keys, or with none to cancel it", async () => {
      const chat = new FakeHostChat(null, null, { questions: [QUESTION] });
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
      const chat = new FakeHostChat();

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
      const chat = new FakeHostChat(null, null, { questions: [QUESTION] });

      const result = await runChatCommand(chat, {
        name: "answerQuestion",
        requestId: "q-1",
        answers: answers as never,
      });

      expect(result).toMatchObject(INVALID);
      expect(chat.resolveAskUserQuestion).not.toHaveBeenCalled();
    });

    it("decides a plan waiting on its permission through the chat's plan decision and answers once that finishes", async () => {
      const chat = new FakeHostChat(null, null, PLAN_WAITING);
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
        { currentPlan: { ...PENDING_PLAN, id: "plan-2" }, pendingPlanPermission: true },
      ],
      [
        "the plan was decided",
        { currentPlan: { ...PENDING_PLAN, decision: "rejected" }, pendingPlanPermission: true },
      ],
      [
        "its permission request has not arrived",
        { currentPlan: PENDING_PLAN, pendingPlanPermission: false },
      ],
      ["no plan is current", { currentPlan: null, pendingPlanPermission: true }],
    ] as const)(
      "refuses a plan decision as not_pending when %s, deciding nothing",
      async (_case, state) => {
        const chat = new FakeHostChat(null, null, state);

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
      const chat = new FakeHostChat(null, null, PLAN_WAITING);

      const result = await runChatCommand(chat, {
        name: "resolvePlan",
        proposalId: "plan-1",
        ...fields,
      } as never);

      expect(result).toMatchObject(INVALID);
      expect(chat.resolvePlanProposal).not.toHaveBeenCalled();
    });

    it("stops a running background task", async () => {
      const chat = new FakeHostChat(null, null, {
        canStopTasks: true,
        tasks: [task("task-1", "running")],
      });

      const result = await runChatCommand(chat, { name: "stopTask", taskId: "task-1" });

      expect(result).toEqual({ ok: true });
      expect(chat.stopTask).toHaveBeenCalledWith("task-1");
    });

    it("refuses to stop a task when the agent cannot stop tasks as unsupported", async () => {
      const chat = new FakeHostChat(null, null, { tasks: [task("task-1", "running")] });

      const result = await runChatCommand(chat, { name: "stopTask", taskId: "task-1" });

      expect(result).toMatchObject(UNSUPPORTED);
      expect(chat.stopTask).not.toHaveBeenCalled();
    });

    it.each([
      ["has ended", [task("task-1", "completed")]],
      ["is unknown", [task("task-2", "running")]],
    ])("refuses to stop a task that %s as not_pending", async (_case, tasks) => {
      const chat = new FakeHostChat(null, null, { canStopTasks: true, tasks });

      const result = await runChatCommand(chat, { name: "stopTask", taskId: "task-1" });

      expect(result).toMatchObject(NOT_PENDING);
      expect(chat.stopTask).not.toHaveBeenCalled();
    });

    it("withdraws a message waiting in the agent's queue", async () => {
      const chat = new FakeHostChat(null, null, {
        canWithdrawPrompts: true,
        queuedPrompts: [{ id: "p-1", text: "Also check the intro" }],
      });

      const result = await runChatCommand(chat, { name: "withdrawMessage", promptId: "p-1" });

      expect(result).toEqual({ ok: true });
      expect(chat.withdrawPrompt).toHaveBeenCalledWith("p-1");
    });

    it("refuses to withdraw a message when the agent cannot withdraw as unsupported", async () => {
      const chat = new FakeHostChat(null, null, {
        queuedPrompts: [{ id: "p-1", text: "Also check the intro" }],
      });

      const result = await runChatCommand(chat, { name: "withdrawMessage", promptId: "p-1" });

      expect(result).toMatchObject(UNSUPPORTED);
      expect(chat.withdrawPrompt).not.toHaveBeenCalled();
    });

    it("refuses to withdraw a message that is no longer waiting as not_pending", async () => {
      const chat = new FakeHostChat(null, null, { canWithdrawPrompts: true });

      const result = await runChatCommand(chat, { name: "withdrawMessage", promptId: "p-1" });

      expect(result).toMatchObject(NOT_PENDING);
      expect(chat.withdrawPrompt).not.toHaveBeenCalled();
    });

    it("sends the waiting messages now and answers once the chat has done so", async () => {
      const chat = new FakeHostChat();

      const result = await runChatCommand(chat, { name: "sendWaitingNow" });

      expect(result).toEqual({ ok: true });
      expect(chat.cancel).toHaveBeenCalledWith({ keepUnread: true });
    });

    it("runs a chat card's action", async () => {
      const chat = new FakeHostChat();

      const result = await runChatCommand(
        chat,
        { name: "actOnChatCard", cardKey: "counter", action: "add", args: { by: 2 } },
        { ...NO_COMMAND_HOST, cardKinds: [COUNTER_CARD] }
      );

      expect(result).toEqual({ ok: true });
      expect(chat.readChatState(COUNTER)).toBe(2);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/611 reports a chat method that throws as failed without the error's text, which stays in the host's log", async () => {
      const chat = new FakeHostChat(null, null, PLAN_WAITING);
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

    it.each<LiveChatCommand>([
      { name: "selectModel", effort: "high" },
      { name: "selectMode", mode: "plan" },
      { name: "switchAgent", backendId: "codex", baseModelId: "gpt-5", effort: null },
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/611 runs $name through the chat's pickers and reports a switch that throws as failed without the error's text",
      async (command) => {
        const chat = new FakeHostChat(null, null, {
          backendState: {
            model: {
              current: { baseModelId: "haiku", effort: "low" },
              availableModels: [],
              apply: { kind: "setModel" },
            },
            mode: {
              current: "default",
              options: [{ value: "plan", label: "Plan" }],
              apply: { plan: { kind: "setMode", nativeId: "plan" } },
            },
          },
        });
        const crash = async () => {
          throw new Error("ENOENT /Users/me/.claude/agent");
        };
        const codex: PickerAgent = {
          id: "codex",
          displayName: "Codex",
          routesCopilotModels: false,
          installKind: "ready",
          preload: "ready",
          selfHostWarning: false,
          enabledModels: [{ baseModelId: "gpt-5", name: "GPT-5", credentialState: "ok" }],
          modelCatalog: null,
          blockedModels: null,
          effortCatalog: null,
          defaultSelection: null,
          lockedPreview: [],
        };
        const pickers = {
          catalog: { read: () => ({ defaultAgent: "claude", agents: [codex] }) },
          manager: {
            ...NO_COMMAND_HOST.pickers.manager,
            applySelection: jest.fn(crash),
            applyMode: jest.fn(crash),
            replaceSessionInPlace: jest.fn(crash),
          },
        };

        const result = await runChatCommand(chat, command, { ...NO_COMMAND_HOST, pickers });

        expect(result).toEqual({
          ok: false,
          code: "failed",
          message: "The host could not run this command.",
        });
        expect(JSON.stringify(result)).not.toContain("/Users/me");
        expect(logError).toHaveBeenCalledWith(
          `[AgentMode] ${command.name} failed`,
          expect.any(Error)
        );
      }
    );

    it("refuses a command name it does not know as invalid", async () => {
      const chat = new FakeHostChat();

      await expect(runChatCommand(chat, { name: "deleteChat" } as never)).resolves.toMatchObject(
        INVALID
      );
    });

    it.each([null, undefined])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/611 answers a frame whose command is %p with one invalid result instead of leaving its sender waiting",
      async (command) => {
        const chat = new FakeHostChat();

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
