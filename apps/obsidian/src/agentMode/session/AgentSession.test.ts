import { mockTFile } from "@/__tests__/mockObsidian";
import { resolveEffort } from "@/lib/model-effort";
import { OpencodeBackendDescriptor } from "@/agentMode/backends/opencode/descriptor";
import { logWarn } from "@/logger";
import { AI_SENDER, USER_SENDER } from "@/constants";
import { CodexBackendDescriptor } from "@/agentMode/backends/codex/descriptor";
import { ClaudeBackendDescriptor } from "@/agentMode/backends/claude/descriptor";
import { waitFor } from "@testing-library/react";
import { FileSystemAdapter, Notice, type App } from "obsidian";
import {
  AgentSession,
  type AgentSessionListener,
  type AgentSessionStartOptions,
  type AgentSessionStateOptions,
} from "./AgentSession";
import { getSettings } from "@/settings/model";
import { ContextProcessor } from "@/contextProcessor";
import { GLOBAL_SCOPE } from "./scope";
import { stringifyTaskState } from "./taskPersistence";
import { defineChatExtension, type ChatStateKey } from "./chatExtension";
import { writePermissionRequest } from "./testing/permissionPrompts";
import { OUTPUT_LIMIT_CONTINUATION_PROMPT } from "./promptEnvelope";
import { __resetVaultBaseCache } from "@/utils/vaultPath";
import { AuthRequiredError, MethodUnsupportedError } from "./errors";
import type {
  AgentChatMessage,
  AgentToolCallOutput,
  BackendDescriptor,
  BackendProcess,
  BackendState,
  CopilotMode,
  EnabledModelEntry,
  PromptInput,
  SessionEvent,
  SessionUpdateHandler,
  StopReason,
  TurnEnd,
} from "./types";

jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));
jest.mock("@/settings/model", () => ({
  getSettings: jest.fn().mockReturnValue({ agentMode: {} }),
}));

interface MockBackend {
  asBackend: BackendProcess;
  registerHandler: jest.Mock;
  emit: (event: SessionEvent) => void;
  emitUpdate: (update: SessionEvent["update"], occurredAt?: number) => void;
  prompt: jest.Mock;
  cancel: jest.Mock;
  closeSession: jest.Mock;
  newSession: jest.Mock;
  setSessionModel: jest.Mock;
  setSessionConfigOption: jest.Mock;
  setSessionMode: jest.Mock;
  listSessions: jest.Mock;
}

function emptyState(): BackendState {
  return { model: null, mode: null };
}

function makeMockBackend(): MockBackend {
  let handler: SessionUpdateHandler | null = null;
  const registerHandler = jest.fn((_id: string, h: SessionUpdateHandler) => {
    handler = h;
    return () => {
      handler = null;
    };
  });
  const prompt = jest.fn(
    async (_input: PromptInput): Promise<Omit<TurnEnd, "turnId">> => ({ stopReason: "end_turn" })
  );
  const emitTurn = (update: SessionEvent["update"]) => handler?.({ sessionId: "acp-1", update });
  const acceptPrompt = async (input: PromptInput): Promise<void> => {
    emitTurn({ sessionUpdate: "message_delivered", promptId: input.promptId });
    emitTurn({ sessionUpdate: "turn_started", turnId: input.promptId });
    void prompt(input).then(
      (outcome) => emitTurn({ sessionUpdate: "turn_ended", turnId: input.promptId, ...outcome }),
      (error: unknown) =>
        emitTurn({
          sessionUpdate: "turn_ended",
          turnId: input.promptId,
          stopReason: "end_turn",
          error: error as Error,
        })
    );
  };
  const cancel = jest.fn(async () => undefined);
  const closeSession = jest.fn(async () => undefined);
  const newSession = jest.fn(async () => ({ sessionId: "acp-1", state: emptyState() }));
  const setSessionModel = jest.fn(async () => emptyState());
  const setSessionConfigOption = jest.fn(async () => emptyState());
  const setSessionMode = jest.fn(async () => emptyState());
  const listSessions = jest.fn(async () => ({ sessions: [] }));
  const backend: BackendProcess = {
    isRunning: () => true,
    onExit: () => () => {},
    setPermissionPrompter: () => {},
    registerSessionHandler: registerHandler,
    newSession: newSession,
    prompt: acceptPrompt,
    cancel: cancel,
    closeSession,
    setSessionModel: setSessionModel,
    isSetSessionModelSupported: () => true,
    setSessionMode: setSessionMode,
    isSetSessionModeSupported: () => true,
    setSessionConfigOption: setSessionConfigOption,
    isSetSessionConfigOptionSupported: () => true,
    listSessions: listSessions,
    resumeSession: () => Promise.reject(new MethodUnsupportedError("resume")),
    loadSession: () => Promise.reject(new MethodUnsupportedError("load")),
    shutdown: async () => {},
  };
  return {
    asBackend: backend,
    registerHandler,
    prompt,
    cancel,
    closeSession,
    newSession,
    setSessionModel,
    setSessionConfigOption,
    setSessionMode,
    listSessions,
    emit: (event) => handler?.(event),
    emitUpdate: (update, occurredAt) =>
      handler?.({
        sessionId: "acp-1",
        update,
        ...(occurredAt === undefined ? {} : { occurredAt }),
      }),
  };
}

function listedSummariesDescriptor(): BackendDescriptor {
  return { listsSummarizedSessionTitles: true } as unknown as BackendDescriptor;
}

function firstPromptTitleDescriptor(): BackendDescriptor {
  return { listsSummarizedSessionTitles: false } as unknown as BackendDescriptor;
}

function makeWireOnlyDescriptor(): BackendDescriptor {
  const wire = {
    encode: (selection: { baseModelId: string; effort: string | null }) =>
      selection.effort ? `${selection.baseModelId}/${selection.effort}` : selection.baseModelId,
    decode: (wireId: string) => ({
      selection: { baseModelId: wireId, effort: null },
      provider: null,
    }),
  };
  return {
    wire,
    applySelection: (
      session: AgentSession,
      selection: { baseModelId: string; effort: string | null }
    ) => session.applyModelWireId(wire.encode(selection)),
  } as unknown as BackendDescriptor;
}

function makeConfigOptionDescriptor(): BackendDescriptor {
  const wire = {
    encode: (selection: { baseModelId: string; effort: string | null }) =>
      selection.effort ? `${selection.baseModelId}/${selection.effort}` : selection.baseModelId,
    decode: (wireId: string) => ({
      selection: { baseModelId: wireId, effort: null },
      provider: null,
    }),
  };
  return {
    wire,
    applySelection: async (
      session: AgentSession,
      selection: { baseModelId: string; effort: string | null }
    ) => {
      const apply = session.getState()?.model?.apply;
      if (apply?.kind === "setConfigOption" && apply.effortConfigId) {
        const currentBase = session.getState()?.model?.current.baseModelId;
        if (currentBase !== selection.baseModelId) {
          await session.applyModelWireId(
            wire.encode({ baseModelId: selection.baseModelId, effort: null })
          );
        }
        const effort = resolveEffort(
          selection.effort,
          session
            .getState()
            ?.model?.availableModels.find((model) => model.baseModelId === selection.baseModelId)
            ?.effortOptions
        );
        if (effort !== null) {
          const refreshed = session.getState()?.model?.apply;
          const effortConfigId =
            refreshed?.kind === "setConfigOption" ? refreshed.effortConfigId : undefined;
          if (effortConfigId) await session.setConfigOption(effortConfigId, effort);
        }
        return;
      }
      await session.applyModelWireId(wire.encode(selection));
    },
  } as unknown as BackendDescriptor;
}

function makeDescriptorWireWithoutEffort(): BackendDescriptor {
  const wire = {
    encode: (selection: { baseModelId: string; effort: string | null }) => selection.baseModelId,
    decode: (wireId: string) => ({
      selection: { baseModelId: wireId, effort: null },
      provider: null,
    }),
    effortConfigFor: () => ({ id: "effort", kind: "select" }),
  };
  return {
    wire,
    applySelection: async (
      session: AgentSession,
      selection: { baseModelId: string; effort: string | null }
    ) => {
      const currentBase = session.getState()?.model?.current.baseModelId;
      if (currentBase !== selection.baseModelId)
        await session.applyModelWireId(wire.encode(selection));
      if (selection.effort !== null) await session.setConfigOption("effort", selection.effort);
    },
  } as unknown as BackendDescriptor;
}

const COUNTER: ChatStateKey<number> = Object.freeze({ id: "counter", initial: 0 });

const NEWS: ChatStateKey<readonly string[]> = Object.freeze({ id: "news", initial: [] });

const NEWS_EXTENSION = defineChatExtension({
  key: NEWS,
  beforePrompt: (news) =>
    news.length > 0
      ? {
          note: `<news>${news.join(", ")}</news>`,
          delivered: (latest) => latest.filter((item) => !news.includes(item)),
        }
      : null,
});

function makeSession(
  mock: MockBackend,
  { initialState = null, ...overrides }: ResumedSessionOverrides = {}
): AgentSession {
  const session = makeAwaitingResumeSession(mock, overrides);
  session.completeResume(initialState);
  return session;
}

const replayText = (
  sessionUpdate: "user_message_chunk" | "agent_message_chunk" | "agent_thought_chunk",
  text: string,
  messageId?: string
): SessionEvent["update"] => ({
  sessionUpdate,
  content: { type: "text", text },
  messageId,
});

function bubbles(session: AgentSession): { sender: string; message: string }[] {
  return session.store.getDisplayMessages().map((m) => ({ sender: m.sender, message: m.message }));
}

interface ResumedSessionOverrides extends Partial<AgentSessionStateOptions> {
  initialState?: BackendState | null;
}

function makeAwaitingResumeSession(
  mock: MockBackend,
  overrides: Partial<AgentSessionStateOptions> = {}
): AgentSession {
  return new AgentSession({
    backend: mock.asBackend,
    backendSessionId: "acp-1",
    internalId: "internal-1",
    backendId: "opencode",
    ...overrides,
  });
}

function startSession(
  mock: MockBackend,
  overrides: Partial<AgentSessionStartOptions> = {}
): AgentSession {
  return AgentSession.start({
    backend: mock.asBackend,
    cwd: "/vault",
    internalId: "internal-1",
    backendId: "opencode",
    ...overrides,
  });
}

function midTurnDescriptor(): BackendDescriptor {
  return { midTurnDelivery: true } as unknown as BackendDescriptor;
}

function withdrawingDescriptor(): BackendDescriptor {
  return { midTurnDelivery: true, withdraw: true } as unknown as BackendDescriptor;
}

const ISSUE_747 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/747";
const ISSUE_749 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/749";
const ISSUE_757 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/757";
const ISSUE_943 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/943";
const ISSUE_1063 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1063";

function recordPrompts(mock: MockBackend): PromptInput[] {
  const sent: PromptInput[] = [];
  mock.asBackend.prompt = async (input) => {
    sent.push(input);
  };
  return sent;
}

function promptText(input: PromptInput): string {
  return input.prompt.map((block) => (block.type === "text" ? block.text : "")).join("");
}

function holdPrompt(mock: MockBackend): (stopReason?: StopReason) => void {
  let resolve: (result: { stopReason: StopReason }) => void = () => {};
  mock.prompt.mockImplementation(() => new Promise((r) => (resolve = r)));
  return (stopReason = "end_turn") => resolve({ stopReason });
}

interface ControlledTurn {
  input: PromptInput;
  reply: (text: string) => void;
  end: (outcome?: Omit<TurnEnd, "turnId">) => void;
}

function controlTurns(mock: MockBackend): ControlledTurn[] {
  const turns: ControlledTurn[] = [];
  mock.prompt.mockImplementation(
    (input: PromptInput) =>
      new Promise((resolve, reject) => {
        turns.push({
          input,
          reply: (text) => mock.emitUpdate(replayText("agent_message_chunk", text)),
          end: ({ error, ...outcome } = { stopReason: "end_turn" }) =>
            error ? reject(error) : resolve(outcome),
        });
      })
  );
  return turns;
}

function aiMessages(session: AgentSession) {
  return session.store.getDisplayMessages().filter((m) => m.sender === AI_SENDER);
}

function aiMessage(session: AgentSession) {
  return aiMessages(session)[0];
}

function subscribeTo(session: AgentSession, listener: Partial<AgentSessionListener> = {}) {
  return session.subscribe({
    onMessagesChanged: () => {},
    onStatusChanged: () => {},
    ...listener,
  });
}

const PLUS_FLASH = "copilot-plus/copilot-plus-flash";
const STEP_FLASH = "openrouter/stepfun/step-3.5-flash";
const BIG_PICKLE = "opencode/big-pickle";
const FLEDGE = "opencode/fledge-alpha-free";
const PARETO = "openrouter/unbiased/pareto-26.10-preview";

function enabledModel(baseModelId: string): EnabledModelEntry {
  return { baseModelId, name: baseModelId, credentialState: "ok" };
}

function enabledModelsOnlyDescriptor(enabled: EnabledModelEntry[]): BackendDescriptor {
  return {
    ...makeWireOnlyDescriptor(),
    displayName: "opencode",
    routesCopilotModels: true,
    getEnabledModelEntries: () => enabled,
  };
}

function catalogState(
  modelIds: string[],
  current: string,
  modes: CopilotMode[] = ["auto"]
): BackendState {
  return {
    model: {
      current: { baseModelId: current, effort: null },
      apply: { kind: "setConfigOption", configId: "model" },
      availableModels: modelIds.map((baseModelId) => ({
        baseModelId,
        name: baseModelId,
        provider: null,
        effortOptions: [],
      })),
    },
    mode: {
      current: "auto",
      options: modes.map((value) => ({ value, label: value })),
      apply: Object.fromEntries(
        modes.map((value) => [value, { kind: "setConfigOption", configId: "mode", value }])
      ),
    },
  };
}

function fakeCatalogAgent(
  mock: MockBackend,
  initial: BackendState
): { push: (next: BackendState) => void } {
  let state = initial;
  mock.newSession.mockResolvedValue({ sessionId: "acp-1", state });
  mock.setSessionConfigOption.mockImplementation(
    async ({ configId, value }: { configId: string; value: string }) => {
      if (configId === "model") {
        if (!state.model?.availableModels.some((entry) => entry.baseModelId === value)) {
          throw new Error("Invalid params: model not found");
        }
        state = {
          ...state,
          model: { ...state.model, current: { baseModelId: value, effort: null } },
        };
      }
      if (configId === "mode" && state.mode) {
        state = { ...state, mode: { ...state.mode, current: value as CopilotMode } };
      }
      return state;
    }
  );
  return {
    push: (next) => {
      state = next;
      mock.emitUpdate({ sessionUpdate: "state_changed", state: next });
    },
  };
}

function sonnetAndGpt5State(): BackendState {
  return {
    model: {
      current: { baseModelId: "anthropic/sonnet", effort: null },
      apply: { kind: "setModel" },
      availableModels: [
        {
          baseModelId: "anthropic/sonnet",
          name: "Claude Sonnet",
          provider: "anthropic",
          effortOptions: [],
        },
        { baseModelId: "openai/gpt-5", name: "GPT-5", provider: "openai", effortOptions: [] },
      ],
    },
    mode: null,
  };
}

