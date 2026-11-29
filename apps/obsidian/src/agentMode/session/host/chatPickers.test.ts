import { MethodUnsupportedError } from "@/agentMode/session/errors";
import {
  runPickerCommand,
  selectMode,
  selectModel,
  switchAgent,
  type ChatPickers,
  type PickerManager,
} from "@/agentMode/session/host/chatPickers";
import {
  FakeHostChat,
  type FakeHostChatState,
} from "@/agentMode/session/host/testing/fakeHostChats";
import type { BackendState, LiveChatCommand } from "@/agentMode/session/types";
import { logError } from "@/logger";
import type { HostCommand } from "@copilot/protocol/commands";
import type { PickerAgent, PickerCatalog } from "@copilot/protocol/pickerCatalog";

jest.mock("@/logger", () => ({ logInfo: jest.fn(), logWarn: jest.fn(), logError: jest.fn() }));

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

function codexAgent(fields: Partial<PickerAgent> = {}): PickerAgent {
  return {
    ...claudeAgent(),
    id: "codex",
    displayName: "Codex",
    enabledModels: [
      { baseModelId: "gpt-5", name: "GPT-5", credentialState: "ok" },
      { baseModelId: "gpt-keyless", name: "GPT keyless", credentialState: "missing_key" },
    ],
    modelCatalog: null,
    blockedModels: null,
    effortCatalog: { "gpt-5": LEVELS },
    ...fields,
  };
}

