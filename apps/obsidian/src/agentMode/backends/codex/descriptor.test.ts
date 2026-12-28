import { codexAuth } from "./codexAuth";
import type { App, PluginManifest } from "obsidian";
import { getSettings, setSettings, type CopilotSettings } from "@/settings/model";
import { detectBinary } from "@/utils/detectBinary";
import { resolveCodexAcpBinary } from "./codexBinaryResolver";
import { CODEX_PINNED_VERSION } from "./codexArchive";
import { CodexBackendDescriptor, detectCodexAcpPath, getCodexBinaryManager } from "./descriptor";
import { isSupportedCodexAcpPath, inspectCodexAcpPackage, CODEX_MIN_VERSION } from "./codexVersion";

jest.mock("@/utils/detectBinary", () => ({ detectBinary: jest.fn() }));
jest.mock("./codexBinaryResolver", () => ({
  codexAcpSearchDirs: jest.fn(),
  resolveCodexAcpBinary: jest.fn(),
}));
jest.mock("./codexVersion", () => ({
  ...jest.requireActual("./codexVersion"),
  isSupportedCodexAcpPath: jest.fn(),
  inspectCodexAcpPackage: jest.fn(),
}));

const mockedDetectBinary = jest.mocked(detectBinary);
const mockedResolveCodexAcpBinary = jest.mocked(resolveCodexAcpBinary);
const mockedIsSupportedCodexAcpPath = jest.mocked(isSupportedCodexAcpPath);
import { translateBackendState } from "@/agentMode/session/translateBackendState";
import type {
  BackendConfigOption,
  PermissionOption,
  RawModelState,
} from "@/agentMode/session/types";

const ADVERTISED_CATALOG: RawModelState = {
  currentModelId: "gpt-5.6-sol[high]",
  availableModels: [
    ...["low", "medium", "high", "xhigh", "max", "ultra"].map((effort) => ({
      modelId: `gpt-5.6-sol[${effort}]`,
      name: `GPT-5.6-Sol (${effort})`,
      description: `Latest frontier agentic coding model. Reasoning depth: ${effort}`,
    })),
    ...["low", "medium", "high", "xhigh"].map((effort) => ({
      modelId: `gpt-5.5[${effort}]`,
      name: `GPT-5.5 (${effort})`,
      description: `Frontier model for complex coding. Reasoning depth: ${effort}`,
    })),
  ],
};

const ADVERTISED_CONFIG_OPTIONS: BackendConfigOption[] = [
  {
    id: "model",
    type: "select",
    category: "model",
    name: "Model",
    currentValue: "gpt-5.6-sol",
    options: [
      {
        value: "gpt-5.6-sol",
        name: "GPT-5.6-Sol",
        description: "Latest frontier agentic coding model.",
      },
      { value: "gpt-5.5", name: "GPT-5.5", description: "Frontier model for complex coding." },
    ],
  },
];
const mockedResolveSupportedPackage = jest.mocked(inspectCodexAcpPackage);
const app = {} as App;
const manifest = { id: "copilot", version: "1.0.0" } as PluginManifest;

function settingsWithCodex(codex: Record<string, unknown>): CopilotSettings {
  return {
    agentMode: { backends: { codex } },
  } as unknown as CopilotSettings;
}

