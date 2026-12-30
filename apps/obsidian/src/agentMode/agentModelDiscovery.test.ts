import type {
  EnabledBackendEntry,
  ModelManagementApi,
  Provider,
  ProviderOrigin,
} from "@/modelManagement";
import type CopilotPlugin from "@/main";
import type { AgentSessionManager, BackendDescriptor } from "@/agentMode";
import { logInfo } from "@/logger";
import { waitFor } from "@testing-library/react";

let mockDescriptors: BackendDescriptor[] = [];

jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));

jest.mock("@/agentMode", () => ({
  listBackendDescriptors: () => mockDescriptors,
  partitionOpencodeOnlyWireIds: jest.requireActual(
    "@/agentMode/backends/opencode/opencodeProbePartition"
  ).partitionOpencodeOnlyWireIds,
  mapProviderToOpencodeId: jest.requireActual("@/agentMode/backends/opencode/opencodeModelResolve")
    .mapProviderToOpencodeId,
}));

import { buildManagedOpencodeProviderIds, wireAgentModelDiscovery } from "./agentModelDiscovery";

const mockedLogInfo = jest.mocked(logInfo);
type ModelCatalog = NonNullable<ReturnType<AgentSessionManager["getCachedModelCatalog"]>>;
const identityWire = {
  encode: (s: { baseModelId: string }) => s.baseModelId,
  decode: (wireId: string) => ({
    selection: { baseModelId: wireId, effort: null as string | null },
    provider: null as string | null,
  }),
};

function makeDescriptor(partial: Partial<BackendDescriptor>): BackendDescriptor {
  return {
    id: "codex",
    displayName: "Codex",
    wire: identityWire,
    initialEnabledModels: (models: Array<{ baseModelId: string }>) =>
      models.map((m) => m.baseModelId),
    ...partial,
  } as unknown as BackendDescriptor;
}

function catalogWithModels(baseIds: string[]): ModelCatalog {
  return {
    availableModels: baseIds.map((baseModelId) => ({
      baseModelId,
      name: baseModelId,
      provider: null,
      effortOptions: [],
    })),
  };
}

interface ApiFake {
  api: ModelManagementApi;
  agentProviders: Array<{ providerId: string; origin: { kind: string; agentType: string } }>;
  byok: Array<{ origin: { kind: string; catalogProviderId?: string } }>;
  plus: Array<{ origin: { kind: string } }>;
  enabled: Record<string, EnabledBackendEntry[]>;
  registerAgentProvider: jest.Mock;
  syncAgentModels: jest.Mock;
}

function makeApiFake(): ApiFake {
  const agentProviders: ApiFake["agentProviders"] = [];
  const byok: ApiFake["byok"] = [];
  const plus: ApiFake["plus"] = [];
  const enabled: ApiFake["enabled"] = {};

  const registerAgentProvider = jest.fn(
    async (input: { agentType: string; wireModelIds: string[] }) => {
      const providerId = `prov-${input.agentType}`;
      agentProviders.push({ providerId, origin: { kind: "agent", agentType: input.agentType } });
      return {
        providerId,
        configuredModelIds: input.wireModelIds.map((_w, i) => `cm-${input.agentType}-${i}`),
      };
    }
  );
  const syncAgentModels = jest.fn(async () => ({ added: [], removed: [] }));

  const api = {
    providerRegistry: {
      listByOrigin: (kind: string) => {
        if (kind === "agent") return agentProviders;
        if (kind === "byok") return byok;
        if (kind === "copilot-plus") return plus;
        return [];
      },
    },
    backendConfigRegistry: {
      resolveEnabled: (backend: string) => enabled[backend] ?? [],
    },
    setup: { agent: { registerAgentProvider, syncAgentModels } },
  } as unknown as ModelManagementApi;

  return {
    api,
    agentProviders,
    byok,
    plus,
    enabled,
    registerAgentProvider,
    syncAgentModels,
  };
}

