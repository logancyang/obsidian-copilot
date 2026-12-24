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
import {
  AgentReportedError,
  AuthRequiredError,
  MethodUnsupportedError,
} from "@/agentMode/session/errors";
import { RequestError, type SessionConfigOption } from "@agentclientprotocol/sdk";
import * as agentClientProtocolSdk from "@agentclientprotocol/sdk";
import { logWarn } from "@/logger";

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
  let tapReader: ReadableStreamDefaultReader<unknown> | null = null;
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
        tapReader = reader;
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
    // Test-only: the inbound controller captured when ndJsonStream() is constructed, so a test can
    // inject wire frames (e.g. opencode/session/child_update) exactly as the server sends them.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    __inboundController: () => inbound,
    // Test-only: one read of the tap's output. The pre-SDK tap only delivers frames while the
    // connection reads them, exactly as the real SDK's connection loop does in production.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    __tapRead: () => tapReader!.read(),
  };
});

const exitListeners = new Set<() => void>();
let mockProcessIsRunning = true;

jest.mock("@/agents/customAgentsGate", () => ({ getCustomAgentsGate: () => "full" }));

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

// The mocked ndJsonStream()'s inbound controller: injecting here drives the real pre-SDK frame tap
// exactly as the server's frames would. https://github.com/logancyang/obsidian-copilot/issues/5035
function wireInbound(): ReadableStreamDefaultController<unknown> {
  const controller = (
    agentClientProtocolSdk as unknown as {
      __inboundController: () => ReadableStreamDefaultController<unknown> | null;
    }
  ).__inboundController();
  if (!controller) throw new Error("backend not started: no inbound wire controller");
  return controller;
}

// One read of the tap's output: it drives the pre-SDK pump, exactly as the connection's read loop
// does in production. https://github.com/logancyang/obsidian-copilot/issues/5035
function tapRead(): Promise<IteratorResult<unknown, unknown>> {
  return (
    agentClientProtocolSdk as unknown as {
      __tapRead: () => Promise<IteratorResult<unknown, unknown>>;
    }
  ).__tapRead();
}

function serviceFailure(): RequestError {
  return new RequestError(-32603, "Internal error: Internal service failure");
}

function buildApp(basePath = "/vault"): App {
  const adapter = new (FileSystemAdapter as unknown as new (basePath: string) => unknown)(basePath);
  return {
    vault: { adapter, getName: () => basePath.split(/[/\\]/).filter(Boolean).at(-1) ?? "" },
  } as unknown as App;
}