function pickers(...agents: PickerAgent[]): ChatPickers & {
  manager: jest.Mocked<PickerManager>;
} {
  const catalog: PickerCatalog = {
    defaultAgent: "claude",
    agents: agents.length > 0 ? agents : [claudeAgent()],
  };
  return {
    catalog: { read: () => catalog },
    manager: {
      applySelection: jest.fn<Promise<void>, Parameters<PickerManager["applySelection"]>>(),
      applyMode: jest.fn<Promise<void>, Parameters<PickerManager["applyMode"]>>(),
      isTiedToAgent: jest.fn<boolean, [string]>(() => false),
      replaceSessionInPlace: jest.fn<
        ReturnType<PickerManager["replaceSessionInPlace"]>,
        Parameters<PickerManager["replaceSessionInPlace"]>
      >(),
      setDefaultBackend: jest.fn<void, [string]>(),
      persistDefaultSelection: jest.fn<
        Promise<void>,
        Parameters<PickerManager["persistDefaultSelection"]>
      >(),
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

type SwitchAgent = Extract<LiveChatCommand, { name: "switchAgent" }>;

type DefaultSelection = Extract<HostCommand, { name: "setDefaultModel" }>["selection"];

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
      const host = pickers(codexAgent());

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

  describe("switchAgent()", () => {
    it.each(["ready", "checking"] as const)(
      "replaces the chat with one on another %s agent seeded with the picked model and effort, then saves that agent as the default",
      async (installKind) => {
        const host = pickers(claudeAgent(), codexAgent({ installKind }));
        const order: string[] = [];
        host.manager.replaceSessionInPlace.mockImplementation(async () => {
          order.push("replace");
          return null as never;
        });
        host.manager.setDefaultBackend.mockImplementation(() => void order.push("default"));

        await expect(
          switchAgent(
            claudeChat(),
            { name: "switchAgent", backendId: "codex", baseModelId: "gpt-5", effort: "high" },
            host
          )
        ).resolves.toEqual(OK);
        expect(host.manager.replaceSessionInPlace).toHaveBeenCalledWith("chat-7", "codex", {
          seedSelection: { baseModelId: "gpt-5", effort: "high" },
        });
        expect(host.manager.setDefaultBackend).toHaveBeenCalledWith("codex");
        expect(order).toEqual(["replace", "default"]);
      }
    );

    it.each<[string, PickerAgent, Partial<SwitchAgent>]>([
      ["an agent the catalog does not list", codexAgent(), { backendId: "opencode" }],
      [
        "the agent the chat already runs on",
        codexAgent(),
        { backendId: "claude", baseModelId: "sonnet" },
      ],
      ["an agent that is not set up", codexAgent({ installKind: "absent" }), {}],
      ["an agent that needs an update", codexAgent({ installKind: "incompatible" }), {}],
      ["a model the other agent does not offer", codexAgent(), { baseModelId: "gpt-keyless" }],
      ["an effort the model does not offer", codexAgent(), { effort: "max" }],
      ["a model that is not text", codexAgent(), { baseModelId: 5 as unknown as string }],
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/612 refuses %s as invalid, replacing nothing",
      async (_case, codex, fields) => {
        const host = pickers(claudeAgent(), codex);

        await expect(
          switchAgent(
            claudeChat(),
            {
              name: "switchAgent",
              backendId: "codex",
              baseModelId: "gpt-5",
              effort: null,
              ...fields,
            },
            host
          )
        ).resolves.toMatchObject(INVALID);
        expect(host.manager.replaceSessionInPlace).not.toHaveBeenCalled();
        expect(host.manager.setDefaultBackend).not.toHaveBeenCalled();
      }
    );

    it("refuses a chat whose agent already has its messages as unsupported, replacing nothing", async () => {
      const host = pickers(claudeAgent(), codexAgent());
      host.manager.isTiedToAgent.mockImplementation((id) => id === "chat-7");

      await expect(
        switchAgent(
          claudeChat(),
          { name: "switchAgent", backendId: "codex", baseModelId: "gpt-5", effort: null },
          host
        )
      ).resolves.toMatchObject(UNSUPPORTED);
      expect(host.manager.replaceSessionInPlace).not.toHaveBeenCalled();
    });

    it("passes a replacement that fails on to the command runner, keeping the default agent", async () => {
      const host = pickers(claudeAgent(), codexAgent());
      host.manager.replaceSessionInPlace.mockRejectedValue(new Error("ENOENT /Users/me/codex"));

      await expect(
        switchAgent(
          claudeChat(),
          { name: "switchAgent", backendId: "codex", baseModelId: "gpt-5", effort: null },
          host
        )
      ).rejects.toThrow("ENOENT");
      expect(host.manager.setDefaultBackend).not.toHaveBeenCalled();
    });
  });

  describe("runPickerCommand()", () => {
    it("saves an agent the catalog lists as the default agent, and refuses one it does not list as invalid", async () => {
      const host = pickers(claudeAgent(), codexAgent());

      await expect(
        runPickerCommand({ name: "setDefaultAgent", backendId: "codex" }, host)
      ).resolves.toEqual(OK);
      await expect(
        runPickerCommand({ name: "setDefaultAgent", backendId: "opencode" }, host)
      ).resolves.toMatchObject(INVALID);
      expect(host.manager.setDefaultBackend.mock.calls).toEqual([["codex"]]);
    });

    it.each<[string, PickerAgent, DefaultSelection]>([
      [
        "an enabled model with an effort it offers",
        codexAgent(),
        { baseModelId: "gpt-5", effort: "high" },
      ],
      [
        "an enabled model without its key",
        codexAgent(),
        { baseModelId: "gpt-keyless", effort: null },
      ],
      [
        "the stored default after its model was disabled",
        codexAgent({ defaultSelection: { baseModelId: "gpt-old", effort: "low" } }),
        { baseModelId: "gpt-old", effort: null },
      ],
      ["no default, so new chats use the agent's own", codexAgent(), null],
    ])("saves %s as the agent's default model", async (_case, codex, selection) => {
      const host = pickers(codex);

      await expect(
        runPickerCommand({ name: "setDefaultModel", backendId: "codex", selection }, host)
      ).resolves.toEqual(OK);
      expect(host.manager.persistDefaultSelection).toHaveBeenCalledWith("codex", selection);
    });

    it("saves only the model and effort of a default a client sends", async () => {
      const host = pickers(codexAgent());
      const selection = { baseModelId: "gpt-5", effort: "low", apiKey: "SECRET" };

      await runPickerCommand({ name: "setDefaultModel", backendId: "codex", selection }, host);

      expect(host.manager.persistDefaultSelection).toHaveBeenCalledWith("codex", {
        baseModelId: "gpt-5",
        effort: "low",
      });
    });

    it.each<[string, string, unknown]>([
      ["an agent the catalog does not list", "opencode", { baseModelId: "gpt-5", effort: null }],
      ["a model the agent has not enabled", "codex", { baseModelId: "gpt-9", effort: null }],
      ["an effort the model does not offer", "codex", { baseModelId: "gpt-5", effort: "max" }],
      ["a default that is not a selection", "codex", "gpt-5"],
      ["a missing default", "codex", undefined],
    ])(
      "https://github.com/Brevilabs/obsidian-copilot-private/issues/612 refuses %s as invalid, saving nothing",
      async (_case, backendId, selection) => {
        const host = pickers(codexAgent());

        await expect(
          runPickerCommand(
            { name: "setDefaultModel", backendId, selection: selection as DefaultSelection },
            host
          )
        ).resolves.toMatchObject(INVALID);
        expect(host.manager.persistDefaultSelection).not.toHaveBeenCalled();
      }
    );

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/612 answers a save that fails as failed without the error's text, and logs the error", async () => {
      const host = pickers(codexAgent());
      host.manager.persistDefaultSelection.mockRejectedValue(
        new Error("EACCES /Users/me/data.json")
      );

      const result = await runPickerCommand(
        { name: "setDefaultModel", backendId: "codex", selection: null },
        host
      );

      expect(result).toEqual({
        ok: false,
        code: "failed",
        message: "The host could not save the default.",
      });
      expect(logError).toHaveBeenCalledWith(
        "[AgentMode] save default model for codex failed",
        expect.any(Error)
      );
    });
  });
});