function enabledEntry(id: string, origin: ProviderOrigin): EnabledBackendEntry {
  return {
    configuredModelId: `cm-${id}`,
    state: "ok",
    configuredModel: { configuredModelId: `cm-${id}`, providerId: "p", info: { id } },
    provider: { providerId: "p", origin },
  } as EnabledBackendEntry;
}

interface ManagerFake {
  manager: AgentSessionManager;
  setCatalog: (backendId: string, catalog: ModelCatalog | null) => void;
  emit: () => void;
}

function makeManagerFake(): ManagerFake {
  const catalogs = new Map<string, ModelCatalog | null>();
  let listener: (() => void) | null = null;
  const manager = {
    getCachedModelCatalog: (id: string) => catalogs.get(id) ?? null,
    subscribeModelCache: (cb: () => void) => {
      listener = cb;
      return () => {
        listener = null;
      };
    },
  } as unknown as AgentSessionManager;
  return {
    manager,
    setCatalog: (id, catalog) => catalogs.set(id, catalog),
    emit: () => listener?.(),
  };
}

function makePlugin(api: ModelManagementApi): CopilotPlugin {
  return { modelManagement: api } as unknown as CopilotPlugin;
}

async function waitForDiscoveryLog(message: string): Promise<void> {
  await waitFor(() => expect(mockedLogInfo).toHaveBeenCalledWith(expect.stringContaining(message)));
}

beforeEach(() => {
  mockDescriptors = [];
  mockedLogInfo.mockClear();
});

