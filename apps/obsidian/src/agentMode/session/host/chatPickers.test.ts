import { MethodUnsupportedError } from "@/agentMode/session/errors";
import {
  selectMode,
  selectModel,
  type ChatPickers,
  type PickerManager,
} from "@/agentMode/session/host/chatPickers";
import {
  FakeHostChat,
  type FakeHostChatState,
} from "@/agentMode/session/host/testing/fakeHostChats";
import type { BackendState, LiveChatCommand } from "@/agentMode/session/types";
import type { PickerAgent, PickerCatalog } from "@copilot/protocol/pickerCatalog";

const LEVELS = [
  { value: "low", label: "Low" },
  { value: "high", label: "High" },
];

const CLAUDE_STATE: BackendState = {
  model: {
    current: { baseModelId: "haiku", effort: "low" },
    availableModels: [
      { baseModelId: "haiku", name: "Haiku", provider: null, effortOptions: LEVELS },
      { baseModelId: "stranded", name: "Stranded", provider: null, effortOptions: [] },
    ],
    apply: { kind: "setModel" },
  },
  mode: {
    current: "default",
    options: [
      { value: "default", label: "Safe" },
      { value: "plan", label: "Plan" },
      { value: "auto", label: "Auto" },
    ],
    apply: {
      default: { kind: "setMode", nativeId: "default" },
      plan: { kind: "setMode", nativeId: "plan" },
    },
  },
};

function claudeAgent(fields: Partial<PickerAgent> = {}): PickerAgent {
  return {
    id: "claude",
    displayName: "Claude",
    routesCopilotModels: false,
    installKind: "ready",
    preload: "ready",
    selfHostWarning: false,
    enabledModels: [
      { baseModelId: "haiku", name: "Haiku", credentialState: "ok" },
      { baseModelId: "sonnet", name: "Sonnet", credentialState: "ok" },
      { baseModelId: "keyless", name: "Keyless", credentialState: "missing_key" },
      { baseModelId: "blocked", name: "Blocked", credentialState: "ok" },
      { baseModelId: "unreported", name: "Unreported", credentialState: "ok" },
      { baseModelId: "new", name: "New", credentialState: "ok" },
    ],
    modelCatalog: {
      availableModels: [
        { baseModelId: "haiku", name: "Haiku", effortOptions: LEVELS },
        { baseModelId: "sonnet", name: "Sonnet", effortOptions: [{ value: "max", label: "Max" }] },
        { baseModelId: "keyless", name: "Keyless", effortOptions: [] },
        { baseModelId: "blocked", name: "Blocked", effortOptions: [] },
        { baseModelId: "new", name: "New", effortOptions: [] },
      ],
    },
    blockedModels: { baseModelIds: ["blocked"], reason: "Blocked", hint: "Remove it" },
    effortCatalog: null,
    defaultSelection: null,
    lockedPreview: [],
    ...fields,
  };
}

function pickers(agent: PickerAgent = claudeAgent()): ChatPickers & {
  manager: jest.Mocked<PickerManager>;
} {
  const catalog: PickerCatalog = { defaultAgent: "claude", agents: [agent] };
  return {
    catalog: { read: () => catalog },
    manager: {
      applySelection: jest.fn<Promise<void>, Parameters<PickerManager["applySelection"]>>(),
      applyMode: jest.fn<Promise<void>, Parameters<PickerManager["applyMode"]>>(),
    },
  };
}

function claudeChat(state: Partial<FakeHostChatState> = {}): FakeHostChat {
  return new FakeHostChat(null, null, {
    internalId: "chat-7",
    backendState: CLAUDE_STATE,
    canSwitchModel: true,
    canSwitchEffort: true,
    canSwitchMode: true,
    ...state,
  });
}

type SelectModel = Extract<LiveChatCommand, { name: "selectModel" }>;

const OK = { ok: true };
const INVALID = { ok: false, code: "invalid" };
const UNSUPPORTED = { ok: false, code: "unsupported" };