const HINTED_SERVER = Object.freeze({
  name: "obsidian-copilot",
  url: "http://127.0.0.1:4100/mcp",
  headers: {},
  readOnlyToolNames: [],
});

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

    function parentSend(backend: AcpBackendProcess, sessionId = "ses_root") {
      const client = getVaultClient(backend);
      return (update: Record<string, unknown>) =>
        client.sessionUpdate({
          sessionId,
          update,
        } as unknown as Parameters<typeof client.sessionUpdate>[0]);
    }

    // Child frames are consumed by the pre-SDK tap; a downstream frame after them pulls everything
    // queued before it through the tap, exactly as the connection's read loop does in production.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    async function childFrames(...params: Record<string, unknown>[]): Promise<void> {
      const source = wireInbound();
      for (const childParams of params) {
        source.enqueue({
          jsonrpc: "2.0",
          method: "opencode/session/child_update",
          params: {
            rootSessionId: "ses_root",
            parentSessionId: "ses_root",
            depth: 1,
            title: "Read notes",
            ...childParams,
          },
        });
      }
      source.enqueue({ jsonrpc: "2.0", id: "child-ping", result: null });
      await tapRead();
    }

    function taskEvents(handler: jest.Mock): SessionEvent[] {
      return handler.mock.calls.map((call: [SessionEvent]) => call[0]);
    }

    function eventsOfKind(events: SessionEvent[], kind: string): SessionEvent[] {
      return events.filter((event) => event.update.sessionUpdate === kind);
    }

    function childRoutingRecords(
      backend: AcpBackendProcess,
      ownerSessionId: string,
      childSessionId: string
    ) {
      const state = backend as unknown as {
        childTaskBySessionId: Map<string, { ownerSessionId: string }>;
        startedChildTaskBySessionId: Map<string, string>;
        endedChildTaskBySessionId: Set<string>;
        childParentBySessionId: Map<string, string>;
        childDescriptionQueue: Array<{ ownerSessionId: string }>;
        unresolvedChildUpdates: Map<string, Array<{ rootSessionId: string }>>;
        recordedChildDescriptionCalls: Map<string, Set<string>>;
        childTaskMetadataByCall: Map<string, Map<string, unknown>>;
      };
      return {
        mapping: state.childTaskBySessionId.has(childSessionId),
        started: state.startedChildTaskBySessionId.has(childSessionId),
        ended: state.endedChildTaskBySessionId.has(childSessionId),
        parent: state.childParentBySessionId.has(childSessionId),
        queuedDescription: state.childDescriptionQueue.some(
          (entry) => entry.ownerSessionId === ownerSessionId
        ),
        unresolved: [...state.unresolvedChildUpdates.values()].some((frames) =>
          frames.some((frame) => frame.rootSessionId === ownerSessionId)
        ),
        recorded: state.recordedChildDescriptionCalls.has(ownerSessionId),
        metadata: state.childTaskMetadataByCall.has(ownerSessionId),
      };
    }

    function childTaskMappingFor(
      backend: AcpBackendProcess,
      childSessionId: string
    ): { toolCallId: string; ownerSessionId: string } | undefined {
      const state = backend as unknown as {
        childTaskBySessionId: Map<
          string,
          { ownerSessionId: string; toolCallId: string; authoritative?: boolean }
        >;
      };
      const mapping = state.childTaskBySessionId.get(childSessionId);
      return mapping
        ? { toolCallId: mapping.toolCallId, ownerSessionId: mapping.ownerSessionId }
        : undefined;
    }

    // The mapping a resume displaced while the child's earlier card was still live: the routing a
    // failed resume must hand back.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    function childRoutingHandoffFor(
      backend: AcpBackendProcess,
      childSessionId: string
    ): { toolCallId: string; ownerSessionId: string } | undefined {
      const state = backend as unknown as {
        displacedChildRoutingBySessionId: Map<
          string,
          { ownerSessionId: string; toolCallId: string }
        >;
      };
      const mapping = state.displacedChildRoutingBySessionId.get(childSessionId);
      return mapping
        ? { toolCallId: mapping.toolCallId, ownerSessionId: mapping.ownerSessionId }
        : undefined;
    }

    async function armChildRoutingHandoff(backend: AcpBackendProcess): Promise<void> {
      const send = parentSend(backend);
      await send({
        sessionUpdate: "tool_call",
        toolCallId: "call_A",
        title: "subagent",
        rawInput: { description: "Read notes", prompt: "Read the notes" },
        status: "in_progress",
      });
      await childFrames({
        childSessionId: "ses_child1",
        title: "Read notes",
        type: "status",
        status: "created",
      });
      await send({
        sessionUpdate: "tool_call_update",
        toolCallId: "call_R",
        status: "in_progress",
        rawInput: {
          sessionID: "ses_child1",
          description: "Read notes again",
          prompt: "Re-read the notes",
        },
      });
    }

    function isChildRoutingRetired(backend: AcpBackendProcess, sessionId: string): boolean {
      const state = backend as unknown as {
        retiredChildRoutingSessionIds: Set<string>;
      };
      return state.retiredChildRoutingSessionIds.has(sessionId);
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

      it("clears a closed session's child routing, suppresses late reconstruction, and preserves a sibling's (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { close: {} } },
        };
        const backend = await startBackend();
        const rootHandler = jest.fn();
        const siblingHandler = jest.fn();
        backend.registerSessionHandler("ses_root", rootHandler);
        backend.registerSessionHandler("ses_sibling", siblingHandler);
        const sendRoot = parentSend(backend);
        const sendSibling = parentSend(backend, "ses_sibling");

        await sendRoot({
          sessionUpdate: "tool_call",
          toolCallId: "call_root",
          title: "subagent",
          rawInput: { description: "Read root", prompt: "Read the root notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_root_child",
          title: "Read root",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_root_buffered",
          title: undefined,
          type: "status",
          status: "created",
        });
        await sendRoot({
          sessionUpdate: "tool_call",
          toolCallId: "call_root_unused",
          title: "subagent",
          rawInput: { description: "Unused root", prompt: "Unused root prompt" },
          status: "in_progress",
        });

        await sendSibling({
          sessionUpdate: "tool_call",
          toolCallId: "call_sibling",
          title: "subagent",
          rawInput: { description: "Read sibling", prompt: "Read the sibling notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_sibling_child",
          rootSessionId: "ses_sibling",
          parentSessionId: "ses_sibling",
          title: "Read sibling",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_sibling_buffered",
          rootSessionId: "ses_sibling",
          parentSessionId: "ses_sibling",
          title: undefined,
          type: "status",
          status: "created",
        });
        await sendSibling({
          sessionUpdate: "tool_call",
          toolCallId: "call_sibling_unused",
          title: "subagent",
          rawInput: { description: "Unused sibling", prompt: "Unused sibling prompt" },
          status: "in_progress",
        });

        expect(eventsOfKind(taskEvents(rootHandler), "task_started")).toHaveLength(1);
        expect(eventsOfKind(taskEvents(siblingHandler), "task_started")).toHaveLength(1);
        const rootRecords = {
          mapping: true,
          started: true,
          ended: false,
          parent: true,
          queuedDescription: true,
          unresolved: true,
          recorded: true,
          metadata: true,
        };
        expect(childRoutingRecords(backend, "ses_root", "ses_root_child")).toEqual(rootRecords);
        expect(childRoutingRecords(backend, "ses_sibling", "ses_sibling_child")).toEqual(
          rootRecords
        );

        await backend.closeSession({ sessionId: "ses_root" });
        expect(mockCloseSession).toHaveBeenCalledWith({ sessionId: "ses_root" });

        expect(childRoutingRecords(backend, "ses_root", "ses_root_child")).toEqual({
          mapping: false,
          started: false,
          ended: false,
          parent: false,
          queuedDescription: false,
          unresolved: false,
          recorded: false,
          metadata: false,
        });
        expect(childRoutingRecords(backend, "ses_sibling", "ses_sibling_child")).toEqual(
          rootRecords
        );

        await childFrames({
          childSessionId: "ses_root_late_child",
          title: "Read root",
          type: "status",
          status: "created",
        });
        await sendRoot({
          sessionUpdate: "tool_call",
          toolCallId: "call_root_late",
          title: "subagent",
          rawInput: { description: "Read root late", prompt: "Read the root notes late" },
          status: "in_progress",
        });
        await sendRoot({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_root_late",
          status: "failed",
          rawOutput: { metadata: { sessionID: "ses_root_late_child" } },
        });

        expect(childRoutingRecords(backend, "ses_root", "ses_root_late_child")).toEqual({
          mapping: false,
          started: false,
          ended: false,
          parent: false,
          queuedDescription: false,
          unresolved: false,
          recorded: false,
          metadata: false,
        });
        expect(childRoutingRecords(backend, "ses_sibling", "ses_sibling_child")).toEqual(
          rootRecords
        );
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

    describe("shutdown()", () => {
      it("clears retired child-routing markers so a new process generation starts eligible (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const unsubscribe = backend.registerSessionHandler("ses_root", jest.fn());

        unsubscribe();
        expect(isChildRoutingRetired(backend, "ses_root")).toBe(true);

        await backend.shutdown();

        expect(isChildRoutingRetired(backend, "ses_root")).toBe(false);
      });

      it("clears the recorded child dispatch so a restarted process can reuse a tool call (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        backend.registerSessionHandler("ses_root", jest.fn());
        const dispatch = {
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        } as const;
        await getVaultClient(backend).sessionUpdate({
          sessionId: "ses_root",
          update: dispatch,
        });
        const firstSource = wireInbound();
        firstSource.enqueue({
          jsonrpc: "2.0",
          method: "opencode/session/child_update",
          params: {
            rootSessionId: "ses_root",
            parentSessionId: "ses_root",
            depth: 1,
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          },
        });
        firstSource.enqueue({ jsonrpc: "2.0", id: "first-ping", result: null });
        await tapRead();
        await getVaultClient(backend).sessionUpdate({
          sessionId: "ses_root",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "call_B",
            title: "subagent",
            rawInput: { description: "Read notes", prompt: "Read the notes again" },
          },
        });

        await backend.shutdown();
        await backend.start();

        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        await getVaultClient(backend).sessionUpdate({
          sessionId: "ses_root",
          update: dispatch,
        });
        const source = wireInbound();
        source.enqueue({
          jsonrpc: "2.0",
          method: "opencode/session/child_update",
          params: {
            rootSessionId: "ses_root",
            parentSessionId: "ses_root",
            depth: 1,
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          },
        });
        source.enqueue({ jsonrpc: "2.0", id: "child-ping", result: null });
        await tapRead();

        const started = handler.mock.calls
          .map(([event]) => event)
          .filter((event) => event.update.sessionUpdate === "task_started");
        expect(started).toEqual([
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_A",
              taskId: "ses_child1",
            }),
          }),
        ]);
      });

      it("clears the failed-call registry so a restarted process can reuse a tool call (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        backend.registerSessionHandler("ses_root", jest.fn());
        const dispatch = {
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        } as const;
        await getVaultClient(backend).sessionUpdate({
          sessionId: "ses_root",
          update: dispatch,
        });
        await getVaultClient(backend).sessionUpdate({
          sessionId: "ses_root",
          update: { sessionUpdate: "tool_call_update", toolCallId: "call_A", status: "failed" },
        });

        await backend.shutdown();
        await backend.start();

        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        await getVaultClient(backend).sessionUpdate({
          sessionId: "ses_root",
          update: dispatch,
        });
        const source = wireInbound();
        source.enqueue({
          jsonrpc: "2.0",
          method: "opencode/session/child_update",
          params: {
            rootSessionId: "ses_root",
            parentSessionId: "ses_root",
            depth: 1,
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          },
        });
        source.enqueue({ jsonrpc: "2.0", id: "child-ping", result: null });
        await tapRead();

        // The previous generation failed call_A; its dead-call mark must not follow the reuse.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const started = handler.mock.calls
          .map(([event]) => event)
          .filter((event) => event.update.sessionUpdate === "task_started");
        expect(started).toEqual([
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_A",
              taskId: "ses_child1",
            }),
          }),
        ]);
        expect(
          handler.mock.calls.filter(([event]) => event.update.sessionUpdate === "task_ended")
        ).toHaveLength(0);
      });

      it("forgets a stale parent chain so a restarted descendant follows its new dispatch (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        backend.registerSessionHandler("ses_root", jest.fn());
        let source = wireInbound();
        source.enqueue({
          jsonrpc: "2.0",
          method: "opencode/session/child_update",
          params: {
            rootSessionId: "ses_root",
            parentSessionId: "ses_child1",
            depth: 2,
            childSessionId: "ses_child2",
            type: "status",
            status: "created",
          },
        });
        source.enqueue({ jsonrpc: "2.0", id: "first-ping", result: null });
        await tapRead();

        await backend.shutdown();
        await backend.start();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        await getVaultClient(backend).sessionUpdate({
          sessionId: "ses_root",
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "call_A",
            status: "completed",
            rawOutput: { metadata: { sessionID: "ses_child1" } },
          },
        });
        await getVaultClient(backend).sessionUpdate({
          sessionId: "ses_root",
          update: {
            sessionUpdate: "tool_call",
            toolCallId: "call_B",
            title: "subagent",
            rawInput: { description: "New notes", prompt: "Read the new notes" },
          },
        });

        source = wireInbound();
        source.enqueue({
          jsonrpc: "2.0",
          method: "opencode/session/child_update",
          params: {
            rootSessionId: "ses_root",
            parentSessionId: "ses_child2",
            depth: 3,
            childSessionId: "ses_child3",
            title: "New notes",
            type: "status",
            status: "created",
          },
        });
        source.enqueue({ jsonrpc: "2.0", id: "second-ping", result: null });
        await tapRead();

        let started = handler.mock.calls
          .map(([event]) => event)
          .filter((event) => event.update.sessionUpdate === "task_started");
        expect(started).toHaveLength(0);

        await getVaultClient(backend).sessionUpdate({
          sessionId: "ses_root",
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "call_B",
            status: "completed",
            rawOutput: { metadata: { sessionID: "ses_child2" } },
          },
        });
        started = handler.mock.calls
          .map(([event]) => event)
          .filter((event) => event.update.sessionUpdate === "task_started");
        expect(started).toHaveLength(0);

        // The mapped ancestor owns the card's task identity, so the descendant waits for its own
        // frame before folding into call_B's card. https://github.com/logancyang/obsidian-copilot/issues/5035
        source.enqueue({
          jsonrpc: "2.0",
          method: "opencode/session/child_update",
          params: {
            rootSessionId: "ses_root",
            parentSessionId: "ses_root",
            depth: 1,
            childSessionId: "ses_child2",
            type: "status",
            status: "created",
          },
        });
        source.enqueue({ jsonrpc: "2.0", id: "third-ping", result: null });
        await tapRead();

        started = handler.mock.calls
          .map(([event]) => event)
          .filter((event) => event.update.sessionUpdate === "task_started");
        expect(started).toEqual([
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_B",
              taskId: "ses_child2",
            }),
          }),
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_B",
              taskId: "ses_child3",
            }),
          }),
        ]);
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

      it("clears retired child-routing markers when the subprocess exits (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const unsubscribe = backend.registerSessionHandler("ses_root", jest.fn());

        unsubscribe();
        expect(isChildRoutingRetired(backend, "ses_root")).toBe(true);

        for (const fn of exitListeners) fn();

        expect(isChildRoutingRetired(backend, "ses_root")).toBe(false);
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
      });

      it("keeps an unregistered session retired through ordinary replay and stale unsubscribe without touching a sibling's (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const rootHandler = jest.fn();
        const siblingHandler = jest.fn();
        const unregisterRoot = backend.registerSessionHandler("ses_root", rootHandler);
        backend.registerSessionHandler("ses_sibling", siblingHandler);
        const sendRoot = parentSend(backend);
        const sendSibling = parentSend(backend, "ses_sibling");

        await sendRoot({
          sessionUpdate: "tool_call",
          toolCallId: "call_root",
          title: "subagent",
          rawInput: { description: "Read root", prompt: "Read the root notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_root_child",
          title: "Read root",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_root_buffered",
          title: undefined,
          type: "status",
          status: "created",
        });
        await sendRoot({
          sessionUpdate: "tool_call",
          toolCallId: "call_root_unused",
          title: "subagent",
          rawInput: { description: "Unused root", prompt: "Unused root prompt" },
          status: "in_progress",
        });

        await sendSibling({
          sessionUpdate: "tool_call",
          toolCallId: "call_sibling",
          title: "subagent",
          rawInput: { description: "Read sibling", prompt: "Read the sibling notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_sibling_child",
          rootSessionId: "ses_sibling",
          parentSessionId: "ses_sibling",
          title: "Read sibling",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_sibling_buffered",
          rootSessionId: "ses_sibling",
          parentSessionId: "ses_sibling",
          title: undefined,
          type: "status",
          status: "created",
        });
        await sendSibling({
          sessionUpdate: "tool_call",
          toolCallId: "call_sibling_unused",
          title: "subagent",
          rawInput: { description: "Unused sibling", prompt: "Unused sibling prompt" },
          status: "in_progress",
        });

        expect(eventsOfKind(taskEvents(rootHandler), "task_started")).toHaveLength(1);
        expect(eventsOfKind(taskEvents(siblingHandler), "task_started")).toHaveLength(1);
        const rootRecords = {
          mapping: true,
          started: true,
          ended: false,
          parent: true,
          queuedDescription: true,
          unresolved: true,
          recorded: true,
          metadata: true,
        };
        expect(childRoutingRecords(backend, "ses_root", "ses_root_child")).toEqual(rootRecords);
        expect(childRoutingRecords(backend, "ses_sibling", "ses_sibling_child")).toEqual(
          rootRecords
        );

        unregisterRoot();

        expect(childRoutingRecords(backend, "ses_root", "ses_root_child")).toEqual({
          mapping: false,
          started: false,
          ended: false,
          parent: false,
          queuedDescription: false,
          unresolved: false,
          recorded: false,
          metadata: false,
        });
        expect(childRoutingRecords(backend, "ses_sibling", "ses_sibling_child")).toEqual(
          rootRecords
        );

        await childFrames({
          childSessionId: "ses_root_retired_child",
          title: "Read root",
          type: "status",
          status: "created",
        });
        await sendRoot({
          sessionUpdate: "tool_call",
          toolCallId: "call_root_retired",
          title: "subagent",
          rawInput: { description: "Read root retired", prompt: "Read the root notes retired" },
          status: "in_progress",
        });
        await sendRoot({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_root_retired",
          status: "failed",
          rawOutput: { metadata: { sessionID: "ses_root_retired_child" } },
        });

        expect(childRoutingRecords(backend, "ses_root", "ses_root_retired_child")).toEqual({
          mapping: false,
          started: false,
          ended: false,
          parent: false,
          queuedDescription: false,
          unresolved: false,
          recorded: false,
          metadata: false,
        });

        const replacement = jest.fn();
        backend.registerSessionHandler("ses_root", replacement);
        unregisterRoot();

        expect(
          taskEvents(replacement)
            .map((event) => event.update.sessionUpdate)
            .filter((kind) => kind === "tool_call" || kind === "tool_call_update")
        ).toEqual(["tool_call", "tool_call_update"]);
        expect(childRoutingRecords(backend, "ses_root", "ses_root_retired_child")).toEqual({
          mapping: false,
          started: false,
          ended: false,
          parent: false,
          queuedDescription: false,
          unresolved: false,
          recorded: false,
          metadata: false,
        });

        await sendRoot({
          sessionUpdate: "tool_call",
          toolCallId: "call_root_reopened",
          title: "subagent",
          rawInput: { description: "Read root reopened", prompt: "Read the root notes reopened" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_root_reopened_child",
          title: "Read root reopened",
          type: "status",
          status: "created",
        });

        expect(childRoutingRecords(backend, "ses_root", "ses_root_reopened_child")).toEqual({
          mapping: true,
          started: true,
          ended: false,
          parent: true,
          queuedDescription: false,
          unresolved: false,
          recorded: true,
          metadata: true,
        });
        expect(childRoutingRecords(backend, "ses_sibling", "ses_sibling_child")).toEqual(
          rootRecords
        );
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

      it("asks the user before an edit of the agent's MEMORY.md in an agent chat, as for any other file, since saving a rule is the save_memory tool's job (https://github.com/Brevilabs/obsidian-copilot-private/issues/988)", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { systemPrompt: {} } },
        };
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const prompter = jest.fn().mockResolvedValue({
          outcome: { outcome: "selected", optionId: "abort" },
        });
        backend.setPermissionPrompter(prompter);
        const { sessionId } = await backend.newSession({
          cwd: "/vault",
          agent: { slug: "coco", prompt: "You are Coco." },
        });

        const response = await getVaultClient(backend).requestPermission({
          sessionId,
          toolCall: {
            toolCallId: "tc1",
            title: "Edit",
            kind: "edit",
            locations: [{ path: "/vault/copilot/teammates/coco/MEMORY.md" }],
          },
          options: [
            { optionId: "approved", name: "Allow once", kind: "allow_once" },
            { optionId: "abort", name: "Reject", kind: "reject_once" },
          ],
        } as unknown as Parameters<VaultClient["requestPermission"]>[0]);

        expect(prompter).toHaveBeenCalledTimes(1);
        expect(response).toEqual({ outcome: { outcome: "selected", optionId: "abort" } });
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

      async function openElicitationBackend() {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend(),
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

      it("appends a custom agent's part to the system prompt on session/new when the agent takes a system prompt", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { systemPrompt: {} } },
        };
        const backend = await startBackend();

        await backend.newSession({
          cwd: "/vault",
          agent: { slug: "coco", prompt: "You are Coco." },
        });

        expect(mockNewSession.mock.calls[0][0]).toMatchObject({
          cwd: "/vault",
          systemPrompt: { mode: "append", content: [{ type: "text", text: "You are Coco." }] },
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1089 opens a chat without an agent with no system prompt part, so the model is never told it is Obsidian Copilot, when the backend adds nothing", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { systemPrompt: {} } },
        };
        const backend = await startBackend();

        await backend.newSession({ cwd: "/vault" });

        expect(mockNewSession.mock.calls[0][0]).not.toHaveProperty("systemPrompt");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/986 lets the backend add to a chat's prompt from the agent's part and the tool servers the chat is given, after the agent's part when there is one", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: {
            sessionCapabilities: { systemPrompt: {} },
            mcpCapabilities: { http: true },
          },
        };
        const extendChatPrompt = jest.fn(
          ({ mcpServers }: { mcpServers: ReadonlyArray<{ promptHints?: readonly string[] }> }) =>
            mcpServers.flatMap((server) => server.promptHints ?? []).join(" ") || null
        );
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ extendChatPrompt }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const mcpServers = [
          { ...HINTED_SERVER, promptHints: ["Ask with ask.", "Draw with draw."] },
        ];

        await backend.newSession({ cwd: "/vault", mcpServers });
        await backend.newSession({
          cwd: "/vault",
          mcpServers,
          agent: { slug: "coco", prompt: "You are Coco." },
        });

        expect(extendChatPrompt.mock.calls.map(([chat]) => chat)).toEqual([
          { agentPrompt: null, mcpServers },
          { agentPrompt: "You are Coco.", mcpServers },
        ]);
        expect(
          mockNewSession.mock.calls.map(
            ([request]) => (request as { systemPrompt?: unknown }).systemPrompt
          )
        ).toEqual([
          {
            mode: "append",
            content: [{ type: "text", text: "Ask with ask. Draw with draw." }],
          },
          {
            mode: "append",
            content: [{ type: "text", text: "You are Coco.\n\nAsk with ask. Draw with draw." }],
          },
        ]);
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/986 sends no part for a chat without an agent and only the agent's part for an agent's chat when the backend adds nothing or has no way to add (https://github.com/Brevilabs/obsidian-copilot-private/issues/1089)", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: {
            sessionCapabilities: { systemPrompt: {} },
            mcpCapabilities: { http: true },
          },
        };
        const mcpServers = [{ ...HINTED_SERVER, promptHints: ["Ask with ask."] }];
        for (const stub of [
          buildStubBackend({ extendChatPrompt: () => null }),
          buildStubBackend(),
        ]) {
          mockNewSession.mockClear();
          const backend = new AcpBackendProcess(buildApp(), stub, "1.0.0", buildStubDescriptor());
          await backend.start();

          await backend.newSession({ cwd: "/vault", mcpServers });
          await backend.newSession({
            cwd: "/vault",
            mcpServers,
            agent: { slug: "coco", prompt: "You are Coco." },
          });

          expect(mockNewSession.mock.calls[0][0]).not.toHaveProperty("systemPrompt");
          expect(mockNewSession.mock.calls[1][0]).toMatchObject({
            systemPrompt: { mode: "append", content: [{ type: "text", text: "You are Coco." }] },
          });
        }
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/986 hands the backend no tool servers when the agent cannot take Copilot's tools, so a chat is never told of a tool it isn't offered", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { systemPrompt: {} } },
        };
        const extendChatPrompt = jest.fn(() => null);
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ extendChatPrompt }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        await backend.newSession({
          cwd: "/vault",
          mcpServers: [{ ...HINTED_SERVER, promptHints: ["Ask with ask."] }],
        });

        expect(extendChatPrompt).toHaveBeenCalledWith({ agentPrompt: null, mcpServers: [] });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/986 opens a chat without an agent, without what the backend adds, when the adapter cannot take a system prompt, instead of refusing it", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({
            id: "codex",
            displayName: "Codex",
            extendChatPrompt: () => "Ask agents with ask_teammate.",
          }),
          "1.0.0",
          buildStubDescriptor({ id: "codex", displayName: "Codex" })
        );
        await backend.start();

        await backend.newSession({ cwd: "/vault" });

        expect(mockNewSession.mock.calls[0][0]).not.toHaveProperty("systemPrompt");
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 refuses a custom agent chat, without opening a session, and says the backend needs an update when it cannot take the agent's part", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ id: "codex", displayName: "Codex" }),
          "1.0.0",
          buildStubDescriptor({ id: "codex", displayName: "Codex" })
        );
        await backend.start();

        await expect(
          backend.newSession({ cwd: "/vault", agent: { slug: "coco", prompt: "You are Coco." } })
        ).rejects.toThrow("Codex needs an update to run Copilot Teammates.");
        expect(mockNewSession).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 runs a custom agent chat as the backend's own agent for it, chosen through a session config option right after session/new", async () => {
        const modeOptions = [
          {
            id: "mode",
            type: "select",
            currentValue: "copilot-build",
            options: [
              { value: "copilot-build", name: "Copilot" },
              { value: "copilot-agent-coco/default", name: "Coco" },
            ],
          },
        ];
        mockNewSession.mockResolvedValueOnce({
          sessionId: "test-session",
          configOptions: modeOptions,
        } as never);
        const agent = { slug: "coco", prompt: "You are Coco." };
        const selectAgentMode = jest.fn(async () => ({
          configId: "mode",
          value: "copilot-agent-coco/default",
        }));
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ selectAgentMode }),
          "1.0.0",
          modelDescriptor()
        );
        await backend.start();

        await backend.newSession({ cwd: "/vault", agent });

        expect(selectAgentMode).toHaveBeenCalledWith(agent, [
          expect.objectContaining({ id: "mode", currentValue: "copilot-build" }),
        ]);
        expect(mockSetSessionConfigOption).toHaveBeenCalledWith({
          sessionId: "test-session",
          configId: "mode",
          value: "copilot-agent-coco/default",
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 waits for a later config update to offer the custom agent's mode before choosing it", async () => {
        const modeOption = (values: string[]) => [
          {
            id: "mode",
            type: "select",
            currentValue: "copilot-build",
            options: values.map((value) => ({ value, name: value })),
          },
        ];
        mockNewSession.mockResolvedValueOnce({
          sessionId: "test-session",
          configOptions: modeOption(["copilot-build"]),
        } as never);
        let markSelected!: () => void;
        const selected = new Promise<void>((resolve) => (markSelected = resolve));
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({
            selectAgentMode: async () => {
              markSelected();
              return { configId: "mode", value: "copilot-agent-coco/default" };
            },
          }),
          "1.0.0",
          modelDescriptor()
        );
        await backend.start();

        const opening = backend.newSession({
          cwd: "/vault",
          agent: { slug: "coco", prompt: "You are Coco." },
        });
        await selected;
        const chosenBeforeUpdate = mockSetSessionConfigOption.mock.calls.length;
        await (
          getVaultClient(backend) as unknown as { sessionUpdate: (n: unknown) => Promise<void> }
        ).sessionUpdate({
          sessionId: "test-session",
          update: {
            sessionUpdate: "config_option_update",
            configOptions: modeOption(["copilot-build", "copilot-agent-coco/default"]),
          },
        });
        await opening;

        expect(chosenBeforeUpdate).toBe(0);
        expect(mockSetSessionConfigOption).toHaveBeenCalledWith(
          expect.objectContaining({ configId: "mode", value: "copilot-agent-coco/default" })
        );
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 still tries the custom agent's mode, so the chat fails instead of hanging, when no update ever offers it", async () => {
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({
            selectAgentMode: async () => ({
              configId: "mode",
              value: "copilot-agent-coco/default",
            }),
          }),
          "1.0.0",
          modelDescriptor()
        );
        await backend.start();
        mockSetSessionConfigOption.mockRejectedValueOnce(
          new Error("Invalid params: mode not found: copilot-agent-coco/default")
        );
        jest.useFakeTimers();
        try {
          const opening = backend.newSession({
            cwd: "/vault",
            agent: { slug: "coco", prompt: "You are Coco." },
          });
          const failed = expect(opening).rejects.toThrow("mode not found");
          await jest.advanceTimersByTimeAsync(10_000);
          await failed;
        } finally {
          jest.useRealTimers();
        }
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 closes the just-opened session when the custom agent cannot be chosen, so no empty session is left behind", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { close: {} } },
        };
        mockNewSession.mockResolvedValueOnce({ sessionId: "orphan" });
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({
            selectAgentMode: async () => {
              throw new Error(
                "Copilot Teammates can't run on OpenCode while OPENCODE_CONFIG is set."
              );
            },
          }),
          "1.0.0",
          modelDescriptor()
        );
        await backend.start();

        await expect(
          backend.newSession({ cwd: "/vault", agent: { slug: "coco", prompt: "You are Coco." } })
        ).rejects.toThrow("Copilot Teammates can't run on OpenCode while OPENCODE_CONFIG is set.");
        expect(mockCloseSession).toHaveBeenCalledWith({ sessionId: "orphan" });
      });

      it("leaves a Copilot chat's mode alone when the backend picks no agent of its own for it", async () => {
        const selectAgentMode = jest.fn(async () => null);
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ selectAgentMode }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        await backend.newSession({ cwd: "/vault" });

        expect(selectAgentMode).toHaveBeenCalledWith(null, null);
        expect(mockSetSessionConfigOption).not.toHaveBeenCalled();
      });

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
        // A started child must survive a healthy probe untouched: the service-death sweep only
        // runs on the confirmed-dead branch.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(1);
        const failure = serviceFailure();
        mockNewSession.mockRejectedValueOnce(failure);

        await expect(backend.newSession({ cwd: "/missing" })).rejects.toBe(failure);
        expect(recover).not.toHaveBeenCalled();
        expect(eventsOfKind(taskEvents(handler), "task_ended")).toHaveLength(0);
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

      it("appends the custom agent's part again when it resumes an agent chat, so the agent outlasts compaction after the resume", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { resume: {}, systemPrompt: {} } },
        };
        const backend = await startBackend();

        await backend.resumeSession({
          sessionId: "s1",
          cwd: "/vault",
          agent: { slug: "coco", prompt: "You are Coco." },
        });

        expect(mockResumeSession.mock.calls[0][0]).toMatchObject({
          systemPrompt: { mode: "append", content: [{ type: "text", text: "You are Coco." }] },
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/986 appends what the backend adds again when it resumes a chat without an agent", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { resume: {}, systemPrompt: {} } },
        };
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ extendChatPrompt: () => "Ask agents with ask_teammate." }),
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();

        await backend.resumeSession({ sessionId: "s1", cwd: "/vault" });

        expect(mockResumeSession.mock.calls[0][0]).toMatchObject({
          systemPrompt: {
            mode: "append",
            content: [{ type: "text", text: "Ask agents with ask_teammate." }],
          },
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 refuses to resume a chat as its custom agent when the backend cannot take the agent's part", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { resume: {} } },
        };
        const backend = await startBackend();

        await expect(
          backend.resumeSession({
            sessionId: "s1",
            cwd: "/vault",
            agent: { slug: "coco", prompt: "You are Coco." },
          })
        ).rejects.toThrow("opencode needs an update to run Copilot Teammates.");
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

      it("appends the custom agent's part again when it loads an agent chat", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { loadSession: true, sessionCapabilities: { systemPrompt: {} } },
        };
        const backend = await startBackend();

        await backend.loadSession({
          sessionId: "ses_load",
          cwd: "/vault",
          agent: { slug: "coco", prompt: "You are Coco." },
        });

        expect(mockLoadSession.mock.calls[0][0]).toMatchObject({
          systemPrompt: { mode: "append", content: [{ type: "text", text: "You are Coco." }] },
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 refuses to load a chat as its custom agent when the backend cannot take the agent's part", async () => {
        const backend = await startLoadCapableBackend();

        await expect(
          backend.loadSession({
            sessionId: "ses_load",
            cwd: "/vault",
            agent: { slug: "coco", prompt: "You are Coco." },
          })
        ).rejects.toThrow("opencode needs an update to run Copilot Teammates.");
        expect(mockLoadSession).not.toHaveBeenCalled();
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/937 moves a reopened chat to the mode the backend picks for it, such as off a custom agent that can no longer load", async () => {
        mockInitializeResult = { protocolVersion: 1, agentCapabilities: { loadSession: true } };
        mockLoadSession.mockResolvedValueOnce({
          configOptions: [
            {
              id: "mode",
              type: "select",
              currentValue: "copilot-agent-coco/default",
              options: [{ value: "copilot-build", name: "Copilot" }],
            },
          ],
        });
        const selectAgentMode = jest.fn(async () => ({ configId: "mode", value: "copilot-build" }));
        const backend = new AcpBackendProcess(
          buildApp(),
          buildStubBackend({ selectAgentMode }),
          "1.0.0",
          modelDescriptor()
        );
        await backend.start();

        await backend.loadSession({ sessionId: "ses_load", cwd: "/vault" });

        expect(selectAgentMode).toHaveBeenCalledWith(null, [
          expect.objectContaining({ currentValue: "copilot-agent-coco/default" }),
        ]);
        expect(mockSetSessionConfigOption).toHaveBeenCalledWith({
          sessionId: "ses_load",
          configId: "mode",
          value: "copilot-build",
        });
      });

      it("returns the session id and the state the agent reports", async () => {
        const backend = await startLoadCapableBackend();
        mockLoadSession.mockResolvedValueOnce({});

        const result = await backend.loadSession({ sessionId: "ses_load", cwd: "/vault" });

        expect(result.sessionId).toBe("ses_load");
        expect(result).not.toHaveProperty("transcript");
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

        expect(await promptTurn(backend)).toMatchObject({
          error: expect.objectContaining({
            name: "AgentReportedError",
            message: "Internal error: Provider offline",
            cause: failure,
          }),
        });
        expect(recover).not.toHaveBeenCalled();
      });

      it("settles a started child as failed when the service-death sweep finds the internal service confirmed dead (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        const send = parentSend(backend);

        // A dispatch carrying description and prompt queues the child's title; the title-paired
        // status frame starts the card. Child frames alone do not: without the queue entry they
        // buffer unresolved.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        // Wedge precondition: the card is started and nothing has settled it.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(1);
        expect(started[0].update).toMatchObject({ taskId: "ses_child1", kind: "subagent" });
        expect(eventsOfKind(taskEvents(handler), "task_ended")).toHaveLength(0);
        expect(childRoutingRecords(backend, "ses_root", "ses_child1").started).toBe(true);

        // Persistent rejections: the prompt dies with the internal-service error and the probe
        // confirms the service is dead.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        promptMock(backend).mockRejectedValue(serviceFailure());
        mockListSessions.mockRejectedValue(serviceFailure());

        await expect(promptTurn(backend)).resolves.toMatchObject({
          error: new Error("opencode's internal service stopped. Please try again."),
        });

        // The sweep settles the un-settleable card as failed before the restart is requested.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(eventsOfKind(taskEvents(handler), "task_ended")).toEqual([
          {
            sessionId: "ses_root",
            update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
          },
        ]);
        expect(recover).toHaveBeenCalledTimes(1);
        const records = childRoutingRecords(backend, "ses_root", "ses_child1");
        expect(records.started).toBe(true);
        expect(records.ended).toBe(true);
      });

      it("settles a started child exactly once when the service-death sweep runs twice (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        // The probe must keep failing: a persistent rejection re-enters the dead branch on the
        // second hit, so the second sweep genuinely runs against the ended mark.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        promptMock(backend).mockRejectedValue(serviceFailure());
        mockListSessions.mockRejectedValue(serviceFailure());

        await expect(promptTurn(backend)).resolves.toMatchObject({
          error: new Error("opencode's internal service stopped. Please try again."),
        });
        expect(recover).toHaveBeenCalledTimes(1);

        // hasServedSession never resets within an instance. In production the second hit queues
        // a second restart (the manager's existing reason-concatenation machinery); the ACP-level
        // probe just counts the recovery requests, and the card must not settle twice.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await expect(promptTurn(backend)).resolves.toMatchObject({
          error: new Error("opencode's internal service stopped. Please try again."),
        });
        expect(recover).toHaveBeenCalledTimes(2);

        const ended = eventsOfKind(taskEvents(handler), "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0].update).toMatchObject({ taskId: "ses_child1", status: "failed" });
        expect(childRoutingRecords(backend, "ses_root", "ses_child1").ended).toBe(true);
      });

      it("emits no second task_ended for a late child terminal after the service-death sweep and still delivers late content to the settled card (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        promptMock(backend).mockRejectedValue(serviceFailure());
        mockListSessions.mockRejectedValue(serviceFailure());
        await expect(promptTurn(backend)).resolves.toMatchObject({
          error: new Error("opencode's internal service stopped. Please try again."),
        });

        // The sweep settled the card exactly once.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(eventsOfKind(taskEvents(handler), "task_ended")).toHaveLength(1);

        // A late terminal status changes nothing: the first terminal (the sweep's failed) stands.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        const ended = eventsOfKind(taskEvents(handler), "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0].update).toMatchObject({ status: "failed" });

        // Late non-terminal content remains deliverable to the settled card.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "late chunk" },
          },
        });
        const delivered = taskEvents(handler).filter((event) => event.taskToolCallId !== undefined);
        expect(delivered).toHaveLength(1);
        expect(delivered[0]).toEqual(expect.objectContaining({ taskToolCallId: "call_A" }));
      });

      it("isolates a throwing owner handler so the service-death sweep still settles the remaining children (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn((event: SessionEvent) => {
          const update = event.update as { sessionUpdate?: string; taskId?: string };
          if (update.sessionUpdate === "task_ended" && update.taskId === "ses_child1") {
            throw new Error("owner handler exploded");
          }
        });
        backend.registerSessionHandler("ses_root", handler);
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        const send = parentSend(backend);
        jest.mocked(logWarn).mockClear();

        // Two children under distinct titles: unique pairing needs distinct descriptions.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Write notes", prompt: "Write the notes" },
          status: "in_progress",
        });
        await childFrames(
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_child2",
            title: "Write notes",
            type: "status",
            status: "created",
          }
        );

        promptMock(backend).mockRejectedValue(serviceFailure());
        mockListSessions.mockRejectedValue(serviceFailure());
        await expect(promptTurn(backend)).resolves.toMatchObject({
          error: new Error("opencode's internal service stopped. Please try again."),
        });

        // The throw is isolated per item: the recovery request and the clean error stand, the
        // remaining child settles, and the throwing child's failed settlement skipped its
        // ended-mark add (the add follows the emit inside settleChildTaskEnd), leaving the
        // retry window open for a false-death recovery.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(recover).toHaveBeenCalledTimes(1);
        expect(childRoutingRecords(backend, "ses_root", "ses_child2").ended).toBe(true);
        const records1 = childRoutingRecords(backend, "ses_root", "ses_child1");
        expect(records1.ended).toBe(false);
        expect(records1.started).toBe(true);
        expect(jest.mocked(logWarn)).toHaveBeenCalledTimes(1);
        expect(jest.mocked(logWarn)).toHaveBeenCalledWith(
          expect.stringContaining("ses_child1"),
          expect.any(Error)
        );
      });

      it("a cross-owner failed frame cannot strand a started child: the mapping is kept and the sweep settles it (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");

        // A provisional (title-paired) mapping started under ses_root's call.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(1);

        // A different owner session addresses the started child. Chats are isolated: neither the
        // provisional state of the mapping nor a later failure of the foreign call may move the
        // child, so the started-without-mapping residual that used to arise from the displacement
        // plus the failed hand-back cannot form at all.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_B",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_B",
          status: "failed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);

        promptMock(backend).mockRejectedValue(serviceFailure());
        mockListSessions.mockRejectedValue(serviceFailure());
        await expect(promptTurn(backend)).resolves.toMatchObject({
          error: new Error("opencode's internal service stopped. Please try again."),
        });

        // The child kept its owner, so the service-death sweep settles it on that owner as failed;
        // the foreign session sees nothing.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(recover).toHaveBeenCalledTimes(1);
        const endedFirst = eventsOfKind(taskEvents(first), "task_ended");
        expect(endedFirst).toHaveLength(1);
        expect(endedFirst[0].update).toMatchObject({
          sessionUpdate: "task_ended",
          taskId: "ses_child1",
          status: "failed",
        });
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);
      });

      it("rejects a second chat's frame reusing the owning call id: the child's owner never flips (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_shared",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_shared",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_shared",
          title: "subagent",
          rawInput: { description: "Resume read", prompt: "Read again" },
          status: "in_progress",
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_shared",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "b text" },
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_shared",
          ownerSessionId: "ses_root",
        });
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(1);
        expect(eventsOfKind(taskEvents(first), "task_ended")).toHaveLength(1);
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);
      });

      it("rejects a foreign chat's failed frame reusing the call id of a started child (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_shared",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_shared",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_shared",
          title: "subagent",
          rawInput: { description: "Resume", prompt: "Resume it" },
          status: "in_progress",
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_shared",
          status: "failed",
          rawInput: { sessionID: "ses_child1" },
        });
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(1);
      });

      it("rejects a foreign chat addressing a child mapped provisionally by title (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_B",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "still A's run" },
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);
      });

      it("rejects a foreign chat's addressed frame during a resume's pre-start window (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: {
            description: "Resume notes",
            prompt: "Continue",
            sessionID: "ses_child1",
          },
          status: "in_progress",
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_C",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_B",
          ownerSessionId: "ses_root",
        });
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);
      });

      it("a stale older call frame cannot revert a resume rebind before the resumed run starts (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: {
            description: "Resume notes",
            prompt: "Continue",
            sessionID: "ses_child1",
          },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_B",
          ownerSessionId: "ses_root",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(2);
      });

      it("rejects a foreign chat's addressed frame for a child whose card already ended (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_B",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "late chunk" },
          },
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
        expect(childRoutingRecords(backend, "ses_root", "ses_child1").ended).toBe(true);
      });

      it("drops a child frame whose declared root contradicts the mapping owner (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_old",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_other",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "second chat text" },
          },
        });
        const deliveredFirst = taskEvents(first).filter(
          (event) => event.taskToolCallId !== undefined
        );
        expect(deliveredFirst).toHaveLength(0);
      });

      it("a cross-root child frame cannot re-hang the parent link away from the owner's failure settlement (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_old",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        // The foreign-root content frame is dropped before its parent link lands: recording it
        // would re-hang the child under the other chat and hide the live card from its own
        // owner's failure settlement.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "second chat text" },
          },
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_old",
          status: "failed",
        });
        const endedFirst = eventsOfKind(taskEvents(first), "task_ended");
        expect(endedFirst).toHaveLength(1);
        expect(endedFirst[0].update).toMatchObject({
          sessionUpdate: "task_ended",
          taskId: "ses_child1",
          status: "failed",
        });
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);
      });

      it("a same-root frame cannot re-hang a mapped child's parent link to a foreign chat (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        // A content frame from the child's true root declaring another chat as the parent:
        // the contradicting link is refused while the frame still flows, so the owner's
        // failure settlement must still find the card and the foreign chat's close-time
        // cleanup must not find the child in its subtree.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_root_second",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "still first's run" },
          },
        });
        // Refusing the lineage write must cost only the write: the frame belongs to this
        // chat's stream and its content must reach this chat's handler.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(
          first.mock.calls.filter(([event]) => event.update.sessionUpdate === "agent_message_chunk")
        ).toHaveLength(1);
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
        });
        const endedFirst = eventsOfKind(taskEvents(first), "task_ended");
        expect(endedFirst).toHaveLength(1);
        expect(endedFirst[0].update).toMatchObject({
          sessionUpdate: "task_ended",
          taskId: "ses_child1",
          status: "failed",
        });
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);

        // The damage a forged link would do lives past settlement too: re-registering the
        // foreign chat and unregistering it (which clears that chat's child routing subtree)
        // must not destroy the first chat's child records.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const secondAgain = jest.fn();
        const unsubscribeAgain = backend.registerSessionHandler("ses_root_second", secondAgain);
        unsubscribeAgain();
        expect(childRoutingRecords(backend, "ses_root", "ses_child1").mapping).toBe(true);
      });

      it("keeps settling a card after a forged parent-link attempt is refused (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        // The very first frame of the child names another chat as its parent. Refusing the
        // lineage write must not cost the child's own stream: its honest later frames and its
        // terminal still route, so the card ends instead of hanging.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_root_second",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(1);
        // The refused link never landed, so closing the other chat's routing state must
        // leave this child's records alone.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const secondAgain = jest.fn();
        const unsubscribeAgain = backend.registerSessionHandler("ses_root_second", secondAgain);
        unsubscribeAgain();
        expect(childRoutingRecords(backend, "ses_root", "ses_child1").mapping).toBe(true);
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "honest chunk" },
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        const endedFirst = eventsOfKind(taskEvents(first), "task_ended");
        expect(endedFirst).toHaveLength(1);
        expect(endedFirst[0].update).toMatchObject({
          sessionUpdate: "task_ended",
          taskId: "ses_child1",
          status: "completed",
        });
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);
      });

      it("binds no child by title pairing to a registered chat's session id (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        // The title-pairing binder must apply the same chat refusal as the addressed door:
        // a chat's own session id is never another chat's child.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_root_second",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(childTaskMappingFor(backend, "ses_root_second")).toBeUndefined();
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
      });

      it("binds no buffered child by title flush to a registered chat's session id (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        // Reversed order: the frame buffers before any dispatch queues its title, so the
        // binding happens on the flush side of the title pairing.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_root_second",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        expect(childTaskMappingFor(backend, "ses_root_second")).toBeUndefined();
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
      });

      it("a child whose frames first stream from another chat is not title-paired to this chat's dispatch (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        const unsubscribeSecond = backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        // The other chat's root claims the child first, and its recorded parent chain stays
        // there. This chat's same-titled dispatch must not pair the foreign child onto its own
        // call: the pairing would hand the records to the other chat's cleanup sweep.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        // A later dispatch pushes the title queue, which re-runs the by-title flush over the
        // buffered frames: that door must refuse the foreign child too.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_B2",
          title: "subagent",
          rawInput: { description: "Second task", prompt: "Read the notes again" },
          status: "in_progress",
        });
        unsubscribeSecond();
        expect(childTaskMappingFor(backend, "ses_child1")).toBeUndefined();
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
      });

      it("a closing chat does not delete a child bound by another chat's addressed result (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        const unsubscribeSecond = backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        // The child's first frames stream from the other chat's root, so its parent link
        // hangs there. This chat's call result then names the child outright: the mapping
        // owner is this chat, and the other chat's close must not delete these records
        // through the stale parent link.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(1);
        unsubscribeSecond();
        expect(childRoutingRecords(backend, "ses_root", "ses_child1").started).toBe(true);
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
        });
        const endedFirst = eventsOfKind(taskEvents(first), "task_ended");
        expect(endedFirst).toHaveLength(1);
        expect(endedFirst[0].update).toMatchObject({
          sessionUpdate: "task_ended",
          taskId: "ses_child1",
          status: "failed",
        });
        expect(eventsOfKind(taskEvents(second), "task_ended")).toHaveLength(0);
      });

      it("a direct child whose recorded parent names an unknown session still pairs by title (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        // The wire named an unknown session as this direct child's parent before the title
        // pairing ran. That link lands on no chat, which is not another chat's claim: the
        // unique title pairing must still open the card.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_puppet",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(1);
      });

      it("a buffered child whose recorded parent names an unknown session still pairs on the title flush (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        // Reversed order: the frame (with the odd parent claim) buffers first, and the
        // pairing runs on the flush triggered by the later dispatch.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_puppet",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(1);
      });

      it("a chat's tool result cannot take over a nested child another chat's chain already owns (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        // The first chat dispatches a subagent whose result names it, then that subagent's own
        // child streams: it has no direct mapping of its own, and inherits the parent's call
        // through its recorded chain.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_P",
          title: "subagent",
          rawInput: { description: "Plan notes", prompt: "Plan the notes" },
          status: "in_progress",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_pA" } },
        });
        await childFrames({
          childSessionId: "ses_pA",
          title: "Plan notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_pA",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(2);
        // The other chat's tool call names that inherited child outright. It has no direct map
        // entry to protect, but its chain already resolves to the first chat: the bind is that
        // chat's records to hand over, so it is refused.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_X",
          title: "subagent",
          rawInput: { description: "Foreign", prompt: "Foreign prompt", sessionID: "ses_child1" },
          status: "in_progress",
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toBeUndefined();
        expect(
          childRoutingRecords(backend, "ses_root_second", "ses_child1").queuedDescription
        ).toBe(false);
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
        // The true owner's stream must keep flowing to its chat and remain settleable there.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_pA",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "still A's run" },
          },
        });
        expect(
          first.mock.calls.filter(([event]) => event.update.sessionUpdate === "agent_message_chunk")
        ).toHaveLength(1);
        expect(
          taskEvents(second).filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(0);
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "failed",
        });
        const endedFirst = eventsOfKind(taskEvents(first), "task_ended");
        expect(
          endedFirst.filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(1);
        expect(
          taskEvents(second).filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(0);
      });

      it("a nested child's frame declaring another chat's mapped parent does not move its card (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_P",
          title: "subagent",
          rawInput: { description: "Plan notes", prompt: "Plan the notes" },
          status: "in_progress",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_pA" } },
        });
        await childFrames({
          childSessionId: "ses_pA",
          title: "Plan notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_pA",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        // The other chat maps and starts its own direct child.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_Q",
          title: "subagent",
          rawInput: { description: "Other task", prompt: "Do the other thing" },
          status: "in_progress",
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_Q",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_qB" } },
        });
        await childFrames({
          childSessionId: "ses_qB",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Other task",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(1);
        // A frame for the FIRST chat's nested child declaring the other chat's root and its
        // mapped parent: resolution must follow the child's own recorded chain, so the frame
        // contradicts its resolved owner and is dropped instead of settling and restarting the
        // child's card inside the other chat.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_qB",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "hijacked text" },
          },
        });
        expect(
          taskEvents(second).filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(0);
        // The true owner's card is untouched and still settles on its own parent's failure.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "failed",
        });
        expect(
          eventsOfKind(taskEvents(first), "task_ended").filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(1);
        expect(
          taskEvents(second).filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(0);
      });

      it("a frame from the owning chat resolves through the child's recorded parent, not the frame's declared one (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_P",
          title: "subagent",
          rawInput: { description: "Plan notes", prompt: "Plan the notes" },
          status: "in_progress",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_pA" } },
        });
        await childFrames({
          childSessionId: "ses_pA",
          title: "Plan notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_pA",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_Q",
          title: "subagent",
          rawInput: { description: "Other task", prompt: "Do the other thing" },
          status: "in_progress",
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_Q",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_qB" } },
        });
        await childFrames({
          childSessionId: "ses_qB",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Other task",
          type: "status",
          status: "created",
        });
        // The first chat's own frame for its nested child mislabels the parent as the other
        // chat's mapped child. The recorded chain identifies the owner, so the frame still
        // delivers to the first chat; resolving through the declared parent would drop it.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          parentSessionId: "ses_qB",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "mislabelled parent" },
          },
        });
        expect(
          first.mock.calls.filter(([event]) => event.update.sessionUpdate === "agent_message_chunk")
        ).toHaveLength(1);
        expect(
          taskEvents(second).filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(0);
      });

      it("a nested child whose recorded chain dead-ends on an unmapped session still resolves through the frame's declared parent (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_P",
          title: "subagent",
          rawInput: { description: "Plan notes", prompt: "Plan the notes" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_pA" } },
        });
        await childFrames({
          childSessionId: "ses_pA",
          title: "Plan notes",
          type: "status",
          status: "created",
        });
        // The child's first frames claimed a parent that never mapped or streamed: the recorded
        // chain dead-ends on an unknown session, which names no owner. A later frame declaring
        // this chat's mapped child as its parent must still resolve through it.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_ghost",
          title: "Ghost work",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_pA",
          title: "Ghost work",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "found its ancestor" },
          },
        });
        expect(
          eventsOfKind(taskEvents(handler), "task_started").filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(1);
        expect(
          handler.mock.calls.filter(
            ([event]) => event.update.sessionUpdate === "agent_message_chunk"
          )
        ).toHaveLength(1);
      });

      it("a chat's addressed result can rebind its own nested child (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_P",
          title: "subagent",
          rawInput: { description: "Plan notes", prompt: "Plan the notes" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_pA" } },
        });
        await childFrames({
          childSessionId: "ses_pA",
          title: "Plan notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_pA",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        // Resuming one's own inherited child by session id is exactly what the addressed door
        // exists for: the chain resolves to this chat, so the refusal does not apply.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_R",
          title: "subagent",
          rawInput: { description: "Resume run", prompt: "Keep going", sessionID: "ses_child1" },
          status: "in_progress",
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_R",
          ownerSessionId: "ses_root",
        });
      });

      it("an addressed result still binds a child whose chain dead-ends on an unknown session (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_ghost",
          title: "Ghost work",
          type: "status",
          status: "created",
        });
        // The recorded chain lands on no chat, so it is not another chat's claim: the
        // authoritative result must still bind the child and flush its buffered frames.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        expect(
          eventsOfKind(taskEvents(handler), "task_started").filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(1);
      });

      it("a chat's addressed result does not take a not-yet-started child still pairing under another chat's queue (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handlerFirst = jest.fn();
        const handlerSecond = jest.fn();
        backend.registerSessionHandler("ses_root", handlerFirst);
        backend.registerSessionHandler("ses_root_second", handlerSecond);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        // The second chat dispatches the same-titled task twice, so its own child cannot pair
        // by title yet: the child's frames buffer on the second chat's stream, and its recorded
        // chain hangs on that chat.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_B1",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_B2",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes again" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        // The first chat's result metadata names that still-buffered child. It must not bind:
        // the child's pairing is pending under the second chat's ambiguous queue, and a bind
        // here would drain that chat's buffered frames through the new owner's gates.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        // The second chat's own result then names the child: it binds, and the buffered stream
        // starts exactly one card on the second chat's handler - none on the first's.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_B1",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        expect(
          eventsOfKind(taskEvents(handlerFirst), "task_started").filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(0);
        expect(
          eventsOfKind(taskEvents(handlerSecond), "task_started").filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(1);
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_B1",
          ownerSessionId: "ses_root_second",
        });
      });

      it("a busy bystander root does not block the addressed recovery of its mislabelled child (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handlerFirst = jest.fn();
        const handlerSecond = jest.fn();
        backend.registerSessionHandler("ses_root", handlerFirst);
        backend.registerSessionHandler("ses_root_second", handlerSecond);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        // The bystander chat is mid-dispatch of something else entirely.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_X",
          title: "subagent",
          rawInput: { description: "Write report", prompt: "Write the report" },
          status: "in_progress",
        });
        // This chat dispatches the task whose child the wire mislabels onto the other chat's
        // root; the streamed title matches none of the bystander's pending claims, so the
        // addressed result still recovers the child.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        // The wire's later frames stream on the true root and start the card here.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "running",
        });
        expect(
          eventsOfKind(taskEvents(handlerFirst), "task_started").filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_child1"
          )
        ).toHaveLength(1);
      });

      it("a failed frame naming another chat's started child still retires its own dead call's queued title (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        // The first chat's chain fixture: call_P's child ses_pA, whose own child ses_child1
        // streams under it and starts there.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_P",
          title: "subagent",
          rawInput: { description: "Plan notes", prompt: "Plan the notes" },
          status: "in_progress",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_pA" } },
        });
        await childFrames({
          childSessionId: "ses_pA",
          title: "Plan notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_pA",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        // The other chat dispatches a titled call, then its failure frame names the first
        // chat's started child. The bind is refused, but the failed frame still carries this
        // chat's own dead call: its queued title must be retired with the call, or a later
        // same-titled child of this chat pairs onto a call that can never end its card.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_Y",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_Y",
          status: "failed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        expect(
          childRoutingRecords(backend, "ses_root_second", "ses_child1").queuedDescription
        ).toBe(false);
        await childFrames({
          childSessionId: "ses_child2",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "B's own child" },
          },
        });
        expect(childTaskMappingFor(backend, "ses_child2")).toBeUndefined();
      });

      it("a refused foreign bind still hands back a displaced resume of the claimant's own child (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_P",
          title: "subagent",
          rawInput: { description: "Plan notes", prompt: "Plan the notes" },
          status: "in_progress",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_pA" } },
        });
        await childFrames({
          childSessionId: "ses_pA",
          title: "Plan notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_pA",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        // The other chat's own child runs under call_Y1, then a resume rebinds it to call_Y2
        // (the displaced routing is recorded because call_Y1 holds the live card).
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_Y1",
          title: "subagent",
          rawInput: { description: "B work", prompt: "Do B work" },
          status: "in_progress",
        });
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_Y1",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_childB" } },
        });
        await childFrames({
          childSessionId: "ses_childB",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "B work",
          type: "status",
          status: "created",
        });
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_Y2",
          title: "subagent",
          rawInput: { description: "B work", prompt: "Resume B work", sessionID: "ses_childB" },
          status: "in_progress",
        });
        // call_Y2 now fails, and its failure frame names the FIRST chat's started child: the
        // bind is refused, but the failed resume's own retirement must still hand the other
        // chat's child back to call_Y1, or that live card would be force-settled mid-stream.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_Y2",
          status: "failed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        expect(childTaskMappingFor(backend, "ses_childB")).toEqual({
          toolCallId: "call_Y1",
          ownerSessionId: "ses_root_second",
        });
        await childFrames({
          childSessionId: "ses_childB",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "B work",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "still running" },
          },
        });
        expect(
          eventsOfKind(taskEvents(second), "task_started").filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_childB"
          )
        ).toHaveLength(1);
        expect(
          eventsOfKind(taskEvents(second), "task_ended").filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_childB"
          )
        ).toHaveLength(0);
      });

      it("a refused foreign bind still rescans title pairings after retiring its queued title (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", jest.fn());
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_P",
          title: "subagent",
          rawInput: { description: "Plan notes", prompt: "Plan the notes" },
          status: "in_progress",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_P",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_pA" } },
        });
        await childFrames({
          childSessionId: "ses_pA",
          title: "Plan notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_pA",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        // The other chat queues two same-titled dispatches, so its own buffered child cannot
        // pair by title yet.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_Y1",
          title: "subagent",
          rawInput: { description: "Pair task", prompt: "Pair the notes" },
          status: "in_progress",
        });
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_Y2",
          title: "subagent",
          rawInput: { description: "Pair task", prompt: "Pair the notes again" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_childB",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Pair task",
          type: "status",
          status: "created",
        });
        // call_Y1 fails naming the first chat's started child: the bind is refused, but its
        // retirement must drop the dead entry and rescan the now-unique pairing.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_Y1",
          status: "failed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        expect(childTaskMappingFor(backend, "ses_childB")).toEqual({
          toolCallId: "call_Y2",
          ownerSessionId: "ses_root_second",
        });
        expect(
          eventsOfKind(taskEvents(second), "task_started").filter(
            (event) => (event.update as { taskId?: string }).taskId === "ses_childB"
          )
        ).toHaveLength(1);
      });

      it("binds no child to a chat session the process knows only from its wire state (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const { sessionId: wireOnly } = await backend.newSession({ cwd: "/vault" });
        await parentSend(
          backend,
          "ses_root"
        )({
          sessionUpdate: "tool_call",
          toolCallId: "call_x",
          title: "other",
          rawInput: { sessionID: wireOnly },
          status: "in_progress",
        });
        expect(childTaskMappingFor(backend, wireOnly)).toBeUndefined();
      });

      it("settles an addressed child whose frames declare an unstreamed intermediate parent (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: {
            description: "Read notes",
            prompt: "Read the notes",
            sessionID: "ses_child1",
          },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_puppet",
          depth: 2,
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(1);
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
        });
        const ended = eventsOfKind(taskEvents(handler), "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0].update).toMatchObject({
          sessionUpdate: "task_ended",
          taskId: "ses_child1",
          status: "failed",
        });
      });

      it("binds no child to a retired chat's session id (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        const unsubscribe = backend.registerSessionHandler("ses_root_second", second);
        unsubscribe();
        await parentSend(
          backend,
          "ses_root"
        )({
          sessionUpdate: "tool_call",
          toolCallId: "call_x",
          title: "other",
          rawInput: { sessionID: "ses_root_second" },
          status: "in_progress",
        });
        expect(childTaskMappingFor(backend, "ses_root_second")).toBeUndefined();
      });

      it("settles a nested descendant whose mapped ancestor's chain ends at an unstreamed session (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: {
            description: "Read notes",
            prompt: "Read the notes",
            sessionID: "ses_child1",
          },
          status: "in_progress",
        });
        // The mapped child's frames declare an unstreamed intermediate as their parent, so the
        // chain below it ends at a session that is not a chat. Ownership must resolve at the
        // mapped ancestor, or the descendant's card outlives the dispatch that ends it.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          parentSessionId: "ses_puppet",
          depth: 2,
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_grand",
          parentSessionId: "ses_child1",
          depth: 3,
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(2);
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
        });
        const ended = eventsOfKind(taskEvents(handler), "task_ended");
        expect(ended.map((e) => e.update)).toMatchObject([
          { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
          { sessionUpdate: "task_ended", taskId: "ses_grand", status: "failed" },
        ]);
      });

      it("never queues a dead call's description from a later frame, so no child title-pairs to it (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_D",
          title: "other",
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_D",
          status: "failed",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_D",
          status: "in_progress",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);
      });

      it("drops a nested frame whose declared root contradicts the ancestor mapping owner (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_old",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        // A depth-2 frame names the first chat's mapped child as its parent but declares the
        // second chat as its root. It resolves through the ancestor chain and must die at the
        // post-resolution owner check, not fold into the first chat's card.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_deep",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_child1",
          depth: 2,
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "deep foreign text" },
          },
        });
        const deliveredFirst = taskEvents(first).filter(
          (event) => event.taskToolCallId !== undefined
        );
        expect(deliveredFirst).toHaveLength(0);
        expect(taskEvents(second)).toHaveLength(0);
      });

      it("a failed call settles the card it started even after a resume moved the mapping (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
        });
        expect(eventsOfKind(taskEvents(handler), "task_ended")).toHaveLength(1);
      });

      it("a dead call's later frame cannot re-acquire the child or its live card (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_O",
          title: "subagent",
          rawInput: { description: "Old task", prompt: "Old prompt" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_O",
          status: "failed",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_O",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "live under call_A" },
          },
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        expect(eventsOfKind(taskEvents(handler), "task_ended")).toHaveLength(0);
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(1);
      });

      it("the service-death sweep settles started nested descendants without their own mapping (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const recover = jest.fn();
        backend.setUnhealthyHandler(recover);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_nested",
          parentSessionId: "ses_child1",
          depth: 2,
          title: "Deep read",
          type: "status",
          status: "created",
        });
        promptMock(backend).mockRejectedValue(serviceFailure());
        mockListSessions.mockRejectedValue(serviceFailure());
        await expect(promptTurn(backend)).resolves.toMatchObject({
          error: new Error("opencode's internal service stopped. Please try again."),
        });
        const ended = eventsOfKind(taskEvents(handler), "task_ended");
        expect(ended.map((event) => (event.update as { taskId?: string }).taskId).sort()).toEqual([
          "ses_child1",
          "ses_nested",
        ]);
      });

      it("an addressed session id naming a registered chat binds no child (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_x",
          title: "other",
          rawInput: { sessionID: "ses_root" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(1);
      });

      it("one chat's dispatch volume cannot evict another chat's pending title pairing (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await makeBackend();
        await backend.newSession({ cwd: "/vault" });
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");
        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        for (let i = 0; i < 64; i++) {
          await sendSecond({
            sessionUpdate: "tool_call",
            toolCallId: `call_q${i}`,
            title: "subagent",
            rawInput: { description: `Task ${i}`, prompt: `prompt ${i}` },
            status: "in_progress",
          });
        }
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(first), "task_started")).toHaveLength(1);
      });

      it("https://github.com/logancyang/obsidian-copilot/issues/4483 marks an internal error the agent answers a prompt with as the agent's own report", async () => {
        const backend = await makeBackend();
        promptMock(backend).mockRejectedValue(
          new RequestError(-32603, "Internal error: Provider offline")
        );

        expect(await promptTurn(backend)).toMatchObject({
          error: expect.any(AgentReportedError),
        });
      });

      it("https://github.com/Brevilabs/obsidian-copilot-private/issues/1029 ends the turn signed out, keeping the agent's own text, when the agent answers a prompt with ACP's authentication-required error", async () => {
        const backend = await makeBackend();
        const failure = new RequestError(-32000, "Authentication required");
        promptMock(backend).mockRejectedValue(failure);

        const end = await promptTurn(backend);

        expect(end).toMatchObject({
          error: expect.objectContaining({ message: "Authentication required", cause: failure }),
        });
        expect(end).toMatchObject({ error: expect.any(AuthRequiredError) });
      });

      it.each([
        ["parse error", -32700],
        ["invalid request", -32600],
        ["method not found", -32601],
        ["invalid params", -32602],
      ])(
        "https://github.com/logancyang/obsidian-copilot/issues/4483 keeps the agent's %s rejection of Copilot's prompt as a possible Copilot failure",
        async (_label, code) => {
          const backend = await makeBackend();
          const failure = new RequestError(code, "Rejected");
          promptMock(backend).mockRejectedValue(failure);

          const end = await promptTurn(backend);

          expect(end).toMatchObject({ error: failure });
          expect(end).not.toMatchObject({ error: expect.any(AgentReportedError) });
        }
      );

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

    describe("routeChildUpdate()", () => {
      it("routes a child session's lifecycle and content into the dispatching tool call's task card (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read note A", prompt: "Read note A" },
          status: "in_progress",
        });

        await childFrames({
          childSessionId: "ses_child1",
          title: "Read note A",
          type: "status",
          status: "created",
        });

        // The dispatching tool's result metadata confirms the mapping authoritatively,
        // post-dispatch. https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        await childFrames({
          childSessionId: "ses_child1",
          title: "Read note A",
          type: "update",
          update: {
            sessionUpdate: "agent_thought_chunk",
            content: { type: "text", text: "reasoning" },
          },
        });

        await childFrames({
          childSessionId: "ses_child1",
          title: "Read note A",
          type: "status",
          status: "completed",
        });

        const events = taskEvents(handler);
        const started = eventsOfKind(events, "task_started");
        expect(started).toHaveLength(1);
        expect(started[0]).toEqual({
          sessionId: "ses_root",
          update: {
            sessionUpdate: "task_started",
            toolCallId: "call_A",
            taskId: "ses_child1",
            kind: "subagent",
            description: "Read note A",
            prompt: "Read note A",
          },
        });

        const content = events.filter((event) => event.taskToolCallId !== undefined);
        expect(content).toHaveLength(1);
        expect(content[0]).toEqual({
          sessionId: "ses_root",
          update: {
            sessionUpdate: "agent_thought_chunk",
            content: { type: "text", text: "reasoning" },
          },
          taskToolCallId: "call_A",
        });

        const ended = eventsOfKind(events, "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0]).toEqual({
          sessionId: "ses_root",
          update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "completed" },
        });
      });

      it.each(["subagent_type", "agent"])(
        "carries the dispatch prompt and %s into the routed task card (https://github.com/logancyang/obsidian-copilot/issues/5035)",
        async (field) => {
          const backend = await startBackend();
          const handler = jest.fn();
          backend.registerSessionHandler("ses_root", handler);
          const send = parentSend(backend);

          await send({
            sessionUpdate: "tool_call",
            toolCallId: "call_A",
            title: "subagent",
            rawInput: {
              description: "Read notes",
              prompt: "Read the architecture notes",
              [field]: "general",
            },
          });
          await childFrames({
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "completed",
          });

          const started = eventsOfKind(taskEvents(handler), "task_started");
          expect(started).toHaveLength(1);
          expect(started[0]).toEqual(
            expect.objectContaining({
              sessionId: "ses_root",
              update: expect.objectContaining({
                sessionUpdate: "task_started",
                toolCallId: "call_A",
                taskId: "ses_child1",
                description: "Read notes",
                prompt: "Read the architecture notes",
                subagentType: "general",
              }),
            })
          );
        }
      );

      it("applies backend tool enrichment to a child's tool calls (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const uses = { calls: [{ name: "everything_echo", args: { message: "hello" } }] };
        const readCopilotTools = jest.fn((_input: unknown, toolName?: string) =>
          toolName === "obsidian-copilot_everything_echo" ? uses : null
        );
        const backend = new AcpBackendProcess(
          buildApp(),
          { ...buildStubBackend(), readCopilotTools },
          "1.0.0",
          buildStubDescriptor()
        );
        await backend.start();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames(
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "running",
          },
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "update",
            update: {
              sessionUpdate: "tool_call",
              toolCallId: "child_call",
              title: "obsidian-copilot_everything_echo",
              rawInput: { message: "hello" },
            },
          }
        );

        const enriched = taskEvents(handler).filter(
          (event) =>
            event.taskToolCallId === "call_A" &&
            event.update.sessionUpdate === "tool_call" &&
            event.update.toolCallId === "child_call"
        );
        expect(enriched).toHaveLength(1);
        expect(enriched[0].update).toEqual(expect.objectContaining({ copilotTools: uses }));
        expect(readCopilotTools).toHaveBeenCalledWith(
          { message: "hello" },
          "obsidian-copilot_everything_echo"
        );
      });

      it("gives two same-titled sibling children their own task cards once result metadata identifies each (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        // Both children appear before their dispatching tool calls: buffered until their results
        // identify them, since the shared title cannot tell the sibling dispatches apart.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames(
          {
            childSessionId: "ses_childA",
            title: "Read notes",
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_childB",
            title: "Read notes",
            type: "status",
            status: "created",
          }
        );
        expect(handler).not.toHaveBeenCalled();

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_childA" } },
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_B",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_childB" } },
        });

        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(2);
        expect(started[0]).toEqual(
          expect.objectContaining({
            sessionId: "ses_root",
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_A",
              taskId: "ses_childA",
            }),
          })
        );
        expect(started[1]).toEqual(
          expect.objectContaining({
            sessionId: "ses_root",
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_B",
              taskId: "ses_childB",
            }),
          })
        );

        await childFrames(
          {
            childSessionId: "ses_childA",
            title: "Read notes",
            type: "update",
            update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "A" } },
          },
          {
            childSessionId: "ses_childB",
            title: "Read notes",
            type: "update",
            update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "B" } },
          }
        );

        const content = taskEvents(handler).filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(content).toHaveLength(2);
        expect(content[0]).toEqual(expect.objectContaining({ taskToolCallId: "call_A" }));
        expect((content[0].update as { content: { text: string } }).content.text).toBe("A");
        expect(content[1]).toEqual(expect.objectContaining({ taskToolCallId: "call_B" }));
        expect((content[1].update as { content: { text: string } }).content.text).toBe("B");
      });

      it("rescans the title queue after an authoritative child consumes one same-titled entry (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        jest.mocked(logWarn).mockClear();

        await childFrames(
          {
            childSessionId: "ses_childA",
            title: "Read notes",
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_childB",
            title: "Read notes",
            type: "status",
            status: "created",
          }
        );
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_childA" } },
        });

        const startedAfterAuthoritative = eventsOfKind(taskEvents(handler), "task_started");
        expect(
          startedAfterAuthoritative.map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_A", "call_B"]);

        // childB later carries only untitled chunks. If its now-unique title pairing is not
        // rescanned behind childA's authoritative result, this stream overflows the unresolved
        // buffer and only survives because later result metadata happens to arrive.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const chunks = Array.from({ length: 40 }, (_, i) => ({
          childSessionId: "ses_childB",
          type: "update" as const,
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text" as const, text: `chunk-${i}` },
          },
        }));
        await childFrames(...chunks);

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_B",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_childB" } },
        });
        await childFrames({
          childSessionId: "ses_childB",
          type: "status",
          status: "completed",
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_A", "call_B"]);
        const content = events.filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(content).toHaveLength(40);
        expect(content.map((event) => event.taskToolCallId)).toEqual(
          Array.from({ length: 40 }, () => "call_B")
        );
        expect(
          content.map((event) => (event.update as { content: { text: string } }).content.text)
        ).toEqual(Array.from({ length: 40 }, (_, i) => `chunk-${i}`));
        expect(eventsOfKind(events, "task_ended")).toHaveLength(1);
        expect(logWarn).not.toHaveBeenCalledWith(
          expect.stringContaining("unresolved buffer full"),
          expect.anything()
        );
      });

      it("defers a same-titled child that arrives directly while buffered siblings hold the title pairing (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        // Two children are already buffered carrying the dispatch title, so the unique title
        // pairing must not be consumed by whichever same-titled child resolves next: both
        // buffered siblings and the arriving one wait for result metadata.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames(
          {
            childSessionId: "ses_childA",
            title: "Read notes",
            type: "update",
            update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "A" } },
          },
          {
            childSessionId: "ses_childB",
            title: "Read notes",
            type: "update",
            update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "B" } },
          }
        );
        expect(handler).not.toHaveBeenCalled();

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        // The push triggers the by-title rescan; two buffered same-titled children keep it
        // ambiguous, so nothing is paired or started yet.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        // A third same-titled child now resolves directly while both siblings stay buffered.
        // Only the buffered-sibling guard can defer it: the queue holds one matching entry.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_childC",
          title: "Read notes",
          type: "update",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "C" } },
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        // Result metadata identifies the first buffered sibling; it takes the pairing, and the
        // others keep waiting for their own dispatches.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_childA" } },
        });
        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(1);
        expect(started[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_A",
              taskId: "ses_childA",
            }),
          })
        );
      });

      it("keeps a same-titled sibling ambiguous when its earlier buffered frame carried the title (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        // childA's buffered frames open with the dispatch title but end untitled, so its latest
        // frame no longer names the title this child was buffered under.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames(
          {
            childSessionId: "ses_childA",
            title: "Read notes",
            type: "update",
            update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "A" } },
          },
          {
            childSessionId: "ses_childA",
            title: undefined,
            type: "status",
            status: "created",
          }
        );
        expect(handler).not.toHaveBeenCalled();

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        const startedAfterA = eventsOfKind(taskEvents(handler), "task_started");
        expect(startedAfterA).toEqual([
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_A",
              taskId: "ses_childA",
            }),
          }),
        ]);

        // call_A is paired now, so another child carrying the same title waits for its own
        // dispatch instead of folding into call_A's card.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_childB",
          title: "Read notes",
          type: "update",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "B" } },
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(1);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(2);
        expect(started[1]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_B",
              taskId: "ses_childB",
            }),
          })
        );
        const content = taskEvents(handler).filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(content).toHaveLength(2);
        expect(content[0]).toEqual(expect.objectContaining({ taskToolCallId: "call_A" }));
        expect((content[0].update as { content: { text: string } }).content.text).toBe("A");
        expect(content[1]).toEqual(expect.objectContaining({ taskToolCallId: "call_B" }));
        expect((content[1].update as { content: { text: string } }).content.text).toBe("B");
      });

      it("buffers a child's frames until the mapping resolves and delivers them in wire order (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        // No description anywhere: only the dispatching tool's result metadata can resolve this
        // child. https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames(
          {
            childSessionId: "ses_child1",
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_child1",
            type: "update",
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: "work" },
            },
          },
          {
            childSessionId: "ses_child1",
            type: "status",
            status: "completed",
          }
        );
        expect(handler).not.toHaveBeenCalled();

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_Late",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        const events = taskEvents(handler);
        expect(eventsOfKind(events, "task_started")).toHaveLength(1);
        expect(eventsOfKind(events, "task_started")[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              toolCallId: "call_Late",
              taskId: "ses_child1",
            }),
          })
        );
        const order = events
          .filter(
            (event) =>
              event.taskToolCallId !== undefined ||
              event.update.sessionUpdate === "task_started" ||
              event.update.sessionUpdate === "task_ended"
          )
          .map((event) => event.update.sessionUpdate);
        expect(order).toEqual(["task_started", "agent_message_chunk", "task_ended"]);
      });

      it("keeps a settled card settled when frames arrive after the child's terminal status (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_S",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          type: "status",
          status: "created",
        });
        await childFrames(
          {
            childSessionId: "ses_child1",
            type: "status",
            status: "completed",
          },
          {
            childSessionId: "ses_child1",
            type: "status",
            status: "completed",
          }
        );

        // A late stream after the card settled: content stays tagged to the card, duplicate terminal
        // statuses stay suppressed, and nothing re-launches it. https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames(
          {
            childSessionId: "ses_child1",
            type: "update",
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: "late" },
            },
          },
          {
            childSessionId: "ses_child1",
            type: "status",
            status: "running",
          },
          {
            childSessionId: "ses_child1",
            type: "status",
            status: "completed",
          }
        );

        const events = taskEvents(handler);
        expect(eventsOfKind(events, "task_started")).toHaveLength(1);
        expect(eventsOfKind(events, "task_ended")).toHaveLength(1);
        const content = events.filter((event) => event.taskToolCallId !== undefined);
        expect(content).toHaveLength(1);
        expect(content[0]).toEqual(expect.objectContaining({ taskToolCallId: "call_S" }));
      });

      it("keeps the first terminal status when a different child terminal follows (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_first_wins",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames(
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "completed",
          },
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "failed",
          }
        );

        const ended = eventsOfKind(taskEvents(handler), "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0]).toEqual({
          sessionId: "ses_root",
          update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "completed" },
        });
      });

      it("ends a cancelled child's card as stopped (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_C",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          type: "status",
          status: "interrupted",
        });

        const ended = eventsOfKind(taskEvents(handler), "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0]).toEqual({
          sessionId: "ses_root",
          update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "stopped" },
        });
      });

      it("delivers a terminal outcome that arrives after interleaved parent activity (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          type: "status",
          status: "created",
        });

        // The parent dispatches a second child and both streams interleave before the first ends.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read other notes", prompt: "Read the other notes" },
        });
        await childFrames({
          childSessionId: "ses_child2",
          title: "Read other notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child2",
          title: "Read other notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "B" },
          },
        });

        await childFrames({
          childSessionId: "ses_child1",
          type: "status",
          status: "failed",
        });

        const events = taskEvents(handler);
        const ended = eventsOfKind(events, "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0]).toEqual({
          sessionId: "ses_root",
          update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
        });
        // The interleaved child keeps its own card running.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const content = events.filter((event) => event.taskToolCallId !== undefined);
        expect(content).toHaveLength(1);
        expect(content[0]).toEqual(expect.objectContaining({ taskToolCallId: "call_B" }));
      });

      it("folds a nested child into its parent's task card (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        // A subagent of a subagent: its frames carry the first child as their parent session.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child2",
          parentSessionId: "ses_child1",
          depth: 2,
          title: "Deep read",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child2",
          parentSessionId: "ses_child1",
          depth: 2,
          title: "Deep read",
          type: "update",
          update: {
            sessionUpdate: "agent_thought_chunk",
            content: { type: "text", text: "nested" },
          },
        });

        const events = taskEvents(handler);
        const started = eventsOfKind(events, "task_started");
        expect(started).toHaveLength(2);
        expect(started[1]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              toolCallId: "call_A",
              taskId: "ses_child2",
            }),
          })
        );
        const content = events.filter((event) => event.taskToolCallId !== undefined);
        expect(content).toHaveLength(1);
        expect(content[0]).toEqual(expect.objectContaining({ taskToolCallId: "call_A" }));
      });

      it("drops a child frame whose owner session has no handler (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_N",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await childFrames({
          childSessionId: "ses_child1",
          type: "status",
          status: "created",
        });

        expect(logWarn).toHaveBeenCalledWith(expect.stringContaining("no handler for ses_root"));
      });

      it("never re-queues a dispatching call's description, so a same-titled sibling lands on its own card (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_childA",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        // A later frame of the same call repeats the description; the consumed entry must not
        // come back, or a same-titled sibling folds into call_A's card.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_childB",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(2);
        expect(started[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_A",
              taskId: "ses_childA",
            }),
          })
        );
        expect(started[1]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_B",
              taskId: "ses_childB",
            }),
          })
        );
      });

      it("re-points a resumed child's frames at the resuming call instead of its completed run's card (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames(
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "completed",
          }
        );

        // The resuming call names the child session in rawInput.sessionID: the child's next-run
        // frames must belong to this call, not the completed run's card.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
            subagent_type: "explore",
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes again",
          type: "status",
          status: "running",
        });

        const events = taskEvents(handler);
        const started = eventsOfKind(events, "task_started");
        expect(started).toHaveLength(2);
        expect(started[1]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_R",
              taskId: "ses_child1",
              description: "Read notes again",
              prompt: "Re-read the notes",
              subagentType: "explore",
            }),
          })
        );
        expect(eventsOfKind(events, "task_ended")).toHaveLength(1);
      });

      it("does not let an older parent failure end a resumed child's newer run (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_new",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes again",
          type: "status",
          status: "running",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_old",
          status: "failed",
        });

        const events = taskEvents(handler);
        const started = eventsOfKind(events, "task_started");
        const ended = eventsOfKind(events, "task_ended");
        expect(started).toHaveLength(2);
        expect(
          started.map((event) => (event.update as { toolCallId?: string }).toolCallId)
        ).toEqual(["call_old", "call_new"]);
        expect(ended).toHaveLength(1);
        expect(ended[0]).toEqual({
          sessionId: "ses_root",
          update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "stopped" },
        });
      });

      it("rejects a superseded authoritative update that addresses a resumed child (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_new",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes again",
          type: "status",
          status: "running",
        });

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_old",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes again",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "still belongs to the resumed run" },
          },
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_old", "call_new"]);
        expect(eventsOfKind(events, "task_ended")).toHaveLength(1);
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_new",
          ownerSessionId: "ses_root",
        });
        const content = events.filter((event) => event.taskToolCallId !== undefined);
        expect(content).toHaveLength(1);
        expect(content[0]).toEqual(expect.objectContaining({ taskToolCallId: "call_new" }));
      });

      it("rejects a re-broadcast initial frame of a superseded dispatch (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_new",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes again",
          type: "status",
          status: "running",
        });

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          rawOutput: { metadata: { sessionID: "ses_child1" } },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes again",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "still belongs to the resumed run" },
          },
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_old", "call_new"]);
        expect(eventsOfKind(events, "task_ended")).toHaveLength(1);
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_new",
          ownerSessionId: "ses_root",
        });
      });

      it("lets a genuinely later resume reclaim a child after rejecting a stale dispatch (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_new",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes again",
          type: "status",
          status: "running",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_old",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_newer",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes once more",
            prompt: "Read the notes once more",
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes once more",
          type: "status",
          status: "running",
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_old", "call_new", "call_newer"]);
        expect(eventsOfKind(events, "task_ended")).toHaveLength(2);
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_newer",
          ownerSessionId: "ses_root",
        });
      });

      it("lets authoritative metadata correct a provisional title match made by a later call (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "other",
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_new",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_old",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "running",
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_new", "call_old"]);
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_old",
          ownerSessionId: "ses_root",
        });
      });

      it("rejects a different owner session claiming a started authoritative child (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root");
        const sendSecond = parentSend(backend, "ses_root_second");

        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_old",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_old",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        await sendSecond({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_other",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "running",
        });

        expect(
          eventsOfKind(taskEvents(first), "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_old"]);
        expect(eventsOfKind(taskEvents(second), "task_started")).toHaveLength(0);
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_old",
          ownerSessionId: "ses_root",
        });
      });

      it("keeps a terminal status through a full unresolved buffer so the replayed card still ends (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        jest.mocked(logWarn).mockClear();

        // No description anywhere and a stream longer than the unresolved buffer: the terminal
        // status must survive the overflow, or the replay starts the card and never ends it.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const overflow = Array.from({ length: 33 }, () => ({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status" as const,
          status: "running" as const,
        }));
        await childFrames(...overflow, {
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        expect(handler).not.toHaveBeenCalled();

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_T",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        const events = taskEvents(handler);
        expect(eventsOfKind(events, "task_started")).toHaveLength(1);
        const ended = eventsOfKind(events, "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_ended",
              taskId: "ses_child1",
              status: "completed",
            }),
          })
        );
        expect(logWarn).toHaveBeenCalledWith(
          expect.stringContaining("evicting oldest child session update")
        );
      });

      it("routes a third-level descendant through its live ancestor chain into the mapped card (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child2",
          parentSessionId: "ses_child1",
          depth: 2,
          title: "Read notes",
          type: "status",
          status: "created",
        });

        // A subagent of a subagent of a subagent: neither the middle child nor its parent was
        // mapped directly, so the lookup must walk the recorded parent chain to the mapped
        // ancestor. https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child3",
          parentSessionId: "ses_child2",
          depth: 3,
          title: "Read notes",
          type: "status",
          status: "created",
        });

        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(3);
        expect(started[2]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_A",
              taskId: "ses_child3",
            }),
          })
        );
      });

      it("moves every descendant buffered before its ancestor mapping into the resolved cards (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await childFrames(
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_child2",
            parentSessionId: "ses_child1",
            depth: 2,
            title: "Read notes",
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_child3",
            parentSessionId: "ses_child2",
            depth: 3,
            title: "Read notes",
            type: "status",
            status: "created",
          }
        );

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(3);
        expect(started.map((event) => (event.update as { taskId?: string }).taskId)).toEqual([
          "ses_child1",
          "ses_child2",
          "ses_child3",
        ]);
      });

      it("moves a title-mapped descendant to the resumed ancestor card and stops its superseded run (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_child2",
          parentSessionId: "ses_child1",
          depth: 2,
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1", description: "Read notes again" },
        });
        await childFrames({
          childSessionId: "ses_child2",
          parentSessionId: "ses_child1",
          depth: 2,
          title: "Read notes again",
          type: "status",
          status: "running",
        });
        // The resumed ancestor has not started its card yet, so the descendant frame is held
        // instead of claiming the resuming call's card with its own task id.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(
          eventsOfKind(taskEvents(handler), "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_A", "call_A"]);

        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes again",
          type: "status",
          status: "running",
        });

        const events = taskEvents(handler);
        const started = eventsOfKind(events, "task_started");
        const ended = eventsOfKind(events, "task_ended");
        expect(started).toHaveLength(4);
        expect(started[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              toolCallId: "call_A",
              taskId: "ses_child1",
            }),
          })
        );
        expect(started[1]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              toolCallId: "call_A",
              taskId: "ses_child2",
            }),
          })
        );
        expect(started[2]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              toolCallId: "call_R",
              taskId: "ses_child1",
            }),
          })
        );
        expect(started[3]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              toolCallId: "call_R",
              taskId: "ses_child2",
            }),
          })
        );
        expect(ended).toEqual([
          {
            sessionId: "ses_root",
            update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "stopped" },
          },
          {
            sessionId: "ses_root",
            update: { sessionUpdate: "task_ended", taskId: "ses_child2", status: "stopped" },
          },
        ]);
        expect(
          events
            .map((event) => event.update.sessionUpdate)
            .filter((kind) => kind.startsWith("task_"))
        ).toEqual([
          "task_started",
          "task_started",
          "task_ended",
          "task_started",
          "task_ended",
          "task_started",
        ]);
      });

      it("queues a description only for an actual subagent dispatch, so a described command never captures a Task's child (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        // A described shell command has no dispatch prompt, so it is not a Task candidate.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_shell",
          title: "bash",
          rawInput: { description: "Read notes" },
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_Task",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(1);
        expect(started[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_Task",
              taskId: "ses_child1",
            }),
          })
        );
      });

      it("defers a same-titled sibling match when the second child's notification arrives first, then follows result metadata (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });

        // The second sibling notifies first while both dispatches share the title: matching the
        // queued title would bind childB to call_A and emit its card under the wrong dispatch.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_childB",
          title: "Read notes",
          type: "update",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "B" } },
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_B",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_childB" } },
        });
        const startedB = eventsOfKind(taskEvents(handler), "task_started");
        expect(startedB).toHaveLength(1);
        expect(startedB[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "call_B", taskId: "ses_childB" }),
          })
        );
        const contentB = taskEvents(handler).filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(contentB).toHaveLength(1);
        expect(contentB[0]).toEqual(expect.objectContaining({ taskToolCallId: "call_B" }));

        await childFrames({
          childSessionId: "ses_childA",
          title: "Read notes",
          type: "update",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "A" } },
        });
        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(2);
        expect(started[1]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "call_A", taskId: "ses_childA" }),
          })
        );
        const content = taskEvents(handler).filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(content).toHaveLength(2);
        expect(content[1]).toEqual(expect.objectContaining({ taskToolCallId: "call_A" }));
      });

      it("does not let a nested child consume another root dispatch's title before its ancestor maps (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Review draft", prompt: "Review the draft" },
        });
        await childFrames({
          childSessionId: "ses_nested",
          parentSessionId: "ses_childA",
          depth: 2,
          title: "Review draft",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "nested" },
          },
        });

        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_childA" } },
        });
        // The direct child owns call_A's card, so the buffered descendant waits for it to start.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        await childFrames({
          childSessionId: "ses_childA",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        const startedAfterA = eventsOfKind(taskEvents(handler), "task_started");
        expect(startedAfterA).toHaveLength(2);
        expect(startedAfterA[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "call_A", taskId: "ses_childA" }),
          })
        );
        expect(startedAfterA[1]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "call_A", taskId: "ses_nested" }),
          })
        );

        await childFrames({
          childSessionId: "ses_childB",
          title: "Review draft",
          type: "update",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "B" } },
        });
        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(3);
        expect(started[2]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "call_B", taskId: "ses_childB" }),
          })
        );
        expect(
          taskEvents(handler)
            .filter((event) => event.update.sessionUpdate === "agent_message_chunk")
            .map((event) => event.taskToolCallId)
        ).toEqual(["call_A", "call_B"]);
      });

      it("does not let a late dispatch claim a buffered nested child's title (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await childFrames({
          childSessionId: "ses_nested",
          parentSessionId: "ses_childA",
          depth: 2,
          title: "Review draft",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "nested" },
          },
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Review draft", prompt: "Review the draft" },
        });

        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_childA" } },
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        await childFrames({
          childSessionId: "ses_childA",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        const startedAfterA = eventsOfKind(taskEvents(handler), "task_started");
        expect(startedAfterA).toHaveLength(2);
        expect(startedAfterA[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "call_A", taskId: "ses_childA" }),
          })
        );
        expect(startedAfterA[1]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "call_A", taskId: "ses_nested" }),
          })
        );

        await childFrames({
          childSessionId: "ses_childB",
          title: "Review draft",
          type: "update",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "B" } },
        });
        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(3);
        expect(started[2]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "call_B", taskId: "ses_childB" }),
          })
        );
      });

      it("replays earlier buffered frames before a later titled frame that establishes the child's mapping (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
        });

        // An untitled first frame is buffered (the validator permits a missing title); the next
        // frame titled like the dispatch resolves the mapping and must not jump ahead of it.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          title: undefined,
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "first" },
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "second" },
          },
        });

        // Drain any remaining buffer through the authoritative result too, proving both frames
        // arrive in wire order regardless of which resolution flushed them.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(1);
        expect(started[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_A",
              taskId: "ses_child1",
              description: "Read notes",
            }),
          })
        );
        const content = taskEvents(handler).filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(
          content.map((event) => (event.update as { content: { text: string } }).content.text)
        ).toEqual(["first", "second"]);
      });

      it("keeps replaying the buffered frames and the resolving parent update when one buffered frame throws (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        jest.mocked(logWarn).mockClear();

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });

        // A stream buffered while its mapping is unknown: a created status, a chunk frame whose
        // content the normalizer cannot read, then the terminal status.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames(
          {
            childSessionId: "ses_child1",
            title: undefined,
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_child1",
            title: undefined,
            type: "update",
            update: { sessionUpdate: "agent_message_chunk" },
          },
          {
            childSessionId: "ses_child1",
            title: undefined,
            type: "status",
            status: "completed",
          }
        );
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        // The parent's result metadata resolves the mapping and triggers the replay. The
        // malformed frame must cost only itself: the terminal frame and the resolving parent
        // update survive it. https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        const events = taskEvents(handler);
        expect(eventsOfKind(events, "task_started")).toHaveLength(1);
        const ended = eventsOfKind(events, "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_ended",
              taskId: "ses_child1",
              status: "completed",
            }),
          })
        );
        const parentUpdates = eventsOfKind(events, "tool_call_update");
        expect(parentUpdates).toHaveLength(1);
        expect(parentUpdates[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({ toolCallId: "call_A" }),
          })
        );
        // The throw was contained per frame and logged with its session, not escalated into the
        // whole replay. https://github.com/logancyang/obsidian-copilot/issues/5035
        expect(logWarn).not.toHaveBeenCalledWith(
          expect.stringContaining("sessionUpdate handler threw"),
          expect.anything()
        );
        expect(logWarn).toHaveBeenCalledWith(
          expect.stringContaining("ses_child1"),
          expect.anything()
        );
      });

      it.each([
        ["without a child address", {}],
        ["with result metadata", { rawOutput: { metadata: { sessionID: "ses_child1" } } }],
        ["with an addressed session", { rawInput: { sessionID: "ses_child1" } }],
      ])(
        "settles a started child when its parent task fails %s (https://github.com/logancyang/obsidian-copilot/issues/5035)",
        async (_label, failure) => {
          const backend = await startBackend();
          const handler = jest.fn();
          backend.registerSessionHandler("ses_root", handler);
          const send = parentSend(backend);

          await send({
            sessionUpdate: "tool_call",
            toolCallId: "call_failure",
            title: "subagent",
            rawInput: { description: "Read notes", prompt: "Read the notes" },
            status: "in_progress",
          });
          await childFrames({
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          });
          await send({
            sessionUpdate: "tool_call_update",
            toolCallId: "call_failure",
            status: "failed",
            ...failure,
          });
          await send({
            sessionUpdate: "tool_call_update",
            toolCallId: "call_failure",
            status: "failed",
            ...failure,
          });

          const events = taskEvents(handler);
          const ended = eventsOfKind(events, "task_ended");
          expect(eventsOfKind(events, "task_started")).toHaveLength(1);
          expect(ended).toHaveLength(1);
          expect(ended[0]).toEqual({
            sessionId: "ses_root",
            update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
          });
          expect(events.map((event) => event.update.sessionUpdate)).toEqual([
            "tool_call",
            "task_started",
            "task_ended",
            "tool_call_update",
            "tool_call_update",
          ]);
          expect(childRoutingRecords(backend, "ses_root", "ses_child1")).toMatchObject({
            started: true,
            ended: true,
          });
        }
      );

      it("settles a started child when its parent completes with OpenCode error metadata (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_normalized_failure",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_normalized_failure",
          status: "completed",
          rawOutput: { metadata: { error: true, truncated: false } },
        });

        const events = taskEvents(handler);
        expect(eventsOfKind(events, "task_started")).toHaveLength(1);
        expect(eventsOfKind(events, "task_ended")).toEqual([
          {
            sessionId: "ses_root",
            update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
          },
        ]);
        expect(childRoutingRecords(backend, "ses_root", "ses_child1")).toMatchObject({
          started: true,
          ended: true,
        });
      });

      it("settles a child bound by a completed initial frame carrying OpenCode error metadata (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await childFrames({
          childSessionId: "ses_child1",
          title: undefined,
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_initial_normalized_failure",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          rawOutput: { metadata: { error: true, sessionID: "ses_child1" } },
          status: "completed",
        });

        const events = taskEvents(handler);
        expect(events.map((event) => event.update.sessionUpdate)).toEqual([
          "task_started",
          "task_ended",
          "tool_call",
        ]);
        expect(eventsOfKind(events, "task_ended")[0]).toEqual({
          sessionId: "ses_root",
          update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
        });
      });

      it("keeps a failed resume from reopening its card with the child's late content (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        jest.mocked(logWarn).mockClear();

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames(
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "completed",
          }
        );
        // The resume takes the child's routing so its new run's frames land on the resuming card,
        // then fails before that run ever notifies. The completed run's card must stay settled.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "failed",
          rawInput: { sessionID: "ses_child1" },
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });

        await childFrames({
          childSessionId: "ses_child1",
          title: undefined,
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "late transcript line" },
          },
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_A"]);
        expect(eventsOfKind(events, "task_ended")).toEqual([
          {
            sessionId: "ses_root",
            update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "completed" },
          },
        ]);
        const content = events.filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(content).toHaveLength(1);
        expect(content[0].taskToolCallId).toBe("call_A");
        expect(logWarn).not.toHaveBeenCalledWith(
          expect.stringContaining("unresolved buffer full"),
          expect.anything()
        );
      });

      it("hands a failed resume's routing back to the dispatch whose card is still live (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        expect(childRoutingHandoffFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "failed",
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        expect(childRoutingHandoffFor(backend, "ses_child1")).toBeUndefined();

        await childFrames(
          {
            childSessionId: "ses_child1",
            title: undefined,
            type: "status",
            status: "running",
          },
          {
            childSessionId: "ses_child1",
            title: undefined,
            type: "update",
            update: {
              sessionUpdate: "agent_message_chunk",
              content: { type: "text", text: "still working" },
            },
          }
        );

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_A"]);
        expect(eventsOfKind(events, "task_ended")).toHaveLength(0);
        const content = events.filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(content).toHaveLength(1);
        expect(content[0].taskToolCallId).toBe("call_A");
      });

      it("declines an addressed dispatch whose first frame already reports failure (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "failed",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });

        await childFrames({
          childSessionId: "ses_child1",
          title: undefined,
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "still working" },
          },
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_A"]);
        expect(eventsOfKind(events, "task_ended")).toHaveLength(0);
        const content = events.filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(content).toHaveLength(1);
        expect(content[0].taskToolCallId).toBe("call_A");
      });

      it("lets a later successful resume take over after a failed one handed the child back (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames(
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          },
          {
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "completed",
          }
        );
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "failed",
        });

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_S",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes once more",
            prompt: "Re-read the notes again",
          },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes once more",
          type: "status",
          status: "running",
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_A", "call_S"]);
        expect(eventsOfKind(events, "task_ended")).toEqual([
          {
            sessionId: "ses_root",
            update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "completed" },
          },
        ]);
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_S",
          ownerSessionId: "ses_root",
        });
      });

      it("drops a failed resume's routing when the child never started a card (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "failed",
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toBeUndefined();

        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_A"]);
        expect(eventsOfKind(events, "task_ended")).toHaveLength(0);
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
      });

      it("keeps a stale dispatch from taking the child a failed resume handed back (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_stale",
          title: "subagent",
          rawInput: { description: "Older dispatch", prompt: "Read the older notes" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        // call_A's own result metadata makes its mapping authoritative, with its dispatch order.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "in_progress",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "in_progress",
          rawInput: {
            sessionID: "ses_child1",
            description: "Read notes again",
            prompt: "Re-read the notes",
          },
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_R",
          status: "failed",
        });
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });

        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_stale",
          status: "in_progress",
          rawInput: { sessionID: "ses_child1" },
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: undefined,
          type: "update",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "still working" },
          },
        });

        const events = taskEvents(handler);
        expect(
          eventsOfKind(events, "task_started").map(
            (event) => (event.update as { toolCallId?: string }).toolCallId
          )
        ).toEqual(["call_A"]);
        expect(eventsOfKind(events, "task_ended")).toHaveLength(0);
        expect(childTaskMappingFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });
        const content = events.filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(content).toHaveLength(1);
        expect(content[0].taskToolCallId).toBe("call_A");
      });

      it("clears a pending child routing hand-off when its owner session closes (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        mockInitializeResult = {
          protocolVersion: 1,
          agentCapabilities: { sessionCapabilities: { close: {} } },
        };
        const backend = await startBackend();
        backend.registerSessionHandler("ses_root", jest.fn());
        await armChildRoutingHandoff(backend);
        expect(childRoutingHandoffFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });

        await backend.closeSession({ sessionId: "ses_root" });

        expect(childRoutingHandoffFor(backend, "ses_child1")).toBeUndefined();
      });

      it("clears a pending child routing hand-off when the backend shuts down (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        backend.registerSessionHandler("ses_root", jest.fn());
        await armChildRoutingHandoff(backend);
        expect(childRoutingHandoffFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });

        await backend.shutdown();

        expect(childRoutingHandoffFor(backend, "ses_child1")).toBeUndefined();
      });

      it("clears a pending child routing hand-off when the subprocess exits (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        backend.registerSessionHandler("ses_root", jest.fn());
        await armChildRoutingHandoff(backend);
        expect(childRoutingHandoffFor(backend, "ses_child1")).toEqual({
          toolCallId: "call_A",
          ownerSessionId: "ses_root",
        });

        for (const fn of exitListeners) fn();

        expect(childRoutingHandoffFor(backend, "ses_child1")).toBeUndefined();
      });

      it("keeps a completed parent frame without OpenCode error metadata from settling its child (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_success",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_success",
          status: "completed",
          rawOutput: { metadata: { truncated: false } },
        });

        const events = taskEvents(handler);
        expect(eventsOfKind(events, "task_started")).toHaveLength(1);
        expect(eventsOfKind(events, "task_ended")).toHaveLength(0);
      });

      it("settles a child when its parent reports the literal failed status (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_literal_failure",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_literal_failure",
          status: "failed",
        });

        const events = taskEvents(handler);
        expect(eventsOfKind(events, "task_started")).toHaveLength(1);
        expect(eventsOfKind(events, "task_ended")).toEqual([
          {
            sessionId: "ses_root",
            update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
          },
        ]);
      });

      it.each([
        ["in an update", false],
        ["in its initial frame", true],
      ])(
        "retires a dispatch completed with OpenCode error metadata %s so a later same-titled task maps its child (https://github.com/logancyang/obsidian-copilot/issues/5035)",
        async (_label, failedInitial) => {
          const backend = await startBackend();
          const handler = jest.fn();
          backend.registerSessionHandler("ses_root", handler);
          const send = parentSend(backend);

          if (!failedInitial) {
            await send({
              sessionUpdate: "tool_call",
              toolCallId: "call_A",
              title: "subagent",
              rawInput: { description: "Read notes", prompt: "Read the notes" },
              status: "in_progress",
            });
          }
          await send({
            sessionUpdate: failedInitial ? "tool_call" : "tool_call_update",
            toolCallId: "call_A",
            ...(failedInitial
              ? {
                  title: "subagent",
                  rawInput: { description: "Read notes", prompt: "Read the notes" },
                }
              : {}),
            status: "completed",
            rawOutput: { metadata: { error: true, truncated: false } },
          });

          await send({
            sessionUpdate: "tool_call",
            toolCallId: "call_B",
            title: "subagent",
            rawInput: { description: "Read notes", prompt: "Read the notes" },
            status: "in_progress",
          });
          await childFrames({
            childSessionId: "ses_child1",
            title: "Read notes",
            type: "status",
            status: "created",
          });

          const started = eventsOfKind(taskEvents(handler), "task_started");
          expect(started).toHaveLength(1);
          expect(started[0]).toEqual(
            expect.objectContaining({
              update: expect.objectContaining({
                sessionUpdate: "task_started",
                toolCallId: "call_B",
                taskId: "ses_child1",
              }),
            })
          );
        }
      );

      it("settles every started descendant of one owner without touching another owner's same-ID call (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const first = jest.fn();
        const second = jest.fn();
        backend.registerSessionHandler("ses_root_first", first);
        backend.registerSessionHandler("ses_root_second", second);
        const sendFirst = parentSend(backend, "ses_root_first");
        const sendSecond = parentSend(backend, "ses_root_second");

        await sendFirst({
          sessionUpdate: "tool_call",
          toolCallId: "call_shared",
          title: "subagent",
          rawInput: { description: "Read first", prompt: "Read the first notes" },
          status: "in_progress",
        });
        // Both chats' streams declare their own root: a child frame whose root contradicts the
        // mapped owner belongs to no chat the backend can route.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child_first",
          rootSessionId: "ses_root_first",
          parentSessionId: "ses_root_first",
          title: "Read first",
          type: "status",
          status: "created",
        });
        await childFrames({
          childSessionId: "ses_nested_first",
          rootSessionId: "ses_root_first",
          parentSessionId: "ses_child_first",
          depth: 2,
          title: "Deep read",
          type: "status",
          status: "created",
        });
        await sendSecond({
          sessionUpdate: "tool_call",
          toolCallId: "call_shared",
          title: "subagent",
          rawInput: { description: "Read second", prompt: "Read the second notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child_second",
          rootSessionId: "ses_root_second",
          parentSessionId: "ses_root_second",
          title: "Read second",
          type: "status",
          status: "created",
        });

        await sendFirst({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_shared",
          status: "failed",
          rawOutput: { metadata: { sessionID: "ses_child_first" } },
        });

        const firstEvents = taskEvents(first);
        const secondEvents = taskEvents(second);
        expect(eventsOfKind(firstEvents, "task_started")).toHaveLength(2);
        expect(eventsOfKind(firstEvents, "task_ended")).toHaveLength(2);
        expect(
          eventsOfKind(firstEvents, "task_ended")
            .map((event) => (event.update as { taskId?: string }).taskId)
            .sort()
        ).toEqual(["ses_child_first", "ses_nested_first"]);
        expect(eventsOfKind(secondEvents, "task_started")).toHaveLength(1);
        expect(eventsOfKind(secondEvents, "task_ended")).toHaveLength(0);
      });

      it("settles a child started by a failed initial frame's buffered replay (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await childFrames({
          childSessionId: "ses_child1",
          title: undefined,
          type: "status",
          status: "created",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_failed_initial",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          rawOutput: { metadata: { sessionID: "ses_child1" } },
          status: "failed",
        });

        const events = taskEvents(handler);
        expect(events.map((event) => event.update.sessionUpdate)).toEqual([
          "task_started",
          "task_ended",
          "tool_call",
        ]);
        expect(eventsOfKind(events, "task_ended")[0]).toEqual({
          sessionId: "ses_root",
          update: { sessionUpdate: "task_ended", taskId: "ses_child1", status: "failed" },
        });
      });

      it("settles a child that first starts after its dispatch already failed, at start (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        // The dispatch fails while its child has not started any card yet; the failure names the
        // child, so the mapping is kept but the run has no future terminal through this call.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
          rawInput: { sessionID: "ses_child1" },
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        // The child's late first frame would otherwise start a card nothing can ever end.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        const started = eventsOfKind(taskEvents(handler), "task_started");
        expect(started).toHaveLength(1);
        const ended = eventsOfKind(taskEvents(handler), "task_ended");
        expect(ended).toHaveLength(1);
        expect(ended[0].update).toMatchObject({
          sessionUpdate: "task_ended",
          taskId: "ses_child1",
          status: "failed",
        });
      });

      it("retires a failed dispatch's queued description so a later same-titled task maps its child by title (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        // The first Task fails before it ever names its child session: no result metadata, no
        // addressed session, just the terminal status.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
        });

        // A later Task with the same description is the only live dispatch for that title, so its
        // child maps by title without waiting for result metadata.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        const events = taskEvents(handler);
        const started = eventsOfKind(events, "task_started");
        expect(started).toHaveLength(1);
        expect(started[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_B",
              taskId: "ses_child1",
            }),
          })
        );

        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        expect(eventsOfKind(taskEvents(handler), "task_ended")).toHaveLength(1);
      });

      it("retires a dispatch that failed in its initial frame so a later same-titled task maps its child by title (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        // The first dispatch reports failure in its own initial frame: the call never ran, so
        // its description must not seed title routing.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "failed",
        });

        // A later Task with the same description is the only live dispatch for that title, so
        // its child maps by title without waiting for result metadata.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });

        const events = taskEvents(handler);
        const started = eventsOfKind(events, "task_started");
        expect(started).toHaveLength(1);
        expect(started[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_B",
              taskId: "ses_child1",
            }),
          })
        );

        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        expect(eventsOfKind(taskEvents(handler), "task_ended")).toHaveLength(1);
      });

      it("keeps every chunk of a same-titled task's stream when a failed dispatch's stale entry is retired (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);
        jest.mocked(logWarn).mockClear();

        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });

        // Forty titled chunks stream in before any result metadata: with the failed dispatch's
        // entry retired, the unique title match maps the child on its first frame and the whole
        // stream reaches the card instead of the unresolved buffer's overflow drops.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        const chunks = Array.from({ length: 40 }, (_, i) => ({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "update" as const,
          update: {
            sessionUpdate: "agent_message_chunk",
            content: { type: "text" as const, text: `chunk-${i}` },
          },
        }));
        await childFrames(...chunks);
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "completed",
        });
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_B",
          status: "completed",
          rawOutput: { metadata: { sessionID: "ses_child1" } },
        });

        const content = taskEvents(handler).filter(
          (event) => event.update.sessionUpdate === "agent_message_chunk"
        );
        expect(content).toHaveLength(40);
        expect(
          content.map((event) => (event.update as { content: { text: string } }).content.text)
        ).toEqual(Array.from({ length: 40 }, (_, i) => `chunk-${i}`));
        expect(eventsOfKind(taskEvents(handler), "task_ended")).toHaveLength(1);
        expect(logWarn).not.toHaveBeenCalledWith(
          expect.stringContaining("unresolved buffer full"),
          expect.anything()
        );
      });

      it("binds frames buffered behind a retired failed dispatch's pairing as soon as the dead entry leaves the queue (https://github.com/logancyang/obsidian-copilot/issues/5035)", async () => {
        const backend = await startBackend();
        const handler = jest.fn();
        backend.registerSessionHandler("ses_root", handler);
        const send = parentSend(backend);

        // Two same-titled dispatches queue; the child's frame arrives while the pairing is
        // ambiguous, so it buffers instead of consuming whichever entry happens to be first.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_A",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await send({
          sessionUpdate: "tool_call",
          toolCallId: "call_B",
          title: "subagent",
          rawInput: { description: "Read notes", prompt: "Read the notes" },
          status: "in_progress",
        });
        await childFrames({
          childSessionId: "ses_child1",
          title: "Read notes",
          type: "status",
          status: "created",
        });
        expect(eventsOfKind(taskEvents(handler), "task_started")).toHaveLength(0);

        // The earlier dispatch fails: its dead entry leaves the queue and the buffered frame
        // binds to the live dispatch without waiting for another frame or result metadata.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        await send({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_A",
          status: "failed",
        });

        const events = taskEvents(handler);
        const started = eventsOfKind(events, "task_started");
        expect(started).toHaveLength(1);
        expect(started[0]).toEqual(
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              toolCallId: "call_B",
              taskId: "ses_child1",
            }),
          })
        );
      });
    });
  });
});
