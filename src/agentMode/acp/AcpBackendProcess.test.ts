import { FileSystemAdapter, App } from "obsidian";
import type {
  BackendDescriptor,
  PermissionOption,
  PromptContent,
  SessionEvent,
} from "@/agentMode/session/types";
import { AcpBackendProcess } from "./AcpBackendProcess";
import { AcpProcessManager } from "./AcpProcessManager";
import type { AcpBackend } from "./types";
import type { VaultClient } from "./VaultClient";
import { MethodUnsupportedError } from "@/agentMode/session/errors";
import { RequestError, type SessionConfigOption } from "@agentclientprotocol/sdk";

jest.mock("@/logger", () => ({
  logInfo: jest.fn(),
  logWarn: jest.fn(),
  logError: jest.fn(),
}));

let mockInitializeResult: unknown = { protocolVersion: 1 };
const mockNewSession = jest.fn(async (..._args: unknown[]) => ({ sessionId: "test-session" }));
const mockResumeSession = jest.fn(async (..._args: unknown[]) => ({}));
const mockCloseSession = jest.fn(async (..._args: unknown[]) => ({}));
const mockSetSessionConfigOption = jest.fn(async (params: { value: string }) => ({
  configOptions: modelOptions(params.value),
}));
const mockLoadSession = jest.fn(async (..._args: unknown[]) => ({}));
const mockListSessions = jest.fn(async (..._args: unknown[]) => ({ sessions: [] }));
const mockInitializeRequest = jest.fn();

jest.mock("@agentclientprotocol/sdk", () => {
  class RequestError extends Error {
    code: number;
    constructor(code: number, message?: string) {
      super(message);
      this.code = code;
      this.name = "RequestError";
    }
  }
  let inbound: ReadableStreamDefaultController<unknown> | null = null;
  function ndJsonStream() {
    return {
      readable: new ReadableStream<unknown>({
        start(controller) {
          inbound = controller;
        },
      }),
      writable: new WritableStream<unknown>(),
    };
  }
  function client() {
    const handlers: Record<
      string,
      (context: { params: unknown; requestId?: string; signal?: AbortSignal }) => unknown
    > = {};
    const builder = {
      onRequest(method: string, handler: (context: { params: unknown }) => unknown) {
        handlers[method] = handler;
        return builder;
      },
      onNotification(method: string, handler: (context: { params: unknown }) => unknown) {
        handlers[method] = handler;
        return builder;
      },
      connect(stream: { readable: ReadableStream<unknown> }) {
        const source = inbound!;
        const reader = stream.readable.getReader();
        const prompt = jest.fn(async () => ({ stopReason: "end_turn" }));
        const requests: Record<string, (params: unknown) => unknown> = {
          initialize: async (params: unknown) => {
            mockInitializeRequest(params);
            return mockInitializeResult;
          },
          "session/new": mockNewSession,
          "session/resume": mockResumeSession,
          "session/close": mockCloseSession,
          "session/load": mockLoadSession,
          "session/list": mockListSessions,
          "session/prompt": prompt,
          "session/set_config_option": (params) =>
            mockSetSessionConfigOption(params as { value: string }),
        };
        return {
          prompt,
          _client: {
            sessionUpdate: async (params: unknown) => {
              source.enqueue({ jsonrpc: "2.0", method: "session/update", params });
              source.enqueue({ jsonrpc: "2.0", id: "after-update", result: null });
              await reader.read();
            },
            requestPermission: (params: unknown) =>
              handlers["session/request_permission"]({ params }),
            createElicitation: (params: unknown, requestId: string, signal: AbortSignal) =>
              handlers["elicitation/create"]({ params, requestId, signal }),
          },
          agent: {
            request: async (method: string, params: unknown) => {
              const result = await requests[method](params);
              source.enqueue({ jsonrpc: "2.0", id: method, result });
              await reader.read();
              return result;
            },
            notify: jest.fn(async () => undefined),
          },
        };
      },
    };
    return builder;
  }
  return {
    RequestError,
    client,
    ndJsonStream,
    PROTOCOL_VERSION: 1,
  };
});

const exitListeners = new Set<() => void>();
let mockProcessIsRunning = true;

jest.mock("./AcpProcessManager", () => ({
  AcpProcessManager: jest.fn().mockImplementation(() => ({
    start: () => ({
      stdin: new WritableStream<Uint8Array>(),
      stdout: new ReadableStream<Uint8Array>(),
    }),
    onExit: (fn: () => void) => {
      exitListeners.add(fn);
      return () => exitListeners.delete(fn);
    },
    isRunning: () => mockProcessIsRunning,
    shutdown: jest.fn().mockResolvedValue(undefined),
  })),
}));

const settle = () => new Promise((resolve) => window.setTimeout(resolve, 0));

function serviceFailure(): RequestError {
  return new RequestError(-32603, "Internal error: Internal service failure");
}

function buildApp(basePath = "/vault"): App {
  const adapter = new (FileSystemAdapter as unknown as new (basePath: string) => unknown)(basePath);
  return {
    vault: { adapter, getName: () => basePath.split(/[/\\]/).filter(Boolean).at(-1) ?? "" },
  } as unknown as App;
}

function buildStubBackend(overrides: Partial<AcpBackend> = {}): AcpBackend {
  return {
    id: "opencode",
    displayName: "opencode",
    buildSpawnDescriptor: jest.fn().mockResolvedValue({
      command: "/bin/true",
      args: [],
      env: {},
    }),
    ...overrides,
  };
}

function buildStubDescriptor(overrides: Partial<BackendDescriptor> = {}): BackendDescriptor {
  return {
    id: "opencode",
    displayName: "opencode",
    ...overrides,
  } as unknown as BackendDescriptor;
}

function getVaultClient(backend: AcpBackendProcess): VaultClient {
  const connection = (backend as unknown as { connection: { _client: VaultClient } }).connection;
  return connection._client;
}

function modelOptions(currentValue: string): SessionConfigOption[] {
  return [
    {
      id: "active-model",
      type: "select",
      category: "model",
      name: "Model",
      currentValue,
      options: ["model-a", "model-b", currentValue].map((value) => ({ value, name: value })),
    },
  ];
}

function modelDescriptor(): BackendDescriptor {
  return buildStubDescriptor({
    wire: {
      encode: (selection) => selection.baseModelId,
      decode: (wireId) => ({ selection: { baseModelId: wireId, effort: null }, provider: null }),
    },
  });
}