describe("descriptor", () => {
  describe("detectCodexAcpPath()", () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/2916 returns a supported adapter from the known locations", async () => {
      mockedResolveCodexAcpBinary.mockReturnValue("/known/codex-acp");

      await expect(detectCodexAcpPath()).resolves.toBe("/known/codex-acp");
      expect(mockedResolveCodexAcpBinary.mock.calls[0]?.[1]).toBe(mockedIsSupportedCodexAcpPath);
      expect(mockedDetectBinary).not.toHaveBeenCalled();
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/2916 accepts a supported adapter from a custom directory on PATH", async () => {
      const customPath = "/custom/npm/bin/codex-acp";
      mockedResolveCodexAcpBinary.mockReturnValue(null);
      mockedDetectBinary.mockResolvedValue(customPath);
      mockedIsSupportedCodexAcpPath.mockImplementation((candidate) => candidate === customPath);

      await expect(detectCodexAcpPath()).resolves.toBe(customPath);
      expect(mockedIsSupportedCodexAcpPath).toHaveBeenCalledWith(customPath);
    });

    it("https://github.com/logancyang/obsidian-copilot/issues/2916 rejects an unsupported adapter found on PATH", async () => {
      mockedResolveCodexAcpBinary.mockReturnValue(null);
      mockedDetectBinary.mockResolvedValue("/custom/npm/bin/codex-acp");
      mockedIsSupportedCodexAcpPath.mockReturnValue(false);

      await expect(detectCodexAcpPath()).resolves.toBeNull();
    });
  });

  describe("CodexBackendDescriptor", () => {
    describe("promptFallbackTitle()", () => {
      it("matches the Codex fallback across text blocks, ignoring images and whitespace (https://github.com/Brevilabs/obsidian-copilot-private/issues/714)", () => {
        expect(
          CodexBackendDescriptor.promptFallbackTitle?.([
            { type: "text", text: "  Review\n  this " },
            { type: "image", mimeType: "image/png", data: "aGVsbG8=" },
            { type: "text", text: "diagram" },
          ])
        ).toBe("Review this diagram");
      });

      it("leaves a textless message without a fallback so the first text prompt can supply it (https://github.com/Brevilabs/obsidian-copilot-private/issues/714)", () => {
        expect(
          CodexBackendDescriptor.promptFallbackTitle?.([{ type: "text", text: " " }])
        ).toBeUndefined();
      });

      it("matches the 256-character Codex cutoff without splitting an emoji (https://github.com/Brevilabs/obsidian-copilot-private/issues/714)", () => {
        const prefix = "a".repeat(253);
        const text = prefix + " 🌱";
        expect(CodexBackendDescriptor.promptFallbackTitle?.([{ type: "text", text }])).toBe(text);
        expect(
          CodexBackendDescriptor.promptFallbackTitle?.([{ type: "text", text: text + "!" }])
        ).toBe(prefix + "…");
      });
    });

    describe("wire", () => {
      it.each([
        ["gpt-5.6-sol[low]", "gpt-5.6-sol", "low"],
        ["gpt-5.6-sol[max]", "gpt-5.6-sol", "max"],
        ["gpt-5.6-sol[ultra]", "gpt-5.6-sol", "ultra"],
        ["gpt-5.3-codex-spark[xhigh]", "gpt-5.3-codex-spark", "xhigh"],
      ])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/219 decodes %s into its base model and effort",
        (wireId, baseModelId, effort) => {
          expect(CodexBackendDescriptor.wire.decode(wireId)).toEqual({
            selection: { baseModelId, effort },
            provider: null,
          });
        }
      );

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/219 decodes an effort level the plugin has never seen, so a new CLI release needs no change", () => {
        expect(CodexBackendDescriptor.wire.decode("gpt-6[hyper]").selection).toEqual({
          baseModelId: "gpt-6",
          effort: "hyper",
        });
      });

      it.each(["gpt-5.6-sol", ""])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/219 reports %p as an effortless base model",
        (wireId) => {
          expect(CodexBackendDescriptor.wire.decode(wireId)).toEqual({
            selection: { baseModelId: wireId, effort: null },
            provider: null,
          });
        }
      );

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/219 encodes a selection back into the bracketed form codex accepts", () => {
        expect(
          CodexBackendDescriptor.wire.encode({ baseModelId: "gpt-5.6-sol", effort: "ultra" })
        ).toBe("gpt-5.6-sol[ultra]");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/219 collapses the advertised cross-product into one entry per base model", () => {
        const state = translateBackendState(
          { models: ADVERTISED_CATALOG, modes: null, configOptions: null },
          CodexBackendDescriptor
        );

        expect(state.model?.availableModels).toEqual([
          expect.objectContaining({ baseModelId: "gpt-5.6-sol", name: "GPT-5.6-Sol" }),
          expect.objectContaining({ baseModelId: "gpt-5.5", name: "GPT-5.5" }),
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/219 offers each base model only the effort levels the CLI advertises for it", () => {
        const state = translateBackendState(
          { models: ADVERTISED_CATALOG, modes: null, configOptions: null },
          CodexBackendDescriptor
        );
        const efforts = (baseModelId: string) =>
          state.model?.availableModels
            .find((e) => e.baseModelId === baseModelId)
            ?.effortOptions.map((o) => o.value);

        expect(efforts("gpt-5.6-sol")).toEqual(["low", "medium", "high", "xhigh", "max", "ultra"]);
        expect(efforts("gpt-5.5")).toEqual(["low", "medium", "high", "xhigh"]);
      });

      it("describes a collapsed row with the base model's blurb, not the first variant's (https://github.com/Brevilabs/obsidian-copilot-private/issues/219)", () => {
        const state = translateBackendState(
          { models: ADVERTISED_CATALOG, modes: null, configOptions: ADVERTISED_CONFIG_OPTIONS },
          CodexBackendDescriptor
        );

        expect(
          state.model?.availableModels.find((e) => e.baseModelId === "gpt-5.6-sol")?.description
        ).toBe("Latest frontier agentic coding model.");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/219 reports the agent's active model and effort as the current selection", () => {
        const state = translateBackendState(
          { models: ADVERTISED_CATALOG, modes: null, configOptions: null },
          CodexBackendDescriptor
        );

        expect(state.model?.current).toEqual({ baseModelId: "gpt-5.6-sol", effort: "high" });
      });
    });

    describe("prefetchEffortCatalog()", () => {
      it("discovers inactive model effort and restores the probe model https://github.com/Brevilabs/obsidian-copilot-private/issues/550", async () => {
        const effortOptions = [{ value: "high", label: "high" }];
        const setSessionConfigOption = jest.fn(async () => ({
          model: { availableModels: [{ baseModelId: "other", effortOptions }] },
          mode: null,
        }));
        const result = await CodexBackendDescriptor.prefetchEffortCatalog!({
          proc: {
            setSessionConfigOption,
          } as unknown as import("@/agentMode/session/types").BackendProcess,
          sessionId: "probe",
          modelState: {
            current: { baseModelId: "original", effort: "high" },
            availableModels: [],
            apply: { kind: "setConfigOption", configId: "model" },
          },
          enabledModels: [{ baseModelId: "other", name: "Other", credentialState: "ok" }],
          isAborted: () => false,
        });
        expect(result).toEqual({ other: effortOptions });
        expect(setSessionConfigOption.mock.calls).toEqual([
          [{ sessionId: "probe", configId: "model", value: "other" }],
          [{ sessionId: "probe", configId: "model", value: "original" }],
        ]);
      });
    });

    describe("applySelection()", () => {
      function stateFor(modelId: string, efforts: string[]) {
        return translateBackendState(
          {
            models: null,
            modes: null,
            configOptions: [
              ...ADVERTISED_CONFIG_OPTIONS.map((option) =>
                option.type === "select" ? { ...option, currentValue: modelId } : option
              ),
              {
                id: "reasoning_effort",
                category: "thought_level",
                type: "select",
                name: "Effort",
                currentValue: efforts[0],
                options: efforts.map((value) => ({ value, name: value })),
              },
            ],
          },
          CodexBackendDescriptor
        );
      }

      it("switches the bare model before applying effort from its refreshed catalog https://github.com/Brevilabs/obsidian-copilot-private/issues/550", async () => {
        let state = stateFor("gpt-5.6-sol", ["low", "ultra"]);
        const applyModelWireId = jest.fn(async () => {
          state = stateFor("gpt-5.5", ["medium", "high"]);
        });
        const setConfigOption = jest.fn();
        await CodexBackendDescriptor.applySelection(
          { getState: () => state, applyModelWireId, setConfigOption },
          { baseModelId: "gpt-5.5", effort: "ultra" }
        );
        expect(applyModelWireId).toHaveBeenCalledWith("gpt-5.5");
        expect(setConfigOption).toHaveBeenCalledWith("reasoning_effort", "medium");
      });

      it.each([null, "removed", "high"])(
        "resolves saved effort %p from the current model without switching models https://github.com/Brevilabs/obsidian-copilot-private/issues/550",
        async (effort) => {
          const state = stateFor("gpt-5.6-sol", ["low", "high"]);
          const applyModelWireId = jest.fn();
          const setConfigOption = jest.fn();
          await CodexBackendDescriptor.applySelection(
            { getState: () => state, applyModelWireId, setConfigOption },
            { baseModelId: "gpt-5.6-sol", effort }
          );
          expect(applyModelWireId).not.toHaveBeenCalled();
          expect(setConfigOption).toHaveBeenCalledWith(
            "reasoning_effort",
            effort === "high" ? "high" : "low"
          );
        }
      );

      it("leaves effort unset when the selected model advertises no effort option https://github.com/Brevilabs/obsidian-copilot-private/issues/550", async () => {
        const state = translateBackendState(
          { models: null, modes: null, configOptions: ADVERTISED_CONFIG_OPTIONS },
          CodexBackendDescriptor
        );
        const applyModelWireId = jest.fn();
        const setConfigOption = jest.fn();
        await CodexBackendDescriptor.applySelection(
          { getState: () => state, applyModelWireId, setConfigOption },
          { baseModelId: "gpt-5.6-sol", effort: "high" }
        );
        expect(setConfigOption).not.toHaveBeenCalled();
      });
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/379 exposes the configured Codex browser sign-in capability", () => {
      expect(CodexBackendDescriptor.auth).toBe(codexAuth);
    });
    describe("initialEnabledModels()", () => {
      it("turns on only the newest model of each Codex model line", () => {
        const models = [
          { baseModelId: "gpt-6.2-astra", name: "GPT-6.2-Astra" },
          { baseModelId: "gpt-6-astra", name: "GPT-6-Astra" },
          { baseModelId: "gpt-6-luna", name: "GPT-6-Luna" },
        ];
        expect(CodexBackendDescriptor.initialEnabledModels(models)).toEqual([
          "gpt-6.2-astra",
          "gpt-6-luna",
        ]);
      });
    });

    describe("normalizeModelName()", () => {
      it("upper-cases the GPT prefix of a model name", () => {
        expect(CodexBackendDescriptor.normalizeModelName!("gpt-5.5")).toBe("GPT-5.5");
      });
    });
    describe("getResolvedBinaryPath()", () => {
      it("returns the configured adapter path, or null when none is configured", () => {
        expect(
          CodexBackendDescriptor.getResolvedBinaryPath!(
            settingsWithCodex({ binaryPath: "/codex/index.js" })
          )
        ).toBe("/codex/index.js");
        expect(CodexBackendDescriptor.getResolvedBinaryPath!(settingsWithCodex({}))).toBeNull();
      });
    });
    describe("getInstallState()", () => {
      it.each(["managed", "custom"] as const)(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/535 reports below-minimum %s runtime as incompatible",
        (source) => {
          mockedResolveSupportedPackage.mockReturnValue({
            entryPath: "/codex/index.js",
            kind: "npm",
            version: "0.0.44",
            runtimeVersion: "0.0.44",
          });
          expect(
            CodexBackendDescriptor.getInstallState(
              settingsWithCodex({
                binaryPath: "/codex/index.js",
                binarySource: source,
                binaryVersion: CODEX_PINNED_VERSION,
              })
            )
          ).toMatchObject({
            kind: "incompatible",
            source,
            currentVersion: "0.0.44",
            minVersion: CODEX_MIN_VERSION,
          });
        }
      );
      it.each([
        ["ENOENT", "absent"],
        ["EINVAL", "error"],
      ])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/535 classifies %s inspection failure as %s",
        (code, kind) => {
          mockedResolveSupportedPackage.mockImplementation(() => {
            throw Object.assign(new Error("Invalid package"), { code });
          });
          expect(
            CodexBackendDescriptor.getInstallState(
              settingsWithCodex({ binaryPath: "/codex/index.js" })
            ).kind
          ).toBe(kind);
        }
      );
      it.each([
        ["legacy path", {}, "2.0.0", { kind: "ready", source: "custom" }],
        [
          "managed revised bundle",
          { binarySource: "managed", binaryVersion: "2.0.0-r1" },
          "2.0.0-r1",
          { kind: "ready", source: "managed" },
        ],
      ])(
        "https://github.com/Brevilabs/obsidian-copilot-private/issues/530 keeps a supported %s runnable by ownership",
        (_label, fields, actualVersion, expected) => {
          mockedResolveSupportedPackage.mockReturnValue({
            entryPath: "/codex/index.js",
            kind: "npm",
            version: actualVersion,
            runtimeVersion: actualVersion.replace(/-r\d+$/, ""),
          });

          expect(
            CodexBackendDescriptor.getInstallState(
              settingsWithCodex({ binaryPath: "/codex/index.js", ...fields })
            )
          ).toMatchObject(expected);
        }
      );
    });

    describe("subscribeInstallState()", () => {
      it.each(["binaryPath", "binaryVersion", "binarySource"] as const)(
        "publishes install-state changes when %s changes",
        (field) => {
          const original = getSettings().agentMode;
          const listener = jest.fn();
          const unsubscribe = CodexBackendDescriptor.subscribeInstallState(listener);
          try {
            setSettings((current) => ({
              agentMode: {
                ...current.agentMode,
                backends: {
                  ...current.agentMode.backends,
                  codex: { ...current.agentMode.backends?.codex, [field]: "changed" },
                },
              },
            }));
            expect(listener).toHaveBeenCalledTimes(1);
          } finally {
            unsubscribe();
            setSettings({ agentMode: original });
          }
        }
      );
    });

    describe("managedInstall.run()", () => {
      it("routes the backend-neutral managed action to the Codex manager", async () => {
        const manager = getCodexBinaryManager();
        const install = jest
          .spyOn(manager, "install")
          .mockResolvedValue({ version: "1.10.0", path: "/managed/codex-acp" });
        const listener = jest.fn();
        const subscribe = jest.spyOn(manager, "subscribeRuntimeState");
        try {
          expect(CodexBackendDescriptor.managedInstall?.getState(app, manifest)).toEqual({
            kind: "idle",
          });
          const unsubscribe = CodexBackendDescriptor.managedInstall?.subscribe(
            app,
            manifest,
            listener
          );
          await CodexBackendDescriptor.managedInstall?.run(app, manifest);
          expect(subscribe).toHaveBeenCalledWith(listener);
          expect(install).toHaveBeenCalledTimes(1);
          unsubscribe?.();
        } finally {
          install.mockRestore();
          subscribe.mockRestore();
        }
      });
    });

    describe("onPluginLoad()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/530 checks the shipped pin before completing plugin load", async () => {
        const automatic = jest.spyOn(getCodexBinaryManager(), "autoUpgrade").mockResolvedValue();
        try {
          await CodexBackendDescriptor.onPluginLoad?.(app, manifest);
          expect(automatic).toHaveBeenCalledWith(
            CODEX_PINNED_VERSION,
            CODEX_MIN_VERSION,
            expect.any(Function)
          );
        } finally {
          automatic.mockRestore();
        }
      });
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/368 clears the singleton failure for each plugin lifecycle", async () => {
        const reset = jest.spyOn(getCodexBinaryManager(), "forgetSettledError");
        await CodexBackendDescriptor.onPluginLoad?.(app, manifest);
        expect(reset).toHaveBeenCalledTimes(1);
        reset.mockRestore();
      });
    });

    describe("dataDestination()", () => {
      const savedBaseUrl = process.env.OPENAI_BASE_URL;
      afterEach(() => {
        if (savedBaseUrl === undefined) delete process.env.OPENAI_BASE_URL;
        else process.env.OPENAI_BASE_URL = savedBaseUrl;
      });

      it.each([
        [{}, { kind: "cloud", label: "OpenAI" }],
        [
          { OPENAI_BASE_URL: "https://proxy.example/v1" },
          { kind: "cloud", label: "The server set in OPENAI_BASE_URL" },
        ],
        [
          { OPENAI_BASE_URL: "http://192.168.1.20:8000/v1" },
          { kind: "local", label: "A server on your local network" },
        ],
      ])(
        "names where Codex sends requests with overrides %j for https://github.com/logancyang/obsidian-copilot/issues/2889",
        (envOverrides, expected) => {
          delete process.env.OPENAI_BASE_URL;
          expect(
            CodexBackendDescriptor.dataDestination!(settingsWithCodex({ envOverrides }), null)
          ).toEqual(expected);
        }
      );
    });

    describe("presentPermissionOption()", () => {
      it.each([
        [
          "accept_execpolicy_amendment",
          "Yes, and don't ask again for commands that start with `npm test`",
          "allow_always",
          "Saved to rules/default.rules",
        ],
        [
          "apply_network_policy_amendment:0",
          "Yes, and allow this host in the future",
          "allow_always",
          "Saved to rules/default.rules",
        ],
        [
          "apply_network_policy_amendment:1",
          "No, and block this host in the future",
          "reject_always",
          "Saved to rules/default.rules",
        ],
        [
          "allow_for_session",
          "Yes, and don't ask again for this command in this session",
          "allow_always",
          "until this chat ends",
        ],
        [
          "allow_permissions_session",
          "Yes, and allow these permissions for this session",
          "allow_always",
          "until this chat ends",
        ],
      ] as const)(
        "notes the scope of codex-acp 2.x option %s without metadata and keeps its label for https://github.com/logancyang/obsidian-copilot/issues/2889",
        (optionId, name, kind, note) => {
          const option: PermissionOption = { optionId, name, kind };
          const presented = CodexBackendDescriptor.presentPermissionOption?.(option, undefined);
          expect(presented).toEqual({ ...option, description: expect.stringContaining(note) });
        }
      );

      it.each([
        ["opaque-exec-decision", "acceptWithExecpolicyAmendment"],
        ["opaque-network-decision", "applyNetworkPolicyAmendment"],
      ])("separates the Codex policy rule using %s metadata", (optionId, decision) => {
        const rule = "Allow commands starting with mkdir";
        const option: PermissionOption = {
          optionId,
          name: rule,
          kind: "allow_always",
        };

        expect(
          CodexBackendDescriptor.presentPermissionOption?.(option, { codex: { decision } })
        ).toEqual({
          optionId,
          name: "Allow Always",
          description: `${rule}\nSaved to rules/default.rules in your Codex home (~/.codex by default) for all later Codex chats. Delete it there to undo.`,
          kind: "allow_always",
        });
      });

      it("uses block language for a persistent network rejection", () => {
        const option: PermissionOption = {
          optionId: "opaque-network-rejection",
          name: "Block api.example.com in the Future",
          kind: "reject_always",
        };

        expect(
          CodexBackendDescriptor.presentPermissionOption?.(option, {
            codex: { decision: "applyNetworkPolicyAmendment" },
          })
        ).toEqual({
          optionId: "opaque-network-rejection",
          name: "Block Always",
          description: expect.stringMatching(
            /^Block api\.example\.com in the Future\nSaved to rules\/default\.rules/
          ),
          kind: "reject_always",
        });
      });

      it("keeps a session decision's label and scopes it to the chat even when its opaque id resembles a policy amendment for https://github.com/logancyang/obsidian-copilot/issues/2889", () => {
        const option: PermissionOption = {
          optionId: "accept_execpolicy_amendment",
          name: "Allow Host for Session",
          kind: "allow_always",
        };

        expect(
          CodexBackendDescriptor.presentPermissionOption?.(option, {
            codex: { decision: "acceptForSession" },
          })
        ).toEqual({
          ...option,
          description:
            "Covers what this option names, until this chat ends. Start a new chat to undo.",
        });
      });

      it.each([
        undefined,
        null,
        { codex: null },
        { codex: { decision: "unknown" } },
        { codex: { decision: "acceptWithExecpolicyAmendment" } },
      ])("leaves malformed or contradictory metadata unchanged", (metadata) => {
        const option: PermissionOption = {
          optionId: "opaque-decision",
          name: "Backend-provided label",
          kind: "reject_always",
        };

        expect(CodexBackendDescriptor.presentPermissionOption?.(option, metadata)).toBe(option);
      });
    });
  });
});