describe("chatPickers", () => {
  describe("selectModel()", () => {
    it("switches the chat it names to a model its agent offers, keeping the effort it does not name", async () => {
      const host = pickers();

      await expect(
        selectModel(claudeChat(), { name: "selectModel", baseModelId: "sonnet" }, host)
      ).resolves.toEqual(OK);
      expect(host.manager.applySelection).toHaveBeenCalledWith("chat-7", {
        baseModelId: "sonnet",
        effort: undefined,
      });
    });

    it.each<[string, SelectModel]>([
      ["an effort alone on the chat's current model", { name: "selectModel", effort: "high" }],
      [
        "a model with one of the efforts the catalog lists for it",
        { name: "selectModel", baseModelId: "sonnet", effort: "max" },
      ],
      [
        "the chat's own current model, which the catalog may no longer list",
        { name: "selectModel", baseModelId: "haiku", effort: null },
      ],
      [
        "a saved effort on a model whose levels nobody knows yet (https://github.com/Brevilabs/obsidian-copilot-private/issues/612)",
        { name: "selectModel", baseModelId: "new", effort: "xhigh" },
      ],
    ])("switches %s", async (_case, command) => {
      const host = pickers();

      await expect(selectModel(claudeChat(), command, host)).resolves.toEqual(OK);
      expect(host.manager.applySelection).toHaveBeenCalledWith("chat-7", {
        baseModelId: command.baseModelId,
        effort: command.effort,
      });
    });

    it.each<[string, SelectModel]>([
      ["a model the agent's enabled list lacks", { name: "selectModel", baseModelId: "gpt-5" }],
      ["a model without its key", { name: "selectModel", baseModelId: "keyless" }],
      ["a model the agent's own config blocks", { name: "selectModel", baseModelId: "blocked" }],
      ["a model the agent does not report", { name: "selectModel", baseModelId: "unreported" }],
      [
        "an effort the model does not offer",
        { name: "selectModel", baseModelId: "sonnet", effort: "low" },
      ],
      ["an effort the current model does not offer", { name: "selectModel", effort: "max" }],
      [
        "a model that is not text",
        { name: "selectModel", baseModelId: 5 } as unknown as SelectModel,
      ],
      ["an effort that is not text", { name: "selectModel", effort: 5 } as unknown as SelectModel],
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/612 refuses %s as invalid, switching nothing",
      async (_case, command) => {
        const host = pickers();

        await expect(selectModel(claudeChat(), command, host)).resolves.toMatchObject(INVALID);
        expect(host.manager.applySelection).not.toHaveBeenCalled();
      }
    );

    it("refuses a model the catalog has no agent for as invalid", async () => {
      const host = pickers({ ...claudeAgent(), id: "codex" });

      await expect(
        selectModel(claudeChat(), { name: "selectModel", baseModelId: "sonnet" }, host)
      ).resolves.toMatchObject(INVALID);
      expect(host.manager.applySelection).not.toHaveBeenCalled();
    });

    it.each<[string, Partial<FakeHostChatState>, SelectModel]>([
      [
        "a model on a chat that cannot switch model",
        { canSwitchModel: false },
        { name: "selectModel", baseModelId: "sonnet" },
      ],
      [
        "an effort on a chat that cannot switch effort",
        { canSwitchEffort: false },
        { name: "selectModel", effort: "high" },
      ],
    ])("refuses %s as unsupported, switching nothing", async (_case, state, command) => {
      const host = pickers();

      await expect(selectModel(claudeChat(state), command, host)).resolves.toMatchObject(
        UNSUPPORTED
      );
      expect(host.manager.applySelection).not.toHaveBeenCalled();
    });

    it("answers a switch the agent does not implement as unsupported, and passes any other failure on", async () => {
      const host = pickers();
      const command: SelectModel = { name: "selectModel", baseModelId: "sonnet" };
      host.manager.applySelection.mockRejectedValueOnce(new MethodUnsupportedError("setModel"));
      host.manager.applySelection.mockRejectedValueOnce(new Error("/Users/me/agent crashed"));

      await expect(selectModel(claudeChat(), command, host)).resolves.toMatchObject(UNSUPPORTED);
      await expect(selectModel(claudeChat(), command, host)).rejects.toThrow("agent crashed");
    });
  });

  describe("selectMode()", () => {
    it("switches the chat it names to a mode it offers with that mode's own step", async () => {
      const host = pickers();

      await expect(
        selectMode(claudeChat(), { name: "selectMode", mode: "plan" }, host)
      ).resolves.toEqual(OK);
      expect(host.manager.applyMode).toHaveBeenCalledWith("chat-7", "plan", {
        kind: "setMode",
        nativeId: "plan",
      });
    });

    it.each<[string, Partial<FakeHostChatState>, LiveChatCommand & { name: "selectMode" }]>([
      [
        "a mode the chat lists without a step to reach it",
        {},
        { name: "selectMode", mode: "auto" },
      ],
      [
        "a mode the chat does not list",
        {},
        { name: "selectMode", mode: "__proto__" } as unknown as LiveChatCommand & {
          name: "selectMode";
        },
      ],
      [
        "any mode on a chat that reports none",
        { backendState: null },
        { name: "selectMode", mode: "plan" },
      ],
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/612 refuses %s as invalid, switching nothing",
      async (_case, state, command) => {
        const host = pickers();

        await expect(selectMode(claudeChat(state), command, host)).resolves.toMatchObject(INVALID);
        expect(host.manager.applyMode).not.toHaveBeenCalled();
      }
    );

    it("refuses a mode on a chat that cannot switch mode, and one the agent does not implement, as unsupported", async () => {
      const host = pickers();
      host.manager.applyMode.mockRejectedValueOnce(new MethodUnsupportedError("setMode"));

      await expect(
        selectMode(claudeChat({ canSwitchMode: false }), { name: "selectMode", mode: "plan" }, host)
      ).resolves.toMatchObject(UNSUPPORTED);
      expect(host.manager.applyMode).not.toHaveBeenCalled();
      await expect(
        selectMode(claudeChat(), { name: "selectMode", mode: "plan" }, host)
      ).resolves.toMatchObject(UNSUPPORTED);
    });
  });
});