describe("AcpBackendProcess", () => {
  describe("AcpBackendProcess", () => {
    beforeEach(() => {
      exitListeners.clear();
      mockProcessIsRunning = true;
      mockInitializeResult = { protocolVersion: 1 };
      mockInitializeRequest.mockClear();
      mockNewSession.mockClear();
      mockNewSession.mockResolvedValue({ sessionId: "test-session" });
      mockResumeSession.mockClear();
      mockResumeSession.mockResolvedValue({});
      mockCloseSession.mockReset();
      mockCloseSession.mockResolvedValue({});
      mockListSessions.mockReset();
      mockListSessions.mockResolvedValue({ sessions: [] });
      mockSetSessionConfigOption.mockReset();
      mockSetSessionConfigOption.mockImplementation(async ({ value }) => ({
        configOptions: modelOptions(value),
      }));
      mockLoadSession.mockClear();
      mockLoadSession.mockResolvedValue({});
    });

    async function startBackend(): Promise<AcpBackendProcess> {
      const backend = new AcpBackendProcess(
        buildApp(),
        buildStubBackend(),
        "1.0.0",
        buildStubDescriptor()
      );
      await backend.start();
      return backend;
    }

    describe("setSessionModel()", () => {
      async function openModelSession() {
        mockNewSession.mockResolvedValue({
          sessionId: "s1",
          configOptions: modelOptions("model-a"),
        } as { sessionId: string });
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          modelDescriptor()
        );
        await backend.start();
        await backend.newSession({ cwd: "/vault" });
        return backend;
      }

      it("switches through the advertised model config id and returns the agent's refreshed catalog https://github.com/Brevilabs/obsidian-copilot-private/issues/550", async () => {
        const backend = await openModelSession();
        const state = await backend.setSessionModel({ sessionId: "s1", modelId: "model-b" });
        expect(mockSetSessionConfigOption).toHaveBeenCalledWith({
          sessionId: "s1",
          configId: "active-model",
          value: "model-b",
        });
        expect(state.model?.current.baseModelId).toBe("model-b");
        expect(state.model?.apply).toEqual({ kind: "setConfigOption", configId: "active-model" });
        expect(backend.isSetSessionModelSupported()).toBe(true);
      });

      it("preserves the active model when the agent rejects a switch https://github.com/Brevilabs/obsidian-copilot-private/issues/550", async () => {
        const backend = await openModelSession();
        mockSetSessionConfigOption.mockRejectedValueOnce(new Error("Model unavailable"));
        await expect(
          backend.setSessionModel({ sessionId: "s1", modelId: "model-b" })
        ).rejects.toThrow("Model unavailable");
        const state = (
          backend as unknown as {
            computeState(id: string): import("@/agentMode/session/types").BackendState;
          }
        ).computeState("s1");
        expect(state.model?.current.baseModelId).toBe("model-a");
      });

      it("reports unsupported switching when the session advertises no model option https://github.com/Brevilabs/obsidian-copilot-private/issues/550", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          modelDescriptor()
        );
        await backend.start();
        await backend.newSession({ cwd: "/vault" });
        await expect(
          backend.setSessionModel({ sessionId: "test-session", modelId: "model-b" })
        ).rejects.toBeInstanceOf(MethodUnsupportedError);
        expect(mockSetSessionConfigOption).not.toHaveBeenCalled();
      });
    });

    describe("closeSession()", () => {
      it("releases only the requested session and keeps the shared backend running https://github.com/Brevilabs/obsidian-copilot-private/issues/429", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { close: {} } },
        };
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const sibling = jest.fn();
        backend.registerSessionHandler("sibling", sibling);
        await backend.closeSession({ sessionId: "closed" });
        expect(mockCloseSession).toHaveBeenCalledWith({ sessionId: "closed" });
        expect(backend.isRunning()).toBe(true);
        await getVaultClient(backend).sessionUpdate({
          sessionId: "sibling",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "still here" },
          },
        });
        expect(sibling).toHaveBeenCalledWith(expect.objectContaining({ sessionId: "sibling" }));
      });

      it("rejects unsupported close without sending a request https://github.com/Brevilabs/obsidian-copilot-private/issues/429", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        await expect(backend.closeSession({ sessionId: "open" })).rejects.toThrow(
          "Agent does not implement session/close"
        );
        expect(mockCloseSession).not.toHaveBeenCalled();
        expect(backend.isRunning()).toBe(true);
      });
    });

    describe("start()", () => {
      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/555 forwards the backend's process directory to subprocess creation", async () => {
        const agentBackend = buildStubBackend({
          buildSpawnDescriptor: jest.fn().mockResolvedValue({
            command: "/bin/agent",
            args: ["acp"],
            cwd: "/Volumes/Notes/Main Vault",
            env: {},
          }),
        });
        const backend = new AcpBackendProcess(
          buildApp(),
          agentBackend,
          "1.0.0",
          buildStubDescriptor()
        );

        await backend.start();

        expect(AcpProcessManager).toHaveBeenCalledWith(
          expect.objectContaining({ cwd: "/Volumes/Notes/Main Vault" })
        );
      });

      it("advertises plan updates so an agent sends proposed plans outside the chat text (https://github.com/Brevilabs/obsidian-copilot-private/issues/551)", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );

        await backend.start();

        expect(mockInitializeRequest).toHaveBeenCalledWith(
          expect.objectContaining({ clientCapabilities: expect.objectContaining({ plan: {} }) })
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1056 fails to start and stops the agent when the backend rejects the version the agent reports", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentInfo: { name: "agy", version: "1.5.13" },
        };
        const checkAgentVersion = jest.fn(() => {
          throw new Error("too old");
        });
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ checkAgentVersion }),
          "1.0.0",
          buildStubDescriptor()
        );

        await expect(backend.start()).rejects.toThrow("too old");

        expect(checkAgentVersion).toHaveBeenCalledWith("1.5.13");
        expect(backend.isRunning()).toBe(false);
      });

      it("advertises compaction updates so an agent reports compaction as status instead of a tool card (https://github.com/Brevilabs/obsidian-copilot-private/issues/636)", async () => {
        await startBackend();

        expect(mockInitializeRequest).toHaveBeenCalledWith(
          expect.objectContaining({
            clientCapabilities: expect.objectContaining({ session: { compaction: {} } }),
          })
        );
      });

      it("sends the backend's client capability metadata so it can opt into agent extensions https://github.com/Brevilabs/obsidian-copilot-private/issues/347", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ clientCapabilitiesMeta: { vendor: { feature: true } } }),
          "1.0.0",
          buildStubDescriptor()
        );

        await backend.start();

        expect(mockInitializeRequest.mock.calls[0][0].clientCapabilities._meta).toEqual({
          vendor: { feature: true },
        });
      });

      it("sends no capability metadata for a backend that declares none", async () => {
        await startBackend();

        expect(mockInitializeRequest.mock.calls[0][0].clientCapabilities).not.toHaveProperty(
          "_meta"
        );
      });
    });

    describe("registerSessionHandler()", () => {
      it("delivers a session update to the handler registered for that session and ignores updates for unknown sessions", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        const handler = jest.fn();
        backend.registerSessionHandler("session-known", handler);

        const client = getVaultClient(backend);
        const knownUpdate = {
          sessionId: "session-known",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "ok" } },
        } as unknown as Parameters<typeof client.sessionUpdate>[0];
        await client.sessionUpdate(knownUpdate);
        expect(handler).toHaveBeenCalledTimes(1);
        const got = handler.mock.calls[0][0];
        expect(got.sessionId).toBe("session-known");
        expect(got.update.sessionUpdate).toBe("agent_message_chunk");

        const strayUpdate = {
          sessionId: "session-unknown",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "x" } },
        } as unknown as Parameters<typeof client.sessionUpdate>[0];
        await expect(client.sessionUpdate(strayUpdate)).resolves.toBeUndefined();
        expect(handler).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/875 gives the backend a direct tool name and arguments without reading terminal output metadata", async () => {
        const uses = { calls: [{ name: "everything_echo", args: { message: "hello" } }] };
        const readCopilotTools = jest.fn(() => uses);
        const backend = new AcpBackendProcess(
          buildApp(),
          { ...buildStubBackend(), readCopilotTools },
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);
        const client = getVaultClient(backend);
        await client.sessionUpdate({
          sessionId: "s1",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "direct",
            title: "obsidian-copilot_everything_echo",
            rawInput: { message: "hello" },
          },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);
        await client.sessionUpdate({
          sessionId: "s1",
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "direct",
            status: "completed",
            rawOutput: { metadata: { ignored: true } },
          },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);
        expect(readCopilotTools).toHaveBeenCalledTimes(1);
        expect(readCopilotTools).toHaveBeenCalledWith(
          { message: "hello" },
          "obsidian-copilot_everything_echo"
        );
        expect(handler).toHaveBeenCalledWith(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "direct", copilotTools: uses }),
          })
        );
      });

      it("attaches the file texts from before a write that the backend reads from a tool call update, and only to updates", async () => {
        const readOriginalFiles = jest.fn((update: { toolCallId: string }) =>
          update.toolCallId === "edit" ? { "/vault/a.md": "before\n" } : null
        );
        const backend = new AcpBackendProcess(
          buildApp(),
          { ...buildStubBackend(), readOriginalFiles },
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);
        const client = getVaultClient(backend);
        const send = (update: Record<string, unknown>) =>
          client.sessionUpdate({ sessionId: "s1", update } as unknown as Parameters<
            typeof client.sessionUpdate
          >[0]);

        await send({ sessionUpdate: "tool_call", toolCallId: "edit", title: "File a.md" });
        await send({ sessionUpdate: "tool_call_update", toolCallId: "edit", status: "completed" });
        await send({ sessionUpdate: "tool_call_update", toolCallId: "read", status: "completed" });

        expect(
          handler.mock.calls.map(([event]) => [
            event.update.sessionUpdate,
            event.update.toolCallId,
            event.update.originalFiles,
          ])
        ).toEqual([
          ["tool_call", "edit", undefined],
          ["tool_call_update", "edit", { "/vault/a.md": "before\n" }],
          ["tool_call_update", "read", undefined],
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/735 tags each tool call, live or replayed, with the Copilot tools the backend reads from its input", async () => {
        const uses = { calls: [{ name: "notion_search", args: {} }] };
        const readCopilotTools = jest.fn((input: unknown) =>
          (input as { code?: string }).code === "copilot" ? uses : null
        );
        const backend = new AcpBackendProcess(
          buildApp(),
          { ...buildStubBackend(), readCopilotTools },
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const client = getVaultClient(backend);
        const send = (update: Record<string, unknown>) =>
          client.sessionUpdate({ sessionId: "s1", update } as unknown as Parameters<
            typeof client.sessionUpdate
          >[0]);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "early",
          title: "execute",
          rawInput: { code: "copilot" },
        });

        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "other",
          title: "execute",
          rawInput: { code: "other" },
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "late",
          rawInput: { code: "copilot" },
        });
        await send({ sessionUpdate: "tool_call_update", toolCallId: "late", status: "completed" });

        const tagged = handler.mock.calls
          .map(([event]) => event.update)
          .filter((update) => update.toolCallId)
          .map((update) => [update.toolCallId, update.copilotTools]);
        expect(tagged).toEqual([
          ["early", uses],
          ["other", undefined],
          ["late", uses],
          ["late", undefined],
        ]);
        expect(readCopilotTools).toHaveBeenCalledTimes(3);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/625 replays a catalog update that arrived before the handler as the session's refreshed state", async () => {
        mockNewSession.mockResolvedValue({
          sessionId: "s-late",
          configOptions: modelOptions("model-a"),
        } as { sessionId: string });
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          modelDescriptor()
        );
        await backend.start();
        await backend.newSession({ cwd: "/vault" });
        const client = getVaultClient(backend);
        await client.sessionUpdate({
          sessionId: "s-late",
          update: {
            sessionUpdate: "config_option_update",
            configOptions: modelOptions("model-late"),
          },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);

        const handler = jest.fn();
        backend.registerSessionHandler("s-late", handler);

        const replayed = handler.mock.calls
          .map(([event]) => event.update)
          .filter((update) => update.sessionUpdate !== "plan_usage_update");
        expect(replayed).toHaveLength(1);
        expect(replayed[0].sessionUpdate).toBe("state_changed");
        expect(replayed[0].state.model.current.baseModelId).toBe("model-late");
        expect(
          replayed[0].state.model.availableModels.map(
            (entry: { baseModelId: string }) => entry.baseModelId
          )
        ).toContain("model-late");
      });

      it("tracks todowrite tool ids per session so an id registered in one session does not synthesize a plan in another", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        const handlerA = jest.fn();
        const handlerB = jest.fn();
        backend.registerSessionHandler("sess-A", handlerA);
        backend.registerSessionHandler("sess-B", handlerB);
        const client = getVaultClient(backend);

        await client.sessionUpdate({
          sessionId: "sess-A",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "shared-id",
            title: "todowrite",
            rawInput: { todos: [{ content: "a", status: "pending", priority: "high" }] },
          },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);
        expect(handlerA.mock.calls.some(([e]) => e.update.sessionUpdate === "plan")).toBe(true);

        handlerB.mockClear();
        await client.sessionUpdate({
          sessionId: "sess-B",
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "shared-id",
            rawInput: { todos: [{ content: "leaked", status: "pending", priority: "low" }] },
          },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);
        expect(handlerB.mock.calls.some(([e]) => e.update.sessionUpdate === "plan")).toBe(false);
      });

      it("keeps a session's todo tracking when its handler is re-registered and the stale unsubscribe then runs", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const client = getVaultClient(backend);

        const stale = backend.registerSessionHandler("sess-X", jest.fn());
        await client.sessionUpdate({
          sessionId: "sess-X",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "todo-1",
            title: "todowrite",
            rawInput: { todos: [{ content: "a", status: "pending", priority: "high" }] },
          },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);

        const fresh = jest.fn();
        backend.registerSessionHandler("sess-X", fresh);
        stale();

        await client.sessionUpdate({
          sessionId: "sess-X",
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "todo-1",
            rawInput: { todos: [{ content: "a", status: "in_progress", priority: "high" }] },
          },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);
        expect(fresh.mock.calls.some(([e]) => e.update.sessionUpdate === "plan")).toBe(true);
      });

      it("drops todo tracking when the subprocess exits so a restarted process starts clean", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const client = getVaultClient(backend);

        backend.registerSessionHandler("sess-E", jest.fn());
        await client.sessionUpdate({
          sessionId: "sess-E",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "todo-e",
            title: "todowrite",
            rawInput: { todos: [{ content: "a", status: "pending", priority: "high" }] },
          },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);

        for (const fn of exitListeners) fn();
        await backend.start();
        const client2 = getVaultClient(backend);
        const handler = jest.fn();
        backend.registerSessionHandler("sess-E", handler);
        await client2.sessionUpdate({
          sessionId: "sess-E",
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "todo-e",
            rawInput: { todos: [{ content: "stale", status: "pending", priority: "low" }] },
          },
        } as unknown as Parameters<typeof client2.sessionUpdate>[0]);
        expect(handler.mock.calls.some(([e]) => e.update.sessionUpdate === "plan")).toBe(false);
      });

      describe("plan usage snapshots", () => {
        const PLAN_USAGE = {
          windows: [{ id: "weekly", label: "Weekly", percent: 13 }],
          updatedAt: 1_000,
        };
        const USAGE_READING = { kind: "usage", planUsage: PLAN_USAGE };

        function planEvents(handler: jest.Mock): unknown[] {
          return handler.mock.calls
            .map(([e]) => e as { update: { sessionUpdate: string } })
            .filter((e) => e.update.sessionUpdate === "plan_usage_update");
        }

        async function makeBackend(
          readPlanUsage?: AcpBackend["readPlanUsage"]
        ): Promise<AcpBackendProcess> {
          const backend = new AcpBackendProcess(
            buildApp(),
            { ...buildStubBackend(), readPlanUsage },
            "1.0.0",
            buildStubDescriptor()
          );
          await backend.start();
          return backend;
        }

        it("publishes the caps as soon as a chat opens, without waiting for a turn", async () => {
          const backend = await makeBackend(jest.fn().mockResolvedValue(USAGE_READING));
          const handler = jest.fn();

          backend.registerSessionHandler("s1", handler);
          await settle();

          expect(planEvents(handler)).toEqual([
            {
              sessionId: "s1",
              update: { sessionUpdate: "plan_usage_update", planUsage: PLAN_USAGE },
            },
          ]);
        });

        it("republishes the caps a turn moved, to every attached session", async () => {
          const spent = {
            windows: [{ id: "weekly", label: "Weekly", percent: 27 }],
            updatedAt: 2_000,
          };
          const backend = await makeBackend(
            jest
              .fn()
              .mockResolvedValueOnce(USAGE_READING)
              .mockResolvedValue({ kind: "usage", planUsage: spent })
          );
          const first = jest.fn();
          const second = jest.fn();
          backend.registerSessionHandler("s1", first);
          backend.registerSessionHandler("s2", second);
          await settle();
          first.mockClear();
          second.mockClear();

          await backend.prompt({ sessionId: "s1", promptId: "p1", prompt: [] });
          await settle();

          for (const handler of [first, second]) {
            expect(planEvents(handler)).toEqual([
              expect.objectContaining({
                update: { sessionUpdate: "plan_usage_update", planUsage: spent },
              }),
            ]);
          }
        });

        it("abandons a plan usage read still in flight when the backend shuts down", async () => {
          let readSignal: AbortSignal | undefined;
          const readPlanUsage = jest.fn((signal?: AbortSignal) => {
            readSignal = signal;
            return new Promise<never>(() => undefined);
          });
          const backend = await makeBackend(readPlanUsage);
          backend.registerSessionHandler("s1", jest.fn());

          await backend.shutdown();

          expect(readPlanUsage).toHaveBeenCalledTimes(1);
          expect(readSignal?.aborted).toBe(true);
        });

        it("replays the last caps to a session that attaches later, without re-reading", async () => {
          const readPlanUsage = jest.fn().mockResolvedValue(USAGE_READING);
          const backend = await makeBackend(readPlanUsage);
          backend.registerSessionHandler("s1", jest.fn());
          await settle();

          const later = jest.fn();
          backend.registerSessionHandler("s2", later);

          expect(planEvents(later)).toEqual([
            {
              sessionId: "s2",
              update: { sessionUpdate: "plan_usage_update", planUsage: PLAN_USAGE },
            },
          ]);
          expect(readPlanUsage).toHaveBeenCalledTimes(1);
        });

        it("drops an expired window instead of replaying it (https://github.com/logancyang/obsidian-copilot-preview/issues/193)", async () => {
          const expiring = {
            windows: [{ id: "five_hour", label: "5h", percent: 55, resetsAt: Date.now() - 1 }],
            updatedAt: 1_000,
          };
          const readPlanUsage = jest
            .fn()
            .mockResolvedValueOnce({ kind: "usage", planUsage: expiring })
            .mockResolvedValue({ kind: "unavailable" });
          const backend = await makeBackend(readPlanUsage);
          backend.registerSessionHandler("s1", jest.fn());
          await settle();

          const later = jest.fn();
          backend.registerSessionHandler("s2", later);

          expect(planEvents(later)).toHaveLength(0);
        });

        it("keeps the last good snapshot when a later read is unusable or throws", async () => {
          const readPlanUsage = jest
            .fn()
            .mockResolvedValueOnce(USAGE_READING)
            .mockResolvedValueOnce({ kind: "unavailable" })
            .mockRejectedValueOnce(new Error("endpoint gone"));
          const backend = await makeBackend(readPlanUsage);
          const handler = jest.fn();
          backend.registerSessionHandler("s1", handler);
          await settle();

          for (let turn = 0; turn < 2; turn++) {
            await backend.prompt({ sessionId: "s1", promptId: "p1", prompt: [] });
            await settle();
          }

          expect(planEvents(handler)).toHaveLength(1);
          const later = jest.fn();
          backend.registerSessionHandler("s2", later);
          expect(planEvents(later)).toHaveLength(1);
        });

        it("clears the meters when a read says this login has no caps", async () => {
          const readPlanUsage = jest
            .fn()
            .mockResolvedValueOnce(USAGE_READING)
            .mockResolvedValue({ kind: "none" });
          const backend = await makeBackend(readPlanUsage);
          const handler = jest.fn();
          backend.registerSessionHandler("s1", handler);
          await settle();
          handler.mockClear();

          await backend.prompt({ sessionId: "s1", promptId: "p1", prompt: [] });
          await settle();

          expect(planEvents(handler)).toEqual([
            { sessionId: "s1", update: { sessionUpdate: "plan_usage_update", planUsage: null } },
          ]);
        });

        it("re-reads rather than reusing a snapshot from before the backend restarted", async () => {
          const reauthed = {
            windows: [{ id: "weekly", label: "Weekly", percent: 3 }],
            updatedAt: 3_000,
          };
          const readPlanUsage = jest
            .fn()
            .mockResolvedValueOnce(USAGE_READING)
            .mockResolvedValue({ kind: "usage", planUsage: reauthed });
          const backend = await makeBackend(readPlanUsage);
          backend.registerSessionHandler("s1", jest.fn());
          await settle();

          await backend.shutdown();
          await backend.start();
          const afterRestart = jest.fn();
          backend.registerSessionHandler("s2", afterRestart);
          await settle();

          expect(planEvents(afterRestart)).toEqual([
            {
              sessionId: "s2",
              update: { sessionUpdate: "plan_usage_update", planUsage: reauthed },
            },
          ]);
        });

        it("shares one read among chats that attach while it is in flight", async () => {
          let release!: (reading: unknown) => void;
          const readPlanUsage = jest
            .fn()
            .mockReturnValueOnce(new Promise((resolve) => (release = resolve)))
            .mockResolvedValue({ kind: "unavailable" });
          const backend = await makeBackend(readPlanUsage);
          const first = jest.fn();
          const second = jest.fn();
          backend.registerSessionHandler("s1", first);
          backend.registerSessionHandler("s2", second);

          release({ kind: "usage", planUsage: PLAN_USAGE });
          await settle();

          expect(planEvents(first)).toHaveLength(1);
          expect(planEvents(second)).toHaveLength(1);
          expect(readPlanUsage.mock.calls.length).toBeLessThanOrEqual(2);
        });

        it("ignores an older read that resolves after a newer one", async () => {
          const fresh = {
            windows: [{ id: "weekly", label: "Weekly", percent: 40 }],
            updatedAt: 2_000,
          };
          let releaseStaleRead!: (reading: unknown) => void;
          const readPlanUsage = jest
            .fn()
            .mockReturnValueOnce(new Promise((resolve) => (releaseStaleRead = resolve)))
            .mockResolvedValue({ kind: "usage", planUsage: fresh });
          const backend = await makeBackend(readPlanUsage);
          const handler = jest.fn();
          backend.registerSessionHandler("s1", handler);

          await backend.prompt({ sessionId: "s1", promptId: "p1", prompt: [] });
          await settle();
          releaseStaleRead({ kind: "usage", planUsage: PLAN_USAGE });
          await settle();

          const events = planEvents(handler) as { update: { planUsage: unknown } }[];
          expect(events[events.length - 1]?.update.planUsage).toEqual(fresh);
          const later = jest.fn();
          backend.registerSessionHandler("s2", later);
          const replayed = planEvents(later) as { update: { planUsage: unknown } }[];
          expect(replayed[0]?.update.planUsage).toEqual(fresh);
        });

        it("drops a read that resolves after the backend shut down", async () => {
          let releaseFirstRead!: (reading: unknown) => void;
          const readPlanUsage = jest
            .fn()
            .mockReturnValueOnce(new Promise((resolve) => (releaseFirstRead = resolve)))
            .mockResolvedValue({ kind: "unavailable" });
          const backend = await makeBackend(readPlanUsage);
          backend.registerSessionHandler("s1", jest.fn());

          await backend.shutdown();
          releaseFirstRead(USAGE_READING);
          await settle();

          await backend.start();
          const afterRestart = jest.fn();
          backend.registerSessionHandler("s2", afterRestart);
          await settle();

          expect(planEvents(afterRestart)).toHaveLength(0);
        });

        it("stays quiet for a backend that has no plan caps to report", async () => {
          const backend = await makeBackend();
          const handler = jest.fn();
          backend.registerSessionHandler("s1", handler);

          await backend.prompt({ sessionId: "s1", promptId: "p1", prompt: [] });
          await settle();

          expect(planEvents(handler)).toHaveLength(0);
        });
      });

      describe("per-model plan usage applicability", () => {
        const PLAN_USAGE = {
          windows: [{ id: "weekly", label: "Weekly", percent: 13 }],
          updatedAt: 1_000,
        };

        function lastPlanEvent(handler: jest.Mock): { update: { planUsage: unknown } } | undefined {
          const events = handler.mock.calls
            .map(([e]) => e)
            .filter((e) => e.update.sessionUpdate === "plan_usage_update");
          return events[events.length - 1];
        }

        async function makeGatedSessions(): Promise<{
          backend: AcpBackendProcess;
          readPlanUsage: jest.Mock;
          metered: jest.Mock;
          unmetered: jest.Mock;
        }> {
          const readPlanUsage = jest
            .fn()
            .mockResolvedValue({ kind: "usage", planUsage: PLAN_USAGE });
          const backend = new AcpBackendProcess(
            buildApp(),
            {
              ...buildStubBackend(),
              readPlanUsage,
              planUsageAppliesTo: (wireModelId: string | null | undefined) =>
                typeof wireModelId === "string" && wireModelId.startsWith("metered/"),
            },
            "1.0.0",
            modelDescriptor()
          );
          await backend.start();
          mockNewSession.mockResolvedValueOnce({
            sessionId: "s-metered",
            configOptions: modelOptions("metered/gemini-3-pro"),
          } as unknown as { sessionId: string });
          await backend.newSession({ cwd: "/vault" });
          mockNewSession.mockResolvedValueOnce({
            sessionId: "s-byok",
            configOptions: modelOptions("google/gemini-3-pro"),
          } as unknown as { sessionId: string });
          await backend.newSession({ cwd: "/vault" });
          const metered = jest.fn();
          const unmetered = jest.fn();
          backend.registerSessionHandler("s-metered", metered);
          backend.registerSessionHandler("s-byok", unmetered);
          await settle();
          return { backend, readPlanUsage, metered, unmetered };
        }

        it("shows the caps only to sessions whose model bills the metered account", async () => {
          const { metered, unmetered } = await makeGatedSessions();

          expect(lastPlanEvent(metered)?.update.planUsage).toEqual(PLAN_USAGE);
          expect(lastPlanEvent(unmetered)?.update.planUsage).toBeNull();
        });

        it("clears a session's meters the moment it switches off a metered model, without a new read", async () => {
          const { backend, readPlanUsage, metered } = await makeGatedSessions();
          const readsBefore = readPlanUsage.mock.calls.length;

          await backend.setSessionModel({ sessionId: "s-metered", modelId: "google/gemini-3-pro" });

          expect(lastPlanEvent(metered)?.update.planUsage).toBeNull();
          expect(readPlanUsage.mock.calls.length).toBe(readsBefore);
        });

        it("shows the cached snapshot the moment a session switches onto a metered model", async () => {
          const { backend, unmetered } = await makeGatedSessions();

          await backend.setSessionModel({ sessionId: "s-byok", modelId: "metered/kimi-k2" });

          expect(lastPlanEvent(unmetered)?.update.planUsage).toEqual(PLAN_USAGE);
        });

        it("shows each session the windows the backend selects for its current model and reselects on a model switch", async () => {
          const windows = [
            { id: "gemini-5h", label: "5h", percent: 10 },
            { id: "3p-5h", label: "5h", percent: 40 },
          ];
          const backend = new AcpBackendProcess(
            buildApp(),
            {
              ...buildStubBackend(),
              readPlanUsage: jest
                .fn()
                .mockResolvedValue({ kind: "usage", planUsage: { windows, updatedAt: 1_000 } }),
              selectPlanUsage: (planUsage, wireModelId) => ({
                ...planUsage,
                windows: planUsage.windows.filter((w) =>
                  w.id.startsWith(wireModelId === "gemini" ? "gemini-" : "3p-")
                ),
              }),
            },
            "1.0.0",
            modelDescriptor()
          );
          await backend.start();
          mockNewSession.mockResolvedValueOnce({
            sessionId: "s1",
            configOptions: modelOptions("gemini"),
          } as unknown as { sessionId: string });
          await backend.newSession({ cwd: "/vault" });
          const handler = jest.fn();
          backend.registerSessionHandler("s1", handler);
          await settle();

          expect(lastPlanEvent(handler)?.update.planUsage).toEqual({
            windows: [windows[0]],
            updatedAt: 1_000,
          });

          await backend.setSessionModel({ sessionId: "s1", modelId: "claude" });

          expect(lastPlanEvent(handler)?.update.planUsage).toEqual({
            windows: [windows[1]],
            updatedAt: 1_000,
          });
        });
      });
    });

    describe("setPermissionPrompter()", () => {
      it("presents each option through the backend's presentation hook with its opaque metadata before handing the request to the prompter", async () => {
        const policyMetadata = {
          codex: { decision: "acceptWithExecpolicyAmendment" },
        };
        const presentPermissionOption = jest.fn(
          (option: PermissionOption, metadata: unknown): PermissionOption => {
            if (metadata !== policyMetadata) return option;
            return {
              ...option,
              name: "Allow Always",
              description: option.name,
            };
          }
        );
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor({ presentPermissionOption })
        );
        await backend.start();

        const prompter = jest.fn().mockResolvedValue({
          outcome: { outcome: "selected", optionId: "backend-policy-rule" },
        });
        backend.setPermissionPrompter(prompter);

        const client = getVaultClient(backend);
        const policyRule = "Allow commands matching `/usr/local/bin/search --vault notes`";
        const req = {
          sessionId: "s1",
          toolCall: { toolCallId: "tc1", title: "Read" },
          options: [
            { optionId: "allow_once", name: "Allow Once", kind: "allow_once" },
            {
              optionId: "backend-policy-rule",
              name: policyRule,
              kind: "allow_always",
              _meta: policyMetadata,
            },
          ],
        } as unknown as Parameters<typeof client.requestPermission>[0];
        const response = await client.requestPermission(req);
        expect(presentPermissionOption).toHaveBeenCalledTimes(2);
        expect(presentPermissionOption.mock.calls[1][1]).toBe(policyMetadata);
        expect(prompter).toHaveBeenCalledTimes(1);
        const prompt = prompter.mock.calls[0][0];
        expect(prompt.sessionId).toBe("s1");
        expect(prompt.toolCall.toolCallId).toBe("tc1");
        expect(prompt.options).toEqual([
          {
            optionId: "allow_once",
            name: "Allow Once",
            kind: "allow_once",
          },
          {
            optionId: "backend-policy-rule",
            name: "Allow Always",
            description: policyRule,
            kind: "allow_always",
          },
        ]);
        expect(response).toEqual({
          outcome: { outcome: "selected", optionId: "backend-policy-rule" },
        });
      });

      it("answers a permission request with a cancelled outcome when no prompter is registered", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        const client = getVaultClient(backend);
        const response = await client.requestPermission({
          sessionId: "s1",
          toolCall: {
            toolCallId: "tc1",
            title: "Run dangerous thing",
          },
          options: [{ optionId: "ok", name: "Allow", kind: "allow_once" }],
        } as unknown as Parameters<typeof client.requestPermission>[0]);
        expect(response).toEqual({ outcome: { outcome: "cancelled" } });
      });
    });

    describe("tool titles presented by the backend", () => {
      it("shows the backend's title for a tool call and its permission request, keeping the agent's title otherwise", async () => {
        const presentToolTitle = jest.fn((call: { kind?: string }) =>
          call.kind === "edit" ? "Edit notes/a.md" : undefined
        );
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ presentToolTitle }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const prompter = jest.fn().mockResolvedValue({ outcome: { outcome: "cancelled" } });
        backend.setPermissionPrompter(prompter);
        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);
        const client = getVaultClient(backend);
        const edit = {
          toolCallId: "edit",
          title: "File vault/notes/a.md",
          kind: "edit",
          locations: [{ path: "/vault/notes/a.md" }],
        };
        await client.sessionUpdate({
          sessionId: "s1",
          update: { sessionUpdate: "tool_call", ...edit },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);
        await client.sessionUpdate({
          sessionId: "s1",
          update: { sessionUpdate: "tool_call", toolCallId: "cmd", title: "ls", kind: "execute" },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);
        await client.requestPermission({
          sessionId: "s1",
          toolCall: edit,
          options: [{ optionId: "allow", name: "Allow", kind: "allow_once" }],
        } as unknown as Parameters<typeof client.requestPermission>[0]);

        expect(handler.mock.calls.map(([event]) => event.update.title)).toEqual([
          "Edit notes/a.md",
          "ls",
        ]);
        expect(prompter.mock.calls[0][0].toolCall.title).toBe("Edit notes/a.md");
      });
    });

    describe("agent artifacts written by the backend's tools", () => {
      it("shows a plan file the agent writes for review as a proposed plan and a checklist file as a task list, leaving other writes as edits", async () => {
        const entries = [
          { content: "Add the heading", status: "completed", priority: "medium" },
          { content: "Check the note", status: "pending", priority: "medium" },
        ];
        const readArtifactWrite = jest.fn((update: { toolCallId: string; status?: string }) => {
          if (update.toolCallId === "plan-write") {
            return { kind: "plan", plan: "# Plan", planFilePath: "/brain/s1/plan.md" };
          }
          if (update.toolCallId === "todo-write" && update.status === "completed") {
            return { kind: "checklist", entries };
          }
          return null;
        });
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ readArtifactWrite } as Partial<AcpBackend>),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);
        const client = getVaultClient(backend);
        const send = (update: Record<string, unknown>) =>
          client.sessionUpdate({ sessionId: "s1", update } as unknown as Parameters<
            typeof client.sessionUpdate
          >[0]);
        const write = (toolCallId: string, path: string) => ({
          toolCallId,
          title: `File ${path}`,
          kind: "edit",
          locations: [{ path }],
          rawInput: { Path: path },
        });

        await send({ sessionUpdate: "tool_call", ...write("plan-write", "/brain/s1/plan.md") });
        await send({ sessionUpdate: "tool_call", ...write("todo-write", "/brain/s1/todo.md") });
        await send({
          sessionUpdate: "tool_call_update",
          ...write("todo-write", "/brain/s1/todo.md"),
          status: "completed",
          content: [{ type: "diff", path: "/brain/s1/todo.md", newText: "- [x] Add" }],
        });
        await send({ sessionUpdate: "tool_call", ...write("note-write", "/vault/a.md") });

        expect(handler.mock.calls.map(([event]) => event.update)).toEqual([
          expect.objectContaining({
            sessionUpdate: "tool_call",
            toolCallId: "plan-write",
            kind: "switch_mode",
            rawInput: { plan: "# Plan", planFilePath: "/brain/s1/plan.md" },
            locations: undefined,
          }),
          expect.objectContaining({
            sessionUpdate: "tool_call",
            toolCallId: "todo-write",
            kind: "edit",
            locations: [{ path: "/brain/s1/todo.md" }],
          }),
          expect.objectContaining({
            sessionUpdate: "tool_call_update",
            toolCallId: "todo-write",
            kind: "other",
            vendorToolName: "TodoWrite",
            rawInput: { todos: entries },
            content: undefined,
            locations: undefined,
          }),
          { sessionUpdate: "plan", entries },
          expect.objectContaining({
            sessionUpdate: "tool_call",
            toolCallId: "note-write",
            kind: "edit",
            locations: [{ path: "/vault/a.md" }],
          }),
        ]);
      });
    });

    describe("setAskUserQuestionPrompter()", () => {
      const form = {
        mode: "form",
        sessionId: "s1",
        message: "Choose an approach",
        requestedSchema: {
          type: "object",
          required: ["approach"],
          properties: {
            approach: {
              type: "string",
              title: "Approach",
              _meta: { codex: { isOther: false } },
              oneOf: [
                { const: "simple", title: "Simple" },
                { const: "complex", title: "Complex" },
              ],
            },
          },
        },
      };

      async function openElicitationBackend(overrides: Partial<AcpBackend> = {}) {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(overrides),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const client = getVaultClient(backend) as VaultClient & {
          createElicitation: (
            params: unknown,
            requestId: string,
            signal: AbortSignal
          ) => Promise<unknown>;
        };
        return { backend, client };
      }

      it("advertises forms and returns field-id content from the owning session (https://github.com/Brevilabs/obsidian-copilot-private/issues/551)", async () => {
        const { backend, client } = await openElicitationBackend();
        expect(mockInitializeRequest).toHaveBeenCalledWith(
          expect.objectContaining({
            clientCapabilities: expect.objectContaining({ elicitation: { form: {} } }),
          })
        );
        const prompter = jest.fn().mockResolvedValue({ approach: "Simple" });
        backend.setAskUserQuestionPrompter(prompter);
        const signal = new AbortController().signal;
        const result = await client.createElicitation(form, "rpc-1", signal);
        expect(prompter).toHaveBeenCalledWith(
          expect.objectContaining({
            sessionId: "s1",
            requestId: "rpc-1",
            questions: [expect.objectContaining({ answerKey: "approach" })],
            signal,
          })
        );
        expect(result).toEqual({ action: "accept", content: { approach: "simple" } });
      });

      it("returns cancel when the user dismisses the card (https://github.com/Brevilabs/obsidian-copilot-private/issues/551)", async () => {
        const { backend, client } = await openElicitationBackend();
        backend.setAskUserQuestionPrompter(jest.fn().mockResolvedValue({}));
        await expect(
          client.createElicitation(form, "rpc-2", new AbortController().signal)
        ).resolves.toEqual({ action: "cancel" });
      });

      it("declines unsupported forms without displaying a card (https://github.com/Brevilabs/obsidian-copilot-private/issues/551)", async () => {
        const { backend, client } = await openElicitationBackend();
        const prompter = jest.fn();
        backend.setAskUserQuestionPrompter(prompter);
        await expect(
          client.createElicitation(
            {
              ...form,
              requestedSchema: { type: "object", properties: { count: { type: "number" } } },
            },
            "rpc-3",
            new AbortController().signal
          )
        ).resolves.toEqual({ action: "decline" });
        expect(prompter).not.toHaveBeenCalled();
      });

      it("shows a standard choice form without Codex metadata only when the backend accepts standard forms, and declines it otherwise", async () => {
        const standardForm = {
          ...form,
          requestedSchema: {
            type: "object",
            properties: {
              size: { type: "string", title: "Size", oneOf: [{ const: "s", title: "small" }] },
            },
          },
        };
        const answer = async (overrides: Partial<AcpBackend>) => {
          const { backend, client } = await openElicitationBackend(overrides);
          backend.setAskUserQuestionPrompter(jest.fn().mockResolvedValue({ size: "small" }));
          return client.createElicitation(standardForm, "rpc-4", new AbortController().signal);
        };

        await expect(answer({ acceptsStandardElicitationForms: true })).resolves.toEqual({
          action: "accept",
          content: { size: "s" },
        });
        await expect(answer({})).resolves.toEqual({ action: "decline" });
      });
    });

    describe("newSession()", () => {
      async function makeListingBackend(): Promise<AcpBackendProcess> {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { list: {} } },
        };
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        return backend;
      }

      const FEEDBACK_SERVER = {
        name: "obsidian-copilot",
        url: "http://127.0.0.1:4100/mcp",
        headers: { Authorization: "Bearer t0k3n" },
        readOnlyToolNames: [],
      };

      it("passes Copilot's MCP servers to session/new as HTTP servers when the agent advertises HTTP MCP", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { mcpCapabilities: { http: true } },
        };
        const backend = await startBackend();
        await backend.newSession({ cwd: "/vault", mcpServers: [FEEDBACK_SERVER] });
        const req = mockNewSession.mock.calls[0][0] as { mcpServers: unknown[] };
        expect(req.mcpServers).toEqual([
          {
            type: "http",
            name: "obsidian-copilot",
            url: "http://127.0.0.1:4100/mcp",
            headers: [{ name: "Authorization", value: "Bearer t0k3n" }],
          },
        ]);
      });

      it("sends the backend's session metadata with session/new", async () => {
        const meta = { antigravity: { systemPrompt: { append: "Be brief." } } };
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ newSessionMeta: () => meta }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        await backend.newSession({ cwd: "/vault" });

        expect(mockNewSession.mock.calls[0][0]).toMatchObject({ _meta: meta });
      });

      it("lets the backend prepare the vault before session/new, and opens no chat when that fails", async () => {
        const prepareSession = jest.fn().mockResolvedValue(undefined);
        const backend = new AcpBackendProcess(
          buildApp("/my-vault"),
          buildStubBackend({ prepareSession }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        await backend.newSession({ cwd: "/my-vault/project" });
        prepareSession.mockRejectedValueOnce(new Error("vault not ready"));
        const refused = backend.newSession({ cwd: "/my-vault" });

        await expect(refused).rejects.toThrow("vault not ready");
        expect(prepareSession).toHaveBeenCalledWith({ vaultBasePath: "/my-vault" });
        expect(mockNewSession).toHaveBeenCalledTimes(1);
      });

      it("sends no session metadata when the backend has none", async () => {
        const backend = await startBackend();

        await backend.newSession({ cwd: "/vault" });

        expect(mockNewSession.mock.calls[0][0]).not.toHaveProperty("_meta");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/672 starts the chat without Copilot's MCP servers when the agent never advertised HTTP MCP", async () => {
        mockInitializeResult = { protocolVersion: 1 };
        const backend = await startBackend();
        await backend.newSession({ cwd: "/vault", mcpServers: [FEEDBACK_SERVER] });
        const req = mockNewSession.mock.calls[0][0] as { mcpServers: unknown[] };
        expect(req.mcpServers).toEqual([]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/561 requests recovery and explains the failure when a new chat finds the internal service stopped", async () => {
        const backend = await makeListingBackend();
        await backend.newSession({ cwd: "/vault" });
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        mockNewSession.mockRejectedValueOnce(serviceFailure());
        mockListSessions.mockRejectedValueOnce(serviceFailure());

        await expect(backend.newSession({ cwd: "/vault" })).rejects.toThrow(
          "opencode's internal service stopped. Please try again."
        );
        expect(recover).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/anomalyco/opencode/issues/51716 rethrows the original error without recovery when the service still answers a session list", async () => {
        const backend = await makeListingBackend();
        await backend.newSession({ cwd: "/vault" });
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        const failure = serviceFailure();
        mockNewSession.mockRejectedValueOnce(failure);

        await expect(backend.newSession({ cwd: "/missing" })).rejects.toBe(failure);
        expect(recover).not.toHaveBeenCalled();
      });

      it("https://github.com/anomalyco/opencode/issues/51716 rethrows internal errors without probing when the agent cannot list sessions", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        await backend.newSession({ cwd: "/vault" });
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        const failure = serviceFailure();
        mockNewSession.mockRejectedValueOnce(failure);

        await expect(backend.newSession({ cwd: "/vault" })).rejects.toBe(failure);
        expect(mockListSessions).not.toHaveBeenCalled();
        expect(recover).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/561 reports a start failure without requesting recovery when the service fails before serving any session", async () => {
        const backend = await makeListingBackend();
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        mockNewSession.mockRejectedValueOnce(serviceFailure());
        mockListSessions.mockRejectedValueOnce(serviceFailure());

        await expect(backend.newSession({ cwd: "/vault" })).rejects.toThrow(
          "opencode's internal service failed to start. Check the Copilot log for its error."
        );
        expect(recover).not.toHaveBeenCalled();
      });
    });

    describe("resumeSession()", () => {
      it("passes Copilot's MCP servers to session/resume when the agent advertises HTTP MCP", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: {
            sessionCapabilities: { resume: {} },
            mcpCapabilities: { http: true },
          },
        };
        const backend = await startBackend();
        await backend.resumeSession({
          sessionId: "s1",
          cwd: "/vault",
          mcpServers: [
            {
              name: "obsidian-copilot",
              url: "http://127.0.0.1:1/mcp",
              headers: {},
              readOnlyToolNames: [],
            },
          ],
        });
        const req = mockResumeSession.mock.calls[0][0] as { mcpServers: unknown[] };
        expect(req.mcpServers).toEqual([
          { type: "http", name: "obsidian-copilot", url: "http://127.0.0.1:1/mcp", headers: [] },
        ]);
      });

      it("sends the backend's resume metadata with session/resume", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { resume: {} } },
        };
        const meta = { antigravity: { systemPrompt: { append: "Be brief." } } };
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ resumeSessionMeta: () => meta }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        await backend.resumeSession({ sessionId: "s1", cwd: "/vault" });

        expect(mockResumeSession.mock.calls[0][0]).toEqual({
          sessionId: "s1",
          cwd: "/vault",
          mcpServers: [],
          _meta: meta,
        });
      });

      it("lets the backend prepare the vault before session/resume, and reopens nothing when that fails", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { resume: {} } },
        };
        const prepareSession = jest.fn().mockRejectedValue(new Error("vault not ready"));
        const backend = new AcpBackendProcess(
          buildApp("/my-vault"),
          buildStubBackend({ prepareSession }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        await expect(backend.resumeSession({ sessionId: "s1", cwd: "/my-vault" })).rejects.toThrow(
          "vault not ready"
        );
        expect(prepareSession).toHaveBeenCalledWith({ vaultBasePath: "/my-vault" });
        expect(mockResumeSession).not.toHaveBeenCalled();
      });

      it("sends the session's cwd with no MCP servers to session/resume", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { resume: {} } },
        };
        const backend = await startBackend();
        await backend.resumeSession({ sessionId: "s1", cwd: "/vault" });
        expect(mockResumeSession.mock.calls[0][0]).toEqual({
          sessionId: "s1",
          cwd: "/vault",
          mcpServers: [],
        });
      });
    });

    describe("loadSession()", () => {
      function replayer(backend: AcpBackendProcess): (update: unknown) => void {
        const client = getVaultClient(backend) as unknown as {
          sessionUpdate: (n: unknown) => void;
        };
        return (update: unknown) => client.sessionUpdate({ sessionId: "ses_load", update });
      }

      async function startLoadCapableBackend(): Promise<AcpBackendProcess> {
        mockInitializeResult = { protocolVersion: 1, agentCapabilities: { loadSession: true } };
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        return backend;
      }

      it("passes Copilot's MCP servers to session/load when the agent advertises HTTP MCP", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { loadSession: true, mcpCapabilities: { http: true } },
        };
        const backend = await startBackend();
        await backend.loadSession({
          sessionId: "s1",
          cwd: "/vault",
          mcpServers: [
            {
              name: "obsidian-copilot",
              url: "http://127.0.0.1:1/mcp",
              headers: {},
              readOnlyToolNames: [],
            },
          ],
        });
        const req = mockLoadSession.mock.calls[0][0] as { mcpServers: unknown[] };
        expect(req.mcpServers).toEqual([
          { type: "http", name: "obsidian-copilot", url: "http://127.0.0.1:1/mcp", headers: [] },
        ]);
      });

      it("lets the backend prepare the vault before session/load, and loads nothing when that fails", async () => {
        mockInitializeResult = { protocolVersion: 1, agentCapabilities: { loadSession: true } };
        const prepareSession = jest.fn().mockRejectedValue(new Error("vault not ready"));
        const backend = new AcpBackendProcess(
          buildApp("/my-vault"),
          buildStubBackend({ prepareSession }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        await expect(backend.loadSession({ sessionId: "s1", cwd: "/my-vault" })).rejects.toThrow(
          "vault not ready"
        );
        expect(prepareSession).toHaveBeenCalledWith({ vaultBasePath: "/my-vault" });
        expect(mockLoadSession).not.toHaveBeenCalled();
      });

      it("returns the session id and the state the agent reports", async () => {
        const backend = await startLoadCapableBackend();
        mockLoadSession.mockResolvedValueOnce({});

        const result = await backend.loadSession({ sessionId: "ses_load", cwd: "/vault" });

        expect(result.sessionId).toBe("ses_load");
        expect(result).not.toHaveProperty("transcript");
      });

      it("reports session/load as unsupported without sending it when the backend reopens chats with session/resume, so an unknown session fails on reopen instead of on the next prompt", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } },
        };
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ reopensWithResume: true }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        await expect(
          backend.loadSession({ sessionId: "ses_load", cwd: "/vault" })
        ).rejects.toBeInstanceOf(MethodUnsupportedError);
        expect(mockLoadSession).not.toHaveBeenCalled();
      });

      it("resolves only after the frames the agent replays ahead of its response reach the session's handler (https://github.com/Brevilabs/obsidian-copilot-private/issues/602)", async () => {
        const backend = await startLoadCapableBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_load", handler);
        mockLoadSession.mockImplementationOnce(async () => {
          const push = replayer(backend);
          push({
            sessionUpdate: "user_message_chunk",
            messageId: "m1",
            content: { type: "text", text: "hi" },
          });
          push({
            sessionUpdate: "agent_message_chunk",
            messageId: "m2",
            content: { type: "text", text: "hello" },
          });
          return {};
        });

        await backend.loadSession({ sessionId: "ses_load", cwd: "/vault" });

        expect(handler.mock.calls.map((c) => c[0].update.sessionUpdate)).toEqual([
          "user_message_chunk",
          "agent_message_chunk",
        ]);
      });

      it("labels a replayed compaction that carries no trigger as manual, the label that does not claim it was automatic (https://github.com/Brevilabs/obsidian-copilot-private/issues/638)", async () => {
        const backend = await startLoadCapableBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_load", handler);
        mockLoadSession.mockImplementationOnce(async () => {
          replayer(backend)({
            sessionUpdate: "compaction_update",
            compactionId: "past",
            status: "completed",
          });
          return {};
        });

        await backend.loadSession({ sessionId: "ses_load", cwd: "/vault" });

        expect(handler.mock.calls.map(([e]) => [e.update.id, e.update.trigger])).toEqual([
          ["past", "manual"],
        ]);
      });
    });

    describe("prompt()", () => {
      function promptMock(backend: AcpBackendProcess): jest.Mock {
        return (backend as unknown as { connection: { prompt: jest.Mock } }).connection.prompt;
      }

      async function makeBackend(): Promise<AcpBackendProcess> {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { list: {} } },
        };
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        return backend;
      }

      function promptTurn(
        backend: AcpBackendProcess,
        prompt: PromptContent[] = [],
        handler: jest.Mock = jest.fn()
      ): Promise<SessionEvent["update"]> {
        return new Promise((resolve, reject) => {
          backend.registerSessionHandler("s1", (event) => {
            handler(event);
            if (event.update.sessionUpdate === "turn_ended") resolve(event.update);
          });
          backend.prompt({ sessionId: "s1", promptId: "p1", prompt }).catch(reject);
        });
      }

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 resolves once session/prompt is sent, reporting delivery and the turn's start, and ends the turn when the agent answers", async () => {
        const backend = await makeBackend();
        const updates: SessionEvent["update"][] = [];
        let endTurn!: (update: SessionEvent["update"]) => void;
        const turnEnded = new Promise<SessionEvent["update"]>((resolve) => (endTurn = resolve));
        backend.registerSessionHandler("s1", ({ update }) => {
          updates.push(update);
          if (update.sessionUpdate === "turn_ended") endTurn(update);
        });
        let answer!: (result: { stopReason: string }) => void;
        promptMock(backend).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));

        await backend.prompt({ sessionId: "s1", promptId: "p1", prompt: [] });

        expect(updates).toEqual([
          { sessionUpdate: "message_delivered", promptId: "p1" },
          { sessionUpdate: "turn_started", turnId: "p1" },
        ]);
        answer({ stopReason: "max_tokens" });
        await expect(turnEnded).resolves.toEqual({
          sessionUpdate: "turn_ended",
          turnId: "p1",
          stopReason: "max_tokens",
        });
      });

      it("ends the turn with the turn diff its backend reads from the prompt result's metadata https://github.com/Brevilabs/obsidian-copilot-private/issues/347", async () => {
        const readTurnDiff = jest.fn(() => ({
          root: "/repo",
          unifiedDiff: "diff --git a/x b/x\n",
        }));
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ readTurnDiff }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        promptMock(backend).mockResolvedValueOnce({
          stopReason: "end_turn",
          _meta: { vendor: { diff: "raw" } },
        });

        const turnEnd = await promptTurn(backend);

        expect(readTurnDiff).toHaveBeenCalledWith({ vendor: { diff: "raw" } });
        expect(turnEnd).toEqual({
          sessionUpdate: "turn_ended",
          turnId: "p1",
          stopReason: "end_turn",
          turnDiff: { root: "/repo", unifiedDiff: "diff --git a/x b/x\n" },
        });
      });

      it.each([
        [
          "ends a turn the agent closed right after a declined permission as cancelled",
          true,
          false,
          "cancelled",
        ],
        [
          "keeps end_turn when the agent replied after the declined permission",
          true,
          true,
          "end_turn",
        ],
        [
          "keeps end_turn for a backend that does not end turns on a decline",
          false,
          false,
          "end_turn",
        ],
      ])("%s", async (_case, endsTurnWhenPermissionDeclined, repliesAfter, expected) => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ endsTurnWhenPermissionDeclined }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        backend.setPermissionPrompter(
          jest.fn().mockResolvedValue({ outcome: { outcome: "selected", optionId: "deny" } })
        );
        const client = getVaultClient(backend);
        promptMock(backend).mockImplementationOnce(async () => {
          await client.requestPermission({
            sessionId: "s1",
            toolCall: { toolCallId: "tc1", title: "File notes/a.md" },
            options: [
              { optionId: "allow", name: "Allow", kind: "allow_once" },
              { optionId: "deny", name: "Deny", kind: "reject_once" },
            ],
          } as unknown as Parameters<typeof client.requestPermission>[0]);
          if (repliesAfter) {
            await client.sessionUpdate({
              sessionId: "s1",
              update: {
                sessionUpdate: "agent_message_chunk",
                content: { type: "text", text: "Okay, I left it." },
              },
            } as unknown as Parameters<typeof client.sessionUpdate>[0]);
          }
          return { stopReason: "end_turn" };
        });

        const turnEnd = await promptTurn(backend);

        expect(turnEnd).toMatchObject({ stopReason: expected });
      });

      describe("replies the agent starts after its turn ends", () => {
        type Wire = Parameters<VaultClient["sessionUpdate"]>[0];

        async function afterFirstTurn(repliesAfterTurnEnds: boolean): Promise<{
          backend: AcpBackendProcess;
          send: (update: Record<string, unknown>) => Promise<void>;
          updates: SessionEvent["update"][];
        }> {
          mockInitializeResult = { protocolVersion: 1, agentCapabilities: {} };
          const backend = new AcpBackendProcess(
            buildApp(),
            buildStubBackend({ repliesAfterTurnEnds }),
            "1.0.0",
            buildStubDescriptor()
          );
          await backend.start();
          const updates: SessionEvent["update"][] = [];
          await promptTurn(backend, [], jest.fn());
          backend.registerSessionHandler("s1", ({ update }) => updates.push(update));
          const client = getVaultClient(backend);
          const send = (update: Record<string, unknown>) =>
            client.sessionUpdate({ sessionId: "s1", update } as unknown as Wire);
          return { backend, send, updates };
        }

        const reportChunk = {
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: "The service exited with code 0." },
        };
        const usage = { sessionUpdate: "usage_update", used: 16514, size: 1048576 };

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1055 gives a report the agent streams after its turn ended a turn of its own, ended by the usage agy reports after the model call", async () => {
          const { send, updates } = await afterFirstTurn(true);

          await send(reportChunk);
          await send(usage);

          const kinds = updates.map((u) => u.sessionUpdate);
          expect(kinds).toEqual([
            "turn_started",
            "agent_message_chunk",
            "usage_update",
            "turn_ended",
          ]);
          const started = updates[0] as { turnId: string };
          expect(started.turnId).not.toBe("p1");
          expect(updates[3]).toEqual({
            sessionUpdate: "turn_ended",
            turnId: started.turnId,
            stopReason: "end_turn",
          });
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1055 keeps a late update to an earlier turn's tool call on that call without opening a reply", async () => {
          const { send, updates } = await afterFirstTurn(true);

          await send({
            sessionUpdate: "tool_call_update",
            toolCallId: "daemon",
            status: "completed",
          });

          expect(updates.map((u) => u.sessionUpdate)).toEqual(["tool_call_update"]);
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1055 ends the agent's own reply as cancelled when the user stops it", async () => {
          const { backend, send, updates } = await afterFirstTurn(true);
          await send(reportChunk);

          await backend.cancel({ sessionId: "s1" });

          expect(updates.at(-1)).toEqual({
            sessionUpdate: "turn_ended",
            turnId: (updates[0] as { turnId: string }).turnId,
            stopReason: "cancelled",
          });
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1055 opens no extra turn for text that arrives while a prompt is open", async () => {
          mockInitializeResult = { protocolVersion: 1, agentCapabilities: {} };
          const backend = new AcpBackendProcess(
            buildApp(),
            buildStubBackend({ repliesAfterTurnEnds: true }),
            "1.0.0",
            buildStubDescriptor()
          );
          await backend.start();
          const updates: SessionEvent["update"][] = [];
          backend.registerSessionHandler("s1", ({ update }) => updates.push(update));
          promptMock(backend).mockReturnValueOnce(new Promise(() => undefined));
          await backend.prompt({ sessionId: "s1", promptId: "p1", prompt: [] });

          await getVaultClient(backend).sessionUpdate({
            sessionId: "s1",
            update: reportChunk,
          } as unknown as Wire);

          expect(updates.map((u) => u.sessionUpdate)).toEqual([
            "message_delivered",
            "turn_started",
            "agent_message_chunk",
          ]);
        });

        it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1055 opens no turn for a backend that does not reply after its turns", async () => {
          const { send, updates } = await afterFirstTurn(false);

          await send(reportChunk);
          await send(usage);

          expect(updates.map((u) => u.sessionUpdate)).toEqual([
            "agent_message_chunk",
            "usage_update",
          ]);
        });
      });

      describe("synthesized manual compaction", () => {
        async function compactionUpdates(
          synthesizesManualCompaction: boolean,
          promptText: string,
          answer: () => Promise<{ stopReason: string }>
        ): Promise<SessionEvent["update"][]> {
          const backend = new AcpBackendProcess(
            buildApp(),
            buildStubBackend({ synthesizesManualCompaction }),
            "1.0.0",
            buildStubDescriptor()
          );
          await backend.start();
          promptMock(backend).mockImplementationOnce(answer);
          const handler = jest.fn();
          await promptTurn(backend, [{ type: "text", text: promptText }], handler);
          return handler.mock.calls
            .map(([e]) => e.update)
            .filter((u) => u.sessionUpdate === "compaction" || u.sessionUpdate.startsWith("turn_"));
        }

        it("reports a bare /compact turn as a manual compaction that completes before the turn ends", async () => {
          const updates = await compactionUpdates(true, "/compact", async () => ({
            stopReason: "end_turn",
          }));

          expect(updates).toEqual([
            { sessionUpdate: "turn_started", turnId: "p1" },
            {
              sessionUpdate: "compaction",
              id: "p1",
              trigger: "manual",
              status: "in_progress",
            },
            { sessionUpdate: "compaction", id: "p1", trigger: "manual", status: "completed" },
            { sessionUpdate: "turn_ended", turnId: "p1", stopReason: "end_turn" },
          ]);
        });

        it("reports a cancelled /compact turn as a cancelled compaction", async () => {
          const updates = await compactionUpdates(true, "/compact", async () => ({
            stopReason: "cancelled",
          }));

          expect(updates).toContainEqual(expect.objectContaining({ status: "cancelled" }));
        });

        it("reports a /compact turn that stops for any reason other than its end as a failed compaction, not a completed one", async () => {
          const updates = await compactionUpdates(true, "/compact", async () => ({
            stopReason: "max_tokens",
          }));

          expect(updates.filter((u) => u.sessionUpdate === "compaction").at(-1)).toEqual({
            sessionUpdate: "compaction",
            id: "p1",
            trigger: "manual",
            status: "failed",
          });
        });

        it("reports a rejected /compact turn as a failed compaction with the error", async () => {
          const updates = await compactionUpdates(true, "/compact", async () => {
            throw new Error("quota exhausted");
          });

          expect(updates).toContainEqual(
            expect.objectContaining({ status: "failed", error: "quota exhausted" })
          );
        });

        it("reports no compaction for an ordinary prompt", async () => {
          const updates = await compactionUpdates(true, "summarize my note", async () => ({
            stopReason: "end_turn",
          }));

          expect(updates.filter((u) => u.sessionUpdate === "compaction")).toEqual([]);
        });

        it("leaves compaction to the agent's own updates when the backend does not synthesize it", async () => {
          const updates = await compactionUpdates(false, "/compact", async () => ({
            stopReason: "end_turn",
          }));

          expect(updates.filter((u) => u.sessionUpdate === "compaction")).toEqual([]);
        });
      });

      describe("compaction trigger", () => {
        async function compactionTriggersDuring(
          promptText: string,
          compactionIds: string[]
        ): Promise<string[]> {
          const backend = await makeBackend();
          const handler = jest.fn();
          backend.registerSessionHandler("s1", handler);
          const client = getVaultClient(backend);
          promptMock(backend).mockImplementationOnce(async () => {
            for (const compactionId of compactionIds) {
              await client.sessionUpdate({
                sessionId: "s1",
                update: { sessionUpdate: "compaction_update", compactionId, status: "in_progress" },
              } as unknown as Parameters<typeof client.sessionUpdate>[0]);
            }
            return { stopReason: "end_turn" };
          });

          await promptTurn(backend, [{ type: "text", text: promptText }], handler);

          return handler.mock.calls
            .map(([e]) => e.update)
            .filter((u) => u.sessionUpdate === "compaction")
            .map((u) => u.trigger);
        }

        it("labels a compaction manual when the turn is a bare /compact (https://github.com/Brevilabs/obsidian-copilot-private/issues/636)", async () => {
          await expect(compactionTriggersDuring("/compact", ["c1"])).resolves.toEqual(["manual"]);
        });

        it("labels a compaction auto when the turn is an ordinary prompt because codex sends no trigger (https://github.com/Brevilabs/obsidian-copilot-private/issues/636)", async () => {
          await expect(compactionTriggersDuring("summarize my note", ["c1"])).resolves.toEqual([
            "auto",
          ]);
        });

        it("labels a compaction auto after a manual /compact turn has ended", async () => {
          const backend = await makeBackend();
          const handler = jest.fn();
          backend.registerSessionHandler("s1", handler);
          const client = getVaultClient(backend);
          promptMock(backend).mockResolvedValueOnce({ stopReason: "end_turn" });
          await promptTurn(backend, [{ type: "text", text: "/compact" }], handler);

          await client.sessionUpdate({
            sessionId: "s1",
            update: {
              sessionUpdate: "compaction_update",
              compactionId: "c2",
              status: "in_progress",
            },
          } as unknown as Parameters<typeof client.sessionUpdate>[0]);

          expect(
            handler.mock.calls
              .map(([e]) => e.update)
              .filter((u) => u.sessionUpdate === "compaction")
          ).toEqual([
            expect.objectContaining({ sessionUpdate: "compaction", id: "c2", trigger: "auto" }),
          ]);
        });

        it("labels a compaction auto after a /compact prompt is rejected because the subprocess is gone", async () => {
          const backend = await makeBackend();
          const handler = jest.fn();
          backend.registerSessionHandler("s1", handler);
          const client = getVaultClient(backend);
          (backend as unknown as { connection: null }).connection = null;
          await expect(
            backend.prompt({
              sessionId: "s1",
              promptId: "p1",
              prompt: [{ type: "text", text: "/compact" }],
            })
          ).rejects.toThrow();

          await client.sessionUpdate({
            sessionId: "s1",
            update: {
              sessionUpdate: "compaction_update",
              compactionId: "c2",
              status: "in_progress",
            },
          } as unknown as Parameters<typeof client.sessionUpdate>[0]);

          expect(
            handler.mock.calls
              .map(([e]) => e.update)
              .filter((u) => u.sessionUpdate === "compaction")
          ).toEqual([
            expect.objectContaining({ sessionUpdate: "compaction", id: "c2", trigger: "auto" }),
          ]);
        });

        it("labels a compaction auto after a manual /compact turn fails", async () => {
          const backend = await makeBackend();
          const handler = jest.fn();
          backend.registerSessionHandler("s1", handler);
          const client = getVaultClient(backend);
          promptMock(backend).mockRejectedValueOnce(new Error("agent exited"));
          await promptTurn(backend, [{ type: "text", text: "/compact" }], handler);

          await client.sessionUpdate({
            sessionId: "s1",
            update: {
              sessionUpdate: "compaction_update",
              compactionId: "c2",
              status: "in_progress",
            },
          } as unknown as Parameters<typeof client.sessionUpdate>[0]);

          expect(
            handler.mock.calls
              .map(([e]) => e.update)
              .filter((u) => u.sessionUpdate === "compaction")
          ).toEqual([
            expect.objectContaining({ sessionUpdate: "compaction", id: "c2", trigger: "auto" }),
          ]);
        });
      });

      it("ends the turn with only the stop reason for a backend that reads no turn diff", async () => {
        const backend = await makeBackend();
        promptMock(backend).mockResolvedValueOnce({
          stopReason: "end_turn",
          _meta: { vendor: { diff: "raw" } },
        });

        await expect(promptTurn(backend)).resolves.toEqual({
          sessionUpdate: "turn_ended",
          turnId: "p1",
          stopReason: "end_turn",
        });
      });

      it("emits a used-only usage_update from the prompt result when no live update was seen", async () => {
        const backend = await makeBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);
        promptMock(backend).mockResolvedValueOnce({
          stopReason: "end_turn",
          usage: { totalTokens: 4200, inputTokens: 100, outputTokens: 20 },
        });

        await promptTurn(backend, [], handler);

        const usageEvents = handler.mock.calls
          .map(([e]) => e)
          .filter((e) => e.update.sessionUpdate === "usage_update");
        expect(usageEvents).toHaveLength(1);
        expect(usageEvents[0].update.usage).toMatchObject({
          usedTokens: 4200,
          inputTokens: 100,
          outputTokens: 20,
        });
        expect(usageEvents[0].update.usage.contextWindow).toBeUndefined();
      });

      it("suppresses the prompt-result fallback once a live usage_update has been seen", async () => {
        const backend = await makeBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);
        const client = getVaultClient(backend);

        await client.sessionUpdate({
          sessionId: "s1",
          update: { sessionUpdate: "usage_update", used: 5000, size: 200_000 },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);

        promptMock(backend).mockResolvedValueOnce({
          stopReason: "end_turn",
          usage: { totalTokens: 999_999, inputTokens: 1, outputTokens: 1 },
        });
        await promptTurn(backend, [], handler);

        const usageEvents = handler.mock.calls
          .map(([e]) => e)
          .filter((e) => e.update.sessionUpdate === "usage_update");
        expect(usageEvents).toHaveLength(1);
        expect(usageEvents[0].update.usage).toMatchObject({
          usedTokens: 5000,
          contextWindow: 200_000,
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/561 requests recovery and explains the failure when the internal service stops", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        promptMock(backend).mockRejectedValue(serviceFailure());
        mockListSessions.mockRejectedValueOnce(serviceFailure());

        await expect(promptTurn(backend)).resolves.toMatchObject({
          error: new Error("opencode's internal service stopped. Please try again."),
        });
        expect(recover).toHaveBeenCalledTimes(1);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/561 rethrows internal errors without requesting recovery while the service still answers a session list", async () => {
        const backend = await makeBackend();
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        const failure = new RequestError(-32603, "Internal error: Provider offline");
        promptMock(backend).mockRejectedValue(failure);

        expect(await promptTurn(backend)).toMatchObject({ error: failure });
        expect(recover).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/175 ends a running turn with the request's failure when the agent exits mid-turn", async () => {
        const backend = await makeBackend();
        let fail!: (error: Error) => void;
        promptMock(backend).mockReturnValueOnce(new Promise((_resolve, reject) => (fail = reject)));
        const turnEnded = promptTurn(backend);

        mockProcessIsRunning = false;
        for (const fn of exitListeners) fn();
        fail(new Error("ACP connection closed"));

        expect(await turnEnded).toMatchObject({
          sessionUpdate: "turn_ended",
          turnId: "p1",
          error: new Error("ACP connection closed"),
        });
      });

      it("rejects with a has-exited error and reports not running after the subprocess exits", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);

        mockProcessIsRunning = false;
        for (const fn of exitListeners) fn();

        await expect(
          backend.prompt({ sessionId: "s1", promptId: "p1", prompt: [] })
        ).rejects.toThrow(/has exited/);
        expect(backend.isRunning()).toBe(false);
      });

      it("rejects with a start() hint when the backend was never started", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await expect(
          backend.prompt({ sessionId: "s1", promptId: "p1", prompt: [] })
        ).rejects.toThrow(/start\(\)/);
      });
    });

    describe("readContextWindow()", () => {
      function usageEvents(handler: jest.Mock): { update: { usage: Record<string, unknown> } }[] {
        return handler.mock.calls
          .map(([e]) => e)
          .filter((e) => e.update.sessionUpdate === "usage_update");
      }

      async function makeBackend(
        readContextWindow: jest.Mock
      ): Promise<{ backend: AcpBackendProcess; handler: jest.Mock }> {
        mockNewSession.mockResolvedValue({
          sessionId: "s1",
          configOptions: modelOptions("copilot-plus/gemini-3-pro"),
        } as unknown as { sessionId: string });
        const backend = new AcpBackendProcess(
          buildApp(),
          { ...buildStubBackend(), readContextWindow },
          "1.0.0",
          modelDescriptor()
        );
        await backend.start();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);
        return { backend, handler };
      }

      function sendUsage(backend: AcpBackendProcess, used: number, size?: number): Promise<void> {
        const client = getVaultClient(backend);
        return client.sessionUpdate({
          sessionId: "s1",
          update: { sessionUpdate: "usage_update", used, ...(size ? { size } : {}) },
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);
      }

      it("returns the backend-read window from one read per model and null for an unknown model", async () => {
        const readContextWindow = jest.fn().mockResolvedValue(1_048_576);
        const { backend } = await makeBackend(readContextWindow);

        await expect(backend.readContextWindow("copilot-plus/gemini-3-pro")).resolves.toBe(
          1_048_576
        );
        await expect(backend.readContextWindow("copilot-plus/gemini-3-pro")).resolves.toBe(
          1_048_576
        );
        expect(readContextWindow).toHaveBeenCalledTimes(1);
        await expect(backend.readContextWindow(null)).resolves.toBeNull();
      });

      it("republishes a windowless usage snapshot once the backend has supplied the window", async () => {
        const readContextWindow = jest.fn().mockResolvedValue(1_048_576);
        const { backend, handler } = await makeBackend(readContextWindow);

        await sendUsage(backend, 5_000);
        await settle();

        expect(readContextWindow).toHaveBeenCalledWith("copilot-plus/gemini-3-pro");
        const events = usageEvents(handler);
        expect(events[events.length - 1].update.usage).toMatchObject({
          usedTokens: 5_000,
          contextWindow: 1_048_576,
        });
      });

      it("enriches later snapshots inline, not a beat behind", async () => {
        const readContextWindow = jest.fn().mockResolvedValue(1_048_576);
        const { backend, handler } = await makeBackend(readContextWindow);
        await sendUsage(backend, 5_000);
        await settle();
        handler.mockClear();

        await sendUsage(backend, 6_000);

        expect(usageEvents(handler)).toEqual([
          expect.objectContaining({
            update: expect.objectContaining({
              usage: expect.objectContaining({ usedTokens: 6_000, contextWindow: 1_048_576 }),
            }),
          }),
        ]);
        expect(readContextWindow).toHaveBeenCalledTimes(1);
      });

      it("discards a window answer that arrives after the session switched models", async () => {
        let release!: (window: number) => void;
        const readContextWindow = jest.fn(() => new Promise((resolve) => (release = resolve)));
        const { backend, handler } = await makeBackend(readContextWindow);

        await sendUsage(backend, 5_000);
        await backend.setSessionModel({ sessionId: "s1", modelId: "ollama/llama" });
        handler.mockClear();
        release(1_048_576);
        await settle();

        expect(usageEvents(handler)).toHaveLength(0);
      });

      it("leaves a window the wire itself reported alone", async () => {
        const readContextWindow = jest.fn().mockResolvedValue(1_048_576);
        const { backend, handler } = await makeBackend(readContextWindow);

        await sendUsage(backend, 5_000, 200_000);

        expect(readContextWindow).not.toHaveBeenCalled();
        expect(usageEvents(handler)[0].update.usage).toMatchObject({ contextWindow: 200_000 });
      });

      it("asks again after an unanswered read instead of caching the failure", async () => {
        const readContextWindow = jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValue(1_048_576);
        const { backend, handler } = await makeBackend(readContextWindow);

        await sendUsage(backend, 5_000);
        await settle();
        await sendUsage(backend, 6_000);
        await settle();

        expect(readContextWindow).toHaveBeenCalledTimes(2);
        const events = usageEvents(handler);
        expect(events[events.length - 1].update.usage).toMatchObject({ contextWindow: 1_048_576 });
      });

      it("passes the snapshot through untouched when the session's model is unknown", async () => {
        const readContextWindow = jest.fn().mockResolvedValue(1_048_576);
        mockNewSession.mockResolvedValue({ sessionId: "s1" });
        const backend = new AcpBackendProcess(
          buildApp(),
          { ...buildStubBackend(), readContextWindow },
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("s1", handler);

        await sendUsage(backend, 5_000);
        await settle();

        expect(readContextWindow).not.toHaveBeenCalled();
        expect(usageEvents(handler)).toHaveLength(1);
        expect(usageEvents(handler)[0].update.usage.contextWindow).toBeUndefined();
      });
    });
  });
});