describe("agentModelDiscovery", () => {
  describe("wireAgentModelDiscovery()", () => {
    it("registers an agent provider with every reported model on the first probe", async () => {
      mockDescriptors = [makeDescriptor({ id: "codex" })];
      const m = makeManagerFake();
      const a = makeApiFake();
      m.setCatalog("codex", catalogWithModels(["gpt-5", "gpt-5.5"]));

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("first enrollment for codex");

      expect(a.registerAgentProvider).toHaveBeenCalledTimes(1);
      expect(a.registerAgentProvider.mock.calls[0][0]).toMatchObject({
        agentType: "codex",
        providerType: "openai-compatible",
        wireModelIds: ["gpt-5", "gpt-5.5"],
      });
      expect(a.syncAgentModels).not.toHaveBeenCalled();
      unsub();
    });

    it("registers the resolved ID and syncs when only the alias target changes (https://github.com/Brevilabs/obsidian-copilot-private/issues/1125)", async () => {
      mockDescriptors = [makeDescriptor({ id: "claude" })];
      const m = makeManagerFake();
      const a = makeApiFake();
      const catalog = (resolvedModelId: string) => ({
        availableModels: [
          {
            baseModelId: "fable",
            resolvedModelId,
            name: "Fable",
            provider: null,
            effortOptions: [],
          },
        ],
      });
      m.setCatalog("claude", catalog("claude-fable-5-2"));
      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("first enrollment for claude");
      expect(a.registerAgentProvider.mock.calls[0][0]).toMatchObject({
        wireModelIds: ["fable"],
        resolvedModelIds: { fable: "claude-fable-5-2" },
      });

      m.setCatalog("claude", catalog("claude-fable-5-1"));
      m.emit();
      await waitFor(() => expect(a.syncAgentModels).toHaveBeenCalledTimes(1));
      expect(a.syncAgentModels.mock.calls[0][0]).toMatchObject({
        wireModelIds: ["fable"],
        resolvedModelIds: { fable: "claude-fable-5-1" },
      });
      unsub();
    });

    it("leaves a model with an empty reported name out of the fallback display names", async () => {
      mockDescriptors = [makeDescriptor({ id: "codex" })];
      const m = makeManagerFake();
      const a = makeApiFake();
      m.setCatalog("codex", {
        availableModels: [
          { baseModelId: "gpt-5", name: "GPT-5", provider: null, effortOptions: [] },
          { baseModelId: "blank", name: "", provider: null, effortOptions: [] },
        ],
      });

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("first enrollment for codex");

      expect(a.registerAgentProvider.mock.calls[0][0].fallbackDisplayNames).toEqual({
        "gpt-5": "GPT-5",
      });
      unsub();
    });

    it("turns on only the models the backend picks from every reported model and its name", async () => {
      const initialEnabledModels = jest.fn(() => ["gpt-5.5"]);
      mockDescriptors = [makeDescriptor({ id: "codex", initialEnabledModels })];
      const m = makeManagerFake();
      const a = makeApiFake();
      m.setCatalog("codex", {
        availableModels: [
          { baseModelId: "gpt-5", name: "GPT-5", provider: null, effortOptions: [] },
          { baseModelId: "gpt-5.5", name: "GPT-5.5", provider: null, effortOptions: [] },
        ],
      });

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("first enrollment for codex");

      expect(initialEnabledModels).toHaveBeenCalledWith([
        { baseModelId: "gpt-5", name: "GPT-5" },
        { baseModelId: "gpt-5.5", name: "GPT-5.5" },
      ]);
      const input = a.registerAgentProvider.mock.calls[0][0];
      expect(input.wireModelIds).toEqual(["gpt-5", "gpt-5.5"]);
      expect(input.autoEnrollModelIds).toEqual(["gpt-5.5"]);
      unsub();
    });

    it("registers only the OpenCode models whose provider is not already managed by BYOK", async () => {
      mockDescriptors = [makeDescriptor({ id: "opencode" })];
      const m = makeManagerFake();
      const a = makeApiFake();
      a.byok.push({ origin: { kind: "byok", catalogProviderId: "anthropic" } });
      m.setCatalog(
        "opencode",
        catalogWithModels([
          "anthropic/claude-sonnet-4-5",
          "opencode/big-pickle",
          "opencode/small-gherkin",
        ])
      );

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("first enrollment for opencode");

      expect(a.registerAgentProvider.mock.calls[0][0].wireModelIds).toEqual([
        "opencode/big-pickle",
        "opencode/small-gherkin",
      ]);
      unsub();
    });

    it("offers the backend only the OpenCode models it registers, leaving out BYOK-managed ones", async () => {
      const initialEnabledModels = jest.fn(() => []);
      mockDescriptors = [makeDescriptor({ id: "opencode", initialEnabledModels })];
      const m = makeManagerFake();
      const a = makeApiFake();
      a.byok.push({ origin: { kind: "byok", catalogProviderId: "anthropic" } });
      m.setCatalog(
        "opencode",
        catalogWithModels(["anthropic/claude-sonnet-4-5", "opencode/big-pickle"])
      );

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("first enrollment for opencode");

      expect(initialEnabledModels).toHaveBeenCalledWith([
        { baseModelId: "opencode/big-pickle", name: "opencode/big-pickle" },
      ]);
      unsub();
    });

    it("syncs the changed model list instead of registering again when the agent provider already exists", async () => {
      mockDescriptors = [makeDescriptor({ id: "codex" })];
      const m = makeManagerFake();
      const a = makeApiFake();
      m.setCatalog("codex", catalogWithModels(["gpt-5"]));

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("first enrollment for codex");

      m.setCatalog("codex", catalogWithModels(["gpt-5", "gpt-5.5"]));
      m.emit();
      await waitFor(() => expect(a.syncAgentModels).toHaveBeenCalledTimes(1));

      expect(a.registerAgentProvider).toHaveBeenCalledTimes(1);
      expect(a.syncAgentModels).toHaveBeenCalledTimes(1);
      expect(a.syncAgentModels.mock.calls[0][0]).toEqual({
        agentType: "codex",
        wireModelIds: ["gpt-5", "gpt-5.5"],
        fallbackDisplayNames: { "gpt-5": "gpt-5", "gpt-5.5": "gpt-5.5" },
        fallbackDescriptions: {},
        resolvedModelIds: {},
      });
      unsub();
    });

    describe("when OpenCode stops reporting models the user turned on", () => {
      const OPENCODE_ORIGIN: ProviderOrigin = { kind: "agent", agentType: "opencode" };

      async function syncedWireIds(
        reported: string[],
        enabled: EnabledBackendEntry[],
        byok: ApiFake["byok"] = []
      ): Promise<string[]> {
        mockDescriptors = [makeDescriptor({ id: "opencode" })];
        const m = makeManagerFake();
        const a = makeApiFake();
        a.agentProviders.push({
          providerId: "prov-opencode",
          origin: { kind: "agent", agentType: "opencode" },
        });
        a.enabled.opencode = enabled;
        a.byok.push(...byok);
        m.setCatalog("opencode", catalogWithModels(reported));

        const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
        await waitFor(() => expect(a.syncAgentModels).toHaveBeenCalledTimes(1));
        unsub();
        return a.syncAgentModels.mock.calls[0][0].wireModelIds;
      }

      it("keeps a turned-on model while its local server is off and nothing from that server is listed (https://github.com/logancyang/obsidian-copilot/issues/4918)", async () => {
        expect(
          await syncedWireIds(
            ["opencode/big-pickle"],
            [enabledEntry("lmstudio/qwen/qwen3-4b", OPENCODE_ORIGIN)]
          )
        ).toEqual(["opencode/big-pickle", "lmstudio/qwen/qwen3-4b"]);
      });

      it("keeps a turned-on model when OpenCode lists its built-in models for the server that is off (https://github.com/logancyang/obsidian-copilot/issues/4918)", async () => {
        expect(
          await syncedWireIds(
            ["lmstudio/openai/gpt-oss-20b"],
            [enabledEntry("lmstudio/qwen/qwen3-4b", OPENCODE_ORIGIN)]
          )
        ).toEqual(["lmstudio/openai/gpt-oss-20b", "lmstudio/qwen/qwen3-4b"]);
      });

      it("lists a turned-on model once while its local server is on (https://github.com/logancyang/obsidian-copilot/issues/4918)", async () => {
        expect(
          await syncedWireIds(
            ["lmstudio/qwen/qwen3-4b"],
            [enabledEntry("lmstudio/qwen/qwen3-4b", OPENCODE_ORIGIN)]
          )
        ).toEqual(["lmstudio/qwen/qwen3-4b"]);
      });

      it("drops a turned-on cloud model that is gone from the list (https://github.com/logancyang/obsidian-copilot/issues/4918)", async () => {
        expect(
          await syncedWireIds(
            ["opencode/big-pickle"],
            [enabledEntry("opencode/retired-free", OPENCODE_ORIGIN)]
          )
        ).toEqual(["opencode/big-pickle"]);
      });

      it("drops OpenCode's copy of a local model once the same provider is set up under BYOK (https://github.com/logancyang/obsidian-copilot/issues/4918)", async () => {
        expect(
          await syncedWireIds(
            ["opencode/big-pickle"],
            [
              enabledEntry("qwen/qwen3-4b", { kind: "byok", catalogProviderId: "lmstudio" }),
              enabledEntry("lmstudio/qwen/qwen3-4b", OPENCODE_ORIGIN),
            ],
            [{ origin: { kind: "byok", catalogProviderId: "lmstudio" } }]
          )
        ).toEqual(["opencode/big-pickle"]);
      });
    });

    it("does nothing when a later probe reports the same model list", async () => {
      mockDescriptors = [makeDescriptor({ id: "codex" })];
      const m = makeManagerFake();
      const a = makeApiFake();
      m.setCatalog("codex", catalogWithModels(["gpt-5"]));

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("first enrollment for codex");
      a.syncAgentModels.mockClear();

      m.emit();

      expect(a.syncAgentModels).not.toHaveBeenCalled();
      unsub();
    });

    it("neither registers nor syncs when the probe reports no models", async () => {
      mockDescriptors = [makeDescriptor({ id: "codex" })];
      const m = makeManagerFake();
      const a = makeApiFake();
      m.setCatalog("codex", catalogWithModels([]));

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("empty model list for codex");

      expect(a.registerAgentProvider).not.toHaveBeenCalled();
      expect(a.syncAgentModels).not.toHaveBeenCalled();
      unsub();
    });

    it("neither registers nor syncs when every OpenCode model is already managed by BYOK", async () => {
      mockDescriptors = [makeDescriptor({ id: "opencode" })];
      const m = makeManagerFake();
      const a = makeApiFake();
      a.agentProviders.push({
        providerId: "prov-opencode",
        origin: { kind: "agent", agentType: "opencode" },
      });
      a.byok.push({ origin: { kind: "byok", catalogProviderId: "anthropic" } });
      m.setCatalog("opencode", catalogWithModels(["anthropic/claude-sonnet-4-5"]));

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      await waitForDiscoveryLog("empty model list for opencode");

      expect(a.syncAgentModels).not.toHaveBeenCalled();
      expect(a.registerAgentProvider).not.toHaveBeenCalled();
      unsub();
    });

    it("ignores a backend that has not reported a model catalog yet", () => {
      mockDescriptors = [makeDescriptor({ id: "codex" })];
      const m = makeManagerFake();
      const a = makeApiFake();
      m.setCatalog("codex", null);

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);

      expect(a.registerAgentProvider).not.toHaveBeenCalled();
      expect(a.syncAgentModels).not.toHaveBeenCalled();
      unsub();
    });

    it("stops reacting to model cache updates after the returned unsubscribe runs", () => {
      mockDescriptors = [makeDescriptor({ id: "codex" })];
      const m = makeManagerFake();
      const a = makeApiFake();

      const unsub = wireAgentModelDiscovery(makePlugin(a.api), m.manager);
      unsub();

      m.setCatalog("codex", catalogWithModels(["gpt-5"]));
      m.emit();
      expect(a.registerAgentProvider).not.toHaveBeenCalled();
    });
  });

  describe("buildManagedOpencodeProviderIds()", () => {
    function makeProvider(providerId: string, origin: ProviderOrigin): Provider {
      return {
        providerId,
        providerType: "anthropic",
        displayName: providerId,
        origin,
        addedAt: 0,
      };
    }

    it("maps BYOK providers through their catalog provider id", () => {
      const managed = buildManagedOpencodeProviderIds([
        makeProvider("p1", { kind: "byok", catalogProviderId: "anthropic" }),
        makeProvider("p2", { kind: "byok", catalogProviderId: "openai" }),
      ]);
      expect(managed).toEqual(new Set(["anthropic", "openai"]));
    });

    it("maps copilot-plus to the reserved opencode provider id", () => {
      const managed = buildManagedOpencodeProviderIds([
        makeProvider("p1", { kind: "copilot-plus" }),
      ]);
      expect(managed).toEqual(new Set(["copilot-plus"]));
    });

    it("skips a BYOK provider that has no catalog provider id", () => {
      const managed = buildManagedOpencodeProviderIds([
        makeProvider("p1", { kind: "byok" }),
        makeProvider("p2", { kind: "byok", catalogProviderId: "google" }),
      ]);
      expect(managed).toEqual(new Set(["google"]));
    });

    it("excludes agent-origin providers so they never suppress themselves", () => {
      const managed = buildManagedOpencodeProviderIds([
        makeProvider("opencode-agent", { kind: "agent", agentType: "opencode" }),
        makeProvider("p1", { kind: "byok", catalogProviderId: "anthropic" }),
      ]);
      expect(managed).toEqual(new Set(["anthropic"]));
    });

    it("returns an empty set for no providers", () => {
      expect(buildManagedOpencodeProviderIds([])).toEqual(new Set());
    });
  });
});