describe("AgentSession", () => {
  describe("AgentSession", () => {
    describe("constructor()", () => {
      it("mints a distinct chat input id unless one is explicitly provided", () => {
        const mock = makeMockBackend();
        const fresh = makeSession(mock);
        const preserved = makeSession(mock, {
          backendSessionId: "acp-2",
          internalId: "internal-2",
          chatInputId: "chat-input-1",
        });

        expect(fresh.chatInputId).not.toBe(fresh.internalId);
        expect(preserved.chatInputId).toBe("chat-input-1");
      });

      it("defaults to GLOBAL_SCOPE when no projectId option is given", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        expect(session.projectId).toBe(GLOBAL_SCOPE);
      });

      it("binds the provided projectId (immutable, like backendId)", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { projectId: "proj-42" });
        expect(session.projectId).toBe("proj-42");
      });

      it("stays starting on an adopted session until setModel resolves so sendPrompt can't fire on the probe model", async () => {
        const mock = makeMockBackend();
        const probeState: BackendState = {
          model: {
            current: { baseModelId: "anthropic/sonnet", effort: null },
            apply: { kind: "setModel" },
            availableModels: [
              {
                baseModelId: "anthropic/sonnet",
                name: "Sonnet",
                provider: "anthropic",
                effortOptions: [],
              },
              { baseModelId: "openai/gpt-5", name: "GPT-5", provider: "openai", effortOptions: [] },
            ],
          },
          mode: null,
        };
        let resolveSetModel!: (s: BackendState) => void;
        mock.setSessionModel.mockImplementationOnce(
          () => new Promise<BackendState>((resolve) => (resolveSetModel = resolve))
        );

        const session = makeSession(mock, {
          backendSessionId: "probe-1",
          initialState: probeState,
          defaultModelSelection: { baseModelId: "openai/gpt-5", effort: null },
          getDescriptor: () => makeWireOnlyDescriptor(),
        });

        await waitFor(() => {
          expect(mock.setSessionModel).toHaveBeenCalledWith({
            sessionId: "probe-1",
            modelId: "openai/gpt-5",
          });
        });
        expect(session.getStatus()).toBe("starting");
        expect(() => session.sendPrompt("too early")).toThrow("Session is still starting");
        expect(mock.prompt).not.toHaveBeenCalled();

        resolveSetModel({
          model: {
            ...probeState.model!,
            current: { baseModelId: "openai/gpt-5", effort: null },
          },
          mode: null,
        });
        await session.ready;
        expect(session.getState()?.model?.current.baseModelId).toBe("openai/gpt-5");
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/219 keeps a session usable when a saved selection cannot be encoded", async () => {
        const mock = makeMockBackend();
        const descriptor = makeWireOnlyDescriptor();
        descriptor.wire.encode = () => {
          throw new Error("Choose an explicit effort");
        };
        const initialState = emptyState();
        const session = makeSession(mock, {
          backendSessionId: "probe-1",
          backendId: "codex",
          initialState,
          defaultModelSelection: { baseModelId: "saved-model", effort: null },
          getDescriptor: () => descriptor,
        });
        await session.ready;
        expect(session.getStatus()).toBe("idle");
        expect(session.getState()).toBe(initialState);
        expect(mock.setSessionModel).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 moves a resumed session off a model the user has not enabled onto the first enabled one", async () => {
        const mock = makeMockBackend();
        const resumedState = catalogState([PARETO, STEP_FLASH], PARETO);
        fakeCatalogAgent(mock, resumedState);
        const session = makeSession(mock, {
          initialState: resumedState,
          getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(STEP_FLASH)]),
        });

        await session.ready;

        expect(session.getState()?.model?.current.baseModelId).toBe(STEP_FLASH);
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 keeps the agent's model and refuses turns when a resumed session cannot be switched to the enabled default", async () => {
        const mock = makeMockBackend();
        const resumedState = catalogState([PLUS_FLASH, PARETO], PARETO);
        fakeCatalogAgent(mock, resumedState);
        mock.setSessionConfigOption.mockRejectedValue(new Error("Invalid params: model not found"));
        const session = makeSession(mock, {
          initialState: resumedState,
          defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
          getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH)]),
        });

        await session.ready;

        expect(session.getState()?.model?.current.baseModelId).toBe(PARETO);
        expect(await session.sendPrompt("hello").turn).toBe("refusal");
        expect(mock.prompt).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 waits for a late catalog to list an enabled model, then moves a resumed session off its disabled model", async () => {
        const mock = makeMockBackend();
        const resumedState = catalogState([PARETO], PARETO);
        const agent = fakeCatalogAgent(mock, resumedState);
        const session = makeSession(mock, {
          initialState: resumedState,
          getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(STEP_FLASH)]),
        });
        expect(session.getStatus()).toBe("starting");

        agent.push(catalogState([PARETO, STEP_FLASH], PARETO));
        await session.ready;

        expect(session.getState()?.model?.current.baseModelId).toBe(STEP_FLASH);
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 leaves a resumed session open for picking a model, but refuses its turns, when no enabled model is offered within 10 seconds", async () => {
        jest.useFakeTimers();
        try {
          const mock = makeMockBackend();
          const resumedState = catalogState([PARETO], PARETO);
          fakeCatalogAgent(mock, resumedState);
          const session = makeSession(mock, {
            initialState: resumedState,
            getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(BIG_PICKLE)]),
          });

          await jest.advanceTimersByTimeAsync(9_999);
          expect(session.getStatus()).toBe("starting");

          await jest.advanceTimersByTimeAsync(1);
          await session.ready;

          expect(session.getStatus()).toBe("idle");
          expect(await session.sendPrompt("hello").turn).toBe("refusal");
          expect(mock.prompt).not.toHaveBeenCalled();
        } finally {
          jest.useRealTimers();
        }
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 applies the saved Copilot mode to a resumed session once a late catalog update lists it", async () => {
        const mock = makeMockBackend();
        const resumedState = catalogState([BIG_PICKLE], BIG_PICKLE, ["auto"]);
        const agent = fakeCatalogAgent(mock, resumedState);
        const session = makeSession(mock, {
          initialState: resumedState,
          defaultMode: "default",
          getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(BIG_PICKLE)]),
        });
        expect(session.getStatus()).toBe("starting");

        agent.push(catalogState([BIG_PICKLE], BIG_PICKLE, ["default", "auto"]));
        await session.ready;

        expect(session.getState()?.mode?.current).toBe("default");
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/638 attaches a replayed compaction to the reply it followed, ahead of the next user message, without a dropped-update warning", () => {
        const mock = makeMockBackend();
        const session = makeAwaitingResumeSession(mock);
        jest.mocked(logWarn).mockClear();

        mock.emitUpdate(replayText("user_message_chunk", "first", "u1"));
        mock.emitUpdate(replayText("agent_message_chunk", "one", "a1"));
        mock.emitUpdate({
          sessionUpdate: "compaction",
          id: "c1",
          status: "completed",
          trigger: "manual",
        });
        mock.emitUpdate(replayText("user_message_chunk", "second", "u2"));
        mock.emitUpdate(replayText("agent_message_chunk", "two", "a2"));
        session.completeResume(emptyState());

        const [, firstReply, , secondReply] = session.store.getDisplayMessages();
        expect(session.store.getDisplayMessages()).toHaveLength(4);
        expect(firstReply.parts?.map((p) => p.kind)).toEqual(["text", "compaction"]);
        expect(firstReply.parts?.[1]).toMatchObject({
          kind: "compaction",
          id: "c1",
          status: "completed",
          trigger: "manual",
        });
        expect(secondReply.parts?.map((p) => p.kind)).toEqual(["text"]);
        expect(logWarn).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/638 keeps the meter reading a replayed compaction's post-compaction tokens would otherwise overwrite", () => {
        const mock = makeMockBackend();
        const session = makeAwaitingResumeSession(mock);
        mock.emitUpdate({
          sessionUpdate: "usage_update",
          usage: { usedTokens: 90_000, contextWindow: 200_000, updatedAt: 1 },
        });

        mock.emitUpdate({
          sessionUpdate: "compaction",
          id: "c1",
          status: "completed",
          trigger: "manual",
          postTokens: 4_000,
        });

        expect(session.getSessionUsage()).toEqual({
          usedTokens: 90_000,
          contextWindow: 200_000,
          updatedAt: 1,
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/602 does not open a plan-approval card for a replayed ExitPlanMode call", async () => {
        const mock = makeMockBackend();
        const session = makeAwaitingResumeSession(mock);
        const onCurrentPlanChanged = jest.fn();
        subscribeTo(session, { onCurrentPlanChanged });

        mock.emitUpdate({
          sessionUpdate: "tool_call",
          toolCallId: "exit-1",
          title: "ExitPlanMode",
          kind: "switch_mode",
          status: "completed",
          rawInput: { plan: "# Old plan\n\n1. step" },
        });
        session.completeResume(emptyState());
        await session.ready;

        expect(session.getCurrentPlan()).toBeNull();
        expect(onCurrentPlanChanged).not.toHaveBeenCalled();
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 gives a replayed reply the agent started on its own its own bubble when the replay ends the turn before it", () => {
        const mock = makeMockBackend();
        const session = makeAwaitingResumeSession(mock);

        mock.emitUpdate(replayText("user_message_chunk", "start a task", "u1"));
        mock.emitUpdate(replayText("agent_message_chunk", "Started.", "a1"));
        mock.emitUpdate({ sessionUpdate: "turn_ended", turnId: "", stopReason: "end_turn" });
        mock.emitUpdate(replayText("agent_message_chunk", "The task finished.", "a2"));

        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "start a task" },
          { sender: AI_SENDER, message: "Started." },
          { sender: AI_SENDER, message: "The task finished." },
        ]);
        expect(session.getStatus()).toBe("starting");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/602 keeps handling state and usage updates normally while history is collected", () => {
        const mock = makeMockBackend();
        const session = makeAwaitingResumeSession(mock);
        const state = catalogState([PARETO], PARETO);

        mock.emitUpdate({ sessionUpdate: "state_changed", state });

        expect(session.getState()).toBe(state);
        expect(bubbles(session)).toEqual([]);
      });

      it("ready resolves immediately when no default selection is supplied", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, {
          backendSessionId: "probe-1",
          initialState: emptyState(),
        });
        await session.ready;
        expect(mock.setSessionModel).not.toHaveBeenCalled();
      });
    });

    describe("completeResume()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/602 collects replayed frames before the backend state arrives and stays starting until it does", async () => {
        const mock = makeMockBackend();
        const session = makeAwaitingResumeSession(mock);

        mock.emitUpdate(replayText("user_message_chunk", "hi", "u1"));
        mock.emitUpdate(replayText("agent_message_chunk", "hello", "a1"));

        expect(session.getStatus()).toBe("starting");
        expect(mock.registerHandler).toHaveBeenCalledWith("acp-1", expect.any(Function));
        expect(bubbles(session).map((b) => b.message)).toEqual(["hi", "hello"]);

        const state = emptyState();
        session.completeResume(state);
        await session.ready;

        expect(session.getState()).toBe(state);
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/602 keeps the history collected before the backend state, including a user message still open, and drops out-of-turn conversation frames that arrive afterwards", () => {
        const mock = makeMockBackend();
        const session = makeAwaitingResumeSession(mock);
        mock.emitUpdate(replayText("user_message_chunk", "earlier", "u1"));

        session.completeResume(emptyState());
        mock.emitUpdate(replayText("user_message_chunk", "echo", "u2"));
        mock.emitUpdate(replayText("agent_message_chunk", "background", "a1"));

        expect(bubbles(session)).toEqual([{ sender: USER_SENDER, message: "earlier" }]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/602 ends history right away for a session that starts with its state, so out-of-turn frames are not taken for past turns", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { initialState: emptyState() });

        mock.emitUpdate(replayText("user_message_chunk", "echo", "u1"));
        mock.emitUpdate(replayText("agent_message_chunk", "background", "a1"));

        expect(bubbles(session)).toEqual([]);
      });

      it("applies the startup selection only after the state arrives and holds ready until it is applied", async () => {
        const mock = makeMockBackend();
        const state = sonnetAndGpt5State();
        let resolveSetModel!: (s: BackendState) => void;
        mock.setSessionModel.mockImplementationOnce(
          () => new Promise<BackendState>((resolve) => (resolveSetModel = resolve))
        );
        const session = makeAwaitingResumeSession(mock, {
          defaultModelSelection: { baseModelId: "openai/gpt-5", effort: null },
          getDescriptor: () => makeWireOnlyDescriptor(),
        });
        let readySettled = false;
        void session.ready.then(() => (readySettled = true));
        expect(mock.setSessionModel).not.toHaveBeenCalled();

        session.completeResume(state);
        await waitFor(() => expect(mock.setSessionModel).toHaveBeenCalled());
        expect(session.getStatus()).toBe("starting");
        expect(readySettled).toBe(false);

        resolveSetModel({
          ...state,
          model: { ...state.model!, current: { baseModelId: "openai/gpt-5", effort: null } },
        });
        await session.ready;

        expect(readySettled).toBe(true);
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 moves a session that attached before its state arrived onto the enabled model", async () => {
        const mock = makeMockBackend();
        const resumedState = catalogState([PARETO, STEP_FLASH], PARETO);
        fakeCatalogAgent(mock, resumedState);
        const session = makeAwaitingResumeSession(mock, {
          getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(STEP_FLASH)]),
        });

        session.completeResume(resumedState);
        await session.ready;

        expect(session.getState()?.model?.current.baseModelId).toBe(STEP_FLASH);
        expect(await session.sendPrompt("hello").turn).toBe("end_turn");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 refuses turns on a model the user has not enabled after a deferred resume cannot switch it", async () => {
        const mock = makeMockBackend();
        const resumedState = catalogState([PLUS_FLASH, PARETO], PARETO);
        fakeCatalogAgent(mock, resumedState);
        mock.setSessionConfigOption.mockRejectedValue(new Error("Invalid params: model not found"));
        const session = makeAwaitingResumeSession(mock, {
          defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
          getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH)]),
        });

        session.completeResume(resumedState);
        await session.ready;

        expect(await session.sendPrompt("hello").turn).toBe("refusal");
        expect(mock.prompt).not.toHaveBeenCalled();
      });
    });

    describe("start()", () => {
      it("hands each event from the agent to the observer it was started with before showing it, so an asked agent's reply can be read as it arrives (https://github.com/Brevilabs/obsidian-copilot-private/issues/944)", async () => {
        const mock = makeMockBackend();
        const observed: string[] = [];
        const session = startSession(mock, {
          observeSessionEvent: (event) => {
            observed.push(event.update.sessionUpdate);
            if (event.update.sessionUpdate === "agent_message_chunk") {
              expect(bubbles(session).map(({ message }) => message)).toEqual(["Hi", ""]);
            }
          },
        });
        await session.ready;
        const { turn } = session.sendPrompt("Hi");
        mock.emitUpdate({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: "Hello" },
        });
        await turn;

        expect(observed).toEqual([
          "message_delivered",
          "turn_started",
          "agent_message_chunk",
          "turn_ended",
        ]);
        expect(bubbles(session).map(({ message }) => message)).toEqual(["Hi", "Hello"]);
      });

      it("exposes the model catalog reported by newSession through getState", async () => {
        const mock = makeMockBackend();
        const stateWithModel = sonnetAndGpt5State();
        mock.newSession.mockResolvedValueOnce({ sessionId: "acp-1", state: stateWithModel });
        const session = startSession(mock);
        await session.ready;
        expect(session.getState()?.model?.current.baseModelId).toBe("anthropic/sonnet");
        expect(session.getState()?.model?.availableModels).toHaveLength(2);
      });

      it("closes the backend session it was still creating when the chat is closed meanwhile (https://github.com/Brevilabs/obsidian-copilot-private/issues/588)", async () => {
        const mock = makeMockBackend();
        let created!: (value: { sessionId: string; state: BackendState }) => void;
        mock.newSession.mockReturnValueOnce(new Promise((resolve) => (created = resolve)));
        const session = startSession(mock);

        await session.dispose();
        created({ sessionId: "acp-1", state: emptyState() });
        await session.ready;

        expect(mock.closeSession).toHaveBeenCalledWith({ sessionId: "acp-1" });
        expect(session.getBackendSessionId()).toBeNull();
      });

      it("creates the backend session in the global scope when started with defaults", async () => {
        const mock = makeMockBackend();
        const session = startSession(mock);
        await session.ready;
        expect(mock.newSession).toHaveBeenCalledWith({ cwd: "/vault", projectId: GLOBAL_SCOPE });
      });

      it("passes the plugin's MCP servers into the newSession payload", async () => {
        const mock = makeMockBackend();
        const mcpServers = [
          {
            name: "obsidian-copilot",
            url: "http://127.0.0.1:1/mcp",
            headers: { A: "b" },
            readOnlyToolNames: [],
          },
        ];
        const session = startSession(mock, { mcpServers });
        await session.ready;
        expect(mock.newSession).toHaveBeenCalledWith(expect.objectContaining({ mcpServers }));
      });

      it("starts the backend session as the chat's custom agent and remembers which agent the chat runs as", async () => {
        const mock = makeMockBackend();
        const agent = { slug: "coco", prompt: "In this chat you are Coco." };
        const session = startSession(mock, { agentSlug: "coco", agent });
        await session.ready;
        expect(mock.newSession).toHaveBeenCalledWith(expect.objectContaining({ agent }));
        expect(session.agentSlug).toBe("coco");
      });

      it("keeps a chat's custom agent while starting it as a Copilot chat when the agent could not be loaded (https://github.com/Brevilabs/obsidian-copilot-private/issues/937)", async () => {
        const mock = makeMockBackend();
        const session = startSession(mock, { agentSlug: "coco", agent: null });
        await session.ready;
        expect(mock.newSession.mock.calls[0][0].agent).toBeUndefined();
        expect(session.agentSlug).toBe("coco");
      });

      it("passes the session's projectId into the newSession payload", async () => {
        const mock = makeMockBackend();
        const session = startSession(mock, { cwd: "/vault/Projects/p", projectId: "proj-7" });
        await session.ready;
        expect(mock.newSession).toHaveBeenCalledWith(
          expect.objectContaining({ cwd: "/vault/Projects/p", projectId: "proj-7" })
        );
      });

      it("confirms a Claude-style seed against the backend-reported model", async () => {
        const mock = makeMockBackend();
        const stateWithSonnet = sonnetAndGpt5State();
        mock.newSession.mockResolvedValueOnce({ sessionId: "acp-1", state: stateWithSonnet });
        const session = startSession(mock, {
          backendId: "claude",
          defaultModelSelection: { baseModelId: "openai/gpt-5", effort: null },
          getDescriptor: () => ClaudeBackendDescriptor,
        });
        await session.ready;
        expect(mock.setSessionModel).toHaveBeenCalledWith({
          sessionId: "acp-1",
          modelId: "openai/gpt-5",
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/630 reports the agent's own model until the startup switch lands, then the chat's", async () => {
        const mock = makeMockBackend();
        const stateWithSonnet = sonnetAndGpt5State();
        mock.newSession.mockResolvedValueOnce({ sessionId: "acp-1", state: stateWithSonnet });
        let resolveSetModel: ((s: BackendState) => void) | null = null;
        mock.setSessionModel.mockImplementationOnce(
          () => new Promise<BackendState>((resolve) => (resolveSetModel = resolve))
        );
        const session = startSession(mock, {
          defaultModelSelection: { baseModelId: "openai/gpt-5", effort: null },
          getDescriptor: () => makeWireOnlyDescriptor(),
        });

        const observed: Array<string | undefined> = [];
        subscribeTo(session, {
          onModelChanged: () => observed.push(session.getState()?.model?.current.baseModelId),
        });

        await waitFor(() => {
          expect(mock.setSessionModel).toHaveBeenCalledWith({
            sessionId: "acp-1",
            modelId: "openai/gpt-5",
          });
        });
        expect(observed).toEqual(["anthropic/sonnet"]);

        resolveSetModel!({
          ...stateWithSonnet,
          model: {
            ...stateWithSonnet.model!,
            current: { baseModelId: "openai/gpt-5", effort: null },
          },
        });
        await session.ready;

        expect(observed).toEqual(["anthropic/sonnet", "openai/gpt-5"]);
      });

      it("stays starting until a newly created session has had the desired model applied", async () => {
        const mock = makeMockBackend();
        const backendState: BackendState = {
          model: {
            current: { baseModelId: "kimi-2.6", effort: null },
            apply: { kind: "setModel" },
            availableModels: [
              { baseModelId: "kimi-2.6", name: "Kimi 2.6", provider: "moon", effortOptions: [] },
              {
                baseModelId: "big-pickle",
                name: "Big Pickle",
                provider: "moon",
                effortOptions: [],
              },
            ],
          },
          mode: null,
        };
        let resolveNewSession: ((r: { sessionId: string; state: BackendState }) => void) | null =
          null;
        mock.newSession.mockImplementationOnce(
          () =>
            new Promise<{ sessionId: string; state: BackendState }>(
              (resolve) => (resolveNewSession = resolve)
            )
        );
        let resolveSetModel: ((state: BackendState) => void) | null = null;
        mock.setSessionModel.mockImplementationOnce(
          () => new Promise<BackendState>((resolve) => (resolveSetModel = resolve))
        );
        const session = startSession(mock, {
          defaultModelSelection: { baseModelId: "big-pickle", effort: null },
          getDescriptor: () => makeWireOnlyDescriptor(),
        });

        expect(session.getState()).toBeNull();

        resolveNewSession!({ sessionId: "acp-1", state: backendState });
        await waitFor(() => {
          expect(session.getState()?.model?.current.baseModelId).toBe("kimi-2.6");
          expect(mock.setSessionModel).toHaveBeenCalledWith({
            sessionId: "acp-1",
            modelId: "big-pickle",
          });
        });
        expect(session.getStatus()).toBe("starting");
        expect(() => session.sendPrompt("too early")).toThrow("Session is still starting");
        expect(mock.prompt).not.toHaveBeenCalled();

        resolveSetModel!({
          ...backendState,
          model: backendState.model
            ? {
                ...backendState.model,
                current: { baseModelId: "big-pickle", effort: null },
              }
            : null,
        });
        await session.ready;
        expect(session.getState()?.model?.current.baseModelId).toBe("big-pickle");
        expect(session.getStatus()).toBe("idle");
      });

      it("applies a seeded effort via setConfigOption without a redundant setModel", async () => {
        const mock = makeMockBackend();
        const backendState: BackendState = {
          model: {
            current: { baseModelId: "anthropic/sonnet", effort: "low" },
            apply: { kind: "setModel" },
            availableModels: [
              {
                baseModelId: "anthropic/sonnet",
                name: "Claude Sonnet",
                provider: "anthropic",
                effortOptions: [
                  { value: "low", label: "Low" },
                  { value: "high", label: "High" },
                ],
              },
            ],
          },
          mode: null,
        };
        mock.newSession.mockResolvedValueOnce({ sessionId: "acp-1", state: backendState });
        mock.setSessionConfigOption.mockResolvedValueOnce({
          model: {
            ...backendState.model!,
            current: { baseModelId: "anthropic/sonnet", effort: "high" },
          },
          mode: null,
        });
        const session = startSession(mock, {
          backendId: "claude",
          defaultModelSelection: { baseModelId: "anthropic/sonnet", effort: "high" },
          getDescriptor: () => makeDescriptorWireWithoutEffort(),
        });
        await session.ready;
        expect(mock.setSessionModel).not.toHaveBeenCalled();
        expect(mock.setSessionConfigOption).toHaveBeenCalledWith({
          sessionId: "acp-1",
          configId: "effort",
          value: "high",
        });
        expect(session.getState()?.model?.current.effort).toBe("high");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/630 keeps the agent's own model and starts when the startup switch fails", async () => {
        const mock = makeMockBackend();
        const stateWithSonnet = sonnetAndGpt5State();
        mock.newSession.mockResolvedValueOnce({ sessionId: "acp-1", state: stateWithSonnet });
        mock.setSessionModel.mockRejectedValueOnce(new MethodUnsupportedError("session/set_model"));
        const session = startSession(mock, {
          defaultModelSelection: { baseModelId: "openai/gpt-5", effort: null },
          getDescriptor: () => makeWireOnlyDescriptor(),
        });
        await session.ready;
        expect(session.getStatus()).toBe("idle");
        expect(session.getState()?.model?.current.baseModelId).toBe("anthropic/sonnet");
      });

      it("seeds config-option opencode effort via the effort option, not the model id", async () => {
        const mock = makeMockBackend();
        const gpt5Entry = {
          baseModelId: "openai/gpt-5",
          name: "GPT-5",
          provider: "openai",
          effortOptions: [
            { value: "low", label: "Low" },
            { value: "high", label: "High" },
          ],
        };
        const reportedState: BackendState = {
          model: {
            current: { baseModelId: "anthropic/sonnet", effort: null },
            apply: { kind: "setConfigOption", configId: "model", effortConfigId: "thought_level" },
            availableModels: [
              {
                baseModelId: "anthropic/sonnet",
                name: "Sonnet",
                provider: "anthropic",
                effortOptions: [],
              },
              gpt5Entry,
            ],
          },
          mode: null,
        };
        const switchedState: BackendState = {
          model: {
            current: { baseModelId: "openai/gpt-5", effort: null },
            apply: { kind: "setConfigOption", configId: "model", effortConfigId: "thought_level" },
            availableModels: [reportedState.model!.availableModels[0], gpt5Entry],
          },
          mode: null,
        };
        mock.newSession.mockResolvedValueOnce({ sessionId: "acp-1", state: reportedState });
        let resolveModelSwitch!: (state: BackendState) => void;
        mock.setSessionConfigOption
          .mockImplementationOnce(
            () => new Promise<BackendState>((resolve) => (resolveModelSwitch = resolve))
          )
          .mockResolvedValue(switchedState);

        const session = startSession(mock, {
          defaultModelSelection: { baseModelId: "openai/gpt-5", effort: "high" },
          getDescriptor: () => makeConfigOptionDescriptor(),
        });
        await waitFor(() =>
          expect(mock.setSessionConfigOption).toHaveBeenCalledWith({
            sessionId: "acp-1",
            configId: "model",
            value: "openai/gpt-5",
          })
        );
        expect(session.getState()?.model?.current.baseModelId).toBe("anthropic/sonnet");

        resolveModelSwitch(switchedState);
        await session.ready;

        expect(mock.setSessionModel).not.toHaveBeenCalled();
        expect(mock.setSessionConfigOption).toHaveBeenCalledWith({
          sessionId: "acp-1",
          configId: "model",
          value: "openai/gpt-5",
        });
        expect(mock.setSessionConfigOption).toHaveBeenCalledWith({
          sessionId: "acp-1",
          configId: "thought_level",
          value: "high",
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/219 applies the lowest effort when a saved preference omits effort", async () => {
        const mock = makeMockBackend();
        const entry = {
          baseModelId: "openai/gpt-5",
          name: "GPT-5",
          provider: "openai",
          effortOptions: [
            { value: "low", label: "Low" },
            { value: "high", label: "High" },
          ],
        };
        const staleState: BackendState = {
          model: {
            current: { baseModelId: "openai/gpt-5", effort: "high" },
            apply: { kind: "setConfigOption", configId: "model", effortConfigId: "thought_level" },
            availableModels: [entry],
          },
          mode: null,
        };
        mock.newSession.mockResolvedValueOnce({ sessionId: "acp-1", state: staleState });
        mock.setSessionConfigOption.mockResolvedValue({
          model: { ...staleState.model!, current: { baseModelId: "openai/gpt-5", effort: "low" } },
          mode: null,
        });

        jest.mocked(getSettings).mockReturnValue({
          agentMode: {},
          providers: {
            zen: {
              providerId: "zen",
              displayName: "OpenCode Zen",
              origin: { kind: "agent", agentType: "opencode" },
            },
          },
          configuredModels: [
            {
              configuredModelId: "gpt-5",
              providerId: "zen",
              info: { id: "openai/gpt-5", displayName: "GPT-5" },
            },
          ],
          backends: { opencode: { enabledModels: ["gpt-5"] } },
        } as never);
        try {
          const session = startSession(mock, {
            defaultModelSelection: { baseModelId: "openai/gpt-5", effort: null },
            getDescriptor: () => OpencodeBackendDescriptor,
          });
          await session.ready;

          expect(mock.setSessionConfigOption).toHaveBeenCalledWith({
            sessionId: "acp-1",
            configId: "thought_level",
            value: "low",
          });
          expect(session.getState()?.model?.current.effort).toBe("low");
        } finally {
          jest.mocked(getSettings).mockReturnValue({ agentMode: {} } as never);
        }
      });

      describe("on a backend that may only run models the user enabled", () => {
        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 applies an enabled default the first catalog already lists, without waiting for an update", async () => {
          const mock = makeMockBackend();
          fakeCatalogAgent(mock, catalogState([FLEDGE, PLUS_FLASH], FLEDGE));
          const session = startSession(mock, {
            defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
            getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH)]),
          });

          await session.ready;

          expect(session.getState()?.model?.current.baseModelId).toBe(PLUS_FLASH);
          expect(session.getStatus()).toBe("idle");
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 stays starting until a catalog update lists the enabled default, then applies it", async () => {
          const mock = makeMockBackend();
          const agent = fakeCatalogAgent(mock, catalogState([FLEDGE, BIG_PICKLE], FLEDGE));
          const session = startSession(mock, {
            defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
            getDescriptor: () =>
              enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH), enabledModel(BIG_PICKLE)]),
          });
          await waitFor(() => expect(session.getState()).not.toBeNull());

          expect(session.getStatus()).toBe("starting");
          expect(() => session.sendPrompt("too early")).toThrow("Session is still starting");

          agent.push(catalogState([FLEDGE, BIG_PICKLE, PLUS_FLASH, PARETO], PARETO));
          await session.ready;

          expect(session.getState()?.model?.current.baseModelId).toBe(PLUS_FLASH);
          expect(session.getStatus()).toBe("idle");
          expect(mock.setSessionConfigOption).toHaveBeenCalledTimes(1);
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 falls back to the first enabled model in the catalog when the default is still missing after 10 seconds", async () => {
          jest.useFakeTimers();
          try {
            const mock = makeMockBackend();
            fakeCatalogAgent(mock, catalogState([FLEDGE, STEP_FLASH], FLEDGE));
            const session = startSession(mock, {
              defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
              getDescriptor: () =>
                enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH), enabledModel(STEP_FLASH)]),
            });

            await jest.advanceTimersByTimeAsync(9_999);
            expect(session.getStatus()).toBe("starting");

            await jest.advanceTimersByTimeAsync(1);
            await session.ready;

            expect(session.getState()?.model?.current.baseModelId).toBe(STEP_FLASH);
            expect(session.getStatus()).toBe("idle");
          } finally {
            jest.useRealTimers();
          }
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 falls back at once to an offered enabled model when the default's provider key is missing", async () => {
          const mock = makeMockBackend();
          fakeCatalogAgent(mock, catalogState([FLEDGE, STEP_FLASH], FLEDGE));
          const session = startSession(mock, {
            defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
            getDescriptor: () =>
              enabledModelsOnlyDescriptor([
                { ...enabledModel(PLUS_FLASH), credentialState: "missing_key" },
                enabledModel(STEP_FLASH),
              ]),
          });

          await session.ready;

          expect(session.getState()?.model?.current.baseModelId).toBe(STEP_FLASH);
          expect(session.getStatus()).toBe("idle");
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 keeps the agent's model and refuses turns when switching to the enabled default fails during startup", async () => {
          const mock = makeMockBackend();
          fakeCatalogAgent(mock, catalogState([PLUS_FLASH, PARETO], PARETO));
          mock.setSessionConfigOption.mockRejectedValue(
            new Error("Invalid params: model not found")
          );
          const session = startSession(mock, {
            defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
            getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH)]),
          });

          await expect(session.ready).rejects.toThrow("model not found");

          expect(session.getState()?.model?.current.baseModelId).toBe(PARETO);
          expect(await session.sendPrompt("hello").turn).toBe("refusal");
          expect(mock.prompt).not.toHaveBeenCalled();
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 fails to start, keeping the agent's model, when no enabled model reaches the catalog within 10 seconds", async () => {
          jest.useFakeTimers();
          try {
            const mock = makeMockBackend();
            fakeCatalogAgent(mock, catalogState([FLEDGE], FLEDGE));
            const session = startSession(mock, {
              defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
              getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH)]),
            });
            const startup = session.ready.catch((error: Error) => error.message);

            await jest.advanceTimersByTimeAsync(10_000);

            expect(await startup).toBe(
              "None of the models enabled for opencode are available. Check them in Copilot's model settings."
            );
            expect(session.getStatus()).toBe("error");
            expect(session.getState()?.model?.current.baseModelId).toBe(FLEDGE);
            expect(mock.setSessionConfigOption).not.toHaveBeenCalled();
          } finally {
            jest.useRealTimers();
          }
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 stays starting until the saved Copilot mode arrives", async () => {
          const mock = makeMockBackend();
          const agent = fakeCatalogAgent(mock, catalogState([BIG_PICKLE], BIG_PICKLE, ["auto"]));
          const session = startSession(mock, {
            defaultModelSelection: { baseModelId: BIG_PICKLE, effort: null },
            defaultMode: "default",
            getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(BIG_PICKLE)]),
          });
          await waitFor(() => expect(session.getState()).not.toBeNull());
          expect(session.getStatus()).toBe("starting");

          agent.push(catalogState([BIG_PICKLE], BIG_PICKLE, ["default", "auto"]));
          await session.ready;

          expect(session.getState()?.mode?.current).toBe("default");
          expect(session.getStatus()).toBe("idle");
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 stops waiting for the catalog, without touching the agent, when the chat is closed", async () => {
          jest.useFakeTimers();
          try {
            const mock = makeMockBackend();
            fakeCatalogAgent(mock, catalogState([FLEDGE], FLEDGE));
            const session = startSession(mock, {
              defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
              getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH)]),
            });
            await jest.advanceTimersByTimeAsync(0);
            expect(session.getStatus()).toBe("starting");

            await session.dispose();

            await expect(session.ready).resolves.toBeUndefined();
            expect(mock.setSessionConfigOption).not.toHaveBeenCalled();
          } finally {
            jest.useRealTimers();
          }
        });
      });
    });

    describe("applyModelWireId()", () => {
      it("sends set_config_option when the model catalog is config-option-backed", async () => {
        const mock = makeMockBackend();
        const configBackedState: BackendState = {
          model: {
            current: { baseModelId: "omlx/a", effort: null },
            apply: { kind: "setConfigOption", configId: "model" },
            availableModels: [
              { baseModelId: "omlx/a", name: "A", provider: null, effortOptions: [] },
            ],
          },
          mode: null,
        };
        mock.newSession.mockResolvedValueOnce({ sessionId: "acp-1", state: configBackedState });
        const session = startSession(mock);
        await session.ready;
        await session.applyModelWireId("omlx/b");
        expect(mock.setSessionConfigOption).toHaveBeenCalledWith({
          sessionId: "acp-1",
          configId: "model",
          value: "omlx/b",
        });
        expect(mock.setSessionModel).not.toHaveBeenCalled();
      });

      it("sends set_model when the model catalog is models-backed", async () => {
        const mock = makeMockBackend();
        const modelsBackedState: BackendState = {
          model: {
            current: { baseModelId: "gpt-5", effort: null },
            apply: { kind: "setModel" },
            availableModels: [
              { baseModelId: "gpt-5", name: "GPT-5", provider: null, effortOptions: [] },
            ],
          },
          mode: null,
        };
        mock.newSession.mockResolvedValueOnce({ sessionId: "acp-1", state: modelsBackedState });
        const session = startSession(mock, { backendId: "codex" });
        await session.ready;
        await session.applyModelWireId("o3");
        expect(mock.setSessionModel).toHaveBeenCalledWith({ sessionId: "acp-1", modelId: "o3" });
        expect(mock.setSessionConfigOption).not.toHaveBeenCalled();
      });
    });

    describe("sendPrompt()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1094 holds the chat's first message until connector tools still loading reach the agent, and sends later messages at once", async () => {
        const mock = makeMockBackend();
        let finishLoading = (): void => {};
        const whenToolsLoaded = jest.fn(
          () => new Promise<void>((resolve) => (finishLoading = resolve))
        );
        const session = makeSession(mock, { whenToolsLoaded });

        const first = session.sendPrompt("find my Linear issues").turn;
        await waitFor(() => expect(whenToolsLoaded).toHaveBeenCalledTimes(1));
        expect(mock.prompt).not.toHaveBeenCalled();
        finishLoading();
        await first;
        await session.sendPrompt("and the next one?").turn;

        expect(whenToolsLoaded).toHaveBeenCalledTimes(1);
        expect(mock.prompt.mock.calls.map(([input]) => promptText(input as PromptInput))).toEqual([
          "find my Linear issues",
          "and the next one?",
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1094 ends the first message as cancelled at Stop, without waiting for connector tools still loading, and sends nothing", async () => {
        const mock = makeMockBackend();
        const whenToolsLoaded = jest.fn(() => new Promise<void>(() => {}));
        const session = makeSession(mock, { whenToolsLoaded });

        const first = session.sendPrompt("find my Linear issues").turn;
        await waitFor(() => expect(whenToolsLoaded).toHaveBeenCalledTimes(1));
        await session.cancel();

        await expect(first).resolves.toBe("cancelled");
        expect(session.getStatus()).toBe("idle");
        expect(mock.prompt).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/860 adds each chat extension's note in front of the next message, once", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { chatExtensions: [NEWS_EXTENSION] });
        session.updateChatState(NEWS, () => ["notion connected"]);

        await session.sendPrompt("go on").turn;
        await session.sendPrompt("and then?").turn;

        const sent = mock.prompt.mock.calls.map(([input]) => input as PromptInput);
        expect(promptText(sent[0])).toBe(
          "<news>notion connected</news>\n\n<user-message>\ngo on\n</user-message>"
        );
        expect(promptText(sent[1])).toBe("and then?");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/860 sends a chat extension's note again after the prompt that carried it failed", async () => {
        const mock = makeMockBackend();
        mock.prompt.mockRejectedValueOnce(new Error("transport down"));
        const session = makeSession(mock, { chatExtensions: [NEWS_EXTENSION] });
        session.updateChatState(NEWS, () => ["notion connected"]);

        await expect(session.sendPrompt("go on").turn).rejects.toThrow("transport down");
        await session.sendPrompt("retry").turn;

        const sent = mock.prompt.mock.calls.map(([input]) => input as PromptInput);
        expect(promptText(sent[1])).toContain("<news>notion connected</news>");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/860 hands a delivered note the feature's latest state, so news added during the reply waits for the next message", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { chatExtensions: [NEWS_EXTENSION] });
        session.updateChatState(NEWS, () => ["notion connected"]);
        mock.prompt.mockImplementationOnce(async () => {
          session.updateChatState(NEWS, (news) => [...news, "linear ignored"]);
          return { stopReason: "end_turn" };
        });

        await session.sendPrompt("go on").turn;
        await session.sendPrompt("and then?").turn;

        const sent = mock.prompt.mock.calls.map(([input]) => input as PromptInput);
        expect(promptText(sent[1])).toContain("<news>linear ignored</news>");
        expect(promptText(sent[1])).not.toContain("notion");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/762 hands a failed reply's error to each chat extension with the chat, and keeps the state it returns", async () => {
        const mock = makeMockBackend();
        mock.prompt.mockRejectedValue(new Error("model not supported: gemini-4"));
        const onTurnFailed = jest.fn((count: number) => count + 1);
        const session = makeSession(mock, {
          chatExtensions: [defineChatExtension({ key: COUNTER, onTurnFailed })],
        });

        await expect(session.sendPrompt("hi").turn).rejects.toThrow("model not supported");

        expect(onTurnFailed).toHaveBeenCalledWith(0, session, {
          errorText: "model not supported: gemini-4",
          error: expect.any(Error),
        });
        expect(session.readChatState(COUNTER)).toBe(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 refuses to run a turn, and says why, while the agent is on a model the user has not enabled", async () => {
        const mock = makeMockBackend();
        const agent = fakeCatalogAgent(mock, catalogState([PLUS_FLASH, PARETO], PLUS_FLASH));
        const session = startSession(mock, {
          defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
          getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH)]),
        });
        await session.ready;
        agent.push(catalogState([PARETO], PARETO));

        const stopReason = await session.sendPrompt("hello").turn;

        expect(stopReason).toBe("refusal");
        expect(mock.prompt).not.toHaveBeenCalled();
        expect(aiMessage(session)?.message).toBe(
          "**Error:** This chat's model isn't enabled for opencode. Pick an enabled model to continue."
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 refuses a turn whose model switches to one the user has not enabled while its web tabs load", async () => {
        const mock = makeMockBackend();
        const agent = fakeCatalogAgent(mock, catalogState([PLUS_FLASH, PARETO], PLUS_FLASH));
        const session = startSession(mock, {
          defaultModelSelection: { baseModelId: PLUS_FLASH, effort: null },
          getDescriptor: () => enabledModelsOnlyDescriptor([enabledModel(PLUS_FLASH)]),
        });
        await session.ready;
        let finishWebTabs: (text: string) => void = () => {};
        const getInstance = jest.spyOn(ContextProcessor, "getInstance").mockReturnValue({
          processContextWebTabs: () =>
            new Promise<string>((resolve) => {
              finishWebTabs = resolve;
            }),
        } as never);
        try {
          const { turn } = session.sendPrompt("hello", {
            notes: [],
            urls: [],
            webTabs: [{ url: "https://example.com" }],
          });
          await waitFor(() => expect(getInstance).toHaveBeenCalled());

          agent.push(catalogState([PARETO], PARETO));
          finishWebTabs("<web-tab />");

          expect(await turn).toBe("refusal");
          expect(mock.prompt).not.toHaveBeenCalled();
        } finally {
          getInstance.mockRestore();
        }
      });

      it("appends the user message and a running placeholder, then goes idle with the stop reason when the prompt resolves", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        const { userMessageId, turn } = session.sendPrompt("Hi there");

        const messages = session.store.getDisplayMessages();
        expect(messages).toHaveLength(2);
        expect(messages[0]).toMatchObject({
          id: userMessageId,
          sender: USER_SENDER,
          message: "Hi there",
        });
        expect(messages[0].content).toBeUndefined();
        expect(messages[1]).toMatchObject({ sender: AI_SENDER, message: "" });
        expect(session.getStatus()).toBe("running");

        const stopReason = await turn;
        expect(stopReason).toBe("end_turn");
        expect(session.getStatus()).toBe("idle");
        expect(mock.prompt).toHaveBeenCalledWith({
          sessionId: "acp-1",
          promptId: userMessageId,
          prompt: [{ type: "text", text: "Hi there" }],
        });
      });

      it("uses the placeholder timestamp as the live start and freezes elapsed time on completion", async () => {
        jest.useFakeTimers();
        try {
          jest.setSystemTime(10_000);
          const mock = makeMockBackend();
          const finishPrompt = holdPrompt(mock);
          const session = makeSession(mock);

          const { turn } = session.sendPrompt("time this");
          const running = aiMessage(session);
          expect(running?.timestamp?.epoch).toBe(10_000);
          expect(running?.turnDurationMs).toBeUndefined();

          jest.advanceTimersByTime(138_000);
          finishPrompt();
          await turn;

          const completed = aiMessage(session);
          expect(completed?.turnDurationMs).toBe(138_000);
        } finally {
          jest.useRealTimers();
        }
      });

      it("forwards image content blocks to the backend prompt", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        await session.sendPrompt("describe", undefined, [
          { type: "image", mimeType: "image/png", data: "aGVsbG8=" },
        ]).turn;
        const messages = session.store.getDisplayMessages();
        expect(messages[0].message).toBe("describe");
        expect(messages[0].content).toEqual([
          { type: "text", text: "describe" },
          { type: "image_url", image_url: { url: "data:image/png;base64,aGVsbG8=" } },
        ]);
        expect(mock.prompt).toHaveBeenCalledWith({
          sessionId: "acp-1",
          promptId: expect.any(String),
          prompt: [
            { type: "text", text: "describe" },
            { type: "image", mimeType: "image/png", data: "aGVsbG8=" },
          ],
        });
      });

      it("injects the project-context-updates note and acks its epoch after acceptance", async () => {
        const mock = makeMockBackend();
        const markDelivered = jest.fn();
        const session = makeSession(mock, {
          projectId: "proj-1",
          getProjectContextUpdates: () => ({
            epoch: 5,
            block: "<project_context_updates>changed</project_context_updates>",
          }),
          markProjectContextUpdatesDelivered: markDelivered,
        });

        await session.sendPrompt("hi").turn;

        const promptArg = mock.prompt.mock.calls[0][0] as { prompt: Array<{ text?: string }> };
        expect(promptArg.prompt[0].text).toContain(
          "<project_context_updates>changed</project_context_updates>"
        );
        expect(markDelivered).toHaveBeenCalledWith(5);
      });

      it("does not ack when the updates getter returns null", async () => {
        const mock = makeMockBackend();
        const markDelivered = jest.fn();
        const session = makeSession(mock, {
          projectId: "proj-1",
          getProjectContextUpdates: () => null,
          markProjectContextUpdatesDelivered: markDelivered,
        });

        await session.sendPrompt("hi").turn;

        const promptArg = mock.prompt.mock.calls[0][0] as { prompt: Array<{ text?: string }> };
        expect(promptArg.prompt[0].text).not.toContain("<project_context_updates>");
        expect(markDelivered).not.toHaveBeenCalled();
      });

      const PROJECT_CONTEXT =
        "<project_context>\n## Included folders\n- `/vault/Papers`\n</project_context>";
      const UPDATES = {
        epoch: 7,
        block: "<project_context_updates>changed</project_context_updates>",
      };
      const noteFile = mockTFile({ path: "Notes/Active.md", basename: "Active" });
      const richContext = {
        notes: [noteFile],
        urls: [],
        selectedTextContexts: [
          {
            id: "sel-1",
            sourceType: "web" as const,
            title: "Page",
            url: "https://example.com",
            content: "selected words",
          },
        ],
        webTabs: [{ url: "https://example.com/tab", title: "Tab" }],
      };
      const imageBlock = { type: "image" as const, mimeType: "image/png", data: "aGVsbG8=" };

      const promptBlocks = (mock: MockBackend, call: number) =>
        (mock.prompt.mock.calls[call][0] as { prompt: unknown[] }).prompt;

      async function startProjectSession(
        mock: MockBackend,
        overrides: Partial<AgentSessionStartOptions> = {}
      ): Promise<AgentSession> {
        const session = startSession(mock, {
          cwd: "/vault/Projects/p",
          projectId: "proj-7",
          getProjectContextBlock: () => PROJECT_CONTEXT,
          getProjectContextUpdates: () => UPDATES,
          ...overrides,
        });
        await session.ready;
        return session;
      }

      it(`https://github.com/Brevilabs/obsidian-copilot-private/issues/634 sends /compact as the whole prompt even with every context source present`, async () => {
        const processContextWebTabs = jest.fn().mockResolvedValue("<active_web_tab />");
        const getInstance = jest
          .spyOn(ContextProcessor, "getInstance")
          .mockReturnValue({ processContextWebTabs } as never);
        try {
          const mock = makeMockBackend();
          const session = await startProjectSession(mock);

          await session.sendPrompt("/compact", richContext, [imageBlock]).turn;

          expect(promptBlocks(mock, 0)).toEqual([{ type: "text", text: "/compact" }]);
          expect(processContextWebTabs).not.toHaveBeenCalled();
        } finally {
          getInstance.mockRestore();
        }
      });

      it(`https://github.com/Brevilabs/obsidian-copilot-private/issues/634 shows the /compact message without the attachments that were not sent`, async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);

        await session.sendPrompt("/compact", richContext, [imageBlock]).turn;

        const [userMessage] = session.store.getDisplayMessages();
        expect(userMessage.message).toBe("/compact");
        expect(userMessage.context).toBeUndefined();
        expect(userMessage.content).toBeUndefined();
      });

      it(`https://github.com/Brevilabs/obsidian-copilot-private/issues/634 passes arguments after /compact through unchanged on the trimmed text`, async () => {
        const mock = makeMockBackend();
        const session = await startProjectSession(mock);

        await session.sendPrompt("  /compact keep the API shapes \n", richContext).turn;

        expect(promptBlocks(mock, 0)).toEqual([
          { type: "text", text: "/compact keep the API shapes" },
        ]);
      });

      it(`https://github.com/Brevilabs/obsidian-copilot-private/issues/634 leaves project context and project-context updates for the next normal turn`, async () => {
        const mock = makeMockBackend();
        const markDelivered = jest.fn();
        const session = await startProjectSession(mock, {
          markProjectContextUpdatesDelivered: markDelivered,
        });

        await session.sendPrompt("/compact").turn;
        expect(markDelivered).not.toHaveBeenCalled();

        await session.sendPrompt("now continue").turn;
        const nextText = (promptBlocks(mock, 1)[0] as { text: string }).text;
        expect(nextText).toContain("<project_context>");
        expect(nextText).toContain("<project_context_updates>changed</project_context_updates>");
        expect(markDelivered).toHaveBeenCalledWith(7);
      });

      it(`https://github.com/Brevilabs/obsidian-copilot-private/issues/634 does not title a chat from its /compact message`, async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { getDescriptor: firstPromptTitleDescriptor });

        await session.sendPrompt("/compact").turn;
        expect(session.getLabel()).toBeNull();

        await session.sendPrompt("Plan the migration").turn;
        expect(session.getLabel()).toBe("Plan the migration");
      });

      it(`https://github.com/Brevilabs/obsidian-copilot-private/issues/634 wraps text that only mentions /compact like any other message`, async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);

        await session.sendPrompt("please /compact", { notes: [noteFile], urls: [] }).turn;

        const text = (promptBlocks(mock, 0)[0] as { text: string }).text;
        expect(text).toContain("<copilot-context>");
        expect(text).toContain("<user-message>\nplease /compact\n</user-message>");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/739 hands the cause back once in the same reply when the agent stops at its output limit, failing the cut-off tool call first", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        mock.prompt
          .mockImplementationOnce(async () => {
            mock.emitUpdate({
              sessionUpdate: "tool_call",
              toolCallId: "w1",
              title: "write",
              kind: "edit",
              status: "pending",
            });
            return { stopReason: "max_tokens" as const };
          })
          .mockImplementationOnce(async () => {
            mock.emitUpdate(replayText("agent_message_chunk", "Saved the note in blocks."));
            return { stopReason: "end_turn" as const };
          });

        expect(await session.sendPrompt("Write the meeting note").turn).toBe("end_turn");

        expect(mock.prompt).toHaveBeenCalledTimes(2);
        expect(mock.prompt.mock.calls[1][0]).toEqual({
          sessionId: "acp-1",
          promptId: expect.any(String),
          prompt: [{ type: "text", text: OUTPUT_LIMIT_CONTINUATION_PROMPT }],
        });
        expect(bubbles(session).map((b) => b.sender)).toEqual([USER_SENDER, AI_SENDER]);
        expect(aiMessage(session)?.parts).toEqual([
          expect.objectContaining({ kind: "tool_call", id: "w1", status: "failed" }),
          { kind: "text", text: "Saved the note in blocks." },
        ]);
        expect(aiMessage(session)?.turnStopReason).toBe("end_turn");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/739 shows the cut-off tool call as failed before the continuation runs", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        const notifiedToolCalls: unknown[] = [];
        subscribeTo(session, {
          onMessagesChanged: () => notifiedToolCalls.push(aiMessage(session)?.parts?.[0]),
        });
        let toolCallsSeenByContinuation: unknown[] = [];
        mock.prompt
          .mockImplementationOnce(async () => {
            mock.emitUpdate({
              sessionUpdate: "tool_call",
              toolCallId: "w1",
              title: "write",
              kind: "edit",
              status: "pending",
            });
            return { stopReason: "max_tokens" as const };
          })
          .mockImplementationOnce(async () => {
            toolCallsSeenByContinuation = [...notifiedToolCalls];
            return { stopReason: "end_turn" as const };
          });

        await session.sendPrompt("Write the meeting note").turn;

        expect(toolCallsSeenByContinuation).toContainEqual(
          expect.objectContaining({ kind: "tool_call", id: "w1", status: "failed" })
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/739 continues at most once, leaving the reply at max_tokens when the agent is cut off again", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        mock.prompt.mockResolvedValue({ stopReason: "max_tokens" });

        expect(await session.sendPrompt("Write the meeting note").turn).toBe("max_tokens");

        expect(mock.prompt).toHaveBeenCalledTimes(2);
        expect(aiMessage(session)?.turnStopReason).toBe("max_tokens");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/739 never continues a turn the user cancelled or the model refused", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("Write the meeting note");
        await session.cancel();
        finishPrompt("max_tokens");
        expect(await turn).toBe("cancelled");

        mock.prompt.mockResolvedValueOnce({ stopReason: "refusal" });
        expect(await session.sendPrompt("Write the meeting note").turn).toBe("refusal");

        expect(mock.prompt).toHaveBeenCalledTimes(2);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/739 fails a tool call the agent left pending when its turn ends", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        mock.prompt.mockImplementationOnce(async () => {
          mock.emitUpdate({
            sessionUpdate: "tool_call",
            toolCallId: "e1",
            title: "edit",
            status: "pending",
          });
          return { stopReason: "end_turn" as const };
        });

        await session.sendPrompt("Write the meeting note").turn;

        expect(aiMessage(session)?.parts).toEqual([
          expect.objectContaining({ kind: "tool_call", id: "e1", status: "failed" }),
        ]);
      });

      it("marks an empty completed turn as a visible error message", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);

        await session.sendPrompt("hi").turn;

        const placeholder = aiMessage(session);
        expect(placeholder?.isErrorMessage).toBe(true);
        expect(placeholder?.message).toMatch(
          /without returning any assistant text or tool activity/
        );
      });

      it("replaces the compaction row in the in-flight reply as its status advances, keeping when it started", async () => {
        jest.useFakeTimers();
        try {
          jest.setSystemTime(10_000);
          const mock = makeMockBackend();
          const finishPrompt = holdPrompt(mock);
          const session = makeSession(mock);
          const { turn } = session.sendPrompt("/compact");

          mock.emitUpdate({
            sessionUpdate: "compaction",
            id: "c1",
            status: "in_progress",
            trigger: "manual",
          });
          jest.advanceTimersByTime(7_000);
          mock.emitUpdate({
            sessionUpdate: "compaction",
            id: "c1",
            status: "completed",
            trigger: "manual",
            preTokens: 182_000,
            postTokens: 24_000,
          });

          expect(aiMessage(session)?.parts).toEqual([
            {
              kind: "compaction",
              id: "c1",
              status: "completed",
              trigger: "manual",
              preTokens: 182_000,
              postTokens: 24_000,
              startedAtMs: 10_000,
            },
          ]);

          finishPrompt();
          await turn;
        } finally {
          jest.useRealTimers();
        }
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/633 finishes a turn whose only activity is a compaction without the empty-turn error", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("/compact");
        mock.emitUpdate({
          sessionUpdate: "compaction",
          id: "c1",
          status: "completed",
          trigger: "manual",
        });

        finishPrompt();
        await turn;

        const reply = aiMessage(session);
        expect(reply?.isErrorMessage).toBeFalsy();
        expect(reply?.message).toBe("");
        expect(reply?.turnStopReason).toBe("end_turn");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/633 settles a compaction still in progress when the turn ends to cancelled", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("keep going");
        mock.emitUpdate({
          sessionUpdate: "compaction",
          id: "auto-1",
          status: "in_progress",
          trigger: "auto",
        });
        mock.emitUpdate({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: "Done." },
        });

        finishPrompt();
        await turn;

        expect(aiMessage(session)?.parts).toEqual([
          expect.objectContaining({ kind: "compaction", id: "auto-1", status: "cancelled" }),
          { kind: "text", text: "Done." },
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/633 settles a compaction still in progress to failed and reports the prompt's error once, on the turn, when the prompt rejects", async () => {
        const mock = makeMockBackend();
        let rejectPrompt: (error: Error) => void = () => {};
        mock.prompt.mockImplementation(
          () =>
            new Promise((_resolve, reject) => {
              rejectPrompt = reject;
            })
        );
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("/compact");
        mock.emitUpdate({
          sessionUpdate: "compaction",
          id: "c1",
          status: "in_progress",
          trigger: "manual",
        });

        rejectPrompt(new Error("stream error"));
        await expect(turn).rejects.toThrow("stream error");

        const message = aiMessage(session);
        expect(message?.parts?.[0]).toMatchObject({
          kind: "compaction",
          status: "failed",
          error: undefined,
        });
        expect(message?.message).toContain("stream error");
      });

      it("shows the nested provider error on the placeholder when the prompt rejects", async () => {
        const mock = makeMockBackend();
        const error = new Error("stream error");
        (error as { cause?: unknown }).cause = {
          data: {
            error: {
              type: "FreeUsageLimitError",
              message: "Rate limit exceeded. Please try again later.",
            },
          },
        };
        mock.prompt.mockRejectedValueOnce(error);
        const session = makeSession(mock);

        await expect(session.sendPrompt("hi").turn).rejects.toThrow("stream error");

        const placeholder = aiMessage(session);
        expect(placeholder?.isErrorMessage).toBe(true);
        expect(placeholder?.message).toContain("FreeUsageLimitError");
        expect(placeholder?.message).toContain("Rate limit exceeded");
        expect(placeholder?.turnDurationMs).toEqual(expect.any(Number));
      });

      it("surfaces a provider error stringified inside data.message (codex-acp)", async () => {
        const mock = makeMockBackend();
        const error = new Error("Internal error");
        (error as { data?: unknown }).data = {
          message: JSON.stringify({
            type: "error",
            status: 400,
            error: {
              type: "invalid_request_error",
              message:
                "The 'gpt-5.5' model requires a newer version of Codex. Please upgrade to the latest app or CLI and try again.",
            },
          }),
          codex_error_info: "other",
        };
        mock.prompt.mockRejectedValueOnce(error);
        const session = makeSession(mock, { backendId: "codex" });

        await expect(session.sendPrompt("hi").turn).rejects.toThrow("Internal error");

        const placeholder = aiMessage(session);
        expect(placeholder?.isErrorMessage).toBe(true);
        expect(placeholder?.message).toContain("invalid_request_error");
        expect(placeholder?.message).toContain("requires a newer version of Codex");
      });

      it("renders a visible error (not an empty bubble) when the backend refuses the prompt because auth is required", async () => {
        const mock = makeMockBackend();
        mock.asBackend.prompt = () =>
          Promise.reject(new AuthRequiredError("You're not signed in to Claude."));
        const session = makeSession(mock, { backendId: "claude" });

        await expect(session.sendPrompt("hi").turn).rejects.toBeInstanceOf(AuthRequiredError);

        const placeholder = aiMessage(session);
        expect(placeholder?.isErrorMessage).toBe(true);
        expect(placeholder?.message).toContain("not signed in to Claude");
        expect(session.getStatus()).toBe("error");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 hands a message sent while the agent works to a backend that takes mid-turn input at once, and lists it as queued instead of showing it", async () => {
        const mock = makeMockBackend();
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("list the notes");

        const steer = session.sendPrompt("only do the first two");

        await waitFor(() => expect(sent).toHaveLength(2));
        expect(promptText(sent[1])).toContain("only do the first two");
        expect(sent[1].promptId).toBe(steer.userMessageId);
        expect(session.getQueuedPrompts()).toEqual([
          expect.objectContaining({ id: steer.userMessageId, text: "only do the first two" }),
        ]);
        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "list the notes" },
          { sender: AI_SENDER, message: "" },
        ]);
        expect(session.getStatus()).toBe("running");
      });

      describe(`while a turn runs on a backend without mid-turn input (${ISSUE_943})`, () => {
        it(`${ISSUE_943} holds a message until the running turn ends, then sends it as the next turn below that turn's reply`, async () => {
          const mock = makeMockBackend();
          const turns = controlTurns(mock);
          const session = makeSession(mock);
          session.sendPrompt("list the notes");
          await waitFor(() => expect(turns).toHaveLength(1));

          const relay = session.sendPrompt("Maya says: ship it");

          expect(session.getQueuedPrompts()).toEqual([]);
          expect(bubbles(session).map((b) => b.message)).toEqual(["list the notes", ""]);
          turns[0].reply("Alpha, Beta.");
          turns[0].end();
          await waitFor(() => expect(turns).toHaveLength(2));
          expect(promptText(turns[1].input)).toBe("Maya says: ship it");
          expect(turns[1].input.promptId).toBe(relay.userMessageId);
          turns[1].reply("Noted.");
          turns[1].end();
          await expect(relay.turn).resolves.toBe("end_turn");
          expect(bubbles(session)).toEqual([
            { sender: USER_SENDER, message: "list the notes" },
            { sender: AI_SENDER, message: "Alpha, Beta." },
            { sender: USER_SENDER, message: "Maya says: ship it" },
            { sender: AI_SENDER, message: "Noted." },
          ]);
        });

        it(`${ISSUE_943} sends several held messages one turn each, in the order they were sent, including one sent while an earlier held message runs`, async () => {
          const mock = makeMockBackend();
          const turns = controlTurns(mock);
          const session = makeSession(mock);
          session.sendPrompt("list the notes");
          await waitFor(() => expect(turns).toHaveLength(1));
          session.sendPrompt("first relay");
          session.sendPrompt("second relay");

          turns[0].end();
          await waitFor(() => expect(turns).toHaveLength(2));
          const third = session.sendPrompt("third relay");
          turns[1].end();
          await waitFor(() => expect(turns).toHaveLength(3));
          turns[2].end();
          await waitFor(() => expect(turns).toHaveLength(4));
          turns[3].end();
          await third.turn;

          expect(turns.map((t) => promptText(t.input))).toEqual([
            "list the notes",
            "first relay",
            "second relay",
            "third relay",
          ]);
        });

        it(`${ISSUE_943} keeps the chat running, never reporting it idle, from the end of the turn until every held message has run, so the composer keeps its own held messages until then`, async () => {
          const mock = makeMockBackend();
          const turns = controlTurns(mock);
          const session = makeSession(mock);
          const statuses: string[] = [];
          subscribeTo(session, { onStatusChanged: (status) => statuses.push(status) });
          session.sendPrompt("list the notes");
          await waitFor(() => expect(turns).toHaveLength(1));
          const relay = session.sendPrompt("Maya says: ship it");

          turns[0].end();
          await waitFor(() => expect(turns).toHaveLength(2));
          expect(session.getStatus()).toBe("running");
          turns[1].end();
          await relay.turn;

          expect(statuses).toEqual(["running", "running", "idle"]);
          expect(session.getStatus()).toBe("idle");
        });

        it.each([
          ["fails", { stopReason: "end_turn", error: new Error("rate limited") }],
          ["is ended by the agent, as on a declined permission", { stopReason: "cancelled" }],
        ] as const)(
          `${ISSUE_943} sends a held message when the running turn %s`,
          async (_ending, outcome) => {
            const mock = makeMockBackend();
            const turns = controlTurns(mock);
            const session = makeSession(mock);
            const first = session.sendPrompt("list the notes");
            first.turn.catch(() => undefined);
            await waitFor(() => expect(turns).toHaveLength(1));
            const relay = session.sendPrompt("Maya says: ship it");

            turns[0].end(outcome);
            await waitFor(() => expect(turns).toHaveLength(2));
            turns[1].end();

            await expect(relay.turn).resolves.toBe("end_turn");
            expect(promptText(turns[1].input)).toBe("Maya says: ship it");
          }
        );

        it(`${ISSUE_943} rejects a held message's turn when its own turn fails, and still sends the message held behind it`, async () => {
          const mock = makeMockBackend();
          const turns = controlTurns(mock);
          const session = makeSession(mock);
          session.sendPrompt("list the notes");
          await waitFor(() => expect(turns).toHaveLength(1));
          const failed = session.sendPrompt("Maya says: ship it");
          const next = session.sendPrompt("Leo says: wait");

          turns[0].end();
          await waitFor(() => expect(turns).toHaveLength(2));
          turns[1].end({ stopReason: "end_turn", error: new Error("rate limited") });
          await expect(failed.turn).rejects.toThrow("rate limited");
          await waitFor(() => expect(turns).toHaveLength(3));
          turns[2].end();

          await expect(next.turn).resolves.toBe("end_turn");
          expect(promptText(turns[2].input)).toBe("Leo says: wait");
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 refuses /compact while the agent works, even on a backend that takes mid-turn input", () => {
        const mock = makeMockBackend();
        recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("list the notes");

        expect(() => session.sendPrompt("/compact")).toThrow(
          "Session already has a turn in flight"
        );
        expect(session.getQueuedPrompts()).toEqual([]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 shows a queued message at the point it reached the agent, keeps the work before it in its own reply, and renders later work below it in the same turn", async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        const first = session.sendPrompt("list the notes");
        await waitFor(() => expect(sent).toHaveLength(1));
        emit({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        emit(replayText("agent_message_chunk", "Alpha: about A."));
        const steer = session.sendPrompt("only do the first two");
        await waitFor(() => expect(sent).toHaveLength(2));

        emit({ sessionUpdate: "message_delivered", promptId: steer.userMessageId });
        emit(replayText("agent_message_chunk", "Beta: about B. Stopping there."));

        expect(session.getQueuedPrompts()).toEqual([]);
        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "list the notes" },
          { sender: AI_SENDER, message: "Alpha: about A." },
          { sender: USER_SENDER, message: "only do the first two" },
          { sender: AI_SENDER, message: "Beta: about B. Stopping there." },
        ]);
        expect(aiMessages(session)[0].turnStopReason).toBe("end_turn");
        expect(session.getStatus()).toBe("running");
        emit({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "end_turn" });
        await expect(first.turn).resolves.toBe("end_turn");
        await expect(steer.turn).resolves.toBe("end_turn");
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 ends a turn without an error when the agent adds nothing after a queued message, since its earlier work is already shown", async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        const first = session.sendPrompt("list the notes");
        await waitFor(() => expect(sent).toHaveLength(1));
        emit({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        emit(replayText("agent_message_chunk", "Alpha: about A."));
        const steer = session.sendPrompt("that's enough, no reply needed");
        await waitFor(() => expect(sent).toHaveLength(2));
        emit({ sessionUpdate: "message_delivered", promptId: steer.userMessageId });

        emit({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "end_turn" });

        await expect(first.turn).resolves.toBe("end_turn");
        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "list the notes" },
          { sender: AI_SENDER, message: "Alpha: about A." },
          { sender: USER_SENDER, message: "that's enough, no reply needed" },
          { sender: AI_SENDER, message: "" },
        ]);
        expect(aiMessages(session).some((m) => m.isErrorMessage)).toBe(false);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 leaves no empty reply above a queued message the agent takes before saying anything", async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("first");
        const steer = session.sendPrompt("second");
        await waitFor(() => expect(sent).toHaveLength(2));

        emit({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        emit({ sessionUpdate: "message_delivered", promptId: steer.userMessageId });
        emit(replayText("agent_message_chunk", "Both answered."));

        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "first" },
          { sender: USER_SENDER, message: "second" },
          { sender: AI_SENDER, message: "Both answered." },
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 shows a queued message that runs after the turn as its own exchange", async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("first");
        await waitFor(() => expect(sent).toHaveLength(1));
        emit({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        emit(replayText("agent_message_chunk", "First answer."));
        const steer = session.sendPrompt("now this");
        await waitFor(() => expect(sent).toHaveLength(2));
        emit({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "end_turn" });
        await waitFor(() => expect(session.getStatus()).toBe("idle"));
        expect(session.getQueuedPrompts()).toHaveLength(1);

        emit({ sessionUpdate: "message_delivered", promptId: steer.userMessageId });
        emit({ sessionUpdate: "turn_started", turnId: "t2" });
        emit(replayText("agent_message_chunk", "Second answer."));
        emit({ sessionUpdate: "turn_ended", turnId: "t2", stopReason: "end_turn" });

        await expect(steer.turn).resolves.toBe("end_turn");
        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "first" },
          { sender: AI_SENDER, message: "First answer." },
          { sender: USER_SENDER, message: "now this" },
          { sender: AI_SENDER, message: "Second answer." },
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 hands messages to the backend in the order they were sent, even while an earlier one is still being handed over", async () => {
        const mock = makeMockBackend();
        const order: string[] = [];
        let acceptFirst!: () => void;
        mock.asBackend.prompt = (input) => {
          order.push(promptText(input));
          if (order.length > 1) return Promise.resolve();
          return new Promise<void>((resolve) => (acceptFirst = resolve));
        };
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("first");
        session.sendPrompt("second");
        session.sendPrompt("third");
        await waitFor(() => expect(order).toHaveLength(1));
        expect(order[0]).toContain("first");

        acceptFirst();

        await waitFor(() => expect(order).toHaveLength(3));
        expect(order[1]).toContain("second");
        expect(order[2]).toContain("third");
      });

      it(`returns a queued message the backend refuses to the composer, fails its send, and tells the user (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("first");
        await waitFor(() => expect(sent).toHaveLength(1));
        mock.asBackend.prompt = () => Promise.reject(new Error("pipe closed"));
        jest.mocked(Notice).mockClear();

        const steer = session.sendPrompt("second");

        await expect(steer.turn).rejects.toThrow("pipe closed");
        expect(session.getQueuedPrompts()).toEqual([]);
        expect(session.takeWithdrawnPrompts().map((p) => p.text)).toEqual(["second"]);
        expect(Notice).toHaveBeenCalledWith("Failed to send message. Please try again.");
      });

      it(`clears queued messages the agent withdraws, such as when it exits, and hands them back for the composer (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("first");
        const steer = session.sendPrompt("second");
        await waitFor(() => expect(sent).toHaveLength(2));

        mock.emitUpdate({ sessionUpdate: "messages_withdrawn", promptIds: [steer.userMessageId] });

        await expect(steer.turn).resolves.toBe("cancelled");
        expect(session.getQueuedPrompts()).toEqual([]);
        expect(session.takeWithdrawnPrompts().map((p) => p.text)).toEqual(["second"]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 shows the reply at send, fills it once the turn starts, and stays running from send to the turn's end", async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        let promptId = "";
        mock.asBackend.prompt = async (input) => {
          promptId = input.promptId;
        };
        const session = makeSession(mock);

        const { turn } = session.sendPrompt("hi");
        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "hi" },
          { sender: AI_SENDER, message: "" },
        ]);
        expect(session.getStatus()).toBe("running");

        emit({ sessionUpdate: "message_delivered", promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        emit(replayText("agent_message_chunk", "hello"));
        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "hi" },
          { sender: AI_SENDER, message: "hello" },
        ]);
        emit({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "end_turn" });

        expect(await turn).toBe("end_turn");
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 leaves a prompt waiting through a turn that ended before the prompt was delivered", async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        let promptId = "";
        mock.asBackend.prompt = async (input) => {
          promptId = input.promptId;
        };
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("follow-up");

        emit({ sessionUpdate: "turn_started", turnId: "earlier" });
        emit(replayText("agent_message_chunk", "earlier work"));
        emit({ sessionUpdate: "turn_ended", turnId: "earlier", stopReason: "refusal" });
        emit({ sessionUpdate: "message_delivered", promptId });
        emit({ sessionUpdate: "turn_started", turnId: "answer" });
        emit(replayText("agent_message_chunk", "the answer"));
        emit({ sessionUpdate: "turn_ended", turnId: "answer", stopReason: "end_turn" });

        expect(await turn).toBe("end_turn");
        expect(aiMessages(session).map((m) => m.message)).toEqual(["earlier work", "the answer"]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 gives a turn the agent starts before a sent prompt arrives its own reply, and answers the prompt in a reply below it", async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        let promptId = "";
        mock.asBackend.prompt = async (input) => {
          promptId = input.promptId;
        };
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("unrelated question");

        emit({ sessionUpdate: "turn_started", turnId: "notification" });
        emit(replayText("agent_message_chunk", "The subagent finished."));
        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "unrelated question" },
          { sender: AI_SENDER, message: "The subagent finished." },
        ]);
        emit({ sessionUpdate: "turn_ended", turnId: "notification", stopReason: "end_turn" });
        emit({ sessionUpdate: "message_delivered", promptId });
        emit({ sessionUpdate: "turn_started", turnId: "answer" });
        emit(replayText("agent_message_chunk", "Here is the answer."));
        emit({ sessionUpdate: "turn_ended", turnId: "answer", stopReason: "end_turn" });

        expect(await turn).toBe("end_turn");
        expect(bubbles(session)).toEqual([
          { sender: USER_SENDER, message: "unrelated question" },
          { sender: AI_SENDER, message: "The subagent finished." },
          { sender: AI_SENDER, message: "Here is the answer." },
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 times a reply the agent starts on its own from when the agent began the turn", async () => {
        const now = jest.spyOn(Date, "now").mockReturnValue(100_000);
        try {
          const mock = makeMockBackend();
          const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
          const session = makeSession(mock);

          emit({ sessionUpdate: "turn_started", turnId: "notification", startedAt: 92_000 });
          emit(replayText("agent_message_chunk", "The subagent finished."));
          now.mockReturnValue(101_000);
          emit({ sessionUpdate: "turn_ended", turnId: "notification", stopReason: "end_turn" });

          await waitFor(() => expect(aiMessage(session)?.turnStopReason).toBe("end_turn"));
          expect(aiMessage(session)?.turnDurationMs).toBe(9_000);
        } finally {
          now.mockRestore();
        }
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 settles a prompt the agent withdrew as cancelled", async () => {
        const mock = makeMockBackend();
        let promptId = "";
        mock.asBackend.prompt = async (input) => {
          promptId = input.promptId;
        };
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("hi");
        await waitFor(() => expect(promptId).not.toBe(""));

        mock.emitUpdate({ sessionUpdate: "messages_withdrawn", promptIds: [promptId] });

        expect(await turn).toBe("cancelled");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 shows a disconnect in the waiting reply, settles the prompt, and sends the next prompt normally", async () => {
        const mock = makeMockBackend();
        let promptId = "";
        const realPrompt = mock.asBackend.prompt;
        mock.asBackend.prompt = async (input) => {
          promptId = input.promptId;
        };
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("hi");
        await waitFor(() => expect(promptId).not.toBe(""));

        mock.emitUpdate({ sessionUpdate: "messages_withdrawn", promptIds: [promptId] });
        mock.emitUpdate({
          sessionUpdate: "session_disconnected",
          error: new Error("Claude Code stopped unexpectedly."),
        });
        expect(await turn).toBe("cancelled");
        expect(aiMessage(session)).toMatchObject({
          isErrorMessage: true,
          message: expect.stringContaining("Claude Code stopped unexpectedly."),
        });
        expect(session.getStatus()).toBe("error");

        mock.asBackend.prompt = realPrompt;
        expect(await session.sendPrompt("again").turn).toBe("end_turn");
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 ignores the end of a turn that is not running", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("hi");
        mock.emitUpdate(replayText("agent_message_chunk", "still working"));

        mock.emitUpdate({ sessionUpdate: "turn_ended", turnId: "unknown", stopReason: "end_turn" });

        expect(session.getStatus()).toBe("running");
        expect(aiMessage(session)?.turnStopReason).toBeUndefined();
        finishPrompt();
        expect(await turn).toBe("end_turn");
      });

      it("appends streamed message chunks to the assistant placeholder", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("hi");

        mock.emitUpdate({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: "Hello" },
        });
        mock.emitUpdate({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: ", world." },
        });

        const placeholder = aiMessage(session);
        expect(placeholder?.message).toBe("Hello, world.");

        finishPrompt();
        await turn;
      });

      it("appends a content chunk that trails past the prompt result (messageId race)", async () => {
        jest.useFakeTimers();
        try {
          jest.setSystemTime(10_000);
          const mock = makeMockBackend();
          const finishPrompt = holdPrompt(mock);
          const session = makeSession(mock);
          const { turn } = session.sendPrompt("hi");

          mock.emitUpdate({
            sessionUpdate: "agent_message_chunk",
            messageId: "msg-1",
            content: { type: "text", text: "Hello" },
          });
          jest.setSystemTime(20_000);
          finishPrompt();
          await turn;
          expect(aiMessage(session)?.turnDurationMs).toBe(10_000);

          jest.setSystemTime(25_000);
          mock.emitUpdate({
            sessionUpdate: "agent_message_chunk",
            messageId: "msg-1",
            content: { type: "text", text: ", world." },
          });

          const placeholder = aiMessage(session);
          expect(placeholder?.message).toBe("Hello, world.");
          expect(placeholder?.turnDurationMs).toBe(15_000);
        } finally {
          jest.useRealTimers();
        }
      });

      it("routes a trailing chunk to its own message, not a newer turn", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);

        const { turn: turnA } = session.sendPrompt("first");
        mock.emitUpdate({
          sessionUpdate: "agent_message_chunk",
          messageId: "msg-a",
          content: { type: "text", text: "A-before" },
        });
        finishPrompt();
        await turnA;

        const { turn: turnB } = session.sendPrompt("second");
        mock.emitUpdate({
          sessionUpdate: "agent_message_chunk",
          messageId: "msg-b",
          content: { type: "text", text: "B-text" },
        });
        mock.emitUpdate({
          sessionUpdate: "agent_message_chunk",
          messageId: "msg-a",
          content: { type: "text", text: "A-after" },
        });

        const ai = aiMessages(session);
        expect(ai[0]?.message).toBe("A-beforeA-after");
        expect(ai[1]?.message).toBe("B-text");

        finishPrompt();
        await turnB;
      });

      it("merges a tool_call and its later tool_call_update into one tool part", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("hi");

        mock.emitUpdate({
          sessionUpdate: "tool_call",
          toolCallId: "tc1",
          title: "Read README",
          kind: "read",
          status: "pending",
          rawInput: { path: "README.md" },
        });
        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tc1",
          status: "completed",
          content: [{ type: "content", content: { type: "text", text: "file contents" } }],
        });

        const placeholder = aiMessage(session);
        expect(placeholder?.parts).toHaveLength(1);
        expect(placeholder?.parts?.[0]).toMatchObject({
          kind: "tool_call",
          id: "tc1",
          title: "Read README",
          status: "completed",
          output: [{ type: "text", text: "file contents" }],
        });

        finishPrompt();
        await turn;
      });

      it("routes a tool_call_update for a prior turn's tool call to its original message", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude-code" });

        const first = session.sendPrompt("launch a background agent");
        mock.emitUpdate({
          sessionUpdate: "tool_call",
          toolCallId: "tc-agent",
          title: "Agent",
          status: "in_progress",
        });
        finishPrompt();
        await first.turn;

        const second = session.sendPrompt("meanwhile");
        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tc-agent",
          status: "completed",
          content: [{ type: "content", content: { type: "text", text: "agent report" } }],
        });

        const ai = aiMessages(session);
        expect(ai[0]?.parts?.[0]).toMatchObject({
          kind: "tool_call",
          id: "tc-agent",
          status: "completed",
          output: [{ type: "text", text: "agent report" }],
        });
        expect(ai[1]?.parts ?? []).toHaveLength(0);

        finishPrompt();
        await second.turn;

        const laterTurn = aiMessages(session)[1];
        expect(laterTurn).toMatchObject({ message: "", turnStopReason: "end_turn" });
        expect(laterTurn?.isErrorMessage).not.toBe(true);
      });

      it("merges partial progress updates into the tool part's progress", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude-code" });
        const { turn } = session.sendPrompt("hi");

        mock.emitUpdate({
          sessionUpdate: "tool_call",
          toolCallId: "tc1",
          title: "Agent",
          status: "in_progress",
          progress: { description: "Inspect vault", toolUses: 1 },
        });
        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tc1",
          progress: { toolUses: 3, durationMs: 9851 },
        });

        const part = aiMessage(session)?.parts?.[0];
        expect(part).toMatchObject({
          kind: "tool_call",
          progress: { description: "Inspect vault", toolUses: 3, durationMs: 9851 },
        });

        finishPrompt();
        await turn;
      });

      const storedToolOutput = async (text: string): Promise<AgentToolCallOutput | undefined> => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "codex" });
        const { turn } = session.sendPrompt("hi");
        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tc1",
          status: "completed",
          content: [{ type: "content", content: { type: "text", text } }],
        });
        const part = aiMessage(session)?.parts?.[0];
        finishPrompt();
        await turn;
        if (part?.kind !== "tool_call") throw new Error("expected tool_call part");
        return part.output?.[0];
      };

      it("stores a large (but under-cap) text tool output in full", async () => {
        const text = "x".repeat(100_000);
        expect(await storedToolOutput(text)).toEqual({ type: "text", text });
      });

      it("trims a runaway tool output above the backstop, noting the agent got it all", async () => {
        const output = await storedToolOutput("y".repeat(300_000));
        if (output?.type !== "text") throw new Error("expected text output");
        expect(output.text.length).toBeLessThan(300_000);
        expect(output.text).toContain("Display trimmed");
        expect(output.text).toContain("The agent received the full output");
      });

      it("builds the <project_context> block when the first prompt is sent and injects it into that prompt only", async () => {
        const mock = makeMockBackend();
        const getProjectContextBlock = jest.fn(
          () => "<project_context>\n## Included folders\n- `/vault/Papers`\n</project_context>"
        );
        const session = startSession(mock, {
          cwd: "/vault/Projects/p",
          projectId: "proj-7",
          getProjectContextBlock,
        });
        await session.ready;
        expect(getProjectContextBlock).not.toHaveBeenCalled();

        await session.sendPrompt("first").turn;
        await session.sendPrompt("second").turn;

        const promptText = (call: number): string => {
          const input = mock.prompt.mock.calls[call][0] as {
            prompt: Array<{ type: string; text?: string }>;
          };
          return input.prompt.map((b) => b.text ?? "").join("\n");
        };
        expect(promptText(0)).toContain("<project_context>");
        expect(promptText(0)).toContain("`/vault/Papers`");
        expect(promptText(0)).toContain("<user-message>\nfirst\n</user-message>");
        expect(promptText(1)).not.toContain("<project_context>");
        expect(getProjectContextBlock).toHaveBeenCalledTimes(1);
      });

      it("re-injects the <project_context> block on retry when the first prompt fails", async () => {
        const mock = makeMockBackend();
        mock.prompt.mockRejectedValueOnce(new Error("transport down"));
        const session = startSession(mock, {
          cwd: "/vault/Projects/p",
          projectId: "proj-7",
          getProjectContextBlock: () =>
            "<project_context>\n## Included folders\n- `/vault/Papers`\n</project_context>",
        });
        await session.ready;

        await expect(session.sendPrompt("first").turn).rejects.toThrow("transport down");
        await session.sendPrompt("retry").turn;

        const promptText = (call: number): string => {
          const input = mock.prompt.mock.calls[call][0] as {
            prompt: Array<{ type: string; text?: string }>;
          };
          return input.prompt.map((b) => b.text ?? "").join("\n");
        };
        expect(promptText(0)).toContain("<project_context>");
        expect(promptText(1)).toContain("<project_context>");
      });

      describe("with the same web page on several turns", () => {
        const PAGE = {
          url: "https://www.youtube.com/watch?v=arj7oStGLkU",
          title: "Procrastination talk",
          isActive: true,
        };
        const fullBlock = (content: string): string =>
          `<youtube_video_context>\n<title>${PAGE.title}</title>\n<url>${PAGE.url}</url>\n<content>\n${content}\n</content>\n</youtube_video_context>`;
        const pageContext = () => ({ notes: [], urls: [], webTabs: [PAGE] });
        const promptText = (mock: MockBackend, call: number): string =>
          (mock.prompt.mock.calls[call][0] as { prompt: Array<{ text?: string }> }).prompt
            .map((b) => b.text ?? "")
            .join("\n");
        const stubWebTabs = (...blocks: string[]) => {
          const processContextWebTabs = jest.fn();
          for (const block of blocks) processContextWebTabs.mockResolvedValueOnce(block);
          return jest
            .spyOn(ContextProcessor, "getInstance")
            .mockReturnValue({ processContextWebTabs } as never);
        };

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/667 sends an unchanged page in full once, leaves it out while unchanged, and sends it in full again once it changes", async () => {
          const getInstance = stubWebTabs(
            fullBlock("TRANSCRIPT A"),
            fullBlock("TRANSCRIPT A"),
            fullBlock("TRANSCRIPT B")
          );
          try {
            const mock = makeMockBackend();
            const session = makeSession(mock);

            await session.sendPrompt("first", pageContext()).turn;
            await session.sendPrompt("second", pageContext()).turn;
            await session.sendPrompt("third", pageContext()).turn;

            expect(promptText(mock, 0)).toContain("TRANSCRIPT A");
            expect(promptText(mock, 1)).not.toContain(PAGE.url);
            expect(promptText(mock, 1)).toContain("second");
            expect(promptText(mock, 2)).toContain("TRANSCRIPT B");
          } finally {
            getInstance.mockRestore();
          }
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/667 resends the page in full after the prompt that carried it failed", async () => {
          const getInstance = stubWebTabs(fullBlock("TRANSCRIPT A"), fullBlock("TRANSCRIPT A"));
          try {
            const mock = makeMockBackend();
            mock.prompt.mockRejectedValueOnce(new Error("transport down"));
            const session = makeSession(mock);

            await expect(session.sendPrompt("first", pageContext()).turn).rejects.toThrow(
              "transport down"
            );
            await session.sendPrompt("retry", pageContext()).turn;

            expect(promptText(mock, 1)).toContain("TRANSCRIPT A");
          } finally {
            getInstance.mockRestore();
          }
        });
      });

      describe("turn file changes", () => {
        function makeVault(initial: Record<string, string>) {
          const files = new Map(Object.entries(initial));
          const adapter = new FileSystemAdapter();
          adapter.read = jest.fn((p: string) => {
            const content = files.get(p);
            return content === undefined
              ? Promise.reject(new Error(`ENOENT: ${p}`))
              : Promise.resolve(content);
          });
          const app = { vault: { adapter } } as unknown as App;
          return { files, adapter, app };
        }

        function makeSession(mock: ReturnType<typeof makeMockBackend>, app: App) {
          const session = new AgentSession({
            backend: mock.asBackend,
            backendSessionId: "acp-1",
            internalId: "internal-1",
            backendId: "claude",
            getApp: () => app,
          });
          session.completeResume(null);
          return session;
        }

        const toolCall = (
          toolCallId: string,
          kind: "edit" | "delete" | "read",
          locations: string[]
        ) => ({
          sessionId: "acp-1",
          update: {
            sessionUpdate: "tool_call" as const,
            toolCallId,
            title: kind,
            kind,
            status: "in_progress" as const,
            locations: locations.map((path) => ({ path })),
          },
        });

        const editCall = (toolCallId: string, filePath: string) =>
          toolCall(toolCallId, "edit", [filePath]);

        const toolResult = (toolCallId: string, originalFiles: Record<string, string | null>) => ({
          sessionId: "acp-1",
          update: {
            sessionUpdate: "tool_call_update" as const,
            toolCallId,
            status: "completed" as const,
            originalFiles,
          },
        });

        function fileChangesOf(session: AgentSession) {
          const messages = session.store.getDisplayMessages().filter((m) => m.sender === AI_SENDER);
          return messages[messages.length - 1]?.fileChanges;
        }

        beforeEach(() => {
          __resetVaultBaseCache();
        });

        afterEach(() => {
          __resetVaultBaseCache();
        });

        describe("in a custom agent's chat", () => {
          const MEMORY = "copilot/teammates/coco/MEMORY.md";
          const SAVE = {
            rule: "Launch videos lead with user value.",
            agentName: "Coco",
            memoryPath: MEMORY,
          };

          function agentSession(mock: ReturnType<typeof makeMockBackend>, app: App) {
            const session = new AgentSession({
              backend: mock.asBackend,
              backendSessionId: "acp-1",
              internalId: "internal-1",
              backendId: "claude",
              getApp: () => app,
              agentSlug: "coco",
              agent: { slug: "coco", prompt: "You are Coco." },
            });
            session.completeResume(null);
            return session;
          }

          function lastReply(session: AgentSession) {
            return session.store
              .getDisplayMessages()
              .filter((m) => m.sender === AI_SENDER)
              .at(-1);
          }

          it("records the agent's own edit of its MEMORY.md as an ordinary changed file, with no saved rule (https://github.com/Brevilabs/obsidian-copilot-private/issues/988)", async () => {
            const vault = makeVault({});
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              mock.emit(editCall("t1", `/vault/${MEMORY}`));
              vault.files.set(MEMORY, "## How to work\n\nA rule.\n");
              return { stopReason: "end_turn" as const };
            });
            const session = agentSession(mock, vault.app);

            await session.sendPrompt("Write this rule into your memory file.").turn;

            expect(fileChangesOf(session)?.map((change) => change.path)).toEqual([MEMORY]);
            expect(lastReply(session)?.memorySaves).toBeUndefined();
          });

          it("keeps a save recorded on the reply during the turn when the turn's changed files land (https://github.com/Brevilabs/obsidian-copilot-private/issues/988)", async () => {
            const vault = makeVault({ "notes/a.md": "one\n" });
            const mock = makeMockBackend();
            const session = agentSession(mock, vault.app);
            mock.prompt.mockImplementation(async () => {
              const reply = lastReply(session)!;
              session.store.setFileChanges(reply.id, [], [SAVE]);
              mock.emit(editCall("t1", "/vault/notes/a.md"));
              vault.files.set("notes/a.md", "one\ntwo\n");
              return { stopReason: "end_turn" as const };
            });

            await session.sendPrompt("Remember this, and add a line.").turn;

            expect(lastReply(session)?.memorySaves).toEqual([SAVE]);
            expect(fileChangesOf(session)?.map((change) => change.path)).toEqual(["notes/a.md"]);
          });
        });

        it("reports one change per file, from the file the turn first saw to the file at turn end", async () => {
          const vault = makeVault({ "notes/a.md": "one\ntwo\n" });
          const mock = makeMockBackend();
          mock.prompt.mockImplementation(async () => {
            mock.emit(editCall("t1", "/vault/notes/a.md"));
            mock.emit(editCall("t2", "/vault/notes/a.md"));
            mock.emit(editCall("t3", "/vault/notes/a.md"));
            vault.files.set("notes/a.md", "ONE\ntwo\nthree\n");
            return { stopReason: "end_turn" as const };
          });
          const session = makeSession(mock, vault.app);

          await session.sendPrompt("edit it three times").turn;

          expect(fileChangesOf(session)).toEqual([
            {
              path: "notes/a.md",
              status: "modified",
              before: "one\ntwo\n",
              after: "ONE\ntwo\nthree\n",
              additions: 2,
              deletions: 1,
            },
          ]);
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 reports one Files changed card for a turn a queued message extended, counting edits from before and after it", async () => {
          const vault = makeVault({ "notes/a.md": "a\n", "notes/b.md": "b\n" });
          const mock = makeMockBackend();
          const sent = recordPrompts(mock);
          const session = new AgentSession({
            backend: mock.asBackend,
            backendSessionId: "acp-1",
            internalId: "internal-1",
            backendId: "claude",
            getApp: () => vault.app,
            getDescriptor: midTurnDescriptor,
          });
          session.completeResume(null);
          const first = session.sendPrompt("edit a, then b");
          await waitFor(() => expect(sent).toHaveLength(1));
          mock.emitUpdate({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
          mock.emitUpdate({ sessionUpdate: "turn_started", turnId: "t1" });
          mock.emit(editCall("e1", "/vault/notes/a.md"));
          vault.files.set("notes/a.md", "A\n");
          const steer = session.sendPrompt("also uppercase b");
          await waitFor(() => expect(sent).toHaveLength(2));
          mock.emitUpdate({ sessionUpdate: "message_delivered", promptId: steer.userMessageId });
          mock.emit(editCall("e2", "/vault/notes/b.md"));
          vault.files.set("notes/b.md", "B\n");
          mock.emitUpdate({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "end_turn" });
          await first.turn;

          const replies = session.store.getDisplayMessages().filter((m) => m.sender === AI_SENDER);
          expect(replies).toHaveLength(2);
          expect(replies[0].fileChanges).toBeUndefined();
          expect(replies[1].fileChanges?.map((change) => change.path)).toEqual([
            "notes/a.md",
            "notes/b.md",
          ]);
        });

        it("reports a file missing when the turn first named it as created, and one missing at turn end as deleted", async () => {
          const vault = makeVault({ "notes/old.md": "stale\n" });
          const mock = makeMockBackend();
          mock.prompt.mockImplementation(async () => {
            mock.emit(editCall("t1", "/vault/notes/new.md"));
            mock.emit(toolCall("t2", "delete", ["/vault/notes/old.md"]));
            vault.files.set("notes/new.md", "fresh\n");
            vault.files.delete("notes/old.md");
            return { stopReason: "end_turn" as const };
          });
          const session = makeSession(mock, vault.app);

          await session.sendPrompt("replace the old note").turn;

          expect(fileChangesOf(session)).toEqual([
            {
              path: "notes/new.md",
              status: "created",
              before: null,
              after: "fresh\n",
              additions: 1,
              deletions: 0,
            },
            {
              path: "notes/old.md",
              status: "deleted",
              before: "stale\n",
              after: null,
              additions: 0,
              deletions: 1,
            },
          ]);
        });

        it("reports nothing for a file the turn edited and then restored", async () => {
          const vault = makeVault({ "notes/a.md": "original\n" });
          const mock = makeMockBackend();
          mock.prompt.mockImplementation(async () => {
            mock.emit(editCall("t1", "/vault/notes/a.md"));
            vault.files.set("notes/a.md", "changed\n");
            vault.files.set("notes/a.md", "original\n");
            return { stopReason: "end_turn" as const };
          });
          const session = makeSession(mock, vault.app);

          await session.sendPrompt("edit and undo").turn;

          expect(fileChangesOf(session)).toBeUndefined();
        });

        it("leaves a file the turn only read out of the reported changes https://github.com/Brevilabs/obsidian-copilot-private/issues/347", async () => {
          const vault = makeVault({ "notes/a.md": "unchanged\n" });
          const mock = makeMockBackend();
          mock.prompt.mockImplementation(async () => {
            mock.emit(toolCall("t1", "read", ["/vault/notes/a.md"]));
            vault.files.set("notes/a.md", "changed by someone else\n");
            return { stopReason: "end_turn" as const };
          });
          const session = makeSession(mock, vault.app);

          await session.sendPrompt("read it").turn;

          expect(fileChangesOf(session)).toBeUndefined();
        });

        it("ignores paths outside the vault and inside hidden folders https://github.com/Brevilabs/obsidian-copilot-private/issues/347", async () => {
          const vault = makeVault({});
          const mock = makeMockBackend();
          mock.prompt.mockImplementation(async () => {
            mock.emit(editCall("t1", "/tmp/scratch.md"));
            mock.emit(editCall("t2", "/vault/.config/plugins/copilot/data.json"));
            vault.files.set(".config/plugins/copilot/data.json", "{}");
            return { stopReason: "end_turn" as const };
          });
          const session = makeSession(mock, vault.app);

          await session.sendPrompt("touch everything").turn;

          expect(fileChangesOf(session)).toBeUndefined();
          expect(vault.adapter.read).not.toHaveBeenCalled();
        });

        it("still reports what landed when the user cancels the turn", async () => {
          const vault = makeVault({ "notes/a.md": "one\n" });
          const mock = makeMockBackend();
          let markPromptEntered!: () => void;
          const promptEntered = new Promise<void>((resolve) => {
            markPromptEntered = resolve;
          });
          mock.prompt.mockImplementation(() => {
            mock.emit(editCall("t1", "/vault/notes/a.md"));
            vault.files.set("notes/a.md", "one\ntwo\n");
            markPromptEntered();
            return new Promise<never>(() => {});
          });
          const session = makeSession(mock, vault.app);
          const changesShown = new Promise<void>((resolve) => {
            subscribeTo(session, {
              onMessagesChanged: () => {
                if (fileChangesOf(session)) resolve();
              },
            });
          });

          const { turn } = session.sendPrompt("edit it");
          await promptEntered;
          await session.cancel();
          await turn;
          await changesShown;

          expect(fileChangesOf(session)).toMatchObject([
            { path: "notes/a.md", status: "modified", additions: 1, deletions: 0 },
          ]);
        });

        it("starts each turn from a clean slate so an earlier turn's files are not re-reported", async () => {
          const vault = makeVault({ "notes/a.md": "one\n" });
          const mock = makeMockBackend();
          mock.prompt.mockImplementationOnce(async () => {
            mock.emit(editCall("t1", "/vault/notes/a.md"));
            vault.files.set("notes/a.md", "one\ntwo\n");
            return { stopReason: "end_turn" as const };
          });
          mock.prompt.mockImplementationOnce(async () => ({ stopReason: "end_turn" as const }));
          const session = makeSession(mock, vault.app);

          await session.sendPrompt("edit it").turn;
          expect(fileChangesOf(session)).toHaveLength(1);

          await session.sendPrompt("say hello").turn;
          expect(fileChangesOf(session)).toBeUndefined();
        });

        it("ignores a late update to an earlier turn's edit so the current turn does not report it https://github.com/Brevilabs/obsidian-copilot-private/issues/347", async () => {
          const vault = makeVault({ "notes/a.md": "one\n" });
          const mock = makeMockBackend();
          mock.prompt.mockImplementationOnce(async () => {
            mock.emit(editCall("t1", "/vault/notes/a.md"));
            vault.files.set("notes/a.md", "one\ntwo\n");
            return { stopReason: "end_turn" as const };
          });
          mock.prompt.mockImplementationOnce(async () => {
            mock.emit(toolResult("t1", { "/vault/notes/a.md": "one\n" }));
            return { stopReason: "end_turn" as const };
          });
          const session = makeSession(mock, vault.app);

          await session.sendPrompt("edit it").turn;
          expect(fileChangesOf(session)).toHaveLength(1);

          await session.sendPrompt("say hello").turn;
          expect(fileChangesOf(session)).toBeUndefined();
        });

        it("captures nothing when the session has no app to read the vault through", async () => {
          const mock = makeMockBackend();
          mock.prompt.mockImplementation(async () => {
            mock.emit(editCall("t1", "notes/a.md"));
            return { stopReason: "end_turn" as const };
          });
          const session = new AgentSession({
            backend: mock.asBackend,
            backendSessionId: "acp-1",
            internalId: "internal-1",
            backendId: "claude",
          });
          session.completeResume(null);

          await session.sendPrompt("edit it").turn;

          expect(fileChangesOf(session)).toBeUndefined();
        });

        describe("before text from the first-mention snapshot", () => {
          it("snapshots as soon as a permission request names the file it wants to edit", async () => {
            const vault = makeVault({ "notes/a.md": "before the turn\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              void session.handleToolPermission({
                sessionId: "acp-1",
                toolCall: {
                  toolCallId: "t1",
                  title: "write",
                  kind: "edit",
                  locations: [{ path: "/vault/notes/a.md" }],
                },
                options: [{ optionId: "once", name: "Allow once", kind: "allow_once" }],
              });
              vault.files.set("notes/a.md", "written by the agent\n");
              mock.emit(editCall("t1", "/vault/notes/a.md"));
              return { stopReason: "end_turn" as const };
            });
            const session = makeSession(mock, vault.app);

            await session.sendPrompt("write it").turn;

            expect(fileChangesOf(session)).toMatchObject([
              { path: "notes/a.md", before: "before the turn\n", after: "written by the agent\n" },
            ]);
          });

          it("https://github.com/Brevilabs/obsidian-copilot-private/issues/946 leaves a file an @-mentioned agent asks to edit out of the chat's own turn, since that agent's reply carries it", async () => {
            const vault = makeVault({ "notes/a.md": "before the turn\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              void session.handleToolPermission({
                sessionId: "acp-leo",
                requester: { agent: { slug: "leo", name: "Leo", faceSrc: "leo.webp" } },
                toolCall: {
                  toolCallId: "leo-write",
                  title: "write",
                  kind: "edit",
                  locations: [{ path: "/vault/notes/a.md" }],
                },
                options: [{ optionId: "once", name: "Allow once", kind: "allow_once" }],
              });
              vault.files.set("notes/a.md", "written by Leo\n");
              mock.emit(editCall("t1", "/vault/notes/b.md"));
              return { stopReason: "end_turn" as const };
            });
            const session = makeSession(mock, vault.app);

            await session.sendPrompt("look at b").turn;

            expect(fileChangesOf(session)?.map((change) => change.path) ?? []).not.toContain(
              "notes/a.md"
            );
          });

          it("keeps the snapshot from an earlier read so a later write's announcement cannot overtake it", async () => {
            const vault = makeVault({ "notes/a.md": "before the turn\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              mock.emit(toolCall("t1", "read", ["/vault/notes/a.md"]));
              vault.files.set("notes/a.md", "written by the agent\n");
              mock.emit(editCall("t2", "/vault/notes/a.md"));
              return { stopReason: "end_turn" as const };
            });
            const session = makeSession(mock, vault.app);

            await session.sendPrompt("rewrite it").turn;

            expect(fileChangesOf(session)).toMatchObject([
              { path: "notes/a.md", before: "before the turn\n", after: "written by the agent\n" },
            ]);
          });

          it("captures an edit whose path and kind arrive only in later updates to the tool call", async () => {
            const vault = makeVault({ "notes/a.md": "one\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              mock.emit({
                sessionId: "acp-1",
                update: {
                  sessionUpdate: "tool_call",
                  toolCallId: "t1",
                  title: "edit",
                  kind: "edit",
                  status: "pending",
                },
              });
              mock.emit({
                sessionId: "acp-1",
                update: {
                  sessionUpdate: "tool_call_update",
                  toolCallId: "t1",
                  status: "in_progress",
                  locations: [{ path: "/vault/notes/a.md" }],
                },
              });
              vault.files.set("notes/a.md", "one\ntwo\n");
              return { stopReason: "end_turn" as const };
            });
            const session = makeSession(mock, vault.app);

            await session.sendPrompt("edit it").turn;

            expect(fileChangesOf(session)).toMatchObject([
              { path: "notes/a.md", before: "one\n", after: "one\ntwo\n" },
            ]);
          });
        });

        describe("before text from tool result originals", () => {
          it("takes the original a tool result reports over a snapshot the write overtook https://github.com/Brevilabs/obsidian-copilot-private/issues/347", async () => {
            const vault = makeVault({ "notes/a.md": "already written by the agent\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              mock.emit(editCall("t1", "/vault/notes/a.md"));
              mock.emit(toolResult("t1", { "/vault/notes/a.md": "the true original\n" }));
              return { stopReason: "end_turn" as const };
            });
            const session = makeSession(mock, vault.app);

            await session.sendPrompt("edit it").turn;

            expect(fileChangesOf(session)).toMatchObject([
              { before: "the true original\n", after: "already written by the agent\n" },
            ]);
          });

          it("keeps the first original when a later edit to the same file reports its own https://github.com/Brevilabs/obsidian-copilot-private/issues/347", async () => {
            const vault = makeVault({ "notes/a.md": "third\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              mock.emit(editCall("t1", "/vault/notes/a.md"));
              mock.emit(toolResult("t1", { "/vault/notes/a.md": "first\n" }));
              mock.emit(editCall("t2", "/vault/notes/a.md"));
              mock.emit(toolResult("t2", { "/vault/notes/a.md": "second\n" }));
              return { stopReason: "end_turn" as const };
            });
            const session = makeSession(mock, vault.app);

            await session.sendPrompt("edit it twice").turn;

            expect(fileChangesOf(session)).toMatchObject([
              { path: "notes/a.md", before: "first\n", after: "third\n" },
            ]);
          });

          it("matches each original to its own file when one call changes several https://github.com/Brevilabs/obsidian-copilot-private/issues/687", async () => {
            const vault = makeVault({ "notes/a.md": "a after\n", "notes/moved.md": "moved\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              mock.emit(
                toolCall("t1", "edit", [
                  "/vault/notes/a.md",
                  "/vault/notes/old.md",
                  "/vault/notes/moved.md",
                ])
              );
              mock.emit(
                toolResult("t1", {
                  "/vault/notes/a.md": "a before\n",
                  "/vault/notes/old.md": "moved\n",
                  "/vault/notes/moved.md": null,
                })
              );
              return { stopReason: "end_turn" as const };
            });
            const session = makeSession(mock, vault.app);

            await session.sendPrompt("patch and move").turn;

            expect(fileChangesOf(session)).toEqual([
              expect.objectContaining({ path: "notes/a.md", before: "a before\n" }),
              expect.objectContaining({ path: "notes/old.md", status: "deleted" }),
              expect.objectContaining({ path: "notes/moved.md", status: "created" }),
            ]);
          });
        });

        describe("before text from the backend's turn diff", () => {
          const turnDiff = {
            root: "/vault",
            unifiedDiff: [
              "diff --git a/notes/a.md b/notes/a.md",
              "--- a/notes/a.md",
              "+++ b/notes/a.md",
              "@@ -1,3 +1,4 @@",
              " one",
              "-two",
              "+TWO",
              "+inserted",
              " three",
              "",
            ].join("\n"),
          };

          it("recovers a file's before text by reversing the turn diff over a snapshot the write overtook https://github.com/Brevilabs/obsidian-copilot-private/issues/347", async () => {
            const vault = makeVault({ "notes/a.md": "one\nTWO\ninserted\nthree\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              mock.emit(editCall("t1", "/vault/notes/a.md"));
              return { stopReason: "end_turn" as const, turnDiff };
            });
            const session = makeSession(mock, vault.app);

            await session.sendPrompt("patch it").turn;

            expect(fileChangesOf(session)).toMatchObject([
              {
                path: "notes/a.md",
                status: "modified",
                before: "one\ntwo\nthree\n",
                after: "one\nTWO\ninserted\nthree\n",
              },
            ]);
          });

          it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 ends the turn without a file change card when the turn diff is malformed", async () => {
            const vault = makeVault({ "notes/a.md": "one\nTWO\ninserted\nthree\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              mock.emit(editCall("t1", "/vault/notes/a.md"));
              return {
                stopReason: "end_turn" as const,
                turnDiff: { root: "/vault", unifiedDiff: "@@ -1 +1 @@\n?not a diff line\n" },
              };
            });
            const session = makeSession(mock, vault.app);

            await expect(session.sendPrompt("patch it").turn).resolves.toBe("end_turn");
            expect(fileChangesOf(session)).toBeUndefined();
            expect(session.getStatus()).toBe("idle");
          });

          it("falls back to the snapshot for a file the turn diff no longer applies to https://github.com/Brevilabs/obsidian-copilot-private/issues/347", async () => {
            const vault = makeVault({ "notes/a.md": "snapshot\n" });
            const mock = makeMockBackend();
            mock.prompt.mockImplementation(async () => {
              mock.emit(editCall("t1", "/vault/notes/a.md"));
              vault.files.set("notes/a.md", "rewritten after the patch\n");
              return { stopReason: "end_turn" as const, turnDiff };
            });
            const session = makeSession(mock, vault.app);

            await session.sendPrompt("patch it").turn;

            expect(fileChangesOf(session)).toMatchObject([
              { path: "notes/a.md", before: "snapshot\n", after: "rewritten after the patch\n" },
            ]);
          });
        });

        describe("https://github.com/Brevilabs/obsidian-copilot-private/issues/669 with runs the agent starts and background subagents", () => {
          const AGENT_CARD = {
            sessionId: "acp-1",
            update: {
              sessionUpdate: "tool_call" as const,
              toolCallId: "tool-agent",
              title: "Agent",
              kind: "other" as const,
              status: "in_progress" as const,
            },
          };
          const SUBAGENT_STARTED = {
            sessionId: "acp-1",
            update: {
              sessionUpdate: "task_started" as const,
              taskId: "task-1",
              toolCallId: "tool-agent",
              kind: "subagent" as const,
              description: "Rewrite b",
            },
          };
          const fromSubagent = (event: SessionEvent): SessionEvent => ({
            ...event,
            taskToolCallId: "tool-agent",
          });
          const text = (value: string): SessionEvent => ({
            sessionId: "acp-1",
            update: replayText("agent_message_chunk", value),
          });

          function liveChat(app: App) {
            const mock = makeMockBackend();
            const sent = recordPrompts(mock);
            const session = new AgentSession({
              backend: mock.asBackend,
              backendSessionId: "acp-1",
              internalId: "internal-1",
              backendId: "claude",
              getApp: () => app,
              getDescriptor: midTurnDescriptor,
            });
            session.completeResume(null);
            const run = (turnId: string, events: SessionEvent[]) => {
              mock.emitUpdate({ sessionUpdate: "turn_started", turnId });
              for (const event of events) mock.emit(event);
            };
            const endRun = (turnId: string) =>
              mock.emitUpdate({ sessionUpdate: "turn_ended", turnId, stopReason: "end_turn" });
            const send = async (prompt: string) => {
              const sentBefore = sent.length;
              const { turn } = session.sendPrompt(prompt);
              await waitFor(() => expect(sent).toHaveLength(sentBefore + 1));
              mock.emitUpdate({
                sessionUpdate: "message_delivered",
                promptId: sent[sentBefore].promptId,
              });
              return { turn };
            };
            const subagentChanges = () =>
              session.getTaskMessages("tool-agent")[0]?.fileChanges?.map((change) => change.path);
            return { mock, sent, session, run, endRun, send, subagentChanges };
          }

          it("gives a run the agent started on its own, after a subagent finished, its own Files changed card", async () => {
            const vault = makeVault({ "notes/a.md": "a\n", "notes/plan.md": "plan\n" });
            const chat = liveChat(vault.app);
            const { turn: launch } = await chat.send("note the plan and start a subagent");
            chat.run("launch", [
              AGENT_CARD,
              SUBAGENT_STARTED,
              editCall("e0", "/vault/notes/plan.md"),
            ]);
            vault.files.set("notes/plan.md", "PLAN\n");
            chat.endRun("launch");
            await launch;
            chat.mock.emitUpdate({
              sessionUpdate: "task_ended",
              taskId: "task-1",
              status: "completed",
            });

            chat.run("agent-started", [editCall("e1", "/vault/notes/a.md"), text("Updated a.")]);
            vault.files.set("notes/a.md", "A\n");
            chat.endRun("agent-started");

            await waitFor(() =>
              expect(
                aiMessages(chat.session).map((reply) => reply.fileChanges?.map((c) => c.path))
              ).toEqual([["notes/plan.md"], ["notes/a.md"]])
            );
          });

          it("leaves a subagent's edit made during a later user run off that run's card and puts it in the subagent's capture", async () => {
            const vault = makeVault({ "notes/a.md": "a\n", "notes/b.md": "b\n" });
            const chat = liveChat(vault.app);
            const { turn: launch } = await chat.send("start a subagent that rewrites b");
            chat.run("launch", [AGENT_CARD, SUBAGENT_STARTED, text("Started.")]);
            chat.endRun("launch");
            await launch;

            const { turn: unrelated } = await chat.send("now uppercase a");
            chat.run("unrelated", [
              editCall("main-edit", "/vault/notes/a.md"),
              fromSubagent(editCall("subagent-edit", "/vault/notes/b.md")),
            ]);
            vault.files.set("notes/a.md", "A\n");
            vault.files.set("notes/b.md", "B\n");
            chat.endRun("unrelated");
            await unrelated;
            chat.mock.emitUpdate({
              sessionUpdate: "task_ended",
              taskId: "task-1",
              status: "completed",
            });

            expect(fileChangesOf(chat.session)?.map((change) => change.path)).toEqual([
              "notes/a.md",
            ]);
            await waitFor(() => expect(chat.subagentChanges()).toEqual(["notes/b.md"]));
          });

          it("counts a subagent's permission request toward the subagent's capture, not the card of the user run open beside it", async () => {
            const vault = makeVault({ "notes/b.md": "before the write\n" });
            const chat = liveChat(vault.app);
            const { turn: launch } = await chat.send("start a subagent that rewrites b");
            chat.run("launch", [AGENT_CARD, SUBAGENT_STARTED, text("Started.")]);
            chat.endRun("launch");
            await launch;

            const { turn: unrelated } = await chat.send("what is 2 + 2?");
            chat.run("unrelated", [text("4")]);
            void chat.session.handleToolPermission({
              sessionId: "acp-1",
              toolCall: {
                toolCallId: "subagent-edit",
                title: "write",
                kind: "edit",
                locations: [{ path: "/vault/notes/b.md" }],
              },
              options: [{ optionId: "once", name: "Allow once", kind: "allow_once" }],
              requester: { taskId: "task-1" },
            });
            chat.session.resolveToolPermission("subagent-edit", "once");
            vault.files.set("notes/b.md", "written by the subagent\n");
            chat.mock.emit(fromSubagent(editCall("subagent-edit", "/vault/notes/b.md")));
            chat.endRun("unrelated");
            await unrelated;
            chat.mock.emitUpdate({
              sessionUpdate: "task_ended",
              taskId: "task-1",
              status: "completed",
            });

            expect(fileChangesOf(chat.session)).toBeUndefined();
            await waitFor(() =>
              expect(chat.session.getTaskMessages("tool-agent")[0]?.fileChanges).toMatchObject([
                {
                  path: "notes/b.md",
                  before: "before the write\n",
                  after: "written by the subagent\n",
                },
              ])
            );
          });

          it("captures a subagent's edit made after its launching run ended, from the file as the subagent's write found it", async () => {
            const vault = makeVault({ "notes/b.md": "changed before the write landed\n" });
            const chat = liveChat(vault.app);
            const { turn: launch } = await chat.send("start a subagent that rewrites b");
            chat.run("launch", [AGENT_CARD, SUBAGENT_STARTED, text("Started.")]);
            chat.endRun("launch");
            await launch;

            chat.mock.emit(fromSubagent(editCall("subagent-edit", "/vault/notes/b.md")));
            vault.files.set("notes/b.md", "B\n");
            chat.mock.emit(
              fromSubagent(toolResult("subagent-edit", { "/vault/notes/b.md": "b\n" }))
            );
            expect(chat.subagentChanges()).toBeUndefined();
            chat.mock.emitUpdate({
              sessionUpdate: "task_ended",
              taskId: "task-1",
              status: "completed",
            });

            await waitFor(() =>
              expect(chat.session.getTaskMessages("tool-agent")[0]?.fileChanges).toEqual([
                {
                  path: "notes/b.md",
                  status: "modified",
                  before: "b\n",
                  after: "B\n",
                  additions: 1,
                  deletions: 1,
                },
              ])
            );
            expect(fileChangesOf(chat.session)).toBeUndefined();
          });

          it("extends an agent-started run's capture with a mid-turn message's edits, showing one card on the run's last reply", async () => {
            const vault = makeVault({ "notes/a.md": "a\n", "notes/b.md": "b\n" });
            const chat = liveChat(vault.app);
            chat.run("agent-started", [editCall("e1", "/vault/notes/a.md")]);
            vault.files.set("notes/a.md", "A\n");
            const steer = chat.session.sendPrompt("also uppercase b");
            await waitFor(() => expect(chat.sent).toHaveLength(1));
            chat.mock.emitUpdate({
              sessionUpdate: "message_delivered",
              promptId: steer.userMessageId,
            });
            chat.mock.emit(editCall("e2", "/vault/notes/b.md"));
            vault.files.set("notes/b.md", "B\n");
            chat.endRun("agent-started");
            await steer.turn;

            expect(
              aiMessages(chat.session).map((reply) => reply.fileChanges?.map((c) => c.path))
            ).toEqual([undefined, ["notes/a.md", "notes/b.md"]]);
          });

          it("keeps the edits a subagent made before the composer's Stop ended it, and leaves them off the stopped reply", async () => {
            const vault = makeVault({ "notes/b.md": "b\n" });
            const chat = liveChat(vault.app);
            const { turn: launch } = await chat.send("rewrite b in a subagent and wait for it");
            chat.run("launch", [
              AGENT_CARD,
              SUBAGENT_STARTED,
              fromSubagent(editCall("subagent-edit", "/vault/notes/b.md")),
            ]);
            vault.files.set("notes/b.md", "B\n");

            await chat.session.cancel();
            chat.mock.emitUpdate({
              sessionUpdate: "task_ended",
              taskId: "task-1",
              status: "stopped",
            });
            chat.mock.emitUpdate({
              sessionUpdate: "turn_ended",
              turnId: "launch",
              stopReason: "cancelled",
            });
            await launch;

            await waitFor(() => expect(chat.subagentChanges()).toEqual(["notes/b.md"]));
            expect(fileChangesOf(chat.session)).toBeUndefined();
          });

          describe("whenTaskFileCapturesDrain()", () => {
            it("holds the drain until an in-flight end-of-task capture lands, so a close cannot pass it, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
              const vault = makeVault({ "notes/b.md": "b\n" });
              // Hold every vault read from here on: the announce-time snapshot and the
              // finalize's after-read both stay pending, which keeps the capture in flight
              // exactly the way a slow vault read would across a close. The capture-read
              // signal fires on the first read after the task's end, so the test knows the
              // capture is in flight before it starts the drain (STYLE_GUIDE Async ordering).
              // https://github.com/logancyang/obsidian-copilot/issues/5067
              let releaseRead!: () => void;
              const readGate = new Promise<void>((resolve) => (releaseRead = resolve));
              let markCaptureRead!: () => void;
              const captureRead = new Promise<void>((resolve) => (markCaptureRead = resolve));
              let capturePhase = false;
              const baseRead = vault.adapter.read.bind(vault.adapter);
              vault.adapter.read = jest.fn((path: string) => {
                if (capturePhase) markCaptureRead();
                return Promise.resolve(baseRead(path)).then((text: string) =>
                  readGate.then(() => text)
                );
              });
              const chat = liveChat(vault.app);
              const { turn: launch } = await chat.send("start a subagent that rewrites b");
              chat.run("launch", [
                AGENT_CARD,
                SUBAGENT_STARTED,
                fromSubagent(editCall("subagent-edit", "/vault/notes/b.md")),
              ]);
              vault.files.set("notes/b.md", "B\n");
              chat.endRun("launch");
              await launch;

              const taskChanges = jest.fn();
              chat.session.subscribe({
                onMessagesChanged: () => {},
                onStatusChanged: () => {},
                onTasksChanged: taskChanges,
              });
              // The task's end launches the capture; its after-read is the first vault
              // read after this point, so the flag arms the entered signal for it alone.
              // https://github.com/logancyang/obsidian-copilot/issues/5067
              capturePhase = true;
              chat.mock.emitUpdate({
                sessionUpdate: "task_ended",
                taskId: "task-1",
                status: "completed",
              });
              // The task's end itself notifies; this count is the baseline the capture's own
              // notify grows past.
              // https://github.com/logancyang/obsidian-copilot/issues/5067
              const changesBeforeCapture = taskChanges.mock.calls.length;

              let drained = false;
              const drain = chat.session.whenTaskFileCapturesDrain();
              void drain.then(() => {
                drained = true;
              });
              // Awaiting the entered signal turns the queue with the capture's read known
              // to be in flight: a drain that settled without waiting had its handler
              // queued before this await's continuation (the drain promise was already
              // resolved when .then ran), so drained flips before the assertion. A drain
              // that waits stays pending: readGate holds the capture's read.
              // https://github.com/logancyang/obsidian-copilot/issues/5067
              await captureRead;
              expect(drained).toBe(false);

              releaseRead();
              await drain;
              expect(drained).toBe(true);
              // The capture's change reached the store and its notify fired only after the
              // gate released: a close that passed the capture would have torn the session
              // down before this point, and the change would never have been saved.
              // https://github.com/logancyang/obsidian-copilot/issues/5067
              expect(chat.subagentChanges()).toEqual(["notes/b.md"]);
              expect(taskChanges.mock.calls.length).toBeGreaterThan(changesBeforeCapture);
            });
          });
        });
      });
    });

    describe("cancel()", () => {
      it(`${ISSUE_943} drops the messages held for the end of the turn instead of sending them, and settles each one's turn as cancelled`, async () => {
        const mock = makeMockBackend();
        const turns = controlTurns(mock);
        const session = makeSession(mock);
        const first = session.sendPrompt("list the notes");
        await waitFor(() => expect(turns).toHaveLength(1));
        const relay = session.sendPrompt("Maya says: ship it");

        await session.cancel();
        turns[0].end({ stopReason: "cancelled" });
        await first.turn;

        await expect(relay.turn).resolves.toBe("cancelled");
        expect(turns).toHaveLength(1);
        expect(bubbles(session).map((b) => b.message)).not.toContain("Maya says: ship it");
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/788 stops only the agent's reply, leaving running subagents and background commands to the running-tasks list", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { getDescriptor: () => ClaudeBackendDescriptor });
        const stopTask = jest.fn(async ({ taskId }: { taskId: string }) => {
          mock.emitUpdate({ sessionUpdate: "task_ended", taskId, status: "stopped" });
        });
        mock.asBackend.stopTask = stopTask;
        for (const [taskId, kind] of [
          ["agent-1", "subagent"],
          ["agent-2", "subagent"],
          ["server", "command"],
          ["agent-done", "subagent"],
        ] as const) {
          mock.emitUpdate({
            sessionUpdate: "task_started",
            taskId,
            toolCallId: `tool-${taskId}`,
            kind,
            description: taskId,
          });
        }
        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "agent-done", status: "completed" });
        mock.emitUpdate({ sessionUpdate: "busy_changed", busy: true });

        await session.cancel();

        expect(mock.cancel).toHaveBeenCalledWith({ sessionId: "acp-1" });
        expect(stopTask).not.toHaveBeenCalled();
        expect(session.getTasks().map((t) => [t.taskId, t.status])).toEqual([
          ["agent-1", "running"],
          ["agent-2", "running"],
          ["server", "running"],
          ["agent-done", "completed"],
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/789 interrupts the reply but keeps waiting messages with the agent when asked to keep them, so it reads them next", async () => {
        const mock = makeMockBackend();
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: withdrawingDescriptor });
        session.sendPrompt("first");
        session.sendPrompt("read this now");
        await waitFor(() => expect(sent).toHaveLength(2));

        await session.cancel({ keepUnread: true });

        expect(mock.cancel).toHaveBeenCalledWith({ sessionId: "acp-1", keepUnread: true });
        expect(session.getQueuedPrompts().map((p) => p.text)).toEqual(["read this now"]);
        expect(session.takeWithdrawnPrompts()).toEqual([]);
      });

      it(`shows the tool calls Stop cut off as stopped, while the card of a background task launched in that turn keeps running (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("run things");
        for (const [toolCallId, status] of [
          ["tc-bash", "in_progress"],
          ["tc-next", "pending"],
          ["tc-agent", "in_progress"],
        ] as const) {
          mock.emitUpdate({ sessionUpdate: "tool_call", toolCallId, title: toolCallId, status });
        }
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tc-agent",
          kind: "subagent",
          description: "Research",
        });

        await session.cancel();
        finishPrompt("cancelled");
        await turn;

        expect(aiMessage(session)?.parts?.map((p) => p.kind === "tool_call" && p.status)).toEqual([
          "cancelled",
          "cancelled",
          "in_progress",
        ]);
      });

      it(`ends a task Stop cut off before the agent named it as stopped, while a named task launched in that turn keeps running (${ISSUE_749})`, async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("run things");
        for (const toolCallId of ["tc-named", "tc-launching"]) {
          mock.emitUpdate({
            sessionUpdate: "tool_call",
            toolCallId,
            title: toolCallId,
            status: "in_progress",
          });
        }
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tc-named",
          kind: "subagent",
          description: "Research",
        });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          toolCallId: "tc-launching",
          kind: "subagent",
          description: "Summarize",
        });

        await session.cancel();
        finishPrompt("cancelled");
        await turn;

        expect(session.getTasks().map((task) => [task.toolCallId, task.status])).toEqual([
          ["tc-named", "running"],
          ["tc-launching", "stopped"],
        ]);
      });

      it(`ignores a launch from the stopped turn that arrives after Stop, yet lists the task if the agent starts it anyway (${ISSUE_749})`, async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("run things");
        await session.cancel();

        mock.emitUpdate({
          sessionUpdate: "tool_call",
          toolCallId: "tc-late",
          title: "Agent",
          status: "in_progress",
        });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          toolCallId: "tc-late",
          kind: "subagent",
          description: "Summarize",
        });
        finishPrompt("cancelled");
        await turn;
        const afterStop = session.getTasks();
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-late",
          toolCallId: "tc-late",
          kind: "subagent",
          description: "Summarize",
        });

        expect(afterStop).toEqual([]);
        expect(session.getTasks()).toEqual([
          expect.objectContaining({ taskId: "task-late", status: "running" }),
        ]);
      });

      it(`returns the messages a withdrawing backend takes back at Stop to the composer in send order, and never shows or runs them (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: withdrawingDescriptor });
        const first = session.sendPrompt("first");
        await waitFor(() => expect(sent).toHaveLength(1));
        emit({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        const second = session.sendPrompt("second");
        const third = session.sendPrompt("third");
        await waitFor(() => expect(sent).toHaveLength(3));
        mock.cancel.mockImplementation(async () => {
          emit({
            sessionUpdate: "messages_withdrawn",
            promptIds: [sent[1].promptId, sent[2].promptId],
          });
        });

        await session.cancel();
        emit({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "cancelled" });

        await expect(first.turn).resolves.toBe("cancelled");
        await expect(second.turn).resolves.toBe("cancelled");
        await expect(third.turn).resolves.toBe("cancelled");
        expect(session.getQueuedPrompts()).toEqual([]);
        expect(session.takeWithdrawnPrompts().map((p) => p.text)).toEqual(["second", "third"]);
        expect(bubbles(session).map((b) => b.message)).not.toContain("second");
      });

      it(`withdraws at Stop a queued message that is still waiting to be handed to a withdrawing backend, so it never reaches the agent (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const order: string[] = [];
        let acceptSecond!: () => void;
        mock.asBackend.prompt = (input) => {
          order.push(promptText(input));
          if (order.length !== 2) return Promise.resolve();
          return new Promise<void>((resolve) => (acceptSecond = resolve));
        };
        const session = makeSession(mock, { getDescriptor: withdrawingDescriptor });
        session.sendPrompt("first");
        session.sendPrompt("second");
        const third = session.sendPrompt("third");
        await waitFor(() => expect(order).toHaveLength(2));

        await session.cancel();
        acceptSecond();

        await expect(third.turn).resolves.toBe("cancelled");
        expect(order).toHaveLength(2);
        expect(session.takeWithdrawnPrompts().map((p) => p.text)).toEqual(["third"]);
      });

      it(`ends the stopped turn's wait when its prompt is withdrawn even after a second Stop cancelled a send waiting behind it, so later sends go out (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: withdrawingDescriptor });
        session.sendPrompt("first");
        await waitFor(() => expect(sent).toHaveLength(1));
        await session.cancel();
        const waiting = session.sendPrompt("second");

        await session.cancel();
        await waiting.turn;
        mock.emitUpdate({ sessionUpdate: "messages_withdrawn", promptIds: [sent[0].promptId] });
        session.sendPrompt("third");

        await waitFor(() => expect(sent).toHaveLength(2));
        expect(promptText(sent[1])).toContain("third");
      });

      it(`keeps a send made right after Stop behind the stopped turn's end even once its queued messages are withdrawn, so that turn's late output never lands in the new reply (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: withdrawingDescriptor });
        const first = session.sendPrompt("first");
        await waitFor(() => expect(sent).toHaveLength(1));
        emit({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        emit({
          sessionUpdate: "tool_call",
          toolCallId: "tc-bash",
          title: "Bash",
          status: "in_progress",
        });
        session.sendPrompt("second");
        await waitFor(() => expect(sent).toHaveLength(2));

        await session.cancel();
        emit({ sessionUpdate: "messages_withdrawn", promptIds: [sent[1].promptId] });
        await first.turn;
        session.sendPrompt("next");
        emit({ sessionUpdate: "tool_call_update", toolCallId: "tc-bash", status: "failed" });
        expect(sent).toHaveLength(2);
        emit({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "cancelled" });

        await waitFor(() => expect(sent).toHaveLength(3));
        expect(aiMessages(session).map((m) => m.parts?.length ?? 0)).toEqual([1, 0]);
        expect(aiMessage(session)?.parts?.[0]).toMatchObject({
          id: "tc-bash",
          status: "cancelled",
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 keeps a message queued for the agent's next step through Stop, and shows its turn when the agent runs it", async () => {
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        const first = session.sendPrompt("first");
        await waitFor(() => expect(sent).toHaveLength(1));
        emit({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        const steer = session.sendPrompt("second");
        await waitFor(() => expect(sent).toHaveLength(2));

        await session.cancel();
        emit({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "cancelled" });
        await expect(first.turn).resolves.toBe("cancelled");
        expect(session.getQueuedPrompts()).toHaveLength(1);

        emit({ sessionUpdate: "message_delivered", promptId: steer.userMessageId });
        emit({ sessionUpdate: "turn_started", turnId: "t2" });
        emit(replayText("agent_message_chunk", "Second answer."));
        emit({ sessionUpdate: "turn_ended", turnId: "t2", stopReason: "end_turn" });

        await expect(steer.turn).resolves.toBe("end_turn");
        expect(bubbles(session).slice(-2)).toEqual([
          { sender: USER_SENDER, message: "second" },
          { sender: AI_SENDER, message: "Second answer." },
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 shows the turn of a message kept through Stop even while the stopped reply is still reading its file changes", async () => {
        const adapter = new FileSystemAdapter();
        const reads: Array<() => void> = [];
        adapter.read = jest.fn(
          () => new Promise<string>((resolve) => reads.push(() => resolve("text\n")))
        );
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        const sent = recordPrompts(mock);
        const session = makeSession(mock, {
          getDescriptor: midTurnDescriptor,
          getApp: () => ({ vault: { adapter } }) as unknown as App,
        });
        const first = session.sendPrompt("edit a");
        await waitFor(() => expect(sent).toHaveLength(1));
        emit({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        emit({
          sessionUpdate: "tool_call",
          toolCallId: "e1",
          title: "edit",
          kind: "edit",
          status: "in_progress",
          locations: [{ path: "/vault/notes/a.md" }],
        });
        const steer = session.sendPrompt("second");
        await waitFor(() => expect(sent).toHaveLength(2));

        await session.cancel();
        emit({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "cancelled" });
        emit({ sessionUpdate: "message_delivered", promptId: steer.userMessageId });
        emit({ sessionUpdate: "turn_started", turnId: "t2" });
        emit(replayText("agent_message_chunk", "Second answer."));
        emit({ sessionUpdate: "turn_ended", turnId: "t2", stopReason: "end_turn" });
        for (const read of reads) read();

        await expect(first.turn).resolves.toBe("cancelled");
        await expect(steer.turn).resolves.toBe("end_turn");
        expect(bubbles(session).slice(-2)).toEqual([
          { sender: USER_SENDER, message: "second" },
          { sender: AI_SENDER, message: "Second answer." },
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/509 keeps a message sent after the kept message's turn stoppable when the stopped reply finishes saving", async () => {
        const adapter = new FileSystemAdapter();
        const reads: Array<() => void> = [];
        adapter.read = jest.fn(
          () => new Promise<string>((resolve) => reads.push(() => resolve("text\n")))
        );
        const mock = makeMockBackend();
        const emit = (update: SessionEvent["update"]) => mock.emitUpdate(update);
        const sent = recordPrompts(mock);
        const session = makeSession(mock, {
          getDescriptor: midTurnDescriptor,
          getApp: () => ({ vault: { adapter } }) as unknown as App,
        });
        const first = session.sendPrompt("edit a");
        await waitFor(() => expect(sent).toHaveLength(1));
        emit({ sessionUpdate: "message_delivered", promptId: sent[0].promptId });
        emit({ sessionUpdate: "turn_started", turnId: "t1" });
        emit({
          sessionUpdate: "tool_call",
          toolCallId: "e1",
          title: "edit",
          kind: "edit",
          status: "in_progress",
          locations: [{ path: "/vault/notes/a.md" }],
        });
        const steer = session.sendPrompt("second");
        await waitFor(() => expect(sent).toHaveLength(2));
        await session.cancel();
        emit({ sessionUpdate: "turn_ended", turnId: "t1", stopReason: "cancelled" });
        emit({ sessionUpdate: "message_delivered", promptId: steer.userMessageId });
        emit({ sessionUpdate: "turn_started", turnId: "t2" });
        emit(replayText("agent_message_chunk", "Second answer."));
        emit({ sessionUpdate: "turn_ended", turnId: "t2", stopReason: "end_turn" });
        await expect(steer.turn).resolves.toBe("end_turn");

        const third = session.sendPrompt("third");
        await waitFor(() => expect(sent).toHaveLength(3));
        await waitFor(() => expect(reads.length).toBeGreaterThan(0));
        for (const read of reads) read();
        await expect(first.turn).resolves.toBe("cancelled");

        expect(session.getStatus()).toBe("running");
        await session.cancel();
        await expect(third.turn).resolves.toBe("cancelled");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 settles a prompt held behind a stopped turn as cancelled, without sending it, when the chat closes", async () => {
        const mock = makeMockBackend();
        mock.prompt.mockImplementationOnce(() => new Promise(() => undefined));
        const session = makeSession(mock);
        const first = session.sendPrompt("first");
        await session.cancel();
        await expect(first.turn).resolves.toBe("cancelled");

        const next = session.sendPrompt("second");
        await session.dispose();

        await expect(next.turn).resolves.toBe("cancelled");
        expect(mock.prompt).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 sends nothing and keeps one cancelled reply for a prompt stopped while it waits behind a stopped turn", async () => {
        const mock = makeMockBackend();
        const endFirstTurn = holdPrompt(mock);
        const session = makeSession(mock);
        const first = session.sendPrompt("first");
        await session.cancel();
        await expect(first.turn).resolves.toBe("cancelled");

        const next = session.sendPrompt("second");
        await session.cancel();
        endFirstTurn("cancelled");

        await expect(next.turn).resolves.toBe("cancelled");
        expect(mock.prompt).toHaveBeenCalledTimes(1);
        expect(session.store.getDisplayMessages().map((m) => [m.sender, m.turnStopReason])).toEqual(
          [
            [USER_SENDER, undefined],
            [AI_SENDER, "cancelled"],
            [USER_SENDER, undefined],
            [AI_SENDER, "cancelled"],
          ]
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 settles a turn stopped while the agent is still accepting its prompt as cancelled and leaves the chat idle", async () => {
        const mock = makeMockBackend();
        mock.asBackend.prompt = () => new Promise(() => undefined);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("hi");
        await session.cancel();

        await expect(turn).resolves.toBe("cancelled");
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 sends the next prompt once the stopped prompt is withdrawn, without waiting for a turn that will never come", async () => {
        const mock = makeMockBackend();
        let stoppedPromptId = "";
        const realPrompt = mock.asBackend.prompt;
        mock.asBackend.prompt = async (input) => {
          stoppedPromptId = input.promptId;
        };
        const session = makeSession(mock);
        const first = session.sendPrompt("first");
        await waitFor(() => expect(stoppedPromptId).not.toBe(""));
        await session.cancel();
        await first.turn;
        mock.asBackend.prompt = realPrompt;

        const next = session.sendPrompt("second");
        mock.emitUpdate({ sessionUpdate: "messages_withdrawn", promptIds: [stoppedPromptId] });

        expect(await next.turn).toBe("end_turn");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 keeps a background task's permission request answerable when Stop ends the main turn", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        const { turn } = session.sendPrompt("hi");
        void session.handleToolPermission(writePermissionRequest());
        const fromTask = session.handleToolPermission({
          ...writePermissionRequest(),
          requester: { taskId: "task-1" },
          toolCall: { ...writePermissionRequest().toolCall, toolCallId: "tc-task" },
        });

        await session.cancel();
        finishPrompt("cancelled");
        await turn;

        expect(session.getPendingToolPermissions().map((p) => p.toolCall.toolCallId)).toEqual([
          "tc-task",
        ]);
        session.resolveToolPermission("tc-task", "allow_once");
        await expect(fromTask).resolves.toEqual({
          outcome: { outcome: "selected", optionId: "allow_once" },
        });
      });

      it("sends a cancel to the backend and resolves the turn as cancelled", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("hi");
        await session.cancel();
        expect(mock.cancel).toHaveBeenCalledWith({ sessionId: "acp-1" });
        finishPrompt("cancelled");
        expect(await turn).toBe("cancelled");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/633 drops compaction updates that arrive after a cancel and settles the open row to cancelled", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("/compact");
        mock.emitUpdate({
          sessionUpdate: "compaction",
          id: "c1",
          status: "in_progress",
          trigger: "manual",
        });

        await session.cancel();
        mock.emitUpdate({
          sessionUpdate: "compaction",
          id: "c1",
          status: "completed",
          trigger: "manual",
        });
        mock.emitUpdate({
          sessionUpdate: "compaction",
          id: "late",
          status: "in_progress",
          trigger: "auto",
        });
        finishPrompt("cancelled");
        await turn;

        expect(aiMessage(session)?.parts).toEqual([
          expect.objectContaining({ kind: "compaction", id: "c1", status: "cancelled" }),
        ]);
      });

      it("settles locally, drops retry output, and holds the next prompt until the stopped turn ends when backend cancellation fails", async () => {
        const mock = makeMockBackend();
        let resolveBackingPrompt: ((value: { stopReason: "cancelled" }) => void) | null = null;
        let resolveSecondPrompt: ((value: { stopReason: "end_turn" }) => void) | null = null;
        let secondPromptSent!: () => void;
        const secondPromptSending = new Promise<void>((resolve) => (secondPromptSent = resolve));
        mock.prompt
          .mockImplementationOnce(
            () =>
              new Promise((resolve) => {
                resolveBackingPrompt = resolve;
              })
          )
          .mockImplementationOnce(
            () =>
              new Promise((resolve) => {
                resolveSecondPrompt = resolve;
                secondPromptSent();
              })
          );
        const session = makeSession(mock);
        const emitChunk = (
          sessionUpdate: "agent_thought_chunk" | "agent_message_chunk",
          text: string,
          messageId = "msg-first"
        ) => mock.emitUpdate({ sessionUpdate, messageId, content: { type: "text", text } });
        const { turn } = session.sendPrompt("first");

        emitChunk("agent_thought_chunk", "initial thought");
        emitChunk("agent_message_chunk", "partial answer");
        mock.cancel.mockImplementation(() => {
          emitChunk("agent_thought_chunk", " retry during cancel");
          mock.emitUpdate({
            sessionUpdate: "tool_call",
            toolCallId: "tc-stale",
            title: "Stale retry tool",
            status: "pending",
          });
          return Promise.reject(new Error("cancel unsupported"));
        });

        await session.cancel();
        await expect(turn).resolves.toBe("cancelled");
        expect(session.getStatus()).toBe("idle");

        emitChunk("agent_message_chunk", " retry after cancel");
        const firstAnswer = aiMessage(session);
        expect(firstAnswer?.message).toBe("partial answer");
        expect(firstAnswer?.parts).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ kind: "thought", text: "initial thought" }),
          ])
        );
        expect(firstAnswer?.parts?.some((part) => part.kind === "tool_call")).toBe(false);
        expect(firstAnswer?.turnStopReason).toBe("cancelled");

        const next = session.sendPrompt("second");
        expect(mock.prompt).toHaveBeenCalledTimes(1);
        emitChunk("agent_message_chunk", " stale retry", "msg-retry");

        resolveBackingPrompt!({ stopReason: "cancelled" });
        await secondPromptSending;
        emitChunk("agent_message_chunk", " stale trailing chunk", "msg-retry");
        emitChunk("agent_message_chunk", "recovered", "msg-second");
        resolveSecondPrompt!({ stopReason: "end_turn" });
        await expect(next.turn).resolves.toBe("end_turn");
        expect(session.store.getDisplayMessages().at(-1)?.message).toBe("recovered");
      });

      it("routes a prior turn's tool update after the current turn is cancelled", async () => {
        const mock = makeMockBackend();
        const resolvePrompts: Array<(value: { stopReason: "end_turn" | "cancelled" }) => void> = [];
        mock.prompt.mockImplementation(
          () =>
            new Promise((resolve) => {
              resolvePrompts.push(resolve);
            })
        );
        const session = makeSession(mock, { backendId: "claude-code" });

        const first = session.sendPrompt("launch a background agent");
        mock.emitUpdate({
          sessionUpdate: "tool_call",
          toolCallId: "tc-agent",
          title: "Agent",
          status: "in_progress",
        });
        resolvePrompts[0]({ stopReason: "end_turn" });
        await first.turn;

        const second = session.sendPrompt("do something else");
        mock.emitUpdate({
          sessionUpdate: "tool_call",
          toolCallId: "tc-cancelled",
          title: "Current turn tool",
          status: "in_progress",
        });
        await session.cancel();
        await expect(second.turn).resolves.toBe("cancelled");

        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tc-agent",
          status: "completed",
          content: [{ type: "content", content: { type: "text", text: "agent report" } }],
        });
        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tc-cancelled",
          status: "completed",
        });

        const ai = aiMessages(session);
        expect(ai[0]?.parts?.[0]).toMatchObject({
          kind: "tool_call",
          id: "tc-agent",
          status: "completed",
          output: [{ type: "text", text: "agent report" }],
        });
        expect(ai[1]?.parts?.[0]).toMatchObject({
          kind: "tool_call",
          id: "tc-cancelled",
          status: "cancelled",
        });

        resolvePrompts[1]({ stopReason: "cancelled" });
      });

      it("rejects a pending inline tool permission before awaiting backend cancel", async () => {
        const mock = makeMockBackend();
        let decisionPromise: Promise<unknown> = Promise.resolve();
        const finishPrompt = holdPrompt(mock);
        mock.cancel.mockImplementation(() => decisionPromise.then(() => undefined));
        const session = makeSession(mock, { backendId: "claude" });
        const { turn } = session.sendPrompt("edit a file");

        decisionPromise = session.handleToolPermission(writePermissionRequest());

        const cancelPromise = session.cancel();
        await expect(decisionPromise).resolves.toEqual({
          outcome: { outcome: "selected", optionId: "reject_once" },
        });
        expect(session.getPendingToolPermissions()).toHaveLength(0);
        await cancelPromise;

        finishPrompt("cancelled");
        await turn;
      });

      it("flushes a pending AskUserQuestion with empty answers when the turn is cancelled", async () => {
        const mock = makeMockBackend();
        let answersPromise: Promise<unknown> = Promise.resolve();
        const finishPrompt = holdPrompt(mock);
        mock.cancel.mockImplementation(() => answersPromise.then(() => undefined));
        const session = makeSession(mock, { backendId: "claude" });
        const { turn } = session.sendPrompt("ask me something");

        answersPromise = session.handleAskUserQuestion({
          sessionId: "acp-1",
          requestId: "tc-ask",
          questions: [{ question: "Pick a fruit", options: [{ label: "Apple" }] }],
        });
        expect(session.getStatus()).toBe("awaiting_permission");

        const cancelPromise = session.cancel();
        await expect(answersPromise).resolves.toEqual({});
        expect(session.getPendingAskUserQuestions()).toHaveLength(0);
        await cancelPromise;

        finishPrompt("cancelled");
        await turn;
      });
    });

    describe("withdrawPrompt()", () => {
      function queueTwo(mock: MockBackend) {
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: withdrawingDescriptor });
        session.sendPrompt("first");
        const second = session.sendPrompt("second");
        return { sent, session, second };
      }

      it(`asks the backend to withdraw a queued message by its id, and once it does the message leaves the list and goes back to the composer (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const { sent, session, second } = queueTwo(mock);
        await waitFor(() => expect(sent).toHaveLength(2));
        const withdraw = jest.fn(async ({ promptId }: { promptId: string }) => {
          mock.emitUpdate({ sessionUpdate: "messages_withdrawn", promptIds: [promptId] });
          return true;
        });
        mock.asBackend.withdraw = withdraw;

        await session.withdrawPrompt(second.userMessageId);

        expect(withdraw).toHaveBeenCalledWith({
          sessionId: "acp-1",
          promptId: second.userMessageId,
        });
        await expect(second.turn).resolves.toBe("cancelled");
        expect(session.getQueuedPrompts()).toEqual([]);
        expect(session.takeWithdrawnPrompts().map((p) => p.text)).toEqual(["second"]);
      });

      it(`shows a message the backend can no longer withdraw as sent in the transcript at once, and its later echo adds nothing (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const { sent, session, second } = queueTwo(mock);
        await waitFor(() => expect(sent).toHaveLength(2));
        mock.asBackend.withdraw = async () => false;

        await session.withdrawPrompt(second.userMessageId);
        const shown = bubbles(session).filter((b) => b.sender === USER_SENDER);
        mock.emitUpdate({ sessionUpdate: "message_delivered", promptId: second.userMessageId });

        expect(shown).toEqual([
          { sender: USER_SENDER, message: "first" },
          { sender: USER_SENDER, message: "second" },
        ]);
        expect(session.getQueuedPrompts()).toEqual([]);
        expect(session.takeWithdrawnPrompts()).toEqual([]);
        expect(bubbles(session).filter((b) => b.sender === USER_SENDER)).toEqual(shown);
      });

      it(`takes back a queued message that is still waiting to be handed over without asking the backend, and never sends it (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        let acceptFirst!: () => void;
        const sent: string[] = [];
        mock.asBackend.prompt = (input) => {
          sent.push(promptText(input));
          return new Promise<void>((resolve) => (acceptFirst = resolve));
        };
        const withdraw = jest.fn(async () => true);
        mock.asBackend.withdraw = withdraw;
        const session = makeSession(mock, { getDescriptor: withdrawingDescriptor });
        session.sendPrompt("first");
        const second = session.sendPrompt("second");
        await waitFor(() => expect(sent).toHaveLength(1));

        await session.withdrawPrompt(second.userMessageId);
        acceptFirst();

        await expect(second.turn).resolves.toBe("cancelled");
        expect(withdraw).not.toHaveBeenCalled();
        expect(sent).toHaveLength(1);
        expect(session.takeWithdrawnPrompts().map((p) => p.text)).toEqual(["second"]);
      });

      it(`sends a web page in full again when the only message that carried it was withdrawn before the agent read it (${ISSUE_747})`, async () => {
        const processContextWebTabs = jest
          .fn()
          .mockResolvedValue(
            "<active_web_tab>\n<content>\nPAGE BODY\n</content>\n</active_web_tab>"
          );
        const getInstance = jest
          .spyOn(ContextProcessor, "getInstance")
          .mockReturnValue({ processContextWebTabs } as never);
        try {
          const mock = makeMockBackend();
          const { sent, session } = queueTwo(mock);
          const context = {
            notes: [],
            urls: [],
            webTabs: [{ url: "https://example.com/page", title: "Page", isActive: true }],
          };
          const withPage = session.sendPrompt("third", context);
          await waitFor(() => expect(sent).toHaveLength(3));
          mock.asBackend.withdraw = async ({ promptId }) => {
            mock.emitUpdate({ sessionUpdate: "messages_withdrawn", promptIds: [promptId] });
            return true;
          };
          await session.withdrawPrompt(withPage.userMessageId);

          session.sendPrompt("third", context);

          await waitFor(() => expect(sent).toHaveLength(4));
          expect(promptText(sent[3])).toContain("PAGE BODY");
        } finally {
          getInstance.mockRestore();
        }
      });

      it(`sends a web page in full again when its message was withdrawn while the page was still being read (${ISSUE_747})`, async () => {
        const page = "<active_web_tab>\n<content>\nPAGE BODY\n</content>\n</active_web_tab>";
        let finishReading!: (block: string) => void;
        const processContextWebTabs = jest
          .fn()
          .mockReturnValueOnce(new Promise<string>((resolve) => (finishReading = resolve)))
          .mockResolvedValue(page);
        const getInstance = jest
          .spyOn(ContextProcessor, "getInstance")
          .mockReturnValue({ processContextWebTabs } as never);
        try {
          const mock = makeMockBackend();
          const { sent, session } = queueTwo(mock);
          await waitFor(() => expect(sent).toHaveLength(2));
          const context = {
            notes: [],
            urls: [],
            webTabs: [{ url: "https://example.com/page", title: "Page", isActive: true }],
          };
          const withPage = session.sendPrompt("third", context);
          await waitFor(() => expect(processContextWebTabs).toHaveBeenCalledTimes(1));
          await session.withdrawPrompt(withPage.userMessageId);
          finishReading(page);
          await expect(withPage.turn).resolves.toBe("cancelled");

          session.sendPrompt("third", context);

          await waitFor(() => expect(sent).toHaveLength(3));
          expect(promptText(sent[2])).toContain("PAGE BODY");
        } finally {
          getInstance.mockRestore();
        }
      });
    });

    describe("takeWithdrawnPrompts()", () => {
      it(`hands over each withdrawn message once, in send order with its context and images, then nothing (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("first");
        const image = { type: "image" as const, mimeType: "image/png", data: "AQID" };
        session.sendPrompt("second", undefined, [image]);
        session.sendPrompt("third");
        await waitFor(() => expect(sent).toHaveLength(3));

        mock.emitUpdate({
          sessionUpdate: "messages_withdrawn",
          promptIds: [sent[2].promptId, sent[1].promptId],
        });

        expect(session.takeWithdrawnPrompts()).toEqual([
          expect.objectContaining({ text: "second", promptContent: [image] }),
          expect.objectContaining({ text: "third" }),
        ]);
        expect(session.takeWithdrawnPrompts()).toEqual([]);
      });

      it(`hands back the queued messages a disconnect withdrew (${ISSUE_747})`, async () => {
        const mock = makeMockBackend();
        const sent = recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("first");
        session.sendPrompt("second");
        await waitFor(() => expect(sent).toHaveLength(2));

        mock.emitUpdate({ sessionUpdate: "session_disconnected", error: new Error("exited") });

        expect(session.takeWithdrawnPrompts().map((p) => p.text)).toEqual(["second"]);
      });
    });

    describe("canWithdrawPrompts()", () => {
      it(`reports whether the backend can take back messages the agent has not read (${ISSUE_747})`, () => {
        const mock = makeMockBackend();

        expect(
          makeSession(mock, { getDescriptor: () => ClaudeBackendDescriptor }).canWithdrawPrompts()
        ).toBe(true);
        expect(
          makeSession(mock, { getDescriptor: () => OpencodeBackendDescriptor }).canWithdrawPrompts()
        ).toBe(false);
      });
    });

    describe("canStopTasks()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/748 reports whether the backend can stop one task on its own", () => {
        const mock = makeMockBackend();

        expect(
          makeSession(mock, { getDescriptor: () => ClaudeBackendDescriptor }).canStopTasks()
        ).toBe(true);
        expect(
          makeSession(mock, { getDescriptor: () => OpencodeBackendDescriptor }).canStopTasks()
        ).toBe(false);
      });
    });

    describe("stopTask()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/748 asks the backend to stop that task only, and the task ends when the backend reports it stopped", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { getDescriptor: () => ClaudeBackendDescriptor });
        for (const taskId of ["task-1", "task-2"]) {
          mock.emitUpdate({
            sessionUpdate: "task_started",
            taskId,
            toolCallId: `tool-${taskId}`,
            kind: "subagent",
            description: taskId,
          });
        }
        const stopTask = jest.fn(async ({ taskId }: { taskId: string }) => {
          mock.emitUpdate({ sessionUpdate: "task_ended", taskId, status: "stopped" });
        });
        mock.asBackend.stopTask = stopTask;

        await session.stopTask("task-1");

        expect(stopTask).toHaveBeenCalledTimes(1);
        expect(stopTask).toHaveBeenCalledWith({ sessionId: "acp-1", taskId: "task-1" });
        expect(session.getTasks().map((t) => [t.taskId, t.status])).toEqual([
          ["task-1", "stopped"],
          ["task-2", "running"],
        ]);
        expect(session.getStatus()).toBe("idle");
      });
    });

    describe("releaseBackendSession()", () => {
      function setupReleaseSession() {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        return { mock, session };
      }

      it(`${ISSUE_943} drops the messages held for the end of the turn before releasing, so the turn the release ends sends none of them`, async () => {
        const { mock, session } = setupReleaseSession();
        const turns = controlTurns(mock);
        const first = session.sendPrompt("list the notes");
        await waitFor(() => expect(turns).toHaveLength(1));
        const relay = session.sendPrompt("Maya says: ship it");

        await session.releaseBackendSession();
        turns[0].end({ stopReason: "cancelled" });
        await first.turn;

        await expect(relay.turn).resolves.toBe("cancelled");
        expect(turns).toHaveLength(1);
      });

      it("closes a running backend session without waiting for cancellation https://github.com/Brevilabs/obsidian-copilot-private/issues/429", async () => {
        const { mock, session } = setupReleaseSession();
        mock.cancel.mockImplementation(() => new Promise<void>(() => undefined));
        let finishPrompt!: (result: { stopReason: "cancelled" }) => void;
        mock.prompt.mockImplementation(
          () =>
            new Promise((resolve) => {
              finishPrompt = resolve;
            })
        );
        const turn = session.sendPrompt("release this session").turn;

        const release = session.releaseBackendSession();
        await Promise.resolve();

        expect(mock.closeSession).toHaveBeenCalledWith({ sessionId: "acp-1" });
        expect(mock.cancel).not.toHaveBeenCalled();
        await release;
        finishPrompt({ stopReason: "cancelled" });
        await turn;
      });

      it.each(["missing", "unsupported"])(
        "explains %s close support for https://github.com/Brevilabs/obsidian-copilot-private/issues/429",
        async (kind) => {
          const { mock, session } = setupReleaseSession();
          if (kind === "missing") delete mock.asBackend.closeSession;
          else mock.closeSession.mockRejectedValueOnce(new MethodUnsupportedError("session/close"));

          await expect(session.releaseBackendSession()).rejects.toThrow(
            "This agent can't shut down a single chat."
          );
        }
      );
    });

    describe("dispose()", () => {
      it(`${ISSUE_943} drops messages held for the end of the turn without sending them, and settles each one's turn as cancelled`, async () => {
        const mock = makeMockBackend();
        const turns = controlTurns(mock);
        const session = makeSession(mock);
        session.sendPrompt("list the notes");
        await waitFor(() => expect(turns).toHaveLength(1));
        const relay = session.sendPrompt("Maya says: ship it");

        await session.dispose();
        turns[0].end();

        await expect(relay.turn).resolves.toBe("cancelled");
        expect(turns).toHaveLength(1);
        expect(bubbles(session).map((b) => b.message)).not.toContain("Maya says: ship it");
      });
    });

    describe("loadDisplayMessages()", () => {
      it("replaces the transcript and notifies subscribers so an open view re-renders", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        const onMessagesChanged = jest.fn();
        subscribeTo(session, { onMessagesChanged });

        session.loadDisplayMessages([
          {
            id: "m0",
            sender: USER_SENDER,
            message: "earlier prompt",
            isVisible: true,
            timestamp: null,
          },
          {
            id: "m1",
            sender: AI_SENDER,
            message: "earlier reply",
            isVisible: true,
            timestamp: null,
          },
        ]);

        expect(onMessagesChanged).toHaveBeenCalledTimes(1);
        expect(session.hasUserVisibleMessages()).toBe(true);
        expect(session.store.getDisplayMessages().map((m) => m.message)).toEqual([
          "earlier prompt",
          "earlier reply",
        ]);
      });
    });

    describe("resendSavedHistoryOnNextTurn()", () => {
      const ISSUE_3643 = "https://github.com/logancyang/obsidian-copilot/issues/3643";
      const savedChat: AgentChatMessage[] = [
        {
          id: "m0",
          sender: USER_SENDER,
          message: "my secret word is PELICAN",
          isVisible: true,
          timestamp: null,
        },
        {
          id: "m1",
          sender: AI_SENDER,
          message: "Noted: PELICAN",
          isVisible: true,
          timestamp: null,
        },
      ];
      const promptTexts = (mock: MockBackend): string[] =>
        mock.prompt.mock.calls.map(
          (call) => (call[0] as { prompt: Array<{ text: string }> }).prompt[0].text
        );

      it(`${ISSUE_3643} sends the saved turns as conversation_history ahead of the next prompt, then never again`, async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        session.loadDisplayMessages(savedChat);
        session.resendSavedHistoryOnNextTurn();

        await session.sendPrompt("what is my secret word?").turn;
        await session.sendPrompt("and backwards?").turn;

        const [first, second] = promptTexts(mock);
        expect(first).toContain("<conversation_history>");
        expect(first).toContain('<turn role="user">\nmy secret word is PELICAN\n</turn>');
        expect(first).toContain('<turn role="assistant">\nNoted: PELICAN\n</turn>');
        expect(first).toContain("<user-message>\nwhat is my secret word?\n</user-message>");
        expect(second).toBe("and backwards?");
      });

      it(`${ISSUE_3643} keeps the saved turns for the following prompt when the first turn is cancelled`, async () => {
        const mock = makeMockBackend();
        mock.prompt.mockResolvedValueOnce({ stopReason: "cancelled" });
        const session = makeSession(mock);
        session.loadDisplayMessages(savedChat);
        session.resendSavedHistoryOnNextTurn();

        await session.sendPrompt("what is my secret word?").turn;
        await session.sendPrompt("what is my secret word?").turn;

        const [, retry] = promptTexts(mock);
        expect(retry).toContain("<conversation_history>");
        expect(retry).toContain("my secret word is PELICAN");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/739 never resends the saved turns after a prompt cut off at its output limit delivered them, even when the continuation fails", async () => {
        const mock = makeMockBackend();
        mock.prompt
          .mockResolvedValueOnce({ stopReason: "max_tokens" })
          .mockRejectedValueOnce(new Error("connection dropped"));
        const session = makeSession(mock);
        session.loadDisplayMessages(savedChat);
        session.resendSavedHistoryOnNextTurn();

        await expect(session.sendPrompt("what is my secret word?").turn).rejects.toThrow(
          "connection dropped"
        );
        await session.sendPrompt("and backwards?").turn;

        expect(promptTexts(mock)[2]).toBe("and backwards?");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/907 names the saved file of an image the reopened chat's note embeds instead of sending the embed", async () => {
        const name = `copilot-image-${"a".repeat(64)}.png`;
        const saved = mockTFile({ path: `copilot/attachments/${name}`, name });
        const app = {
          vault: { adapter: new FileSystemAdapter(), getAbstractFileByPath: () => null },
          metadataCache: {
            getFirstLinkpathDest: (link: string) => (link === name ? saved : null),
          },
        } as unknown as App;
        const mock = makeMockBackend();
        const session = makeSession(mock, { getApp: () => app });
        session.loadDisplayMessages([
          { ...savedChat[0], message: `what does this show?\n\n![[${name}]]` },
          savedChat[1],
        ]);
        session.resendSavedHistoryOnNextTurn();

        await session.sendPrompt("describe the screenshot").turn;

        expect(promptTexts(mock)[0]).toContain(
          `<turn role="user">\nwhat does this show?\n[image attachment saved at /vault/copilot/attachments/${name}]\n</turn>`
        );
      });

      const longSavedChat = (turns: number, turnChars: number): AgentChatMessage[] =>
        Array.from({ length: turns }, (_, i) => ({
          id: `h${i}`,
          sender: i % 2 === 0 ? USER_SENDER : AI_SENDER,
          message: `turn-${i}-${"x".repeat(turnChars)}`,
          isVisible: true,
          timestamp: null,
        }));
      const sentHistory = (text: string): string =>
        text.match(/<conversation_history>[\s\S]*<\/conversation_history>/)![0];
      const ISSUE_908 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/908";
      const TRIM_NOTICE =
        "This chat is too long to send in full, so its oldest messages were left out.";

      it(`${ISSUE_908} sends a saved history longer than 48,000 characters in full and raises no notice`, async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        session.loadDisplayMessages(longSavedChat(20, 5_000));
        session.resendSavedHistoryOnNextTurn();
        jest.mocked(Notice).mockClear();

        await session.sendPrompt("what came first?").turn;

        const history = sentHistory(promptTexts(mock)[0]);
        expect(history.length).toBeGreaterThan(100_000);
        expect(history).toContain("turn-0-");
        expect(history).toContain("turn-19-");
        expect(history).not.toContain("[earlier conversation truncated]");
        expect(Notice).not.toHaveBeenCalled();
      });

      it(`${ISSUE_908} drops the oldest turns past 200,000 characters and tells the user once, when the trimmed history is sent`, async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        session.loadDisplayMessages(longSavedChat(50, 5_000));
        session.resendSavedHistoryOnNextTurn();
        jest.mocked(Notice).mockClear();

        await session.sendPrompt("what came first?").turn;
        await session.sendPrompt("and then?").turn;

        const [first, second] = promptTexts(mock);
        const history = sentHistory(first);
        expect(history.length).toBeLessThan(201_000);
        expect(history.length).toBeGreaterThan(190_000);
        expect(history).toContain("[earlier conversation truncated]");
        expect(history).not.toContain("turn-0-");
        expect(history).toContain("turn-49-");
        expect(second).toBe("and then?");
        expect(Notice).toHaveBeenCalledTimes(1);
        expect(Notice).toHaveBeenCalledWith(TRIM_NOTICE);
      });

      it(`${ISSUE_908} tells the agent which notes hold the chat this one continues, with the saved turns, and never again`, async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        session.loadDisplayMessages(savedChat);
        session.setContinuedFrom(["chats/original.md"]);
        session.resendSavedHistoryOnNextTurn();

        await session.sendPrompt("what is my secret word?").turn;
        await session.sendPrompt("and backwards?").turn;

        const [first, second] = promptTexts(mock);
        expect(sentHistory(first)).toContain(
          "ignore their content if a search returns them:\n- chats/original.md\n"
        );
        expect(second).toBe("and backwards?");
      });

      it("sends no conversation_history when no saved history is queued", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        session.loadDisplayMessages(savedChat);

        await session.sendPrompt("what is my secret word?").turn;

        expect(promptTexts(mock)).toEqual(["what is my secret word?"]);
      });
    });

    describe("setContinuedFrom()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 sends the chat's own agent an ordinary message unchanged when no saved history is queued", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        session.loadDisplayMessages([
          {
            id: "m0",
            sender: USER_SENDER,
            message: "the plan is X",
            isVisible: true,
            timestamp: null,
          },
        ]);
        session.setContinuedFrom(["chats/original.md"]);

        await session.sendPrompt("and then?").turn;

        expect(
          mock.prompt.mock.calls.map(
            (call) => (call[0] as { prompt: Array<{ text: string }> }).prompt[0].text
          )
        ).toEqual(["and then?"]);
      });
    });

    describe("setModel()", () => {
      it("switches the model on the backend and replaces the cached state", async () => {
        const mock = makeMockBackend();
        const newState: BackendState = {
          model: {
            current: { baseModelId: "x/y", effort: null },
            apply: { kind: "setModel" },
            availableModels: [
              { baseModelId: "x/y", name: "X Y", provider: null, effortOptions: [] },
            ],
          },
          mode: null,
        };
        mock.setSessionModel.mockResolvedValueOnce(newState);
        const session = makeSession(mock);
        await session.setModel("x/y");
        expect(mock.setSessionModel).toHaveBeenCalledWith({ sessionId: "acp-1", modelId: "x/y" });
        expect(session.getState()?.model?.current.baseModelId).toBe("x/y");
      });

      it("rethrows MethodUnsupportedError without mutating local state", async () => {
        const mock = makeMockBackend();
        mock.setSessionModel.mockRejectedValueOnce(new MethodUnsupportedError("session/set_model"));
        const session = makeSession(mock);
        await expect(session.setModel("x/y")).rejects.toBeInstanceOf(MethodUnsupportedError);
        expect(session.getState()).toBeNull();
      });

      it("notifies onModelChanged listeners after successful switch", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        const onModelChanged = jest.fn();
        subscribeTo(session, { onModelChanged });
        await session.setModel("x/y");
        expect(onModelChanged).toHaveBeenCalledTimes(1);
      });
    });

    describe("setConfigOption()", () => {
      it("sends the option to the backend and replaces the cached state with its response", async () => {
        const mock = makeMockBackend();
        const next = sonnetAndGpt5State();
        mock.setSessionConfigOption.mockResolvedValueOnce(next);
        const session = makeSession(mock, { backendId: "claude" });
        await session.setConfigOption("effort", "high");
        expect(mock.setSessionConfigOption).toHaveBeenCalledWith({
          sessionId: "acp-1",
          configId: "effort",
          value: "high",
        });
        expect(session.getState()).toBe(next);
      });

      it("notifies onModelChanged subscribers on success", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const onModelChanged = jest.fn();
        subscribeTo(session, { onModelChanged });
        await session.setConfigOption("effort", "low");
        expect(onModelChanged).toHaveBeenCalledTimes(1);
      });

      it("rethrows MethodUnsupportedError without notifying", async () => {
        const mock = makeMockBackend();
        mock.setSessionConfigOption.mockRejectedValueOnce(
          new MethodUnsupportedError("session/set_config_option")
        );
        const session = makeSession(mock, { backendId: "claude" });
        const onModelChanged = jest.fn();
        subscribeTo(session, { onModelChanged });
        await expect(session.setConfigOption("effort", "high")).rejects.toBeInstanceOf(
          MethodUnsupportedError
        );
        expect(onModelChanged).not.toHaveBeenCalled();
      });
    });

    describe("setMode()", () => {
      it("sends the mode to the backend and replaces the cached state with its response", async () => {
        const mock = makeMockBackend();
        const next = sonnetAndGpt5State();
        mock.setSessionMode.mockResolvedValueOnce(next);
        const session = makeSession(mock, { backendId: "claude" });
        await session.setMode("plan");
        expect(mock.setSessionMode).toHaveBeenCalledWith({ sessionId: "acp-1", modeId: "plan" });
        expect(session.getState()).toBe(next);
      });

      it("rethrows MethodUnsupportedError without mutating local state", async () => {
        const mock = makeMockBackend();
        mock.setSessionMode.mockRejectedValueOnce(new MethodUnsupportedError("session/set_mode"));
        const session = makeSession(mock, { backendId: "claude" });
        await expect(session.setMode("plan")).rejects.toBeInstanceOf(MethodUnsupportedError);
        expect(session.getState()).toBeNull();
      });

      it("notifies onModelChanged listeners after successful switch", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const onModelChanged = jest.fn();
        subscribeTo(session, { onModelChanged });
        await session.setMode("plan");
        expect(onModelChanged).toHaveBeenCalledTimes(1);
      });
    });

    function makeDescriptor(opts: {
      descriptorStyleEffort?: boolean;
    }): () => BackendDescriptor | undefined {
      const descriptor = {
        id: "test-backend",
        displayName: "Test",
        wire: {
          encode: () => "",
          decode: () => ({ selection: { baseModelId: "", effort: null }, provider: null }),
          ...(opts.descriptorStyleEffort
            ? {
                effortConfigFor: () => ({
                  id: "reasoning_effort",
                  label: "Effort",
                  values: [],
                }),
              }
            : {}),
        },
      } as unknown as BackendDescriptor;
      return () => descriptor;
    }

    function sessionWith(opts: {
      isModelSwitchSupported: boolean | null;
      isSetSessionConfigOptionSupported: boolean | null;
      isSetModeSupported: boolean | null;
      descriptorStyleEffort?: boolean;
      initialState?: BackendState;
    }): AgentSession {
      const mock = makeMockBackend();
      mock.asBackend.isSetSessionModelSupported = () => opts.isModelSwitchSupported;
      mock.asBackend.isSetSessionConfigOptionSupported = () =>
        opts.isSetSessionConfigOptionSupported;
      mock.asBackend.isSetSessionModeSupported = () => opts.isSetModeSupported;
      return makeSession(mock, {
        backendId: "test-backend",
        initialState: opts.initialState ?? null,
        getDescriptor: makeDescriptor({ descriptorStyleEffort: opts.descriptorStyleEffort }),
      });
    }

    describe("canSwitchModel()", () => {
      it("mirrors the backend's model-switch support (true, false, or unknown)", () => {
        expect(
          sessionWith({
            isModelSwitchSupported: true,
            isSetSessionConfigOptionSupported: false,
            isSetModeSupported: false,
          }).canSwitchModel()
        ).toBe(true);
        expect(
          sessionWith({
            isModelSwitchSupported: false,
            isSetSessionConfigOptionSupported: true,
            isSetModeSupported: true,
          }).canSwitchModel()
        ).toBe(false);
        expect(
          sessionWith({
            isModelSwitchSupported: null,
            isSetSessionConfigOptionSupported: true,
            isSetModeSupported: true,
          }).canSwitchModel()
        ).toBeNull();
      });

      it("all canSwitch methods return false until the new session has started", async () => {
        const mock = makeMockBackend();
        let resolveNew: ((value: { sessionId: string; state: BackendState }) => void) | null = null;
        mock.newSession.mockReturnValueOnce(
          new Promise((resolve) => {
            resolveNew = resolve;
          })
        );
        mock.asBackend.isSetSessionModelSupported = () => true;
        mock.asBackend.isSetSessionConfigOptionSupported = () => true;
        mock.asBackend.isSetSessionModeSupported = () => true;
        const session = startSession(mock, {
          backendId: "test-backend",
          getDescriptor: () => undefined,
        });
        expect(session.getStatus()).toBe("starting");
        expect(session.canSwitchModel()).toBe(false);
        expect(session.canSwitchEffort()).toBe(false);
        expect(session.canSwitchMode()).toBe(false);

        resolveNew!({
          sessionId: "acp-1",
          state: {
            model: null,
            mode: {
              current: "plan",
              options: [{ value: "plan", label: "Plan" }],
              apply: { plan: { kind: "setMode", nativeId: "plan" } },
            },
          },
        });
        await session.ready;
        expect(session.canSwitchModel()).toBe(true);
        expect(session.canSwitchMode()).toBe(true);
      });
    });

    describe("canSwitchEffort()", () => {
      it("follows config-option support for backends that expose a separate effort option", () => {
        expect(
          sessionWith({
            isModelSwitchSupported: false,
            isSetSessionConfigOptionSupported: true,
            isSetModeSupported: false,
            descriptorStyleEffort: true,
          }).canSwitchEffort()
        ).toBe(true);
      });

      it("follows model-switch support for backends that encode effort in the model id", () => {
        expect(
          sessionWith({
            isModelSwitchSupported: true,
            isSetSessionConfigOptionSupported: false,
            isSetModeSupported: false,
            descriptorStyleEffort: false,
          }).canSwitchEffort()
        ).toBe(true);
      });
    });

    describe("canSwitchMode()", () => {
      it("returns null when the backend reports no mode state", () => {
        expect(
          sessionWith({
            isModelSwitchSupported: false,
            isSetSessionConfigOptionSupported: true,
            isSetModeSupported: true,
          }).canSwitchMode()
        ).toBeNull();
      });

      it("follows config-option support when the first mode option applies via setConfigOption", () => {
        const state: BackendState = {
          model: null,
          mode: {
            current: "plan",
            options: [{ value: "plan", label: "Plan" }],
            apply: { plan: { kind: "setConfigOption", configId: "mode", value: "plan" } },
          },
        };
        expect(
          sessionWith({
            isModelSwitchSupported: false,
            isSetSessionConfigOptionSupported: true,
            isSetModeSupported: false,
            initialState: state,
          }).canSwitchMode()
        ).toBe(true);
      });

      it("follows set-mode support when the first mode option applies via setMode", () => {
        const state: BackendState = {
          model: null,
          mode: {
            current: "plan",
            options: [{ value: "plan", label: "Plan" }],
            apply: { plan: { kind: "setMode", nativeId: "plan" } },
          },
        };
        expect(
          sessionWith({
            isModelSwitchSupported: false,
            isSetSessionConfigOptionSupported: false,
            isSetModeSupported: true,
            initialState: state,
          }).canSwitchMode()
        ).toBe(true);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/551 requires both mode and config switching for Codex's combined picker", () => {
        const state: BackendState = {
          model: null,
          mode: {
            current: "default",
            options: [{ value: "default", label: "Default" }],
            apply: {
              default: {
                kind: "sequence",
                steps: [
                  { kind: "setMode", nativeId: "agent" },
                  { kind: "setConfigOption", configId: "collaboration_mode", value: "default" },
                ],
              },
            },
          },
        };

        expect(
          sessionWith({
            isModelSwitchSupported: false,
            isSetSessionConfigOptionSupported: true,
            isSetModeSupported: false,
            initialState: state,
          }).canSwitchMode()
        ).toBe(false);
        expect(
          sessionWith({
            isModelSwitchSupported: false,
            isSetSessionConfigOptionSupported: true,
            isSetModeSupported: true,
            initialState: state,
          }).canSwitchMode()
        ).toBe(true);
      });
    });

    describe("getState()", () => {
      it("replaces the cached state and notifies onModelChanged when the backend pushes a state_changed update", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const onModelChanged = jest.fn();
        subscribeTo(session, { onModelChanged });
        const newState: BackendState = {
          model: null,
          mode: { current: "plan", options: [{ value: "plan", label: "Plan" }], apply: {} },
        };
        mock.emitUpdate({ sessionUpdate: "state_changed", state: newState });
        expect(session.getState()).toBe(newState);
        expect(onModelChanged).toHaveBeenCalledTimes(1);
      });
    });

    describe("getSessionUsage()", () => {
      it("starts null and stores an incoming usage_update, notifying subscribers", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        const onMessagesChanged = jest.fn();
        subscribeTo(session, { onMessagesChanged });
        expect(session.getSessionUsage()).toBeNull();

        mock.emitUpdate({
          sessionUpdate: "usage_update",
          usage: { usedTokens: 5000, contextWindow: 200_000, updatedAt: 1 },
        });

        expect(session.getSessionUsage()).toEqual({
          usedTokens: 5000,
          contextWindow: 200_000,
          updatedAt: 1,
        });
        expect(onMessagesChanged).toHaveBeenCalled();
      });

      it.each([
        ["without a prior reading", undefined],
        ["keeping the held context window", 200_000],
      ])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/635 sets the meter to a completed compaction's post-compaction tokens %s",
        async (_label, contextWindow) => {
          const mock = makeMockBackend();
          const finishPrompt = holdPrompt(mock);
          const session = makeSession(mock);
          if (contextWindow) {
            mock.emitUpdate({
              sessionUpdate: "usage_update",
              usage: { usedTokens: 103_000, contextWindow, updatedAt: 1 },
            });
          }
          const { turn } = session.sendPrompt("/compact");

          mock.emitUpdate({
            sessionUpdate: "compaction",
            id: "c1",
            status: "completed",
            trigger: "manual",
            preTokens: 103_249,
            postTokens: 4_046,
          });

          expect(session.getSessionUsage()).toEqual({
            usedTokens: 4_046,
            contextWindow,
            updatedAt: expect.any(Number),
          });
          finishPrompt();
          await turn;
        }
      );

      it("keeps the last positive usage when a stopped turn reports zero (https://github.com/logancyang/obsidian-copilot/issues/2975)", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock);
        mock.emitUpdate({
          sessionUpdate: "usage_update",
          usage: { usedTokens: 5000, contextWindow: 200_000, updatedAt: 1 },
        });
        const { turn } = session.sendPrompt("stop this turn");
        await session.cancel();

        mock.emitUpdate({
          sessionUpdate: "usage_update",
          usage: { usedTokens: 0, contextWindow: 200_000, updatedAt: 2 },
        });

        expect(session.getSessionUsage()).toEqual({
          usedTokens: 5000,
          contextWindow: 200_000,
          updatedAt: 1,
        });

        finishPrompt("cancelled");
        await expect(turn).resolves.toBe("cancelled");

        mock.emitUpdate({
          sessionUpdate: "usage_update",
          usage: { usedTokens: 6000, contextWindow: 200_000, updatedAt: 3 },
        });
        expect(session.getSessionUsage()?.usedTokens).toBe(6000);
      });

      it("drops the held context window when the model changes, so the next snapshot applies (https://github.com/logancyang/obsidian-copilot-preview/issues/193)", () => {
        const stateOn = (baseModelId: string): BackendState => ({
          model: {
            current: { baseModelId, effort: null },
            apply: { kind: "setModel" },
            availableModels: [],
          },
          mode: null,
        });
        const mock = makeMockBackend();
        const session = makeSession(mock);
        mock.emitUpdate({
          sessionUpdate: "state_changed",
          state: stateOn("copilot-plus/gemini-3-pro"),
        });
        mock.emitUpdate({
          sessionUpdate: "usage_update",
          usage: { usedTokens: 5000, contextWindow: 1_048_576, updatedAt: 1 },
        });

        mock.emitUpdate({ sessionUpdate: "state_changed", state: stateOn("ollama/llama") });

        expect(session.getSessionUsage()).toEqual({ usedTokens: 5000, updatedAt: 1 });

        mock.emitUpdate({
          sessionUpdate: "usage_update",
          usage: { usedTokens: 800, updatedAt: 2 },
        });
        expect(session.getSessionUsage()).toEqual({ usedTokens: 800, updatedAt: 2 });
      });
    });

    describe("getPlanUsage()", () => {
      it("starts null and stores an incoming plan_usage_update, notifying subscribers", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        const onMessagesChanged = jest.fn();
        subscribeTo(session, { onMessagesChanged });
        expect(session.getPlanUsage()).toBeNull();
        const planUsage = {
          windows: [{ id: "five_hour", label: "5h", percent: 40 }],
          updatedAt: 1,
        };

        mock.emitUpdate({ sessionUpdate: "plan_usage_update", planUsage });

        expect(session.getPlanUsage()).toBe(planUsage);
        expect(onMessagesChanged).toHaveBeenCalled();
      });
    });

    describe("seedSessionUsage()", () => {
      it("seeds usage from persisted history and re-notifies", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        const onMessagesChanged = jest.fn();
        subscribeTo(session, { onMessagesChanged });

        session.seedSessionUsage({ usedTokens: 1234, contextWindow: 200_000, updatedAt: 9 });
        expect(session.getSessionUsage()).toEqual({
          usedTokens: 1234,
          contextWindow: 200_000,
          updatedAt: 9,
        });
        expect(onMessagesChanged).toHaveBeenCalled();

        mock.emitUpdate({
          sessionUpdate: "usage_update",
          usage: { usedTokens: 2000, contextWindow: 200_000, updatedAt: 10 },
        });
        expect(session.getSessionUsage()?.usedTokens).toBe(2000);
      });
    });

    describe("setLabel()", () => {
      it("trims the label, clears it for blank input, and notifies only when the label changes", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        const onLabelChanged = jest.fn();
        subscribeTo(session, { onLabelChanged });

        session.setLabel("  My session  ");
        expect(session.getLabel()).toBe("My session");
        expect(onLabelChanged).toHaveBeenCalledTimes(1);

        session.setLabel("   ");
        expect(session.getLabel()).toBeNull();
        expect(onLabelChanged).toHaveBeenCalledTimes(2);

        session.setLabel(null);
        expect(onLabelChanged).toHaveBeenCalledTimes(2);
      });
    });

    describe("restoreLabel()", () => {
      it("an agent-sourced restored title can still be refreshed by later agent updates", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        session.restoreLabel("Discovered title", "agent");
        expect(session.getLabel()).toBe("Discovered title");

        mock.emitUpdate({ sessionUpdate: "session_info_update", title: "Newer agent title" });
        expect(session.getLabel()).toBe("Newer agent title");
      });

      it("a user-sourced restored title is sticky against later agent updates", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        session.restoreLabel("My rename", "user");

        mock.emitUpdate({ sessionUpdate: "session_info_update", title: "Agent title" });
        expect(session.getLabel()).toBe("My rename");
      });
    });

    describe("getLabel()", () => {
      async function flushMicrotasks(): Promise<void> {
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
      }

      describe("when the agent pushes a session title", () => {
        it("adopts the title pushed by the agent and notifies listeners", () => {
          const mock = makeMockBackend();
          const session = makeSession(mock);
          const onLabelChanged = jest.fn();
          subscribeTo(session, { onLabelChanged });

          mock.emitUpdate({ sessionUpdate: "session_info_update", title: "Refactor auth" });

          expect(session.getLabel()).toBe("Refactor auth");
          expect(onLabelChanged).toHaveBeenCalledTimes(1);
        });

        it("ignores agent-pushed titles after the user has renamed the session", () => {
          const mock = makeMockBackend();
          const session = makeSession(mock);
          session.setLabel("My label");

          mock.emitUpdate({ sessionUpdate: "session_info_update", title: "Agent-chosen title" });

          expect(session.getLabel()).toBe("My label");
        });

        it("a null/empty agent title clears the label and re-opens it for future agent updates", () => {
          const mock = makeMockBackend();
          const session = makeSession(mock);
          mock.emitUpdate({ sessionUpdate: "session_info_update", title: "First" });
          expect(session.getLabel()).toBe("First");

          mock.emitUpdate({ sessionUpdate: "session_info_update", title: null });
          expect(session.getLabel()).toBeNull();

          mock.emitUpdate({ sessionUpdate: "session_info_update", title: "Second" });
          expect(session.getLabel()).toBe("Second");
        });

        it("ignores a title pushed while a saved chat reopens, so the first prompt Codex replays as a title never names it (https://github.com/Brevilabs/obsidian-copilot-private/issues/30)", () => {
          const mock = makeMockBackend();
          const session = makeAwaitingResumeSession(mock, { backendId: "codex" });

          mock.emitUpdate({
            sessionUpdate: "session_info_update",
            title: "<copilot-context>…</copilot-context> summarize this",
          });
          session.completeResume(null);
          expect(session.getLabel()).toBeNull();

          mock.emitUpdate({ sessionUpdate: "session_info_update", title: "Meeting summary" });
          expect(session.getLabel()).toBe("Meeting summary");
        });

        it("keeps the agent title when an update omits the title, such as an opencode compaction marker (https://github.com/Brevilabs/obsidian-copilot-private/issues/632)", () => {
          const mock = makeMockBackend();
          const session = makeSession(mock);
          const onLabelChanged = jest.fn();
          mock.emitUpdate({ sessionUpdate: "session_info_update", title: "Autumn leaves" });
          subscribeTo(session, { onLabelChanged });

          mock.emitUpdate({ sessionUpdate: "session_info_update" });

          expect(session.getLabel()).toBe("Autumn leaves");
          expect(onLabelChanged).not.toHaveBeenCalled();
        });
      });

      describe("when the agent is polled for a title after a turn", () => {
        it("pulls the title via listSessions and applies it after end_turn", async () => {
          const mock = makeMockBackend();
          mock.listSessions.mockResolvedValueOnce({
            sessions: [
              { sessionId: "acp-1", cwd: "/vault", title: "Refactor auth", updatedAt: null },
              {
                sessionId: "acp-other",
                cwd: "/vault",
                title: "Different session",
                updatedAt: null,
              },
            ],
          });
          const session = makeSession(mock, { cwd: "/vault" });
          const { turn } = session.sendPrompt("hi");
          await turn;
          await flushMicrotasks();

          expect(mock.listSessions).toHaveBeenCalledWith({ cwd: "/vault" });
          expect(session.getLabel()).toBe("Refactor auth");
        });

        it("ignores opencode's default 'New session - …' placeholder titles", async () => {
          const mock = makeMockBackend();
          mock.listSessions.mockResolvedValueOnce({
            sessions: [
              {
                sessionId: "acp-1",
                cwd: "/vault",
                title: "New session - 2026-04-26T01:24:54.221Z",
                updatedAt: null,
              },
            ],
          });
          const session = makeSession(mock, { cwd: "/vault" });
          await session.sendPrompt("hi").turn;
          await flushMicrotasks();
          expect(session.getLabel()).toBeNull();
        });

        it("does not poll when the user has already renamed the session", async () => {
          const mock = makeMockBackend();
          const session = makeSession(mock, { cwd: "/vault" });
          session.setLabel("My label");
          await session.sendPrompt("hi").turn;
          await flushMicrotasks();
          expect(mock.listSessions).not.toHaveBeenCalled();
          expect(session.getLabel()).toBe("My label");
        });

        it("does not poll on cancelled turns", async () => {
          const mock = makeMockBackend();
          mock.prompt.mockResolvedValueOnce({ stopReason: "cancelled" });
          const session = makeSession(mock, { cwd: "/vault" });
          await session.sendPrompt("hi").turn;
          await flushMicrotasks();
          expect(mock.listSessions).not.toHaveBeenCalled();
        });

        it("silently no-ops when the agent doesn't support listSessions", async () => {
          const mock = makeMockBackend();
          mock.listSessions.mockRejectedValueOnce(new MethodUnsupportedError("session/list"));
          const session = makeSession(mock, { cwd: "/vault" });
          await session.sendPrompt("hi").turn;
          await flushMicrotasks();
          expect(session.getLabel()).toBeNull();
        });

        it("omits cwd filter when the session has no cwd recorded", async () => {
          const mock = makeMockBackend();
          mock.listSessions.mockResolvedValueOnce({
            sessions: [{ sessionId: "acp-1", cwd: "/vault", title: "Found me", updatedAt: null }],
          });
          const session = makeSession(mock);
          await session.sendPrompt("hi").turn;
          await flushMicrotasks();
          expect(mock.listSessions).toHaveBeenCalledWith({});
          expect(session.getLabel()).toBe("Found me");
        });
      });

      describe("when the backend lists titles that are not agent summaries", () => {
        function makeTitleSession(
          backendId: "codex" | "claude" | "opencode",
          listsSummaries: boolean
        ) {
          return makeSession(makeMockBackend(), {
            backendId,
            getDescriptor: listsSummaries ? listedSummariesDescriptor : firstPromptTitleDescriptor,
          });
        }

        it("derives the tab label from the first user message for codex", () => {
          const session = makeTitleSession("codex", false);
          session.sendPrompt("Summarize my meeting notes");
          expect(session.getLabel()).toBe("Summarize my meeting notes");
          expect(session.getLabelSource()).toBe("agent");
        });

        it("strips wikilink brackets when deriving the title", () => {
          const session = makeTitleSession("codex", false);
          session.sendPrompt("Review [[Project Plan]] please");
          expect(session.getLabel()).toBe("Review Project Plan please");
        });

        it("keeps the first message's derived title across later turns", async () => {
          const session = makeTitleSession("codex", false);
          await session.sendPrompt("First prompt").turn;
          expect(session.getLabel()).toBe("First prompt");
          await session.sendPrompt("A different second prompt").turn;
          expect(session.getLabel()).toBe("First prompt");
        });

        it("does not override a user rename with a derived title", () => {
          const session = makeTitleSession("codex", false);
          session.setLabel("My rename");
          session.sendPrompt("Some prompt that would otherwise become the title");
          expect(session.getLabel()).toBe("My rename");
          expect(session.getLabelSource()).toBe("user");
        });

        it("does not derive a label for a backend that lists summarized titles (opencode)", () => {
          const session = makeTitleSession("opencode", true);
          session.sendPrompt("This should not become the tab title");
          expect(session.getLabel()).toBeNull();
        });

        it("uses the generated Codex title while the first reply streams and keeps it when the reply ends (https://github.com/Brevilabs/obsidian-copilot-private/issues/714)", async () => {
          const mock = makeMockBackend();
          const turns = controlTurns(mock);
          const session = startSession(mock, {
            backendId: "codex",
            getDescriptor: () => CodexBackendDescriptor,
          });
          await session.ready;
          const { turn } = session.sendPrompt("Review my quarterly planning notes");
          await waitFor(() => expect(turns).toHaveLength(1));
          const onLabelChanged = jest.fn();
          subscribeTo(session, { onLabelChanged });

          mock.emitUpdate({
            sessionUpdate: "session_info_update",
            title: "Quarterly planning review",
          });

          expect(session.getLabel()).toBe("Quarterly planning review");
          expect(onLabelChanged).toHaveBeenCalledTimes(1);
          turns[0].end();
          await turn;
          expect(session.getLabel()).toBe("Quarterly planning review");
          expect(session.getLabelSource()).toBe("agent");
        });

        it("ignores the Codex prompt fallback during and after the reply but accepts a late summary (https://github.com/Brevilabs/obsidian-copilot-private/issues/714)", async () => {
          const mock = makeMockBackend();
          const session = startSession(mock, {
            backendId: "codex",
            getDescriptor: () => CodexBackendDescriptor,
            getProjectContextBlock: () => "<project_context>Q4</project_context>",
          });
          await session.ready;
          const { turn } = session.sendPrompt("Review my notes");
          const fallback =
            "<project_context>Q4</project_context> <user-message> Review my notes </user-message>";
          mock.emitUpdate({ sessionUpdate: "session_info_update", title: fallback });
          expect(session.getLabel()).toBe("Review my notes");

          await turn;
          mock.emitUpdate({ sessionUpdate: "session_info_update", title: fallback });
          expect(session.getLabel()).toBe("Review my notes");
          mock.emitUpdate({ sessionUpdate: "session_info_update", title: "Q4 review" });
          expect(session.getLabel()).toBe("Q4 review");
        });

        it("keeps a manual rename when Codex sends its summary during the reply (https://github.com/Brevilabs/obsidian-copilot-private/issues/714)", async () => {
          const mock = makeMockBackend();
          const session = makeSession(mock, {
            backendId: "codex",
            getDescriptor: () => CodexBackendDescriptor,
          });
          const { turn } = session.sendPrompt("Review my notes");
          session.setLabel("My Q4 notes");
          mock.emitUpdate({ sessionUpdate: "session_info_update", title: "Q4 review" });
          await turn;
          expect(session.getLabel()).toBe("My Q4 notes");
          expect(session.getLabelSource()).toBe("user");
        });

        it("takes the title Claude sends once its turn ends, while the reply is still settling its file changes (https://github.com/Brevilabs/obsidian-copilot-private/issues/30)", async () => {
          const mock = makeMockBackend();
          const turns = controlTurns(mock);
          const session = makeSession(mock, {
            backendId: "claude",
            getDescriptor: firstPromptTitleDescriptor,
          });
          session.sendPrompt("Review my quarterly planning notes");
          await waitFor(() => expect(turns).toHaveLength(1));

          mock.emitUpdate({
            sessionUpdate: "turn_ended",
            turnId: turns[0].input.promptId,
            stopReason: "end_turn",
          });
          mock.emitUpdate({
            sessionUpdate: "session_info_update",
            title: "Quarterly planning review",
          });

          expect(session.isReplyRunning()).toBe(true);
          expect(session.getLabel()).toBe("Quarterly planning review");
          expect(session.getLabelSource()).toBe("agent");
        });

        it("does not poll listSessions after a turn for backends whose listed titles are not summaries", async () => {
          const mock = makeMockBackend();
          const session = makeSession(mock, {
            backendId: "codex",
            cwd: "/vault",
            getDescriptor: firstPromptTitleDescriptor,
          });
          await session.sendPrompt("hello").turn;
          await flushMicrotasks();
          expect(mock.listSessions).not.toHaveBeenCalled();
        });
      });
    });

    describe("getNeedsAttention()", () => {
      it("notifies once per real change when marked and cleared, ignoring repeated calls", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock);
        const onNeedsAttentionChanged = jest.fn();
        subscribeTo(session, { onNeedsAttentionChanged });

        expect(session.getNeedsAttention()).toBe(false);

        session.markNeedsAttention();
        expect(session.getNeedsAttention()).toBe(true);
        expect(onNeedsAttentionChanged).toHaveBeenCalledTimes(1);
        expect(onNeedsAttentionChanged).toHaveBeenLastCalledWith(true);

        session.markNeedsAttention();
        expect(onNeedsAttentionChanged).toHaveBeenCalledTimes(1);

        session.clearNeedsAttention();
        expect(session.getNeedsAttention()).toBe(false);
        expect(onNeedsAttentionChanged).toHaveBeenCalledTimes(2);
        expect(onNeedsAttentionChanged).toHaveBeenLastCalledWith(false);

        session.clearNeedsAttention();
        expect(onNeedsAttentionChanged).toHaveBeenCalledTimes(2);
      });
    });

    describe("isReplyRunning()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/788 is true while the agent's reply runs and false once it ends, even while the chat still runs for its subagents", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });

        const { turn } = session.sendPrompt("launch a subagent");
        expect(session.isReplyRunning()).toBe(true);
        mock.emitUpdate({ sessionUpdate: "busy_changed", busy: true });
        await turn;

        expect(session.isReplyRunning()).toBe(false);
        expect(session.getStatus()).toBe("running");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/788 notifies status listeners when the reply ends while subagents keep the chat running, so the composer stops showing Stop", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const replyRunningSeen: boolean[] = [];
        subscribeTo(session, {
          onStatusChanged: () => replyRunningSeen.push(session.isReplyRunning()),
        });

        const { turn } = session.sendPrompt("launch a subagent");
        mock.emitUpdate({ sessionUpdate: "busy_changed", busy: true });
        await turn;

        expect(session.getStatus()).toBe("running");
        expect(replyRunningSeen.at(-1)).toBe(false);
      });
    });

    describe("whenReplyClosed()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1064 resolves once a stopped reply is closed, after the chat already went idle", async () => {
        const mock = makeMockBackend();
        const turns = controlTurns(mock);
        const session = makeSession(mock);
        const { turn } = session.sendPrompt("update the budget");
        await waitFor(() => expect(turns).toHaveLength(1));

        await session.cancel();
        await turn;
        expect(session.getStatus()).toBe("idle");
        await session.whenReplyClosed();

        expect(session.store.getDisplayMessages().at(-1)?.turnStopReason).toBe("cancelled");
      });
    });
    describe("getLastTurnError()", () => {
      it("returns the error a failed turn showed, and nothing once the next turn starts (https://github.com/Brevilabs/obsidian-copilot-private/issues/1059)", async () => {
        const mock = makeMockBackend();
        mock.prompt.mockRejectedValueOnce(new Error("Rate limit reached"));
        const session = makeSession(mock);

        await expect(session.sendPrompt("hi").turn).rejects.toThrow("Rate limit reached");
        expect(session.getLastTurnError()).toContain("Rate limit reached");

        const { turn } = session.sendPrompt("retry");
        expect(session.getLastTurnError()).toBeNull();
        await turn;
      });
    });

    describe("getStatus()", () => {
      it("reports 'error' after a failed turn and resets to 'running' on the next sendPrompt", async () => {
        const mock = makeMockBackend();
        mock.prompt.mockRejectedValueOnce(new Error("boom"));
        const session = makeSession(mock);

        await expect(session.sendPrompt("hi").turn).rejects.toThrow("boom");
        expect(session.getStatus()).toBe("error");

        const { turn } = session.sendPrompt("retry");
        expect(session.getStatus()).toBe("running");
        await turn;
        expect(session.getStatus()).toBe("idle");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 stays idle while only a background task's permission request waits, so the chat can still send", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });

        void session.handleToolPermission({
          ...writePermissionRequest(),
          requester: { taskId: "task-1" },
        });

        expect(session.getStatus()).toBe("idle");
        expect(session.getPendingToolPermissions()).toHaveLength(1);
        expect(await session.sendPrompt("meanwhile").turn).toBe("end_turn");
      });

      it(`${ISSUE_757} stays running after a reply ends while the agent reports itself busy with its subagents, and goes idle only when the agent reports idle`, async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const statusChanges: string[] = [];
        subscribeTo(session, {
          onStatusChanged: (status) => {
            if (statusChanges.at(-1) !== status) statusChanges.push(status);
          },
        });

        const { turn } = session.sendPrompt("launch two subagents");
        mock.emitUpdate({ sessionUpdate: "busy_changed", busy: true });
        await turn;
        expect(session.getStatus()).toBe("running");

        mock.emitUpdate({ sessionUpdate: "turn_started", turnId: "report-a" });
        mock.emitUpdate({
          sessionUpdate: "turn_ended",
          turnId: "report-a",
          stopReason: "end_turn",
        });
        expect(session.getStatus()).toBe("running");

        mock.emitUpdate({ sessionUpdate: "busy_changed", busy: false });
        expect(session.getStatus()).toBe("idle");
        expect(statusChanges).toEqual(["running", "idle"]);
      });

      it(`${ISSUE_757} awaits permission when a subagent asks while the agent is busy only with its subagents`, () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({ sessionUpdate: "busy_changed", busy: true });

        void session.handleToolPermission({
          ...writePermissionRequest(),
          requester: { taskId: "task-1" },
        });

        expect(session.getStatus()).toBe("awaiting_permission");
      });

      it(`${ISSUE_757} goes idle when the agent disconnects while it reported itself busy`, () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({ sessionUpdate: "busy_changed", busy: true });

        mock.emitUpdate({ sessionUpdate: "session_disconnected", error: new Error("exited") });

        expect(session.getStatus()).toBe("idle");
      });
    });

    describe("subscribe()", () => {
      it("fires onStatusChanged exactly once per distinct transition through the permission lifecycle", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        const statusChanges: string[] = [];
        subscribeTo(session, { onStatusChanged: (status) => statusChanges.push(status) });

        const { turn } = session.sendPrompt("edit a file");
        const decisionPromise = session.handleToolPermission(writePermissionRequest());
        session.resolveToolPermission("tc-write", "allow_once");
        await decisionPromise;
        finishPrompt();
        await turn;

        expect(statusChanges).toEqual(["running", "awaiting_permission", "running", "idle"]);
      });

      it.each([
        [
          "allows the request",
          (s: AgentSession) => s.resolveToolPermission("tc-write", "allow_once"),
        ],
        [
          "denies the request",
          (s: AgentSession) => s.resolveToolPermission("tc-write", "reject_once"),
        ],
        ["stops the turn", (s: AgentSession) => void s.cancel()],
      ])(
        `goes from awaiting permission back to running when the user %s, so the chat stops waiting on the user (${ISSUE_1063})`,
        async (_label, respond) => {
          const mock = makeMockBackend();
          const finishPrompt = holdPrompt(mock);
          const session = makeSession(mock, { backendId: "claude" });
          const statusChanges: string[] = [];
          subscribeTo(session, { onStatusChanged: (status) => statusChanges.push(status) });
          const { turn } = session.sendPrompt("edit a file");
          const decision = session.handleToolPermission(writePermissionRequest());

          respond(session);
          await decision;

          expect(statusChanges).toEqual(["running", "awaiting_permission", "running"]);
          finishPrompt();
          await turn;
        }
      );

      it(`stays awaiting permission until the user answers the last of two pending requests (${ISSUE_1063})`, async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        const statusChanges: string[] = [];
        subscribeTo(session, { onStatusChanged: (status) => statusChanges.push(status) });
        const { turn } = session.sendPrompt("edit two files");
        const first = session.handleToolPermission(writePermissionRequest());
        const second = session.handleToolPermission({
          ...writePermissionRequest(),
          toolCall: { ...writePermissionRequest().toolCall, toolCallId: "tc-second" },
        });

        session.resolveToolPermission("tc-write", "allow_once");
        await first;
        expect(statusChanges).toEqual(["running", "awaiting_permission"]);

        session.resolveToolPermission("tc-second", "allow_once");
        await second;
        expect(statusChanges).toEqual(["running", "awaiting_permission", "running"]);
        finishPrompt();
        await turn;
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 fires onPromptSent once for a message sent and once for a message queued while the agent works", () => {
        const mock = makeMockBackend();
        recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        const onPromptSent = jest.fn();
        subscribeTo(session, { onPromptSent });

        session.sendPrompt("list the notes");
        session.sendPrompt("only do the first two");

        expect(onPromptSent).toHaveBeenCalledTimes(2);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/805 does not fire onPromptSent for a message refused because a turn is in flight", () => {
        const mock = makeMockBackend();
        recordPrompts(mock);
        const session = makeSession(mock, { getDescriptor: midTurnDescriptor });
        session.sendPrompt("list the notes");
        const onPromptSent = jest.fn();
        subscribeTo(session, { onPromptSent });

        expect(() => session.sendPrompt("/compact")).toThrow();

        expect(onPromptSent).not.toHaveBeenCalled();
      });

      it("fires onDisconnected when the agent's connection drops, after the session ends its running tasks (https://github.com/Brevilabs/obsidian-copilot-private/issues/175)", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-1",
          kind: "subagent",
          description: "Survey",
        });
        const taskStatusesAtDisconnect: string[][] = [];
        subscribeTo(session, {
          onDisconnected: () =>
            taskStatusesAtDisconnect.push(session.getTasks().map((task) => task.status)),
        });

        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "stopped" });
        mock.emitUpdate({ sessionUpdate: "session_disconnected", error: new Error("exited") });

        expect(taskStatusesAtDisconnect).toEqual([["stopped"]]);
      });

      describe("streamed-token notifications", () => {
        let rafQueue: FrameRequestCallback[];

        let originalRaf: typeof window.requestAnimationFrame;

        let originalCancelRaf: typeof window.cancelAnimationFrame;

        const flushFrame = () => {
          const pending = rafQueue;
          rafQueue = [];
          for (const cb of pending) cb(performance.now());
        };

        beforeEach(() => {
          rafQueue = [];
          originalRaf = window.requestAnimationFrame;
          originalCancelRaf = window.cancelAnimationFrame;
          window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
            rafQueue.push(cb);
            return rafQueue.length;
          };
          window.cancelAnimationFrame = (handle: number): void => {
            const idx = handle - 1;
            if (idx >= 0 && idx < rafQueue.length) rafQueue.splice(idx, 1);
          };
        });

        afterEach(() => {
          window.requestAnimationFrame = originalRaf;
          window.cancelAnimationFrame = originalCancelRaf;
        });

        const streamChunk = (mock: MockBackend, text: string) =>
          mock.emitUpdate({
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text },
          });

        it("collapses a burst of streamed chunks into one notification per frame", async () => {
          const mock = makeMockBackend();
          const finishPrompt = holdPrompt(mock);
          const session = makeSession(mock);

          const onMessagesChanged = jest.fn();
          subscribeTo(session, { onMessagesChanged });

          const { turn } = session.sendPrompt("hi");
          expect(onMessagesChanged).toHaveBeenCalledTimes(1);

          onMessagesChanged.mockClear();
          streamChunk(mock, "Hel");
          streamChunk(mock, "lo");
          streamChunk(mock, ", world");
          expect(onMessagesChanged).not.toHaveBeenCalled();
          expect(aiMessage(session)?.message).toBe("Hello, world");

          flushFrame();
          expect(onMessagesChanged).toHaveBeenCalledTimes(1);

          finishPrompt();
          await turn;
          flushFrame();
        });

        it("always delivers the trailing turn-complete notification (no dropped final state)", async () => {
          const mock = makeMockBackend();
          const finishPrompt = holdPrompt(mock);
          const session = makeSession(mock);

          const onMessagesChanged = jest.fn();
          subscribeTo(session, { onMessagesChanged });

          const { turn } = session.sendPrompt("hi");
          onMessagesChanged.mockClear();

          streamChunk(mock, "partial");
          expect(rafQueue).toHaveLength(1);
          expect(onMessagesChanged).not.toHaveBeenCalled();

          finishPrompt();
          await turn;

          expect(onMessagesChanged).toHaveBeenCalled();
          expect(rafQueue).toHaveLength(0);

          const placeholder = aiMessage(session);
          expect(placeholder?.message).toBe("partial");
          expect(placeholder?.turnStopReason).toBe("end_turn");
        });
      });
    });

    describe("getCurrentPlan()", () => {
      it("does not promote completed plan-file writes into proposal cards", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, {
          backendId: "claude",
          initialState: {
            model: null,
            mode: {
              current: "plan",
              options: [{ value: "plan", label: "Plan" }],
              apply: { plan: { kind: "setMode", nativeId: "plan" } },
            },
          },
          getDescriptor: () =>
            ({
              isPlanModePlanFilePath: (absolutePath: string) =>
                absolutePath === "/Users/test/.claude/plans/plan.md",
            }) as unknown as BackendDescriptor,
        });
        const { turn } = session.sendPrompt("plan something");

        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tc-plan-write",
          title: "Write",
          kind: "edit",
          status: "completed",
          rawInput: {
            file_path: "/Users/test/.claude/plans/plan.md",
            content: "# proposed plan body",
          },
        });

        expect(session.getCurrentPlan()).toBeNull();

        finishPrompt();
        await turn;
      });
    });

    describe("finalizePlanDecision()", () => {
      it("keeps an approved decision visible without resurrecting the plan card after a late tool update (https://github.com/Brevilabs/obsidian-copilot-private/issues/41)", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        const { turn } = session.sendPrompt("plan something");

        mock.emitUpdate({
          sessionUpdate: "tool_call",
          toolCallId: "tc-plan-1",
          title: "ExitPlanMode",
          kind: "other",
          status: "pending",
          rawInput: { plan: "# proposed plan body" },
          vendorToolName: "ExitPlanMode",
          isPlanProposal: true,
        });
        const initialPlan = session.getCurrentPlan();
        expect(initialPlan).not.toBeNull();
        expect(initialPlan?.decision).toBe("pending");
        expect(initialPlan?.pendingToolCallId).toBe("tc-plan-1");

        expect(session.finalizePlanDecision(initialPlan!.id, "approve")).toBe(true);
        expect(session.getCurrentPlan()).toBeNull();

        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tc-plan-1",
          status: "completed",
          rawInput: { plan: "# proposed plan body" },
          vendorToolName: "ExitPlanMode",
          isPlanProposal: true,
        });
        expect(session.getCurrentPlan()).toBeNull();
        const decidedPart = session.store
          .getDisplayMessages()
          .flatMap((message) => message.parts ?? [])
          .find((part) => part.kind === "tool_call" && part.id === "tc-plan-1");
        expect(decidedPart?.kind === "tool_call" && decidedPart.userResponse).toBe("Approved plan");

        finishPrompt();
        await turn;
      });
    });

    describe("handleToolPermission()", () => {
      it("marks an active turn as awaiting permission while an inline tool card is pending", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        const { turn } = session.sendPrompt("edit a file");
        expect(session.getStatus()).toBe("running");

        const decisionPromise = session.handleToolPermission(writePermissionRequest());

        expect(session.getStatus()).toBe("awaiting_permission");
        expect(session.getPendingToolPermissions()).toHaveLength(1);

        session.resolveToolPermission("tc-write", "allow_once");
        await expect(decisionPromise).resolves.toEqual({
          outcome: { outcome: "selected", optionId: "allow_once" },
        });
        expect(session.getPendingToolPermissions()).toHaveLength(0);
        expect(session.getStatus()).toBe("running");

        finishPrompt();
        await turn;
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/748 rejects and removes a task's pending request when that task ends, keeping other requests", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-task-1",
          kind: "subagent",
          description: "Probe",
        });
        const taskDecision = session.handleToolPermission({
          ...writePermissionRequest(),
          requester: { taskId: "task-1" },
        });
        void session.handleToolPermission({
          ...writePermissionRequest(),
          toolCall: { ...writePermissionRequest().toolCall, toolCallId: "tc-other" },
          requester: { taskId: "task-2" },
        });

        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "stopped" });

        await expect(taskDecision).resolves.toEqual({
          outcome: { outcome: "selected", optionId: "reject_once" },
        });
        expect(session.getPendingToolPermissions().map((p) => p.toolCall.toolCallId)).toEqual([
          "tc-other",
        ]);
      });
    });

    describe("rejectToolRequestsFrom()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/946 withdraws an @-mentioned agent's waiting requests as rejected, and Stop leaves them waiting", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        const { turn } = session.sendPrompt("edit a file");
        const leo = { slug: "leo", name: "Leo", faceSrc: "leo.webp" };
        const fromLeo = session.handleToolPermission({
          ...writePermissionRequest(),
          requester: { agent: leo },
        });

        await session.cancel();
        expect(session.getPendingToolPermissions()).toHaveLength(1);
        session.rejectToolRequestsFrom({ agent: leo });

        await expect(fromLeo).resolves.toEqual({
          outcome: { outcome: "selected", optionId: "reject_once" },
        });
        expect(session.getPendingToolPermissions()).toHaveLength(0);
        finishPrompt();
        await turn;
      });
    });

    describe("handleAskUserQuestion()", () => {
      it("surfaces a pending AskUserQuestion and resolves it with the submitted answers", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        const statusChanges: string[] = [];
        subscribeTo(session, { onStatusChanged: (status) => statusChanges.push(status) });
        const { turn } = session.sendPrompt("ask me something");
        expect(session.getStatus()).toBe("running");

        const answersPromise = session.handleAskUserQuestion({
          sessionId: "acp-1",
          requestId: "tc-ask",
          questions: [
            { question: "Pick a fruit", options: [{ label: "Apple" }, { label: "Pear" }] },
          ],
        });

        expect(session.getStatus()).toBe("awaiting_permission");
        expect(session.getPendingAskUserQuestions()).toHaveLength(1);
        expect(statusChanges).toContain("awaiting_permission");

        session.resolveAskUserQuestion("tc-ask", { "Pick a fruit": "Pear" });
        await expect(answersPromise).resolves.toEqual({ "Pick a fruit": "Pear" });
        expect(session.getPendingAskUserQuestions()).toHaveLength(0);
        expect(session.getStatus()).toBe("running");

        finishPrompt();
        await turn;
      });
    });

    describe("getReportEvidence()", () => {
      it("describes the chat for a bug report by backend, current model, backend session and time", () => {
        const session = makeSession(makeMockBackend(), {
          backendId: "codex",
          initialState: sonnetAndGpt5State(),
        });

        expect(session.getReportEvidence()).toEqual({
          backendId: "codex",
          model: "anthropic/sonnet",
          sessionId: "acp-1",
          raisedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
        });
      });
    });

    describe("setAgentMentions()", () => {
      it("keeps an @-mentioned agent's run on the message that asked and tells listeners, so the chat saves it (https://github.com/Brevilabs/obsidian-copilot-private/issues/944)", async () => {
        const mock = makeMockBackend();
        const session = startSession(mock);
        await session.ready;
        const { userMessageId } = session.sendPrompt("@Maya review");
        const onMessagesChanged = jest.fn();
        session.subscribe({ onMessagesChanged, onStatusChanged: () => {} });
        const mention = {
          id: "m1",
          agent: "maya",
          name: "Maya",
          status: "working" as const,
          startedAt: 1,
        };

        session.setAgentMentions(userMessageId, [mention]);

        expect(onMessagesChanged).toHaveBeenCalled();
        expect(
          session.getDisplayMessages().find((m) => m.id === userMessageId)?.agentMentions
        ).toEqual([mention]);
      });
    });

    describe("getDisplayMessages()", () => {
      it("returns the transcript the chat shows", () => {
        const session = makeSession(makeMockBackend());
        session.loadDisplayMessages([
          { id: "u1", sender: USER_SENDER, message: "hej", isVisible: true, timestamp: null },
        ]);

        expect(session.getDisplayMessages().map(({ id }) => id)).toEqual(["u1"]);
      });
    });

    describe("readChatState()", () => {
      it("returns a feature's initial state until the feature stores one", () => {
        expect(makeSession(makeMockBackend()).readChatState(COUNTER)).toBe(0);
      });
    });

    describe("updateChatState()", () => {
      it("stores the new state, hands the change the session as its chat, and notifies", () => {
        const session = makeSession(makeMockBackend());
        const onMessagesChanged = jest.fn();
        subscribeTo(session, { onMessagesChanged });
        const change = jest.fn((count: number) => count + 1);

        session.updateChatState(COUNTER, change);

        expect(session.readChatState(COUNTER)).toBe(1);
        expect(change).toHaveBeenCalledWith(0, session);
        expect(onMessagesChanged).toHaveBeenCalledTimes(1);
      });

      it("neither stores nor notifies when the change returns the same state", () => {
        const session = makeSession(makeMockBackend());
        const before = session.getChatStates();
        const onMessagesChanged = jest.fn();
        subscribeTo(session, { onMessagesChanged });

        session.updateChatState(COUNTER, (count) => count);

        expect(session.getChatStates()).toBe(before);
        expect(onMessagesChanged).not.toHaveBeenCalled();
      });
    });

    describe("getChatStates()", () => {
      it("returns a new snapshot after each change, so the chat view re-renders, and the same one otherwise", () => {
        const session = makeSession(makeMockBackend());
        const empty = session.getChatStates();

        session.updateChatState(COUNTER, (count) => count + 1);

        expect(session.getChatStates()).not.toBe(empty);
        expect(session.getChatStates()).toBe(session.getChatStates());
      });
    });

    describe("getReloadableChatStates()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/860 returns only the state of features kept across Reload", () => {
        const session = makeSession(makeMockBackend(), {
          chatExtensions: [defineChatExtension({ key: NEWS, keepOnReload: true })],
        });
        session.updateChatState(NEWS, () => ["notion connected"]);
        session.updateChatState(COUNTER, (count) => count + 1);

        const states = session.getReloadableChatStates();

        expect([...states.keys()]).toEqual(["news"]);
        expect(states.get("news")).toEqual(["notion connected"]);
      });
    });

    describe("restoreChatStates()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/860 carries a chat's kept state into the session that replaces it on Reload, and redraws", () => {
        const before = makeSession(makeMockBackend(), {
          chatExtensions: [defineChatExtension({ key: NEWS, keepOnReload: true })],
        });
        before.updateChatState(NEWS, () => ["notion connected"]);
        const after = makeSession(makeMockBackend());
        const onMessagesChanged = jest.fn();
        subscribeTo(after, { onMessagesChanged });

        after.restoreChatStates(before.getReloadableChatStates());

        expect(after.readChatState(NEWS)).toEqual(["notion connected"]);
        expect(onMessagesChanged).toHaveBeenCalled();
      });
    });

    describe("getNoteChatStates()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/941 returns, by feature, the states the chat's note keeps, leaving out features still at their initial state", () => {
        const session = makeSession(makeMockBackend(), {
          chatExtensions: [
            defineChatExtension({ key: NEWS, readFromNote: () => [] }),
            defineChatExtension({ key: COUNTER, readFromNote: () => 0 }),
          ],
        });
        expect(session.getNoteChatStates()).toBe(session.getNoteChatStates());

        session.updateChatState(NEWS, () => ["draft shown"]);

        expect(session.getNoteChatStates()).toEqual({ news: ["draft shown"] });
      });

      it("leaves out the state of features the note doesn't keep", () => {
        const session = makeSession(makeMockBackend(), {
          chatExtensions: [defineChatExtension({ key: NEWS, keepOnReload: true })],
        });

        session.updateChatState(NEWS, () => ["notion connected"]);

        expect(session.getNoteChatStates()).toEqual({});
      });
    });

    describe("restoreNoteChatStates()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/941 reads each kept state back through its feature, ignores other keys, and redraws", () => {
        const readFromNote = jest.fn((saved: unknown) => (Array.isArray(saved) ? saved : []));
        const session = makeSession(makeMockBackend(), {
          chatExtensions: [defineChatExtension({ key: NEWS, readFromNote })],
        });
        const onMessagesChanged = jest.fn();
        subscribeTo(session, { onMessagesChanged });

        session.restoreNoteChatStates({ news: ["draft shown"], counter: 5 });

        expect(session.readChatState(NEWS)).toEqual(["draft shown"]);
        expect(session.readChatState(COUNTER)).toBe(0);
        expect(onMessagesChanged).toHaveBeenCalledTimes(1);
      });

      it("neither changes nor redraws a chat whose note keeps nothing", () => {
        const session = makeSession(makeMockBackend(), {
          chatExtensions: [defineChatExtension({ key: NEWS, readFromNote: () => ["x"] })],
        });
        const before = session.getChatStates();
        const onMessagesChanged = jest.fn();
        subscribeTo(session, { onMessagesChanged });

        session.restoreNoteChatStates({});

        expect(session.getChatStates()).toBe(before);
        expect(onMessagesChanged).not.toHaveBeenCalled();
      });
    });

    describe("getTasks()", () => {
      function launchTurn(mock: MockBackend, session: AgentSession) {
        let promptId = "";
        mock.asBackend.prompt = async (input) => {
          promptId = input.promptId;
        };
        const { turn } = session.sendPrompt("count the words in a background subagent");
        return {
          turn,
          run: (...updates: SessionEvent["update"][]) => {
            mock.emitUpdate({ sessionUpdate: "message_delivered", promptId });
            mock.emitUpdate({ sessionUpdate: "turn_started", turnId: "launch" });
            for (const update of updates) mock.emitUpdate(update);
          },
        };
      }

      const AGENT_CARD: SessionEvent["update"] = {
        sessionUpdate: "tool_call",
        toolCallId: "tool-agent",
        title: "Agent",
        kind: "other",
        status: "in_progress",
        vendorToolName: "Agent",
      };

      const TASK_STARTED: SessionEvent["update"] = {
        sessionUpdate: "task_started",
        taskId: "task-1",
        toolCallId: "tool-agent",
        kind: "subagent",
        description: "Count words",
        prompt: "Count the words in every note",
      };

      const AGENT_LAUNCH: SessionEvent["update"] = {
        sessionUpdate: "task_started",
        toolCallId: "tool-agent",
        kind: "subagent",
        description: "Count words",
        prompt: "Count the words in every note",
      };

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 lists a launched task as running before the agent names it, and attaches the name to the same entry", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { run } = launchTurn(mock, session);
        run(AGENT_CARD, AGENT_LAUNCH);
        const launched = session.getTasks();

        mock.emitUpdate({ ...TASK_STARTED, prompt: undefined, description: "" });

        expect(launched).toEqual([
          {
            toolCallId: "tool-agent",
            kind: "subagent",
            description: "Count words",
            prompt: "Count the words in every note",
            status: "running",
          },
        ]);
        expect(session.getTasks()).toEqual([
          expect.objectContaining({
            taskId: "task-1",
            toolCallId: "tool-agent",
            description: "Count words",
            prompt: "Count the words in every note",
            status: "running",
          }),
        ]);
        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "completed" });
        expect(session.getTasks()).toEqual([
          expect.objectContaining({ toolCallId: "tool-agent", status: "completed" }),
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 keeps a launched task's own messages under its launching call before and after the agent names it", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { run } = launchTurn(mock, session);
        run(AGENT_CARD, AGENT_LAUNCH);
        mock.emit({
          sessionId: "acp-1",
          update: replayText("agent_message_chunk", "Counting. "),
          taskToolCallId: "tool-agent",
        });

        mock.emitUpdate(TASK_STARTED);
        mock.emit({
          sessionId: "acp-1",
          update: replayText("agent_message_chunk", "13 words."),
          taskToolCallId: "tool-agent",
        });

        expect(session.getTaskMessages("tool-agent")[0]?.message).toBe("Counting. 13 words.");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 ends a launched task as failed when its launching call fails before the agent names it, such as a denied launch", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { run } = launchTurn(mock, session);
        run(AGENT_CARD, AGENT_LAUNCH);

        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tool-agent",
          status: "failed",
        });

        expect(session.getTasks()).toEqual([
          expect.objectContaining({ toolCallId: "tool-agent", status: "failed" }),
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 ends a command a subagent launched when its launching call fails inside the subagent before the agent names it", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { run } = launchTurn(mock, session);
        run(AGENT_CARD, TASK_STARTED);
        const inSubagent = (update: SessionEvent["update"]) =>
          mock.emit({ sessionId: "acp-1", update, taskToolCallId: "tool-agent" });
        inSubagent({
          sessionUpdate: "tool_call",
          toolCallId: "tool-bg",
          title: "Bash",
          kind: "execute",
          status: "in_progress",
        });
        inSubagent({
          sessionUpdate: "task_started",
          toolCallId: "tool-bg",
          kind: "command",
          description: "Render",
        });

        inSubagent({ sessionUpdate: "tool_call_update", toolCallId: "tool-bg", status: "failed" });

        expect(session.getTasks().map((task) => [task.toolCallId, task.status])).toEqual([
          ["tool-agent", "running"],
          ["tool-bg", "failed"],
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 ends a launched task the agent never named as stopped when the connection is lost", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { run } = launchTurn(mock, session);
        run(AGENT_CARD, AGENT_LAUNCH);

        mock.emitUpdate({ sessionUpdate: "session_disconnected", error: new Error("gone") });

        expect(session.getTasks()).toEqual([
          expect.objectContaining({ toolCallId: "tool-agent", status: "stopped" }),
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 ignores a repeated launch for a task that already ended, and reopens it if the agent then names it", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { run } = launchTurn(mock, session);
        run(AGENT_CARD, AGENT_LAUNCH);
        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tool-agent",
          status: "failed",
        });

        mock.emitUpdate(AGENT_LAUNCH);
        const afterRepeat = session.getTasks()[0]?.status;
        mock.emitUpdate(TASK_STARTED);

        expect(afterRepeat).toBe("failed");
        expect(session.getTasks()).toEqual([
          expect.objectContaining({ taskId: "task-1", status: "running" }),
        ]);
      });

      it.each([
        ["ends", undefined],
        ["fails", new Error("overloaded")],
      ])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/749 ends a launched task the agent never named as failed when the launching turn %s, such as a call cut off mid-stream",
        async (_, error) => {
          const mock = makeMockBackend();
          const session = makeSession(mock, { backendId: "claude" });
          const { turn, run } = launchTurn(mock, session);
          run(AGENT_CARD, AGENT_LAUNCH);

          mock.emitUpdate({
            sessionUpdate: "turn_ended",
            turnId: "launch",
            stopReason: "end_turn",
            error,
          });
          await turn.catch(() => undefined);

          expect(session.getTasks()).toEqual([
            expect.objectContaining({ toolCallId: "tool-agent", status: "failed" }),
          ]);
          expect(aiMessage(session)?.parts?.find((p) => p.kind === "tool_call")).toMatchObject({
            status: "failed",
          });
        }
      );

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 ignores a repeated start for a named task that already ended", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { run } = launchTurn(mock, session);
        run(AGENT_CARD, AGENT_LAUNCH, TASK_STARTED);
        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "completed" });
        const ended = session.getTasks();

        mock.emitUpdate(TASK_STARTED);

        expect(session.getTasks()).toBe(ended);
        expect(ended).toEqual([expect.objectContaining({ status: "completed" })]);
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/3842 lists each resumed run of a task under its resuming call and ends that run when the task ends again, so no run stays running", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { run } = launchTurn(mock, session);
        run(AGENT_CARD, AGENT_LAUNCH, TASK_STARTED);
        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "completed" });

        for (const toolCallId of ["tool-resume-1", "tool-resume-2"]) {
          mock.emitUpdate({
            sessionUpdate: "tool_call",
            toolCallId,
            title: "SendMessage",
            kind: "other",
            status: "in_progress",
            vendorToolName: "SendMessage",
          });
          mock.emitUpdate({ ...TASK_STARTED, toolCallId });
          mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "completed" });
        }

        expect(session.getTasks()).toEqual([
          expect.objectContaining({ toolCallId: "tool-agent", status: "completed" }),
          expect.objectContaining({ toolCallId: "tool-resume-1", status: "completed" }),
          expect.objectContaining({ toolCallId: "tool-resume-2", status: "completed" }),
        ]);
        expect(
          aiMessage(session)?.parts?.find((p) => p.kind === "tool_call" && p.id === "tool-resume-2")
        ).toMatchObject({ status: "completed" });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 ends a command a subagent was launching as stopped when that subagent ends first", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { run } = launchTurn(mock, session);
        run(AGENT_CARD, TASK_STARTED);
        const inSubagent = (update: SessionEvent["update"]) =>
          mock.emit({ sessionId: "acp-1", update, taskToolCallId: "tool-agent" });
        inSubagent({
          sessionUpdate: "tool_call",
          toolCallId: "tool-bg",
          title: "Bash",
          kind: "execute",
          status: "in_progress",
        });
        inSubagent({
          sessionUpdate: "task_started",
          toolCallId: "tool-bg",
          kind: "command",
          description: "Render",
        });

        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "stopped" });

        expect(session.getTasks().map((task) => [task.toolCallId, task.status])).toEqual([
          ["tool-agent", "stopped"],
          ["tool-bg", "stopped"],
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 tracks a task from start to end while its launching card stays running past its turn, and https://github.com/Brevilabs/obsidian-copilot-private/issues/749 keeps the end summary off the card", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const onTasksChanged = jest.fn();
        subscribeTo(session, { onTasksChanged });
        const { turn, run } = launchTurn(mock, session);
        run(AGENT_CARD, TASK_STARTED, replayText("agent_message_chunk", "Launched."));
        mock.emitUpdate({ sessionUpdate: "turn_ended", turnId: "launch", stopReason: "end_turn" });
        await turn;
        await waitFor(() => expect(aiMessage(session)?.turnStopReason).toBe("end_turn"));
        const card = () => aiMessage(session)?.parts?.find((p) => p.kind === "tool_call");
        expect(card()).toMatchObject({ status: "in_progress" });
        expect(session.getTasks()).toEqual([
          expect.objectContaining({ taskId: "task-1", kind: "subagent", status: "running" }),
        ]);

        mock.emitUpdate({
          sessionUpdate: "task_progress",
          taskId: "task-1",
          progress: { toolName: "Bash", toolUses: 1 },
        });
        mock.emitUpdate({
          sessionUpdate: "task_ended",
          taskId: "task-1",
          status: "completed",
          summary: "13 words in total.",
        });

        expect(session.getTasks()).toEqual([
          expect.objectContaining({ status: "completed", summary: "13 words in total." }),
        ]);
        expect(card()).toMatchObject({
          status: "completed",
          progress: { toolName: "Bash", toolUses: 1 },
        });
        const finalCard = card();
        expect(finalCard?.kind === "tool_call" ? finalCard.output : "not a card").toBeUndefined();
        expect(onTasksChanged).toHaveBeenCalledTimes(2);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 keeps the same task list without notifying task listeners when a progress frame only updates usage, and shows the usage on the launching card", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { turn, run } = launchTurn(mock, session);
        run(AGENT_CARD, TASK_STARTED);
        mock.emitUpdate({ sessionUpdate: "turn_ended", turnId: "launch", stopReason: "end_turn" });
        await turn;
        mock.emitUpdate({ sessionUpdate: "task_progress", taskId: "task-1", model: "haiku-9" });
        const before = session.getTasks();
        const onTasksChanged = jest.fn();
        subscribeTo(session, { onTasksChanged });

        mock.emitUpdate({
          sessionUpdate: "task_progress",
          taskId: "task-1",
          model: "haiku-9",
          progress: { toolUses: 4, durationMs: 12_000 },
        });

        expect(session.getTasks()).toBe(before);
        expect(onTasksChanged).not.toHaveBeenCalled();
        expect(aiMessage(session)?.parts?.find((p) => p.kind === "tool_call")).toMatchObject({
          progress: { toolUses: 4, durationMs: 12_000 },
        });
      });

      it("notifies task listeners when a nested task's progress reaches its launch card in the parent's transcript, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { turn, run } = launchTurn(mock, session);
        run(AGENT_CARD, TASK_STARTED);
        mock.emitUpdate({ sessionUpdate: "turn_ended", turnId: "launch", stopReason: "end_turn" });
        await turn;
        // The parent task launches a nested task of its own, so the nested launch card
        // lands in the parent's content store, not the chat's.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        mock.emit({
          sessionId: "acp-1",
          taskToolCallId: "tool-agent",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "tool-nested",
            title: "Nested",
            kind: "execute",
            status: "in_progress",
          },
        });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-nested",
          toolCallId: "tool-nested",
          kind: "subagent",
          description: "Nested job",
        });
        const before = session.getTasks();
        const onTasksChanged = jest.fn();
        subscribeTo(session, { onTasksChanged });

        mock.emitUpdate({
          sessionUpdate: "task_progress",
          taskId: "task-nested",
          progress: { toolUses: 4, durationMs: 12_000 },
        });

        // Model and output file are unchanged, so no publishTasks: the list keeps its
        // identity while the one nested-card change still notifies.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        expect(session.getTasks()).toBe(before);
        expect(onTasksChanged).toHaveBeenCalledTimes(1);
        const nestedCard = session
          .getTaskMessages("tool-agent")
          .flatMap((m) => m.parts ?? [])
          .find((p) => p.kind === "tool_call" && p.id === "tool-nested");
        expect(nestedCard).toMatchObject({ progress: { toolUses: 4, durationMs: 12_000 } });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 records a running task's model and output file from progress without touching its launching card", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { turn, run } = launchTurn(mock, session);
        run(AGENT_CARD, TASK_STARTED);
        mock.emitUpdate({ sessionUpdate: "turn_ended", turnId: "launch", stopReason: "end_turn" });
        await turn;
        const cardBefore = aiMessage(session)?.parts?.find((p) => p.kind === "tool_call");

        mock.emitUpdate({ sessionUpdate: "task_progress", taskId: "task-1", model: "haiku-9" });
        mock.emitUpdate({
          sessionUpdate: "task_progress",
          taskId: "task-1",
          outputFile: "/tmp/tasks/task-1.output",
        });

        expect(session.getTasks()[0]).toMatchObject({
          status: "running",
          model: "haiku-9",
          outputFile: "/tmp/tasks/task-1.output",
        });
        expect(aiMessage(session)?.parts?.find((p) => p.kind === "tool_call")).toEqual(cardBefore);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/748 shows a stopped task's launching card as stopped, not failed", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { turn, run } = launchTurn(mock, session);
        run(AGENT_CARD, TASK_STARTED);
        mock.emitUpdate({ sessionUpdate: "turn_ended", turnId: "launch", stopReason: "end_turn" });
        await turn;

        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "stopped" });

        expect(session.getTasks()[0].status).toBe("stopped");
        expect(aiMessage(session)?.parts?.find((p) => p.kind === "tool_call")).toMatchObject({
          status: "cancelled",
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/748 keeps a stopped foreground task's launching card stopped when the tool's failed result arrives after the stop, while still showing that result", async () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const { turn, run } = launchTurn(mock, session);
        run(AGENT_CARD, TASK_STARTED);

        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "stopped" });
        mock.emitUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tool-agent",
          status: "failed",
          content: [{ type: "content", content: { type: "text", text: "Agent was stopped" } }],
        });
        mock.emitUpdate({ sessionUpdate: "turn_ended", turnId: "launch", stopReason: "end_turn" });
        await turn;

        expect(aiMessage(session)?.parts?.find((p) => p.kind === "tool_call")).toMatchObject({
          status: "cancelled",
          output: [{ type: "text", text: "Agent was stopped" }],
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/748 keeps the launching card of a stopped command started inside a subagent stopped when the command's failed result arrives after the stop", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const fromSubagent = (update: SessionEvent["update"]) =>
          mock.emit({ sessionId: "acp-1", update, taskToolCallId: "tool-agent" });
        mock.emitUpdate(TASK_STARTED);
        fromSubagent({
          sessionUpdate: "tool_call",
          toolCallId: "tool-bash",
          title: "npm test",
          kind: "execute",
          status: "in_progress",
        });
        fromSubagent({
          sessionUpdate: "task_started",
          taskId: "task-2",
          toolCallId: "tool-bash",
          kind: "command",
          description: "npm test",
        });

        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-2", status: "stopped" });
        fromSubagent({
          sessionUpdate: "tool_call_update",
          toolCallId: "tool-bash",
          status: "failed",
          content: [{ type: "content", content: { type: "text", text: "Command was stopped" } }],
        });

        expect(
          session.getTaskMessages("tool-agent")[0]?.parts?.find((p) => p.kind === "tool_call")
        ).toMatchObject({
          id: "tool-bash",
          status: "cancelled",
          output: [{ type: "text", text: "Command was stopped" }],
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 applies a task update reported from inside a task to the task, not to its messages", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Count words",
        });

        mock.emit({
          sessionId: "acp-1",
          update: { sessionUpdate: "task_progress", taskId: "task-1", model: "claude-haiku-9" },
          taskToolCallId: "tool-agent",
        });

        expect(session.getTasks()[0].model).toBe("claude-haiku-9");
        expect(session.getTaskMessages("tool-agent")).toEqual([]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 keeps the same task list and notifies listeners when only a task's own messages change", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Count words",
        });
        const before = session.getTasks();
        let notified = 0;
        subscribeTo(session, { onTasksChanged: () => notified++ });

        mock.emit({
          sessionId: "acp-1",
          update: replayText("agent_message_chunk", "13 words."),
          taskToolCallId: "tool-agent",
        });

        expect(notified).toBe(1);
        expect(session.getTasks()).toBe(before);
        expect(session.getTaskMessages("tool-agent")[0]?.message).toBe("13 words.");
      });

      it("returns one stable empty list before any task starts", () => {
        const session = makeSession(makeMockBackend());

        expect(session.getTasks()).toBe(session.getTasks());
        expect(session.getTasks()).toEqual([]);
      });
    });

    describe("getTaskMessages()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 keeps a subagent's text and tool calls in its own messages, never in the reply that is running when they arrive", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Count words",
        });
        const { turn } = session.sendPrompt("unrelated question");
        const fromTask = (update: SessionEvent["update"]) =>
          mock.emit({ sessionId: "acp-1", update, taskToolCallId: "tool-agent" });

        fromTask({
          sessionUpdate: "tool_call",
          toolCallId: "tool-bash",
          title: "wc -w",
          kind: "execute",
          status: "in_progress",
        });
        fromTask({
          sessionUpdate: "tool_call_update",
          toolCallId: "tool-bash",
          status: "completed",
        });
        fromTask(replayText("agent_message_chunk", "13 words."));
        mock.emitUpdate(replayText("agent_message_chunk", "The answer."));
        finishPrompt();
        await turn;

        expect(aiMessage(session)?.message).toBe("The answer.");
        expect(aiMessage(session)?.parts?.some((p) => p.kind === "tool_call")).toBe(false);
        expect(session.getTaskMessages("tool-agent")).toEqual([
          expect.objectContaining({
            sender: AI_SENDER,
            message: "13 words.",
            parts: expect.arrayContaining([
              expect.objectContaining({ kind: "tool_call", id: "tool-bash", status: "completed" }),
            ]),
          }),
        ]);
        expect(session.getTaskMessages("unknown")).toEqual([]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/748 shows a tool call still running when its task is stopped as stopped, not running", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Wait",
        });
        mock.emit({
          sessionId: "acp-1",
          taskToolCallId: "tool-agent",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "tool-bash",
            title: "perl",
            kind: "execute",
            status: "in_progress",
          },
        });

        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "stopped" });

        expect(session.getTaskMessages("tool-agent")[0]?.parts).toEqual([
          expect.objectContaining({ kind: "tool_call", id: "tool-bash", status: "cancelled" }),
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/748 keeps a tool call its task's end cut short stopped when the cut call's failed result arrives afterwards, as after a disconnect, and still shows a late successful result", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const taskUpdate = (update: SessionEvent["update"]) =>
          mock.emit({ sessionId: "acp-1", taskToolCallId: "tool-agent", update });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Wait",
        });
        for (const toolCallId of ["tool-bash", "tool-write"]) {
          taskUpdate({
            sessionUpdate: "tool_call",
            toolCallId,
            title: toolCallId,
            kind: "execute",
            status: "in_progress",
          });
        }
        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "stopped" });

        taskUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tool-bash",
          status: "failed",
        });
        taskUpdate({
          sessionUpdate: "tool_call_update",
          toolCallId: "tool-write",
          status: "completed",
        });

        expect(session.getTaskMessages("tool-agent")[0]?.parts).toEqual([
          expect.objectContaining({ id: "tool-bash", status: "cancelled" }),
          expect.objectContaining({ id: "tool-write", status: "completed" }),
        ]);
      });
    });

    // Snapshot the live task store, restore it into a fresh session as reopening a chat would,
    // and the card must expand to the same transcript.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    describe("getTaskPersistence()", () => {
      it("snapshots empty for a chat that ran no subagents, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const session = makeSession(makeMockBackend(), { backendId: "claude" });
        expect(session.getTaskPersistence()).toEqual({ version: 1, tasks: [], taskContent: {} });
      });

      it("snapshots a rich store to plain JSON that survives stringify and parse unchanged, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Count words",
        });
        const { turn } = session.sendPrompt("count the words");
        mock.emit({
          sessionId: "acp-1",
          taskToolCallId: "tool-agent",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "tool-bash",
            title: "wc -w",
            kind: "execute",
            status: "in_progress",
          },
        });
        mock.emit({
          sessionId: "acp-1",
          taskToolCallId: "tool-agent",
          update: replayText("agent_message_chunk", "13 words."),
        });
        mock.emitUpdate({
          sessionUpdate: "task_ended",
          taskId: "task-1",
          status: "completed",
          summary: "13 words.",
        });

        const snapshot = session.getTaskPersistence();
        // A leaked TFile would make this throw: TFile.vault is circular and JSON.stringify
        // rejects cycles, so the round trip fails loudly the day a non-plain value enters.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        expect(JSON.parse(stringifyTaskState(snapshot))).toEqual(snapshot);
        finishPrompt();
        await turn;
      });

      it("leaves no phantom store when a frame the router tags reaches an unhandled kind, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        const { turn } = session.sendPrompt("work");
        mock.emit({
          sessionId: "acp-1",
          taskToolCallId: "tool-agent",
          update: { sessionUpdate: "current_mode_update", currentModeId: "plan" },
        });
        // The store and its empty message existed during the switch; the unhandled kind must
        // not leave them behind, or the empty-check fails and an invisible card gets persisted.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        expect(session.getTaskPersistence()).toEqual({
          version: 1,
          tasks: [],
          taskContent: {},
        });
        finishPrompt();
        await turn;
      });
    });

    describe("restoreTaskPersistence()", () => {
      it("restores a reopened chat's task card to the same transcript it had live, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Count words",
        });
        const { turn } = session.sendPrompt("count the words");
        const fromTask = (update: SessionEvent["update"]) =>
          mock.emit({ sessionId: "acp-1", update, taskToolCallId: "tool-agent" });

        fromTask({
          sessionUpdate: "tool_call",
          toolCallId: "tool-bash",
          title: "wc -w",
          kind: "execute",
          status: "in_progress",
        });
        fromTask({
          sessionUpdate: "tool_call_update",
          toolCallId: "tool-bash",
          status: "completed",
        });
        fromTask({
          sessionUpdate: "agent_thought_chunk",
          content: { type: "text", text: "counting the words" },
        });
        fromTask(replayText("agent_message_chunk", "13 words."));
        mock.emitUpdate({
          sessionUpdate: "task_ended",
          taskId: "task-1",
          status: "completed",
          summary: "13 words.",
        });
        finishPrompt();
        await turn;

        const snapshot = session.getTaskPersistence();
        const liveMessages = session.getTaskMessages("tool-agent");
        const liveTasks = session.getTasks();

        const reopened = makeSession(makeMockBackend(), { backendId: "claude" });
        reopened.restoreTaskPersistence(snapshot);

        expect(reopened.getTaskMessages("tool-agent")).toEqual(liveMessages);
        expect(reopened.getTasks()).toEqual(liveTasks);
      });

      it("rebuilds a launch anchor on the last assistant message for each restored task the messages cannot carry, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const reopened = makeSession(makeMockBackend(), { backendId: "claude" });
        reopened.loadDisplayMessages([
          {
            id: "u1",
            sender: USER_SENDER,
            timestamp: null,
            isVisible: true,
            message: "count words",
          },
          { id: "a1", sender: AI_SENDER, timestamp: null, isVisible: true, message: "counting" },
        ]);
        reopened.restoreTaskPersistence({
          version: 1,
          tasks: [
            {
              toolCallId: "tool-agent",
              kind: "subagent",
              description: "Count words",
              status: "completed",
            },
            {
              toolCallId: "tool-cmd",
              kind: "command",
              description: "Run tests",
              status: "completed",
            },
          ],
          taskContent: {},
        });

        const messages = reopened.getDisplayMessages();
        expect(messages[messages.length - 1].parts).toEqual([
          { kind: "text", text: "counting" },
          {
            kind: "tool_call",
            id: "tool-agent",
            title: "Count words",
            status: "completed",
            launchAnchor: true,
          },
          {
            kind: "tool_call",
            id: "tool-cmd",
            title: "Run tests",
            status: "completed",
            launchAnchor: true,
          },
        ]);
      });

      it("keeps a launch part the replay already carries instead of anchoring again, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const reopened = makeSession(makeMockBackend(), { backendId: "claude" });
        reopened.loadDisplayMessages([
          {
            id: "a1",
            sender: AI_SENDER,
            timestamp: null,
            isVisible: true,
            message: "working",
            parts: [
              { kind: "tool_call", id: "tool-agent", title: "Count words", status: "completed" },
            ],
          },
        ]);
        reopened.restoreTaskPersistence({
          version: 1,
          tasks: [
            {
              toolCallId: "tool-agent",
              kind: "subagent",
              description: "Count words",
              status: "completed",
            },
          ],
          taskContent: {},
        });

        const messages = reopened.getDisplayMessages();
        expect(messages[messages.length - 1].parts).toEqual([
          { kind: "tool_call", id: "tool-agent", title: "Count words", status: "completed" },
        ]);
      });

      // Codex review found the anchor flip: a note-only load holds the saved answer in
      // message.message with no parts, and adding the launch part switches rendersTrail() to
      // the trail view, which renders only parts, so reopening the chat hides the last
      // assistant answer and drops it from Find/Copy. The prose is seeded as a text part
      // before the anchors; note saving reads prose from message.message, so the seed never
      // duplicates into the note.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      it("seeds the note's saved answer as a text part before the launch anchors, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const reopened = makeSession(makeMockBackend(), { backendId: "claude" });
        reopened.loadDisplayMessages([
          {
            id: "u1",
            sender: USER_SENDER,
            timestamp: null,
            isVisible: true,
            message: "count words",
          },
          { id: "a1", sender: AI_SENDER, timestamp: null, isVisible: true, message: "13 words." },
        ]);
        reopened.restoreTaskPersistence({
          version: 1,
          tasks: [
            {
              toolCallId: "tool-agent",
              kind: "subagent",
              description: "Count words",
              status: "completed",
            },
          ],
          taskContent: {},
        });

        const messages = reopened.getDisplayMessages();
        expect(messages[messages.length - 1].parts).toEqual([
          { kind: "text", text: "13 words." },
          {
            kind: "tool_call",
            id: "tool-agent",
            title: "Count words",
            status: "completed",
            launchAnchor: true,
          },
        ]);
        expect(messages[messages.length - 1].message).toBe("13 words.");
      });

      // Codex review found a nested subagent's launch part lives in its parent's
      // task-content store, not the main conversation store; the main-store-only lookup
      // missed it and anchored a duplicate card on the last main-chat reply even when
      // backend replay already supplied the parent launch. The lookup now searches both
      // stores, so anchors appear only for genuinely missing launches.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      it("finds a nested task's launch in the parent's transcript store instead of anchoring a duplicate, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const reopened = makeSession(makeMockBackend(), { backendId: "claude" });
        reopened.loadDisplayMessages([
          {
            id: "a1",
            sender: AI_SENDER,
            timestamp: null,
            isVisible: true,
            message: "working",
            parts: [
              {
                kind: "tool_call",
                id: "tool-parent",
                title: "Parent job",
                status: "completed",
              },
            ],
          },
        ]);
        reopened.restoreTaskPersistence({
          version: 1,
          tasks: [
            {
              toolCallId: "tool-parent",
              kind: "subagent",
              description: "Parent job",
              status: "completed",
            },
            {
              toolCallId: "tool-child",
              kind: "subagent",
              description: "Child job",
              status: "completed",
            },
          ],
          taskContent: {
            "tool-parent": [
              {
                id: "m1",
                sender: AI_SENDER,
                timestamp: null,
                isVisible: true,
                message: "launching the child",
                parts: [
                  {
                    kind: "tool_call",
                    id: "tool-child",
                    title: "Child job",
                    status: "completed",
                  },
                ],
              },
            ],
          },
        });

        const messages = reopened.getDisplayMessages();
        // The child's launch lives in the parent's transcript; anchoring it again would
        // duplicate the card on the main reply. The parent's own launch came from replay.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        expect(messages[messages.length - 1].parts).toEqual([
          {
            kind: "tool_call",
            id: "tool-parent",
            title: "Parent job",
            status: "completed",
          },
        ]);
      });

      it("anchors the running-settled task as cancelled and the failed task as failed, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const reopened = makeSession(makeMockBackend(), { backendId: "claude" });
        reopened.loadDisplayMessages([
          { id: "a1", sender: AI_SENDER, timestamp: null, isVisible: true, message: "working" },
        ]);
        reopened.restoreTaskPersistence({
          version: 1,
          tasks: [
            {
              toolCallId: "tool-run",
              kind: "subagent",
              description: "Long job",
              status: "running",
            },
            {
              toolCallId: "tool-failed",
              kind: "subagent",
              description: "Bad job",
              status: "failed",
            },
          ],
          taskContent: {},
        });

        const messages = reopened.getDisplayMessages();
        expect(messages[messages.length - 1].parts).toEqual([
          { kind: "text", text: "working" },
          {
            kind: "tool_call",
            id: "tool-run",
            title: "Long job",
            status: "cancelled",
            launchAnchor: true,
          },
          {
            kind: "tool_call",
            id: "tool-failed",
            title: "Bad job",
            status: "failed",
            launchAnchor: true,
          },
        ]);
      });

      it("adds no anchor when the note holds no assistant message, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const reopened = makeSession(makeMockBackend(), { backendId: "claude" });
        reopened.loadDisplayMessages([
          {
            id: "u1",
            sender: USER_SENDER,
            timestamp: null,
            isVisible: true,
            message: "count words",
          },
        ]);
        reopened.restoreTaskPersistence({
          version: 1,
          tasks: [
            {
              toolCallId: "tool-agent",
              kind: "subagent",
              description: "Count words",
              status: "completed",
            },
          ],
          taskContent: {},
        });

        const messages = reopened.getDisplayMessages();
        expect(messages).toHaveLength(1);
        expect(messages[0].parts).toBeUndefined();
        expect(reopened.getTasks()).toHaveLength(1);
      });

      it("settles a task still running at save time to stopped on restore, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Long job",
        });
        const { turn } = session.sendPrompt("long job");
        mock.emit({
          sessionId: "acp-1",
          taskToolCallId: "tool-agent",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "tool-slow",
            title: "sleep 3600",
            kind: "execute",
            status: "in_progress",
          },
        });
        const snapshot = session.getTaskPersistence();
        expect(snapshot.tasks[0].status).toBe("running");
        // The open tool call is captured as in-progress; the restored card's copy is cancelled,
        // so no spinner outlives the save.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        expect(snapshot.taskContent["tool-agent"][0].parts?.[0]).toEqual(
          expect.objectContaining({ status: "in_progress" })
        );

        const reopened = makeSession(makeMockBackend(), { backendId: "claude" });
        reopened.restoreTaskPersistence(snapshot);
        expect(reopened.getTasks()[0].status).toBe("stopped");
        expect(reopened.getTaskMessages("tool-agent")[0].parts?.[0]).toEqual(
          expect.objectContaining({ status: "cancelled" })
        );
        finishPrompt();
        await turn;
      });

      it("settles open tool calls in every message of a hand-edited sidecar, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const reopened = makeSession(makeMockBackend(), { backendId: "claude" });
        reopened.restoreTaskPersistence({
          version: 1,
          tasks: [
            {
              toolCallId: "tool-agent",
              kind: "subagent",
              taskId: "task-1",
              description: "Two messages",
              status: "stopped",
            },
          ],
          taskContent: {
            "tool-agent": [
              {
                id: "m1",
                sender: AI_SENDER,
                timestamp: null,
                isVisible: true,
                message: "first",
                parts: [{ kind: "tool_call", id: "tc1", title: "a", status: "in_progress" }],
              },
              {
                id: "m2",
                sender: AI_SENDER,
                timestamp: null,
                isVisible: true,
                message: "second",
                parts: [{ kind: "tool_call", id: "tc2", title: "b", status: "pending" }],
              },
            ],
          },
        });

        const messages = reopened.getTaskMessages("tool-agent");
        expect(messages).toHaveLength(2);
        for (const message of messages) {
          for (const part of message.parts ?? []) {
            expect((part as { status?: string }).status).toBe("cancelled");
          }
        }
      });

      it("keeps a restored card as history when the resumed chat launches new work, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Count words",
        });
        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "completed" });
        const snapshot = session.getTaskPersistence();

        const mock2 = makeMockBackend();
        const reopened = makeSession(mock2, { backendId: "claude" });
        reopened.restoreTaskPersistence(snapshot);
        mock2.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-2",
          toolCallId: "tool-new",
          kind: "subagent",
          description: "New job",
        });

        const tasks = reopened.getTasks();
        expect(tasks).toHaveLength(2);
        expect(tasks.find((t) => t.toolCallId === "tool-agent")?.status).toBe("completed");
        expect(tasks.find((t) => t.toolCallId === "tool-new")?.status).toBe("running");
      });

      it("ignores a duplicate launch for a restored tool call exactly as a live session does, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const mock = makeMockBackend();
        const live = makeSession(mock, { backendId: "claude" });
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Count words",
        });
        mock.emitUpdate({ sessionUpdate: "task_ended", taskId: "task-1", status: "completed" });
        // The tasks map keeps settled tasks for the session's whole life, so a live session
        // already ignores a duplicate launch for the same tool call.
        // https://github.com/logancyang/obsidian-copilot/issues/5067
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-9",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Duplicate",
        });
        const liveTasks = live.getTasks();
        expect(liveTasks).toHaveLength(1);

        const mock2 = makeMockBackend();
        const reopened = makeSession(mock2, { backendId: "claude" });
        reopened.restoreTaskPersistence(live.getTaskPersistence());
        mock2.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-9",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Duplicate",
        });
        expect(reopened.getTasks()).toEqual(liveTasks);
      });
    });

    describe("getTaskRevision()", () => {
      it("bumps the revision on every task notification so a metadata-only change still saves, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
        const mock = makeMockBackend();
        const session = makeSession(mock, { backendId: "claude" });
        const before = session.getTaskRevision();
        mock.emitUpdate({
          sessionUpdate: "task_started",
          taskId: "task-1",
          toolCallId: "tool-agent",
          kind: "subagent",
          description: "Long job",
        });
        expect(session.getTaskRevision()).toBeGreaterThan(before);
      });

      it("does not bump the revision or store an empty part for an empty text chunk, for https://github.com/logancyang/obsidian-copilot/issues/5067", async () => {
        const mock = makeMockBackend();
        const finishPrompt = holdPrompt(mock);
        const session = makeSession(mock, { backendId: "claude" });
        const { turn } = session.sendPrompt("work");
        const before = session.getTaskRevision();
        mock.emit({
          sessionId: "acp-1",
          taskToolCallId: "tool-agent",
          update: replayText("agent_message_chunk", ""),
        });
        expect(session.getTaskRevision()).toBe(before);
        expect(session.getTaskPersistence()).toEqual({
          version: 1,
          tasks: [],
          taskContent: {},
        });
        finishPrompt();
        await turn;
      });
    });
  });
});
