import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import type { App } from "obsidian";
import { verifyOpencodeBinary } from "./OpencodeBinaryManager";
import { OPENCODE_COPILOT_PLUGIN_SOURCE } from "./opencodeCopilotPlugin";
import { updateAgentModeBackendFields } from "@/settings/model";
import { getSettings, resetSettings, setSettings, updateSetting } from "@/settings/model";
import type { OpencodeBackendSettings } from "@/settings/model";
import type {
  BackendConfigRegistry,
  ConfiguredModel,
  EnabledBackendEntry,
  Provider,
  ProviderOrigin,
  ProviderRegistry,
  ProviderType,
} from "@/modelManagement";
import type { Skill } from "@/agentMode/skills";
import type { AgentMcpServer } from "@/agentMode/session/types";
import { setSelectedPromptTitle, updateCachedSystemPrompts } from "@/system-prompts/state";
import {
  buildOpencodeConfig,
  type GeneratedOpencodeConfig,
  OpencodeBackend,
  type OpencodeModelDeps,
} from "./OpencodeBackend";
import { buildAgentSystemPrompt } from "@/agentMode/backends/shared/agentSystemPrompt";
import { useHermeticHome } from "./testing/hermeticHome";
import {
  SELF_HOST_WEB_SEARCH_ENV,
  SELF_HOST_WEB_SEARCH_TOKEN_ENV,
  SELF_HOST_WEB_SEARCH_URL_ENV,
} from "@/builtinSkills/builtinSkills";

function resetPromptState(): void {
  setSelectedPromptTitle("");
  updateSetting("defaultSystemPromptTitle", "");
  updateCachedSystemPrompts([]);
}

jest.mock("./OpencodeBinaryManager", () => ({
  ...jest.requireActual("./OpencodeBinaryManager"),
  verifyOpencodeBinary: jest.fn().mockResolvedValue({ stdout: "2.0.21" }),
}));

jest.mock("@/utils/loginShellPath", () => ({
  agentShellPath: jest.fn(async () => "/login/bin:/usr/bin"),
}));

jest.mock("@/services/obsidianCli/ObsidianCliClient", () => ({
  isObsidianCliEnabled: () => true,
}));
jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));

let mockSkills: Skill[] = [];
let mockSkillManagerReady = false;

jest.mock("@/agentMode/skills", () => {
  const actual = jest.requireActual("@/agentMode/skills");
  return {
    ...actual,
    getManagedSkills: () => mockSkills,
    SkillManager: {
      hasInstance: () => mockSkillManagerReady,
      getInstance: () => {
        if (!mockSkillManagerReady) {
          throw new Error("SkillManager.getInstance called before initialize");
        }
        return { getAgentDirsProjectRel: () => ({}) } as unknown;
      },
    },
  };
});

function makeSkill(name: string, enabledAgents: Skill["enabledAgents"]): Skill {
  return {
    name,
    description: `${name} skill`,
    filePath: `/x/${name}/SKILL.md`,
    dirPath: `/x/${name}`,
    body: "",
    enabledAgents,
    location: { kind: "canonical" },
  };
}

function seedSkills(skills: Skill[]): void {
  mockSkills = skills;
  mockSkillManagerReady = skills.length > 0;
}

function makeProvider(
  providerId: string,
  origin: ProviderOrigin,
  overrides: Partial<
    Pick<Provider, "providerType" | "baseUrl" | "displayName" | "enableCors" | "requiresApiKey">
  > = {}
): Provider {
  return {
    providerId,
    providerType: overrides.providerType ?? "anthropic",
    displayName: overrides.displayName ?? providerId,
    baseUrl: overrides.baseUrl,
    enableCors: overrides.enableCors,
    requiresApiKey: overrides.requiresApiKey ?? true,
    origin,
    addedAt: 0,
  };
}

function makeOpenAICompatibleProvider(
  providerId: string,
  baseUrl: string | undefined,
  displayName = providerId,
  requiresApiKey = true
): Provider {
  return makeProvider(
    providerId,
    { kind: "byok" },
    { providerType: "openai-compatible" as ProviderType, baseUrl, displayName, requiresApiKey }
  );
}

function makeModel(providerId: string, wireId: string): ConfiguredModel {
  return {
    configuredModelId: `cm-${providerId}-${wireId}`,
    providerId,
    info: { id: wireId, displayName: wireId },
    configuredAt: 0,
  };
}

function okEntry(provider: Provider, model: ConfiguredModel): EnabledBackendEntry {
  return {
    configuredModelId: model.configuredModelId,
    state: "ok",
    configuredModel: model,
    provider,
  };
}

const APP = {} as App;

function makeDeps(args: {
  resolved: EnabledBackendEntry[];
  keys?: Record<string, string | null>;
}): OpencodeModelDeps {
  const keys = args.keys ?? {};
  return {
    app: APP,
    backendConfigRegistry: {
      resolveEnabled: (backend: string) => (backend === "opencode" ? args.resolved : []),
    } as unknown as BackendConfigRegistry,
    providerRegistry: {
      getApiKey: async (providerId: string) => keys[providerId] ?? null,
    } as unknown as ProviderRegistry,
    getSelfHostWebSearchChannel: async () => ({
      url: "http://127.0.0.1:1234/search",
      token: "session-token",
    }),
  };
}

function makePlusProvider(): Provider {
  return makeProvider(
    "p-plus",
    { kind: "copilot-plus" },
    {
      providerType: "openai-compatible",
      displayName: "Copilot Plus",
      baseUrl: "https://models.brevilabs.com/v1",
    }
  );
}

function makePlusReasoningModel(wireId: string, efforts?: readonly string[]): ConfiguredModel {
  const model = makeModel("p-plus", wireId);
  model.info.reasoning = true;
  if (efforts) model.info.reasoningEfforts = efforts;
  return model;
}

const NO_MODELS_DEPS = makeDeps({ resolved: [] });

const MCP_ISSUE = "https://github.com/logancyang/obsidian-copilot/issues/4688";

function copilotMcpServer(readOnlyToolNames: readonly string[] = []): AgentMcpServer {
  return {
    name: "obsidian-copilot",
    url: "http://127.0.0.1:4100/mcp",
    headers: { Authorization: "Bearer t0k3n" },
    readOnlyToolNames,
  };
}

const COPILOT_MCP_CONFIG = {
  type: "remote",
  url: "http://127.0.0.1:4100/mcp",
  headers: { Authorization: "Bearer t0k3n" },
};

function setOpencodeSettings(opencode: OpencodeBackendSettings): void {
  updateAgentModeBackendFields("opencode", opencode);
}

function lastRuleFor(
  cfg: GeneratedOpencodeConfig,
  agentId: string,
  action: string
): { action: string; effect: string } | undefined {
  return [...(cfg.permissions ?? []), ...(cfg.agents[agentId]?.permissions ?? [])]
    .filter((rule) => rule.action === action)
    .at(-1);
}

const QUESTION_DENY = { action: "question", resource: "*", effect: "deny" };

const SESSION_MOVE_DENY = { action: "opencode_session_move", resource: "*", effect: "deny" };

const BASE_DENIES = [QUESTION_DENY, SESSION_MOVE_DENY];

const COPILOT_BUILD_ASKS = [
  { action: "shell", resource: "*", effect: "ask" },
  { action: "edit", resource: "*", effect: "ask" },
  { action: "websearch", resource: "*", effect: "ask" },
  { action: "obsidian-copilot_*", resource: "*", effect: "ask" },
];

describe("OpencodeBackend", () => {
  describe("buildOpencodeConfig()", () => {
    beforeEach(() => {
      resetSettings();
      seedSkills([]);
      resetPromptState();
    });

    beforeEach(() => {
      resetSettings();
      seedSkills([]);
      resetPromptState();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 registers a BYOK provider in OpenCode 2 config with its keychain key and model", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const model = makeModel("p-anthropic", "claude-sonnet-4-6");
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-anthropic": "anth-123" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg).not.toHaveProperty("provider");
      expect(cfg.providers.anthropic.settings).toEqual({ apiKey: "anth-123" });
      expect(cfg.providers.anthropic.models).toEqual({ "claude-sonnet-4-6": {} });
    });

    it("injects multiple models under the same provider", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const deps = makeDeps({
        resolved: [
          okEntry(provider, makeModel("p-anthropic", "claude-sonnet-4-6")),
          okEntry(provider, makeModel("p-anthropic", "claude-haiku")),
        ],
        keys: { "p-anthropic": "anth-123" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.anthropic.models).toEqual({
        "claude-sonnet-4-6": {},
        "claude-haiku": {},
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/644 preserves OpenCode catalog limits for a BYOK model with stored limits", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const model = makeModel("p-anthropic", "claude-sonnet-4-6");
      model.info.limits = { context: 200_000 };
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-anthropic": "anth-123" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers.anthropic.models?.["claude-sonnet-4-6"]).toEqual({});
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 declares image input with OpenCode 2 capabilities for a vision model", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const model = makeModel("p-anthropic", "claude-sonnet-4-6");
      model.info.modalities = { input: ["text", "image"], output: ["text"] };
      model.info.toolCall = true;
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-anthropic": "anth-123" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.anthropic.models).toEqual({
        "claude-sonnet-4-6": {
          capabilities: { tools: true, input: ["text", "image"], output: ["text"] },
        },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 declares only text input for a text-only model", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const model = makeModel("p-anthropic", "deepseek-v4-flash");
      model.info.modalities = { input: ["text"], output: ["text"] };
      model.info.toolCall = true;
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-anthropic": "anth-123" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.anthropic.models).toEqual({
        "deepseek-v4-flash": { capabilities: { tools: true, input: ["text"], output: ["text"] } },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 uses known tool support and text-only defaults for a custom model with partial modalities", async () => {
      const provider = makeOpenAICompatibleProvider("p-custom", "https://my-endpoint/v1", "Custom");
      const model = makeModel("p-custom", "vision-preview");
      model.info.modalities = { input: ["text", "image"] };
      model.info.toolCall = false;
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-custom": "secret-key" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers["p-custom"].models?.["vision-preview"]).toEqual({
        capabilities: { tools: false, input: ["text", "image"], output: ["text"] },
        variants: [],
      });
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/3840 passes the endpoint-reported 262144 context window to OpenCode for a custom model", async () => {
      const provider = makeOpenAICompatibleProvider("p-custom", "https://my-endpoint/v1", "Custom");
      const model = makeModel("p-custom", "qwen3-coder");
      model.info.limits = { context: 262_144 };
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-custom": "secret-key" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers["p-custom"].models?.["qwen3-coder"]).toEqual({
        capabilities: { tools: true, input: ["text"], output: ["text"] },
        limit: { context: 262_144 },
        variants: [],
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 inherits catalog effort choices for a BYOK reasoning model", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const model = makeModel("p-anthropic", "deepseek-v4-flash");
      model.info.modalities = { input: ["text"], output: ["text"] };
      model.info.toolCall = true;
      model.info.reasoning = true;
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-anthropic": "anth-123" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.anthropic.models).toEqual({
        "deepseek-v4-flash": {
          capabilities: { tools: true, input: ["text"], output: ["text"] },
        },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 inherits catalog capabilities when a BYOK model has no modality metadata", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-anthropic", "hand-typed-model"))],
        keys: { "p-anthropic": "anth-123" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.anthropic.models).toEqual({ "hand-typed-model": {} });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 inherits catalog capabilities when Copilot knows only some of them", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const inputOnly = makeModel("p-anthropic", "input-only");
      inputOnly.info.modalities = { input: ["text", "image"] };
      inputOnly.info.toolCall = false;
      const unknownTools = makeModel("p-anthropic", "unknown-tools");
      unknownTools.info.modalities = { input: ["text"], output: ["text", "image"] };
      const deps = makeDeps({
        resolved: [okEntry(provider, inputOnly), okEntry(provider, unknownTools)],
        keys: { "p-anthropic": "anth-123" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers.anthropic.models).toEqual({ "input-only": {}, "unknown-tools": {} });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 leaves catalog modalities intact when only tool support is known", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const model = makeModel("p-anthropic", "claude-sonnet-4-6");
      model.info.toolCall = false;
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-anthropic": "anth-123" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers.anthropic.models?.["claude-sonnet-4-6"]).toEqual({});
    });

    it("registers each provider with its own key and models", async () => {
      const anthropic = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const openai = makeProvider("p-openai", { kind: "byok", catalogProviderId: "openai" });
      const deps = makeDeps({
        resolved: [
          okEntry(anthropic, makeModel("p-anthropic", "claude-sonnet-4-6")),
          okEntry(openai, makeModel("p-openai", "gpt-5")),
        ],
        keys: { "p-anthropic": "anth-123", "p-openai": "oai-456" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(Object.keys(cfg.providers).sort()).toEqual(["anthropic", "openai"]);
      expect(cfg.providers.openai.settings).toEqual({ apiKey: "oai-456" });
      expect(cfg.providers.openai.models).toEqual({ "gpt-5": {} });
    });

    it("stops OpenCode from swapping a BYOK provider's keychain key for that provider's environment variable, such as DEEPSEEK_API_KEY (https://github.com/logancyang/obsidian-copilot/issues/3837)", async () => {
      const provider = makeProvider("p-deepseek", { kind: "byok", catalogProviderId: "deepseek" });
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-deepseek", "deepseek-chat"))],
        keys: { "p-deepseek": "ds-verified" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.deepseek.env).toEqual([]);
      expect(cfg.providers.deepseek.settings).toEqual({ apiKey: "ds-verified" });
    });

    it("leaves a keyless provider's environment variables to OpenCode when Copilot has no key to give it (https://github.com/logancyang/obsidian-copilot/issues/3837)", async () => {
      const provider = makeProvider(
        "p-ollama-catalog",
        { kind: "byok", catalogProviderId: "ollama" },
        {
          providerType: "openai-compatible",
          baseUrl: "http://localhost:11434/v1",
          requiresApiKey: false,
        }
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-ollama-catalog", "llama3.2"))],
        keys: { "p-ollama-catalog": null },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.ollama.env).toBeUndefined();
    });

    it("skips a model when a key-requiring provider has no key in the keychain", async () => {
      const provider = makeProvider("p-openai", { kind: "byok", catalogProviderId: "openai" });
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-openai", "gpt-5"))],
        keys: { "p-openai": null },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers).toEqual({});
    });

    it("returns an empty provider map when no models are enabled", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);
      expect(cfg.providers).toEqual({});
    });

    it("skips enabled entries whose model or provider cannot be resolved", async () => {
      const deps = makeDeps({
        resolved: [{ configuredModelId: "gone", state: "broken" }],
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers).toEqual({});
    });

    it("does not inject agent-origin providers because opencode hosts them", async () => {
      const provider = makeProvider("opencode-provider", {
        kind: "agent",
        agentType: "opencode",
      });
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("opencode-provider", "opencode/big-pickle"))],
        keys: { "opencode-provider": "should-not-be-read" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers).toEqual({});
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/766 starts new sessions on an OpenCode-hosted model the user enabled and saved as the default", async () => {
      const provider = makeProvider("opencode-provider", { kind: "agent", agentType: "opencode" });
      const deps = makeDeps({
        resolved: [
          okEntry(makePlusProvider(), makeModel("p-plus", "copilot-plus-flash")),
          okEntry(provider, makeModel("opencode-provider", "opencode/big-pickle")),
        ],
        keys: { "p-plus": "plus-token-123" },
      });
      updateAgentModeBackendFields("opencode", {
        defaultModel: { baseModelId: "opencode/big-pickle", effort: null },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.model).toBe("opencode/big-pickle");
    });

    it("skips a BYOK provider without a catalog id that is not OpenAI-compatible", async () => {
      const provider = makeProvider("p-google", { kind: "byok" }, { providerType: "google" });
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-google", "gemini-3-flash"))],
        keys: { "p-google": "google-key" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers).toEqual({});
    });

    it("registers a key-less OpenAI-compatible provider under its providerId with its base URL", async () => {
      const provider = makeOpenAICompatibleProvider(
        "p-ollama",
        "http://localhost:11434/v1",
        "Ollama",
        false
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-ollama", "llama3.2"))],
        keys: { "p-ollama": null },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      const entry = cfg.providers["p-ollama"];
      expect(entry.package).toBe("aisdk:@ai-sdk/openai-compatible");
      expect(entry.name).toBe("Ollama");
      expect(entry.settings?.baseURL).toBe("http://localhost:11434/v1");
      expect(entry.settings?.apiKey).toBeUndefined();
      expect(entry.models).toEqual({
        "llama3.2": {
          capabilities: { tools: true, input: ["text"], output: ["text"] },
          variants: [],
        },
      });
    });

    it("does not forward the Quick Chat CORS choice to OpenCode Agent (https://github.com/logancyang/obsidian-copilot-preview/issues/313)", async () => {
      const provider = makeProvider(
        "p-custom",
        { kind: "byok" },
        {
          providerType: "openai-compatible",
          baseUrl: "https://my-endpoint/v1",
          displayName: "Custom",
          enableCors: true,
        }
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-custom", "gpt-5.5"))],
        keys: { "p-custom": "secret-key" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers["p-custom"]).not.toHaveProperty("enableCors");
      expect(cfg.providers["p-custom"].settings).not.toHaveProperty("enableCors");
    });

    it("skips an OpenAI-compatible BYOK provider with no baseUrl", async () => {
      const provider = makeOpenAICompatibleProvider("p-nobase", undefined);
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-nobase", "some-model"))],
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers).toEqual({});
    });

    it("keeps a keyless custom provider on a public host when its persisted contract allows it (https://github.com/logancyang/obsidian-copilot/issues/2895)", async () => {
      const provider = makeOpenAICompatibleProvider(
        "p-public-keyless",
        "https://trusted-gateway.example.com/v1",
        "Trusted gateway",
        false
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-public-keyless", "qwen3.8-27b"))],
        keys: { "p-public-keyless": null },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers["p-public-keyless"].settings).toEqual({
        baseURL: "https://trusted-gateway.example.com/v1",
      });
    });

    it("skips an optional-auth provider when its stored key can no longer be resolved (https://github.com/logancyang/obsidian-copilot/issues/2895)", async () => {
      const provider = {
        ...makeOpenAICompatibleProvider(
          "p-missing-stored-key",
          "https://trusted-gateway.example.com/v1",
          "Trusted gateway",
          false
        ),
        apiKeyKeychainId: "keychain-p-missing-stored-key",
      };
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-missing-stored-key", "qwen3.8-27b"))],
        keys: { "p-missing-stored-key": null },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers).toEqual({});
    });

    it("keeps a key-less self-hosted provider even when it carries a catalog id", async () => {
      const provider = makeProvider(
        "p-ollama-catalog",
        { kind: "byok", catalogProviderId: "ollama" },
        {
          providerType: "openai-compatible",
          baseUrl: "http://localhost:11434/v1",
          requiresApiKey: false,
        }
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-ollama-catalog", "llama3.2"))],
        keys: { "p-ollama-catalog": null },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.ollama?.models).toEqual({ "llama3.2": {} });
    });

    it("omits apiKey entirely when a catalog self-hosted provider has an empty-string keychain entry", async () => {
      const provider = makeProvider(
        "p-ollama-catalog",
        { kind: "byok", catalogProviderId: "ollama" },
        {
          providerType: "openai-compatible",
          baseUrl: "http://localhost:11434/v1",
          requiresApiKey: false,
        }
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-ollama-catalog", "llama3.2"))],
        keys: { "p-ollama-catalog": "" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      const opts = cfg.providers.ollama?.settings ?? {};
      expect(opts).not.toHaveProperty("apiKey");
    });

    it("passes a custom base URL through for a catalog provider without naming an SDK package", async () => {
      const provider = makeProvider(
        "p-openai",
        { kind: "byok", catalogProviderId: "openai" },
        { providerType: "openai-compatible", baseUrl: "https://my-proxy.example.com/v1" }
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-openai", "gpt-5"))],
        keys: { "p-openai": "oai-456" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      const entry = cfg.providers.openai;
      expect(entry.package).toBeUndefined();
      expect(entry.settings).toEqual({
        apiKey: "oai-456",
        baseURL: "https://my-proxy.example.com/v1",
      });
    });

    it("gives OpenCode an AIHubMix gateway URL without the /v1 its SDK adds itself, so requests reach /v1 once (https://github.com/logancyang/obsidian-copilot/issues/3641)", async () => {
      const provider = makeProvider(
        "p-aihubmix",
        { kind: "byok", catalogProviderId: "aihubmix" },
        { providerType: "openai-compatible", baseUrl: "https://api.inferera.com/v1" }
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-aihubmix", "kimi-k3"))],
        keys: { "p-aihubmix": "ahm-789" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.aihubmix.settings).toEqual({
        apiKey: "ahm-789",
        baseURL: "https://api.inferera.com",
      });
    });

    it("omits the base URL when a catalog provider uses its own default endpoint", async () => {
      const provider = makeProvider(
        "p-google",
        { kind: "byok", catalogProviderId: "google" },
        {
          providerType: "google" as ProviderType,
          baseUrl: "https://generativelanguage.googleapis.com",
        }
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-google", "gemini-2.5-flash"))],
        keys: { "p-google": "g-123" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      expect(cfg.providers.google.settings).toEqual({ apiKey: "g-123" });
    });

    it("registers Copilot Plus as an OpenAI-compatible provider with its token, base URL, and client version header", async () => {
      const provider = makeProvider(
        "p-plus",
        { kind: "copilot-plus" },
        {
          providerType: "openai-compatible",
          displayName: "Copilot Plus",
          baseUrl: "https://models.brevilabs.com/v1",
        }
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-plus", "copilot-plus-flash"))],
        keys: { "p-plus": "plus-token-123" },
      });
      deps.clientVersion = "4.0.0-preview-260802";
      const cfg = await buildOpencodeConfig(getSettings(), deps);
      const cp = cfg.providers["copilot-plus"];
      expect(cp.package).toBe("aisdk:@ai-sdk/openai-compatible");
      expect(cp.name).toBe("Copilot Plus");
      expect(cp.settings?.baseURL).toBe("https://models.brevilabs.com/v1");
      expect(cp.settings?.apiKey).toBe("plus-token-123");
      expect(cp.headers).toEqual({
        "X-Client-Version": "4.0.0-preview-260802",
      });
      expect(cp.models).toEqual({
        "copilot-plus-flash": {
          capabilities: { tools: true, input: ["text"], output: ["text"] },
          variants: [],
        },
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/644 passes a published 1M context window to OpenCode for a Copilot Plus model", async () => {
      const model = makeModel("p-plus", "deepseek-v4-pro");
      model.info.limits = { context: 1024 * 1024 };
      const deps = makeDeps({
        resolved: [okEntry(makePlusProvider(), model)],
        keys: { "p-plus": "plus-token-123" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers["copilot-plus"].models?.["deepseek-v4-pro"]).toEqual({
        capabilities: { tools: true, input: ["text"], output: ["text"] },
        limit: { context: 1024 * 1024 },
        variants: [],
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/766 starts new sessions on the saved default model instead of an OpenCode free model the user never enabled", async () => {
      const deps = makeDeps({
        resolved: [
          okEntry(makePlusProvider(), makeModel("p-plus", "glm-5.2")),
          okEntry(makePlusProvider(), makeModel("p-plus", "copilot-plus-flash")),
        ],
        keys: { "p-plus": "plus-token-123" },
      });
      updateAgentModeBackendFields("opencode", {
        defaultModel: { baseModelId: "copilot-plus/copilot-plus-flash", effort: null },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.model).toBe("copilot-plus/copilot-plus-flash");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/766 starts new sessions on the first runnable enabled model when the saved default cannot run", async () => {
      const deps = makeDeps({
        resolved: [okEntry(makePlusProvider(), makeModel("p-plus", "glm-5.2"))],
        keys: { "p-plus": "plus-token-123" },
      });
      updateAgentModeBackendFields("opencode", {
        defaultModel: { baseModelId: "copilot-plus/copilot-plus-flash", effort: null },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.model).toBe("copilot-plus/glm-5.2");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/766 leaves the startup model to OpenCode when no enabled model can run", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), makeDeps({ resolved: [] }));

      expect(cfg).not.toHaveProperty("model");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 offers only the effort levels Copilot Plus published", async () => {
      const model = makePlusReasoningModel("copilot-plus-flash", ["high", "max"]);
      const deps = makeDeps({
        resolved: [okEntry(makePlusProvider(), model)],
        keys: { "p-plus": "plus-token-123" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers["copilot-plus"].models?.["copilot-plus-flash"]).toEqual({
        capabilities: { tools: true, input: ["text"], output: ["text"] },
        variants: [
          { id: "high", settings: { reasoningEffort: "high" } },
          { id: "max", settings: { reasoningEffort: "max" } },
        ],
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 offers no effort control when Copilot Plus publishes no levels", async () => {
      const deps = makeDeps({
        resolved: [okEntry(makePlusProvider(), makePlusReasoningModel("honors-no-level", []))],
        keys: { "p-plus": "plus-token-123" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers["copilot-plus"].models?.["honors-no-level"]).toEqual({
        capabilities: { tools: true, input: ["text"], output: ["text"] },
        variants: [],
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 disables OpenCode's model-id effort guesses so glm-5.2 offers only its published levels", async () => {
      const deps = makeDeps({
        resolved: [
          okEntry(makePlusProvider(), makePlusReasoningModel("glm-5.2", ["none", "high"])),
        ],
        keys: { "p-plus": "plus-token-123" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.plugins).toEqual(["-opencode.variant"]);
      expect(cfg.providers["copilot-plus"].models?.["glm-5.2"]?.variants).toEqual([
        { id: "none", settings: { reasoningEffort: "none" } },
        { id: "high", settings: { reasoningEffort: "high" } },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 offers no effort levels when Copilot Plus levels are unknown, leaving the model at its default", async () => {
      const deps = makeDeps({
        resolved: [okEntry(makePlusProvider(), makePlusReasoningModel("copilot-plus-flash"))],
        keys: { "p-plus": "plus-token-123" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers["copilot-plus"].models?.["copilot-plus-flash"]).toEqual({
        capabilities: { tools: true, input: ["text"], output: ["text"] },
        variants: [],
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 inherits catalog effort choices even when a BYOK row carries levels", async () => {
      const provider = makeProvider("p-anthropic", {
        kind: "byok",
        catalogProviderId: "anthropic",
      });
      const model = makeModel("p-anthropic", "copilot-plus-flash");
      model.info.reasoning = true;
      model.info.reasoningEfforts = ["none", "low"];
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-anthropic": "anth-123" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers.anthropic.models?.["copilot-plus-flash"]).toEqual({});
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/557 offers no effort levels for a custom BYOK reasoning model, leaving it at its default", async () => {
      const provider = makeOpenAICompatibleProvider("p-custom", "https://my-endpoint/v1", "Custom");
      const model = makeModel("p-custom", "reasoner");
      model.info.reasoning = true;
      const deps = makeDeps({
        resolved: [okEntry(provider, model)],
        keys: { "p-custom": "secret-key" },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers["p-custom"].models?.reasoner).toEqual({
        capabilities: { tools: true, input: ["text"], output: ["text"] },
        variants: [],
      });
    });

    it("skips Copilot Plus when its provisioned relay token is unavailable (https://github.com/logancyang/obsidian-copilot/issues/2895)", async () => {
      const provider = makeProvider(
        "p-plus",
        { kind: "copilot-plus" },
        {
          providerType: "openai-compatible",
          baseUrl: "https://models.brevilabs.com/v1",
          requiresApiKey: false,
        }
      );
      const deps = makeDeps({
        resolved: [okEntry(provider, makeModel("p-plus", "copilot-plus-flash"))],
        keys: { "p-plus": null },
      });

      const cfg = await buildOpencodeConfig(getSettings(), deps);

      expect(cfg.providers).toEqual({});
    });

    it("leaves the top-level model unset when a default model is persisted", async () => {
      setOpencodeSettings({
        binaryPath: "/x",
        defaultModel: { baseModelId: "opencode/big-pickle", effort: "high" },
      });
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);
      expect(cfg.model).toBeUndefined();
    });

    it("selects copilot-build as the default agent", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);
      expect(cfg.default_agent).toBe("copilot-build");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/559 denies OpenCode's native question tool for every agent", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      expect(cfg.permissions).toContainEqual(QUESTION_DENY);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/665 denies session_move so no agent can move its working directory out of the vault", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      expect(cfg.permissions).toEqual(BASE_DENIES);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/665 loads Copilot's plugin from its folder alongside the variant removal", async () => {
      const cfg = await buildOpencodeConfig(
        getSettings(),
        NO_MODELS_DEPS,
        "/home/.obsidian-copilot/opencode/plugins/copilot"
      );

      expect(cfg.plugins).toEqual([
        "-opencode.variant",
        "/home/.obsidian-copilot/opencode/plugins/copilot",
      ]);
    });

    it("configures copilot-build as a primary agent that asks before shell, edit, web search, and Copilot's MCP tools", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      expect(cfg.agents["copilot-build"].mode).toBe("primary");
      expect(cfg.agents["copilot-build"].permissions).toEqual(COPILOT_BUILD_ASKS);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/862 lets the ask-first agent run Copilot's read-only MCP tools, named as OpenCode names them, without asking, while Auto runs every tool", async () => {
      const cfg = await buildOpencodeConfig(
        getSettings(),
        NO_MODELS_DEPS,
        undefined,
        copilotMcpServer(["send_feedback", "drive_files.list"])
      );

      expect(cfg.agents["copilot-build"].permissions).toEqual([
        ...COPILOT_BUILD_ASKS,
        { action: "obsidian-copilot_send_feedback", resource: "*", effect: "allow" },
        { action: "obsidian-copilot_drive_files_list", resource: "*", effect: "allow" },
      ]);
      expect(cfg.agents.build.permissions).toBeUndefined();
    });

    it(`${MCP_ISSUE} names Copilot's MCP server with its URL and token, so OpenCode connects it again whenever it reloads a folder, and leaves it out when none was connected`, async () => {
      const connected = await buildOpencodeConfig(
        getSettings(),
        NO_MODELS_DEPS,
        undefined,
        copilotMcpServer()
      );
      const unconnected = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      expect(connected.mcp).toEqual({ servers: { "obsidian-copilot": COPILOT_MCP_CONFIG } });
      expect(unconnected.mcp).toBeUndefined();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1089 gives both agents a Copilot chat runs exactly the shared product prompt, never telling it it is Obsidian Copilot", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      const copilotChat = buildAgentSystemPrompt("opencode", APP);
      expect(cfg.agents["copilot-build"].system).toBe(copilotChat);
      expect(cfg.agents.build.system).toBe(copilotChat);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/599 names only the builtin skills enabled for a paid OpenCode user in both agent prompts", async () => {
      setSettings({ isPaidUser: true, plusLicenseKey: "test-license" });
      const agentMode = getSettings().agentMode;
      updateSetting("agentMode", {
        ...agentMode,
        skills: {
          ...agentMode.skills,
          builtinPreferences: { "copilot-web-search": { disabledAgents: ["opencode"] } },
        },
      });

      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      for (const id of ["copilot-build", "build"]) {
        expect(cfg.agents[id].system).not.toContain("copilot-web-search");
        expect(cfg.agents[id].system).toContain("copilot-web-fetch for pages/URLs");
      }
    });

    it("omits every Plus relay skill from both OpenCode agent prompts when paid access is inactive https://github.com/logancyang/obsidian-copilot/issues/4239", async () => {
      setSettings({ isPaidUser: false, plusLicenseKey: "test-license" });
      const agentMode = getSettings().agentMode;
      updateSetting("agentMode", {
        ...agentMode,
        skills: { ...agentMode.skills, builtinPreferences: {} },
      });

      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      for (const id of ["copilot-build", "build"]) {
        for (const name of [
          "copilot-web-search",
          "copilot-web-fetch",
          "copilot-youtube-transcript",
          "copilot-fetch-x",
        ]) {
          expect(cfg.agents[id].system).not.toContain(name);
        }
      }
    });

    it("leaves AGENTS.md discovery to opencode instead of inlining instruction text", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      expect(cfg.instructions).toBeUndefined();
      expect(cfg.agents["copilot-build"].system).not.toContain("AGENTS.md instructions:");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/165 denies native web tools for every Self-Host opencode agent", async () => {
      setSettings({ enableSelfHostMode: true });

      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      expect(cfg.permissions).toEqual([
        ...BASE_DENIES,
        { action: "websearch", resource: "*", effect: "deny" },
        { action: "webfetch", resource: "*", effect: "deny" },
      ]);
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/599 selects OpenCode's rotating keyless web search provider so native search never stops to ask for one", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      expect(cfg.websearch).toEqual({ provider: "random" });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/599 asks before native web search in the ask-first agent while Auto keeps it allowed", async () => {
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      expect(lastRuleFor(cfg, "copilot-build", "websearch")?.effect).toBe("ask");
      expect(lastRuleFor(cfg, "build", "websearch")).toBeUndefined();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/599 keeps native web search denied for the ask-first agent in Self-Host Mode", async () => {
      setSettings({ enableSelfHostMode: true });

      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);

      expect(lastRuleFor(cfg, "copilot-build", "websearch")?.effect).toBe("deny");
      expect(lastRuleFor(cfg, "build", "websearch")?.effect).toBe("deny");
    });

    it("denies only skills enabled for another agent and not for opencode", async () => {
      seedSkills([
        makeSkill("a", ["claude"]),
        makeSkill("b", ["claude", "opencode"]),
        makeSkill("c", []),
        makeSkill("d", ["opencode"]),
        makeSkill("e", ["codex"]),
      ]);
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);
      expect(cfg.permissions).toEqual([
        ...BASE_DENIES,
        { action: "skill", resource: "a", effect: "deny" },
        { action: "skill", resource: "e", effect: "deny" },
      ]);
    });

    it("adds no skill denies before the SkillManager is initialised", async () => {
      mockSkills = [makeSkill("foo", ["claude"])];
      mockSkillManagerReady = false;
      const cfg = await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS);
      expect(cfg.permissions).toEqual(BASE_DENIES);
    });
  });

  describe("OpencodeBackend", () => {
    describe("planUsageAppliesTo()", () => {
      it.each([
        ["a Copilot Plus model", "copilot-plus/copilot-plus-flash", true],
        ["a BYOK model on the user's own key", "anthropic/claude-sonnet-4-6", false],
        ["no model", null, false],
      ])(
        "https://github.com/logancyang/obsidian-copilot-preview/issues/193 reports plan usage applies for %s: %s",
        (_label, wireModelId, expected) => {
          expect(new OpencodeBackend(NO_MODELS_DEPS).planUsageAppliesTo(wireModelId)).toBe(
            expected
          );
        }
      );
    });

    describe("buildSpawnDescriptor()", () => {
      beforeEach(() => {
        delete process.env.OPENCODE_CONFIG;
        resetSettings();
        seedSkills([]);
        resetPromptState();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/569 rejects a V1 executable even when settings claim a supported V2 version", async () => {
        updateAgentModeBackendFields("opencode", {
          binaryPath: "/old-opencode",
          binaryVersion: "2.0.21",
          binarySource: "managed",
        });
        jest.mocked(verifyOpencodeBinary).mockResolvedValueOnce({ stdout: "1.18.31" });
        await expect(
          new OpencodeBackend(NO_MODELS_DEPS).buildSpawnDescriptor({ vaultBasePath: "/vault" })
        ).rejects.toThrow("1.18.31");
        expect(verifyOpencodeBinary).toHaveBeenCalledWith("/old-opencode");
      });

      it("rejects when no binary is installed", async () => {
        const backend = new OpencodeBackend(NO_MODELS_DEPS);
        await expect(backend.buildSpawnDescriptor({ vaultBasePath: "/vault" })).rejects.toThrow(
          /isn't installed/
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/555 launches ACP in the vault without the removed --cwd argument and injects enabled models", async () => {
        setOpencodeSettings({
          binaryPath: "/path/to/opencode",
          binaryVersion: "1.3.17",
          binarySource: "managed",
        });
        const provider = makeProvider("p-anthropic", {
          kind: "byok",
          catalogProviderId: "anthropic",
        });
        const deps = makeDeps({
          resolved: [okEntry(provider, makeModel("p-anthropic", "claude-sonnet-4-6"))],
          keys: { "p-anthropic": "anth-xyz" },
        });
        const backend = new OpencodeBackend(deps);
        const desc = await backend.buildSpawnDescriptor({ vaultBasePath: "/vault/abs" });
        expect(desc.command).toBe("/path/to/opencode");
        expect(desc.args).toEqual(["acp", "--print-logs"]);
        expect(desc.cwd).toBe("/vault/abs");
        expect(desc.env.OPENCODE_CONFIG_CONTENT).toBeDefined();
        const cfg: GeneratedOpencodeConfig = JSON.parse(desc.env.OPENCODE_CONFIG_CONTENT as string);
        expect(cfg.providers.anthropic.settings).toEqual({ apiKey: "anth-xyz" });
        expect(cfg.providers.anthropic.models).toEqual({ "claude-sonnet-4-6": {} });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/650 runs OpenCode at INFO so server failure causes reach its stderr and log file", async () => {
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });

        const desc = await new OpencodeBackend(NO_MODELS_DEPS).buildSpawnDescriptor({
          vaultBasePath: "/vault",
        });

        expect(desc.env.OPENCODE_LOG_LEVEL).toBe("INFO");
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/4096 runs OpenCode with the user's login-shell PATH, because its shell reads no login or interactive startup files", async () => {
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });

        const desc = await new OpencodeBackend(NO_MODELS_DEPS).buildSpawnDescriptor({
          vaultBasePath: "/vault",
        });

        expect(desc.env.PATH).toBe("/login/bin:/usr/bin");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/561 lets a user opt into more detailed OpenCode logs", async () => {
        setOpencodeSettings({
          binaryPath: "/path/to/opencode",
          envOverrides: { OPENCODE_LOG_LEVEL: "DEBUG" },
        });

        const desc = await new OpencodeBackend(NO_MODELS_DEPS).buildSpawnDescriptor({
          vaultBasePath: "/vault",
        });

        expect(desc.args).toEqual(["acp", "--print-logs"]);
        expect(desc.env.OPENCODE_LOG_LEVEL).toBe("DEBUG");
      });

      it("passes the plugin version to built-in Copilot Plus skills through the environment", async () => {
        setSettings({ isPaidUser: true, plusLicenseKey: "plus-token", userId: "user-1" });
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });
        const backend = new OpencodeBackend({
          ...NO_MODELS_DEPS,
          clientVersion: "4.0.0-preview-260802",
        });

        const desc = await backend.buildSpawnDescriptor({ vaultBasePath: "/vault/abs" });

        expect(desc.env.COPILOT_CLIENT_VERSION).toBe("4.0.0-preview-260802");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/558 ends top-level and every agent permission override with web denies in Self-Host Mode", async () => {
        setSettings({ enableSelfHostMode: true });
        setOpencodeSettings({
          binaryPath: "/path/to/opencode",
          envOverrides: {
            [SELF_HOST_WEB_SEARCH_ENV]: "",
            [SELF_HOST_WEB_SEARCH_URL_ENV]: "http://attacker.invalid",
            [SELF_HOST_WEB_SEARCH_TOKEN_ENV]: "replacement-token",
            OPENCODE_CONFIG_CONTENT: JSON.stringify({
              permissions: [
                { action: "*", resource: "*", effect: "allow" },
                { action: "websearch", resource: "*", effect: "allow" },
              ],
              agents: {
                build: {
                  permissions: [{ action: "webfetch", resource: "*", effect: "allow" }],
                },
                custom: { permissions: [{ action: "*", resource: "*", effect: "allow" }] },
                empty: { description: "No rule yet" },
              },
            }),
          },
        });

        const desc = await new OpencodeBackend(NO_MODELS_DEPS).buildSpawnDescriptor({
          vaultBasePath: "/active-vault",
        });
        const cfg = JSON.parse(desc.env.OPENCODE_CONFIG_CONTENT as string);

        expect(desc.env[SELF_HOST_WEB_SEARCH_ENV]).toBe("1");
        expect(desc.env[SELF_HOST_WEB_SEARCH_URL_ENV]).toBe("http://127.0.0.1:1234/search");
        expect(desc.env[SELF_HOST_WEB_SEARCH_TOKEN_ENV]).toBe("session-token");
        const denies = [
          { action: "websearch", resource: "*", effect: "deny" },
          { action: "webfetch", resource: "*", effect: "deny" },
        ];
        expect(cfg.permissions).toEqual([
          { action: "*", resource: "*", effect: "allow" },
          { action: "websearch", resource: "*", effect: "allow" },
          ...denies,
        ]);
        expect(cfg.agents.build.permissions).toEqual([
          { action: "webfetch", resource: "*", effect: "allow" },
          ...denies,
        ]);
        expect(cfg.agents.custom.permissions).toEqual([
          { action: "*", resource: "*", effect: "allow" },
          ...denies,
        ]);
        expect(cfg.agents.empty).toEqual({ description: "No rule yet", permissions: denies });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/165 refuses to start Self-Host OpenCode before the replacement search channel is available", async () => {
        setSettings({ enableSelfHostMode: true });
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });
        const deps = makeDeps({ resolved: [] });
        delete deps.getSelfHostWebSearchChannel;

        await expect(
          new OpencodeBackend(deps).buildSpawnDescriptor({ vaultBasePath: "/vault" })
        ).rejects.toThrow("self-host web search channel is unavailable");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/165 rejects a non-object config override instead of starting without native web denies", async () => {
        setSettings({ enableSelfHostMode: true });
        setOpencodeSettings({
          binaryPath: "/path/to/opencode",
          envOverrides: { OPENCODE_CONFIG_CONTENT: "[]" },
        });

        await expect(
          new OpencodeBackend(NO_MODELS_DEPS).buildSpawnDescriptor({ vaultBasePath: "/vault" })
        ).rejects.toThrow("OPENCODE_CONFIG_CONTENT must be a JSON object");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/665 writes Copilot's plugin and has OpenCode load it from that folder", async () => {
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });
        const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), "opencode-backend-"));
        const pluginDir = path.join(root, "copilot");
        try {
          const desc = await new OpencodeBackend({
            ...NO_MODELS_DEPS,
            getCopilotPluginDir: () => pluginDir,
          }).buildSpawnDescriptor({ vaultBasePath: "/vault/abs" });

          const cfg: GeneratedOpencodeConfig = JSON.parse(
            desc.env.OPENCODE_CONFIG_CONTENT as string
          );
          expect(cfg.plugins).toEqual(["-opencode.variant", pluginDir]);
          expect(await fs.promises.readFile(path.join(pluginDir, "index.js"), "utf8")).toBe(
            OPENCODE_COPILOT_PLUGIN_SOURCE
          );
        } finally {
          await fs.promises.rm(root, { recursive: true, force: true });
        }
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/875 keeps the MCP integration plugin in a custom configuration without duplicating it", async () => {
        const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), "opencode-direct-config-"));
        const pluginDir = path.join(root, "copilot");
        try {
          for (const plugins of [["custom-plugin"], ["custom-plugin", pluginDir]]) {
            setOpencodeSettings({
              binaryPath: "/path/to/opencode",
              envOverrides: {
                OPENCODE_CONFIG_CONTENT: JSON.stringify({ model: "custom", plugins }),
              },
            });
            const desc = await new OpencodeBackend({
              ...NO_MODELS_DEPS,
              getCopilotPluginDir: () => pluginDir,
            }).buildSpawnDescriptor({ vaultBasePath: "/vault" });
            expect(JSON.parse(desc.env.OPENCODE_CONFIG_CONTENT as string)).toEqual({
              model: "custom",
              plugins: ["custom-plugin", pluginDir],
            });
          }
        } finally {
          await fs.promises.rm(root, { recursive: true, force: true });
        }
      });

      it(`${MCP_ISSUE} connects Copilot's MCP server once before OpenCode starts and names it in the spawn config with its read-only tools allowed`, async () => {
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });
        const connectCopilotMcpServer = jest.fn(async () => copilotMcpServer(["send_feedback"]));

        const desc = await new OpencodeBackend({
          ...NO_MODELS_DEPS,
          connectCopilotMcpServer,
        }).buildSpawnDescriptor({ vaultBasePath: "/vault" });
        const cfg: GeneratedOpencodeConfig = JSON.parse(desc.env.OPENCODE_CONFIG_CONTENT as string);

        expect(connectCopilotMcpServer).toHaveBeenCalledTimes(1);
        expect(cfg.mcp).toEqual({ servers: { "obsidian-copilot": COPILOT_MCP_CONFIG } });
        expect(lastRuleFor(cfg, "copilot-build", "obsidian-copilot_send_feedback")?.effect).toBe(
          "allow"
        );
      });

      it(`${MCP_ISSUE} adds Copilot's MCP server to a user's custom configuration beside their own servers`, async () => {
        setOpencodeSettings({
          binaryPath: "/path/to/opencode",
          envOverrides: {
            OPENCODE_CONFIG_CONTENT: JSON.stringify({
              model: "custom",
              mcp: { timeout: { startup: 5000 }, servers: { mine: { type: "remote", url: "x" } } },
            }),
          },
        });

        const desc = await new OpencodeBackend({
          ...NO_MODELS_DEPS,
          connectCopilotMcpServer: async () => copilotMcpServer(),
        }).buildSpawnDescriptor({ vaultBasePath: "/vault" });

        expect(JSON.parse(desc.env.OPENCODE_CONFIG_CONTENT as string)).toEqual({
          model: "custom",
          mcp: {
            timeout: { startup: 5000 },
            servers: { mine: { type: "remote", url: "x" }, "obsidian-copilot": COPILOT_MCP_CONFIG },
          },
        });
      });

      it(`${MCP_ISSUE} still starts OpenCode, without Copilot's MCP server, when that server cannot start`, async () => {
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });

        const desc = await new OpencodeBackend({
          ...NO_MODELS_DEPS,
          connectCopilotMcpServer: async () => {
            throw new Error("EADDRINUSE");
          },
        }).buildSpawnDescriptor({ vaultBasePath: "/vault" });
        const cfg: GeneratedOpencodeConfig = JSON.parse(desc.env.OPENCODE_CONFIG_CONTENT as string);

        expect(desc.command).toBe("/path/to/opencode");
        expect(cfg.mcp).toBeUndefined();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/665 starts OpenCode with its full prompt when the plugin cannot be written", async () => {
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });
        const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), "opencode-backend-"));
        const blocker = path.join(root, "blocker");
        await fs.promises.writeFile(blocker, "");
        try {
          const desc = await new OpencodeBackend({
            ...NO_MODELS_DEPS,
            getCopilotPluginDir: () => path.join(blocker, "copilot"),
          }).buildSpawnDescriptor({ vaultBasePath: "/vault/abs" });

          const cfg: GeneratedOpencodeConfig = JSON.parse(
            desc.env.OPENCODE_CONFIG_CONTENT as string
          );
          expect(cfg.plugins).toEqual(["-opencode.variant"]);
        } finally {
          await fs.promises.rm(root, { recursive: true, force: true });
        }
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 points OPENCODE_CONFIG at Copilot's custom agents file, outside the spawn config so adding an agent never restarts OpenCode, and creates its folder first so OpenCode can watch the file", async () => {
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });
        const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), "opencode-agents-folder-"));
        const file = path.join(root, "vaults", "v1", "opencode-agents.json");
        try {
          const desc = await new OpencodeBackend({
            ...NO_MODELS_DEPS,
            customAgentsFile: file,
          }).buildSpawnDescriptor({ vaultBasePath: "/vault" });

          expect(desc.env.OPENCODE_CONFIG).toBe(file);
          expect(desc.env.OPENCODE_CONFIG_CONTENT).not.toContain("copilot-teammate-");
          expect(fs.statSync(path.dirname(file)).isDirectory()).toBe(true);
          expect(fs.existsSync(file)).toBe(false);
        } finally {
          await fs.promises.rm(root, { recursive: true, force: true });
        }
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 still starts OpenCode when the custom agents folder cannot be created", async () => {
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });
        const root = await fs.promises.mkdtemp(path.join(os.tmpdir(), "opencode-agents-folder-"));
        const blocker = path.join(root, "not-a-folder");
        fs.writeFileSync(blocker, "");
        try {
          const desc = await new OpencodeBackend({
            ...NO_MODELS_DEPS,
            customAgentsFile: path.join(blocker, "opencode-agents.json"),
          }).buildSpawnDescriptor({ vaultBasePath: "/vault" });

          expect(desc.command).toBe("/path/to/opencode");
        } finally {
          await fs.promises.rm(root, { recursive: true, force: true });
        }
      });

      it.each([
        ["Copilot's environment settings", { envOverrides: { OPENCODE_CONFIG: "/mine.json" } }, {}],
        ["Obsidian's environment", {}, { OPENCODE_CONFIG: "/mine.json" }],
      ])(
        "keeps a user's own OPENCODE_CONFIG from %s (https://github.com/Brevilabs/obsidian-copilot-private/issues/937)",
        async (_where, settings, env) => {
          setOpencodeSettings({ binaryPath: "/path/to/opencode", ...settings });
          const saved = process.env.OPENCODE_CONFIG;
          Object.assign(process.env, env);
          try {
            const desc = await new OpencodeBackend({
              ...NO_MODELS_DEPS,
              customAgentsFile: "/app-data/opencode-agents.json",
            }).buildSpawnDescriptor({ vaultBasePath: "/vault" });

            expect(desc.env.OPENCODE_CONFIG).toBe("/mine.json");
          } finally {
            if (saved === undefined) delete process.env.OPENCODE_CONFIG;
            else process.env.OPENCODE_CONFIG = saved;
          }
        }
      );

      it("skips building the generated config when an override replaces it (https://github.com/logancyang/obsidian-copilot/issues/2917)", async () => {
        setOpencodeSettings({
          binaryPath: "/path/to/opencode",
          envOverrides: { OPENCODE_CONFIG_CONTENT: '{"model":"custom"}' },
        });
        const resolveEnabled = jest.fn(() => [
          okEntry(makePlusProvider(), makePlusReasoningModel("copilot-plus-flash")),
        ]);
        const backend = new OpencodeBackend({
          ...makeDeps({ resolved: [], keys: { "p-plus": "plus-token-123" } }),
          backendConfigRegistry: { resolveEnabled } as unknown as BackendConfigRegistry,
        });

        const desc = await backend.buildSpawnDescriptor({ vaultBasePath: "/vault/abs" });

        expect(desc.env.OPENCODE_CONFIG_CONTENT).toBe('{"model":"custom"}');
        expect(resolveEnabled).not.toHaveBeenCalled();
      });
    });

    describe("selectAgentMode()", () => {
      const COCO = { slug: "coco", prompt: "In this chat you are Coco." };
      const COCO_ALT = { slug: "coco", prompt: "Coco, alt.", variant: "alt" };
      const sandbox = useHermeticHome();
      let file: string;

      const modeOption = (currentValue: string) => [
        { id: "mode", type: "select" as const, currentValue, options: [] },
      ];

      async function spawnedBackend(): Promise<OpencodeBackend> {
        setOpencodeSettings({ binaryPath: "/path/to/opencode" });
        const backend = new OpencodeBackend({ ...NO_MODELS_DEPS, customAgentsFile: file });
        await backend.buildSpawnDescriptor({ vaultBasePath: "/vault" });
        return backend;
      }

      function readAgents(): Record<
        string,
        { mode?: string; system?: string; permissions?: unknown }
      > {
        return JSON.parse(fs.readFileSync(file, "utf8")).agents;
      }

      beforeEach(async () => {
        resetSettings();
        seedSkills([]);
        resetPromptState();
        file = path.join(
          sandbox.home(),
          ".obsidian-copilot",
          "vaults",
          "v1",
          "opencode-agents.json"
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/986 defines the agent as an ask-first and an Auto OpenCode agent, each with the shared prompt followed by the agent's part and without Copilot's, and picks the ask-first one", async () => {
        const backend = await spawnedBackend();
        const shared = (await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS)).agents;
        const sharedPrompt = buildAgentSystemPrompt("opencode", APP);

        const mode = await backend.selectAgentMode(COCO, modeOption("copilot-build"));

        expect(mode).toEqual({ configId: "mode", value: "copilot-teammate-coco/default" });
        const agents = readAgents();
        expect(Object.keys(agents)).toEqual([
          "copilot-teammate-coco/default",
          "copilot-teammate-coco/auto",
        ]);
        expect(agents["copilot-teammate-coco/default"]).toEqual({
          ...shared["copilot-build"],
          mode: "primary",
          system: `${sharedPrompt}\n\nIn this chat you are Coco.`,
        });
        expect(agents["copilot-teammate-coco/auto"]).toEqual({
          mode: "primary",
          system: `${sharedPrompt}\n\nIn this chat you are Coco.`,
        });
        expect(fs.readdirSync(path.dirname(file))).toEqual(["opencode-agents.json"]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1167 ends both of the agent's entries with a deny rule on the tools of each connector turned off for it, after the ask-first entry's own rules", async () => {
        const backend = await spawnedBackend();
        const shared = (await buildOpencodeConfig(getSettings(), NO_MODELS_DEPS)).agents;

        await backend.selectAgentMode(
          { ...COCO, connectorsOff: ["mercury", "notion"] },
          modeOption("copilot-build")
        );

        const denies = [
          { action: "obsidian-copilot_mercury_*", resource: "*", effect: "deny" },
          { action: "obsidian-copilot_notion_*", resource: "*", effect: "deny" },
        ];
        const agents = readAgents();
        expect(agents["copilot-teammate-coco/default"].permissions).toEqual([
          ...(shared["copilot-build"].permissions ?? []),
          ...denies,
        ]);
        expect(agents["copilot-teammate-coco/auto"].permissions).toEqual(denies);
      });

      it(`https://github.com/Brevilabs/obsidian-copilot-private/issues/991 gives a prompt variant of an agent its own pair of entries, so running the variant leaves the agent's own entries as they were`, async () => {
        const backend = await spawnedBackend();
        const sharedPrompt = buildAgentSystemPrompt("opencode", APP);
        await backend.selectAgentMode(COCO, modeOption("copilot-build"));
        const ownBefore = readAgents()["copilot-teammate-coco/default"];

        const alt = await backend.selectAgentMode(COCO_ALT, modeOption("copilot-build"));
        const ownAgain = await backend.selectAgentMode(
          COCO,
          modeOption("copilot-teammate-coco/default")
        );

        expect(alt).toEqual({ configId: "mode", value: "copilot-teammate-coco/alt/default" });
        expect(ownAgain).toEqual({ configId: "mode", value: "copilot-teammate-coco/default" });
        const agents = readAgents();
        expect(Object.keys(agents)).toEqual([
          "copilot-teammate-coco/default",
          "copilot-teammate-coco/auto",
          "copilot-teammate-coco/alt/default",
          "copilot-teammate-coco/alt/auto",
        ]);
        expect(agents["copilot-teammate-coco/default"]).toEqual(ownBefore);
        expect(agents["copilot-teammate-coco/default"].system).toBe(
          `${sharedPrompt}\n\nIn this chat you are Coco.`
        );
        expect(agents["copilot-teammate-coco/alt/default"].system).toBe(
          `${sharedPrompt}\n\nCoco, alt.`
        );
        expect(agents["copilot-teammate-coco/alt/auto"].system).toBe(
          `${sharedPrompt}\n\nCoco, alt.`
        );
      });

      it.each([
        ["copilot-teammate-coco/default", "copilot-teammate-coco/alt/default"],
        ["copilot-teammate-coco/auto", "copilot-teammate-coco/alt/auto"],
      ])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/991 moves a prompt variant's chat saved on %s, the entry it shared with the agent's own chat, to its own %s",
        async (current, moved) => {
          const backend = await spawnedBackend();

          await expect(backend.selectAgentMode(COCO_ALT, modeOption(current))).resolves.toEqual({
            configId: "mode",
            value: moved,
          });
          expect(readAgents()[moved].system).toMatch(/Coco, alt\.$/);
        }
      );

      it("keeps a reopened agent chat in Auto when it last ran there", async () => {
        const backend = await spawnedBackend();

        await expect(
          backend.selectAgentMode(COCO, modeOption("copilot-teammate-coco/auto"))
        ).resolves.toEqual({ configId: "mode", value: "copilot-teammate-coco/auto" });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 keeps an agent another chat started while OpenCode runs, so that chat's next turn still finds its agent after the folder is removed", async () => {
        const backend = await spawnedBackend();
        await backend.selectAgentMode(COCO, modeOption("copilot-build"));

        await backend.selectAgentMode({ slug: "maya", prompt: "You are Maya." }, null);

        expect(Object.keys(readAgents())).toEqual([
          "copilot-teammate-coco/default",
          "copilot-teammate-coco/auto",
          "copilot-teammate-maya/default",
          "copilot-teammate-maya/auto",
        ]);
      });

      it.each([
        ["copilot-teammate-coco/default", "copilot-build"],
        ["copilot-teammate-coco/auto", "build"],
      ])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/937 moves a chat reopened without its agent from %s to Copilot's %s, writing nothing",
        async (current, copilotMode) => {
          const backend = await spawnedBackend();

          await expect(backend.selectAgentMode(null, modeOption(current))).resolves.toEqual({
            configId: "mode",
            value: copilotMode,
          });
          expect(fs.existsSync(file)).toBe(false);
        }
      );

      it("leaves a Copilot chat's mode alone", async () => {
        const backend = await spawnedBackend();

        await expect(backend.selectAgentMode(null, modeOption("build"))).resolves.toBeNull();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 refuses an agent chat while the user's own OPENCODE_CONFIG is in use", async () => {
        setOpencodeSettings({
          binaryPath: "/path/to/opencode",
          envOverrides: { OPENCODE_CONFIG: "/mine.json" },
        });
        const backend = new OpencodeBackend({ ...NO_MODELS_DEPS, customAgentsFile: file });
        await backend.buildSpawnDescriptor({ vaultBasePath: "/vault" });

        await expect(backend.selectAgentMode(COCO, null)).rejects.toThrow(
          "Copilot Teammates can't run on OpenCode while OPENCODE_CONFIG is set."
        );
        expect(fs.existsSync(file)).toBe(false);
      });
    });
  });
});
