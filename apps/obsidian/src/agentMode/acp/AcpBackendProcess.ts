import { logError, logInfo, logWarn } from "@/logger";
import { err2String } from "@/utils";
import {
  client as createClient,
  type ClientConnection,
  type CreateElicitationRequest,
  type CreateElicitationResponse,
  PROTOCOL_VERSION,
  RequestError,
  ndJsonStream,
  type McpServer,
  type NewSessionRequest,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
  type SessionCapabilities,
  type SessionConfigOption,
  type SessionId as AcpSessionId,
  type SessionModeState,
  type SessionNotification,
} from "@agentclientprotocol/sdk";
import { App, FileSystemAdapter } from "obsidian";
import { AcpProcessManager, AcpProcessManagerOptions } from "./AcpProcessManager";
import { VaultClient } from "./VaultClient";
import {
  AgentReportedError,
  AuthRequiredError,
  JSONRPC_METHOD_NOT_FOUND,
  MethodUnsupportedError,
} from "@/agentMode/session/errors";
import type {
  AgentMcpServer,
  BackendDescriptor,
  BackendProcess,
  BackendState,
  AgentQuestionAnswers,
  AskUserQuestionPrompt,
  CancelInput,
  CompactionTrigger,
  ListSessionsInput,
  ListSessionsOutput,
  LoadSessionInput,
  LoadSessionOutput,
  OpenSessionInput,
  OpenSessionOutput,
  PermissionDecision,
  PermissionPrompt,
  PromptInput,
  ResumeSessionInput,
  ResumeSessionOutput,
  SessionAgent,
  SessionEvent,
  SessionId,
  SessionUpdateHandler as DomainSessionUpdateHandler,
  SessionUsage,
  TaskEndStatus,
  TurnEnd,
} from "@/agentMode/session/types";
import { isCompactCommand } from "@/commands/compactCommand";
import { ENABLED_MODEL_WAIT_MS } from "@/agentMode/session/enabledModelSelection";
import { wrapStreamsForDebug } from "./debugTap";
import { formToQuestionPrompt } from "./elicitation";
import { deliverSessionUpdatesInWireOrder } from "./sessionUpdateWireOrder";
import { AcpBackend } from "./types";
import {
  withoutExpiredWindows,
  type PlanUsage,
  type PlanUsageReading,
} from "@/agentMode/session/planUsage";
import {
  acpNotificationToEvents,
  acpPermissionRequestToPrompt,
  acpStateToBackendState,
  acpUpdateToSessionUpdate,
  cancelInputToAcp,
  configOptionsFromAcp,
  decisionToAcpResponse,
  isFailedToolUpdate,
  listedSessionFromAcp,
  opencodeChildEndStatus,
  opencodeChildStatus,
  promptContentToAcp,
  sessionIdFromAcp,
  sessionIdToAcp,
  stopReasonFromAcp,
  type OpencodeChildUpdateNotification,
} from "./wireTranslate";

export type AcpCapability =
  | "session/close"
  | "session/list"
  | "session/resume"
  | "session/load"
  | "session/set_mode"
  | "session/set_config_option"
  | "mcp/http"
  | "systemPrompt";

function isMethodNotFoundError(err: unknown): boolean {
  if (err instanceof RequestError) return err.code === JSONRPC_METHOD_NOT_FOUND;
  if (typeof err === "object" && err !== null && "code" in err) {
    return err.code === JSONRPC_METHOD_NOT_FOUND;
  }
  return false;
}

const COPILOT_CLIENT_NAME = "obsidian-copilot";
const JSONRPC_INTERNAL_ERROR = -32603;
const ACP_AUTH_REQUIRED = -32000;
const MALFORMED_REQUEST_CODES: ReadonlySet<number> = new Set([
  -32700,
  -32600,
  JSONRPC_METHOD_NOT_FOUND,
  -32602,
]);

// An agent's error reply to a well-formed prompt reports its own provider, model, account or service, which a Copilot bug report cannot fix.
// https://github.com/logancyang/obsidian-copilot/issues/4483
function agentReportedOr(err: unknown): unknown {
  if (!(err instanceof RequestError) || MALFORMED_REQUEST_CODES.has(err.code)) return err;
  // A login the account check accepted can still be rejected mid-chat, and the chat must then offer Sign in.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1029
  if (err.code === ACP_AUTH_REQUIRED) return new AuthRequiredError(err.message, { cause: err });
  return new AgentReportedError(err.message, { cause: err });
}

// The plugin's ACP SDK predates the standard per-session system prompt, so its request types lack the field.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/937
interface SystemPromptField {
  systemPrompt?: { mode: "append"; content: Array<{ type: "text"; text: string }> };
}

interface SessionWireState {
  modes: SessionModeState | null;
  configOptions: SessionConfigOption[] | null;
}

// The opencode child-session protocol routes a subagent's session into the Task card that
// dispatched it: the dispatching tool call is the card's identity, its result metadata carries the
// child's session id, and its description becomes the child session's title.
// https://github.com/logancyang/obsidian-copilot/issues/5035
interface ChildTaskMapping {
  toolCallId: string;
  ownerSessionId: SessionId;
  authoritative?: boolean;
  dispatchOrdinal?: number;
}

interface ResolvedChildTaskMapping {
  mapping: ChildTaskMapping;
  mappedSessionId: string;
}

interface ChildDescriptionEntry extends ChildTaskMapping {
  description: string;
}

interface ChildTaskDispatchMetadata {
  description?: string;
  prompt?: string;
  subagentType?: string;
}

export class AcpBackendProcess implements BackendProcess {
  private process: AcpProcessManager | null = null;
  private connection: ClientConnection | null = null;
  private readonly domainHandlers = new Map<SessionId, DomainSessionUpdateHandler>();
  private readonly pendingUpdates = new Map<SessionId, SessionNotification[]>();
  private static readonly PENDING_UPDATE_LIMIT = 32;
  private permissionPrompter: ((req: PermissionPrompt) => Promise<PermissionDecision>) | null =
    null;
  private askUserQuestionPrompter:
    | ((req: AskUserQuestionPrompt) => Promise<AgentQuestionAnswers>)
    | null = null;
  private exitListeners = new Set<() => void>();
  private unhealthyHandler: (() => void) | null = null;
  // A service that is dead from spawn is reported, not restarted forever. https://github.com/Brevilabs/obsidian-copilot-private/issues/561
  private hasServedSession = false;
  private capabilities = new Map<AcpCapability, boolean>();
  private readonly sessionWireState = new Map<SessionId, SessionWireState>();
  private readonly todoToolCallIdsBySession = new Map<SessionId, Set<string>>();
  private readonly manualCompactSessions = new Set<SessionId>();
  private readonly loadingSessions = new Set<SessionId>();
  private readonly sawLiveUsage = new Set<SessionId>();
  private lastPlanUsage: PlanUsage | null = null;
  private planUsageRead: Promise<void> | null = null;
  private planUsageReadQueued = false;
  private readonly backendContextWindows = new Map<string, number>();
  private readonly configOptionWaiters = new Map<SessionId, () => void>();
  // Child-session routing state for the opencode/child-session-updates capability. Session-scoped
  // records are removed when a session closes or unregisters; the remaining state is cleared on
  // exit and shutdown like every other per-process map.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private readonly childTaskBySessionId = new Map<string, ChildTaskMapping>();
  private readonly childDescriptionQueue: ChildDescriptionEntry[] = [];
  private readonly unresolvedChildUpdates = new Map<string, OpencodeChildUpdateNotification[]>();
  private readonly startedChildTaskBySessionId = new Map<string, string>();
  private readonly endedChildTaskBySessionId = new Set<string>();
  private readonly childParentBySessionId = new Map<string, string>();
  // A retired owner stays ineligible for child-routing reconstruction until it registers again.
  // Ordinary buffered wire content may still replay; only late child/parent side effects are suppressed.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private readonly retiredChildRoutingSessionIds = new Set<SessionId>();
  private readonly recordedChildDescriptionCalls = new Map<SessionId, Set<string>>();
  private readonly childTaskMetadataByCall = new Map<
    SessionId,
    Map<string, ChildTaskDispatchMetadata>
  >();
  // An authoritative child mapping records the dispatch order of its owning tool call. A child that
  // already started under a later authoritative call must not be pulled back by a re-emitted older
  // dispatch frame, while a genuinely later call can still take over.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private readonly childCallOrdinalsBySession = new Map<SessionId, Map<string, number>>();
  private childCallOrdinalSequence = 0;
  // The mapping a legitimate resume displaced while the displaced call's card was still the child's
  // live one. A resume that fails before its own run starts has to hand the child back to that card,
  // so the routing is kept for exactly that hand-back.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private readonly displacedChildRoutingBySessionId = new Map<string, ChildTaskMapping>();
  // Tool calls that already reported failure per owner session. A dead call must not take over
  // (or retake) a child through a later frame: nothing will ever end the card of a run owned by
  // a call that has failed, so a child that starts under one is settled at start instead.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private readonly failedChildCallIdsBySession = new Map<SessionId, Set<string>>();
  private static readonly CHILD_DESCRIPTION_QUEUE_LIMIT = 64;

  constructor(
    private readonly app: App,
    private readonly backend: AcpBackend,
    private readonly clientVersion: string,
    private readonly descriptor: BackendDescriptor
  ) {}

  async start(): Promise<void> {
    if (this.connection) return;
    const adapter = this.app.vault.adapter;
    if (!(adapter instanceof FileSystemAdapter)) {
      throw new Error("Copilot Chat requires Obsidian on desktop.");
    }
    const descriptor = await this.backend.buildSpawnDescriptor({
      vaultBasePath: adapter.getBasePath(),
    });

    const procOpts: AcpProcessManagerOptions = {
      command: descriptor.command,
      args: descriptor.args,
      cwd: descriptor.cwd,
      env: descriptor.env,
      logTag: this.backend.id,
    };
    const proc = new AcpProcessManager(procOpts);
    this.process = proc;
    const raw = proc.start();
    const { stdin, stdout } = wrapStreamsForDebug(raw.stdin, raw.stdout, this.backend.id);

    proc.onExit(() => {
      logWarn(`[AgentMode] backend ${this.backend.id} exited`);
      this.connection = null;
      this.domainHandlers.clear();
      this.pendingUpdates.clear();
      this.sessionWireState.clear();
      this.todoToolCallIdsBySession.clear();
      this.sawLiveUsage.clear();
      this.permissionPrompter = null;
      this.askUserQuestionPrompter = null;
      this.capabilities.clear();
      this.lastPlanUsage = null;
      this.planUsageReadQueued = false;
      this.backendContextWindows.clear();
      this.childTaskBySessionId.clear();
      this.childDescriptionQueue.length = 0;
      this.unresolvedChildUpdates.clear();
      this.startedChildTaskBySessionId.clear();
      this.endedChildTaskBySessionId.clear();
      this.childParentBySessionId.clear();
      this.retiredChildRoutingSessionIds.clear();
      this.recordedChildDescriptionCalls.clear();
      this.childTaskMetadataByCall.clear();
      this.childCallOrdinalsBySession.clear();
      this.childCallOrdinalSequence = 0;
      this.displacedChildRoutingBySessionId.clear();
      this.failedChildCallIdsBySession.clear();
      for (const fn of this.exitListeners) {
        try {
          fn();
        } catch (e) {
          logWarn("[AgentMode] exit listener threw", e);
        }
      }
    });

    const client = new VaultClient(this.app, {
      onSessionUpdate: (sessionId, update) => this.routeSessionUpdate(sessionId, update),
      requestPermission: (req) => this.handlePermission(req),
    });
    const stream = deliverSessionUpdatesInWireOrder(
      ndJsonStream(stdin, stdout),
      (notification) => void client.sessionUpdate(notification),
      (params) => this.routeChildUpdate(params)
    );
    this.connection = createClient()
      .onRequest("fs/read_text_file", ({ params }) => client.readTextFile(params))
      .onRequest("fs/write_text_file", ({ params }) => client.writeTextFile(params))
      .onRequest("session/request_permission", ({ params }) => client.requestPermission(params))
      .onRequest("elicitation/create", ({ params, requestId, signal }) =>
        this.handleElicitation(params, String(requestId), signal)
      )
      .connect(stream);

    try {
      const init = await this.connection.agent.request("initialize", {
        protocolVersion: PROTOCOL_VERSION,
        clientCapabilities: {
          fs: { readTextFile: true, writeTextFile: true },
          elicitation: { form: {} },
          // Without this, codex-acp also streams the plan body as chat text, duplicating the
          // plan-approval card. https://github.com/Brevilabs/obsidian-copilot-private/issues/551
          plan: {},
          // Without this, codex-acp reports compaction as a "Compact conversation" tool card. https://github.com/Brevilabs/obsidian-copilot-private/issues/636
          session: { compaction: {} },
          ...(this.backend.clientCapabilitiesMeta
            ? { _meta: this.backend.clientCapabilitiesMeta }
            : {}),
        },
        clientInfo: {
          name: COPILOT_CLIENT_NAME,
          version: this.clientVersion,
        },
      });
      if (init.agentCapabilities?.sessionCapabilities?.close != null) {
        this.capabilities.set("session/close", true);
      }
      if (init.agentCapabilities?.sessionCapabilities?.list != null) {
        this.capabilities.set("session/list", true);
      }
      if (init.agentCapabilities?.sessionCapabilities?.resume != null) {
        this.capabilities.set("session/resume", true);
      }
      if (init.agentCapabilities?.loadSession === true) {
        this.capabilities.set("session/load", true);
      }
      if (init.agentCapabilities?.mcpCapabilities?.http === true) {
        this.capabilities.set("mcp/http", true);
      }
      const sessionCapabilities: (SessionCapabilities & { systemPrompt?: unknown }) | undefined =
        init.agentCapabilities?.sessionCapabilities ?? undefined;
      if (sessionCapabilities?.systemPrompt != null) {
        this.capabilities.set("systemPrompt", true);
      }
      logInfo(
        `[AgentMode] initialized backend ${this.backend.id} (negotiated protocol v${init.protocolVersion}, listSessions=${this.hasCapability("session/list")}, resumeSession=${this.hasCapability("session/resume")}, loadSession=${this.hasCapability("session/load")})`
      );
    } catch (err) {
      logError(
        `[AgentMode] initialize failed for ${this.backend.id}; tearing down subprocess`,
        err
      );
      this.connection = null;
      try {
        await proc.shutdown();
      } catch (e) {
        logError("[AgentMode] shutdown after failed initialize threw", e);
      }
      this.process = null;
      throw err;
    }
  }

  isRunning(): boolean {
    return this.process?.isRunning() ?? false;
  }

  onExit(listener: () => void): () => void {
    this.exitListeners.add(listener);
    return () => this.exitListeners.delete(listener);
  }

  setPermissionPrompter(fn: (req: PermissionPrompt) => Promise<PermissionDecision>): void {
    this.permissionPrompter = fn;
  }

  setAskUserQuestionPrompter(
    fn: (req: AskUserQuestionPrompt) => Promise<AgentQuestionAnswers>
  ): void {
    this.askUserQuestionPrompter = fn;
  }

  setUnhealthyHandler(fn: () => void): void {
    this.unhealthyHandler = fn;
  }

  registerSessionHandler(sessionId: SessionId, handler: DomainSessionUpdateHandler): () => void {
    this.retiredChildRoutingSessionIds.delete(sessionId);
    this.domainHandlers.set(sessionId, handler);
    const buffered = this.pendingUpdates.get(sessionId);
    if (buffered) {
      this.pendingUpdates.delete(sessionId);
      for (const wire of buffered) {
        try {
          const sub = wire.update.sessionUpdate;
          if (sub === "current_mode_update" || sub === "config_option_update") {
            handler({
              sessionId,
              update: { sessionUpdate: "state_changed", state: this.computeState(wire.sessionId) },
            });
            continue;
          }
          for (const event of acpNotificationToEvents(
            wire,
            this.todoToolCallIdsFor(sessionId),
            this.compactionTriggerFor(sessionId)
          ))
            handler(this.withCopilotTools(event));
        } catch (e) {
          logWarn(`[AgentMode] replay of buffered session/update threw for ${sessionId}`, e);
        }
      }
    }
    this.lastPlanUsage = this.lastPlanUsage && withoutExpiredWindows(this.lastPlanUsage);
    if (this.lastPlanUsage) {
      try {
        handler({
          sessionId,
          update: { sessionUpdate: "plan_usage_update", planUsage: this.planUsageFor(sessionId) },
        });
      } catch (e) {
        logWarn(`[AgentMode] replay of plan usage threw for ${sessionId}`, e);
      }
    } else {
      void this.refreshPlanUsage();
    }
    return () => {
      if (this.domainHandlers.get(sessionId) === handler) {
        this.domainHandlers.delete(sessionId);
        this.todoToolCallIdsBySession.delete(sessionId);
        this.sawLiveUsage.delete(sessionId);
        this.clearChildRoutingState(sessionId);
        this.retiredChildRoutingSessionIds.add(sessionId);
      }
    };
  }

  async newSession(params: OpenSessionInput): Promise<OpenSessionOutput> {
    const req: NewSessionRequest & SystemPromptField = {
      cwd: params.cwd,
      mcpServers: this.mcpServersField(params.mcpServers),
      ...this.systemPromptField(params.agent, params.mcpServers),
    };
    const wireResp = await this.requireConnection()
      .agent.request("session/new", req)
      .catch(async (err: unknown) => {
        throw await this.serviceStoppedOr(err);
      });
    this.hasServedSession = true;
    this.recordWireState(wireResp.sessionId, {
      modes: wireResp.modes ?? null,
      configOptions: wireResp.configOptions ?? null,
    });
    const sessionId = sessionIdFromAcp(wireResp.sessionId);
    // A chat that fails to become its custom agent never opens, so the session it just made would sit empty in the agent's history.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/937
    await this.applyAgentMode(sessionId, params.agent).catch(async (err: unknown) => {
      await this.closeSession({ sessionId }).catch(() => undefined);
      throw err;
    });
    return {
      sessionId,
      state: this.computeState(wireResp.sessionId),
    };
  }

  async prompt(params: PromptInput): Promise<void> {
    const { sessionId, promptId } = params;
    const turn = this.requestTurn(this.requireConnection(), params);
    // The turn's end must reach its session even after the agent exits and its handlers are cleared. https://github.com/Brevilabs/obsidian-copilot-private/issues/175
    const handler = this.domainHandlers.get(sessionId);
    const emit = (update: SessionEvent["update"]) => handler?.({ sessionId, update });
    emit({ sessionUpdate: "message_delivered", promptId });
    emit({ sessionUpdate: "turn_started", turnId: promptId });
    void turn.then(
      (end) => emit({ sessionUpdate: "turn_ended", turnId: promptId, ...end }),
      (error: unknown) =>
        emit({
          sessionUpdate: "turn_ended",
          turnId: promptId,
          stopReason: "end_turn",
          error: error instanceof Error ? error : new Error(err2String(error)),
        })
    );
  }

  private async requestTurn(
    connection: ClientConnection,
    params: PromptInput
  ): Promise<Omit<TurnEnd, "turnId">> {
    const [first] = params.prompt;
    if (first?.type === "text" && isCompactCommand(first.text)) {
      this.manualCompactSessions.add(params.sessionId);
    }
    const resp = await connection.agent
      .request("session/prompt", {
        sessionId: sessionIdToAcp(params.sessionId),
        prompt: promptContentToAcp(params.prompt),
      })
      .catch(async (err: unknown) => {
        throw agentReportedOr(await this.serviceStoppedOr(err));
      })
      .finally(() => this.manualCompactSessions.delete(params.sessionId));
    this.hasServedSession = true;
    const usage = resp.usage;
    if (usage && !this.sawLiveUsage.has(params.sessionId)) {
      const handler = this.domainHandlers.get(params.sessionId);
      if (handler) {
        handler(
          this.withBackendContextWindow({
            sessionId: params.sessionId,
            update: {
              sessionUpdate: "usage_update",
              usage: {
                usedTokens: usage.totalTokens,
                inputTokens: usage.inputTokens,
                outputTokens: usage.outputTokens,
                cacheReadTokens: usage.cachedReadTokens ?? undefined,
                cacheWriteTokens: usage.cachedWriteTokens ?? undefined,
                updatedAt: Date.now(),
              },
            },
          })
        );
      }
    }
    void this.refreshPlanUsage();
    const turnDiff = this.backend.readTurnDiff?.(resp._meta);
    return { stopReason: stopReasonFromAcp(resp.stopReason), ...(turnDiff ? { turnDiff } : {}) };
  }

  // A failed read keeps the last snapshot; a successful read with no caps clears it. The result
  // goes to every attached session because the caps belong to the account, not the chat.
  // https://github.com/logancyang/obsidian-copilot-preview/issues/193
  private refreshPlanUsage(): Promise<void> {
    if (!this.backend.readPlanUsage || !this.connection) return Promise.resolve();
    if (this.planUsageRead) {
      this.planUsageReadQueued = true;
      return this.planUsageRead;
    }
    this.planUsageRead = this.readAndPublishPlanUsage().finally(() => {
      this.planUsageRead = null;
      if (this.planUsageReadQueued) {
        this.planUsageReadQueued = false;
        void this.refreshPlanUsage();
      }
    });
    return this.planUsageRead;
  }

  private async readAndPublishPlanUsage(): Promise<void> {
    if (!this.backend.readPlanUsage) return;
    let reading: PlanUsageReading;
    try {
      reading = await this.backend.readPlanUsage();
    } catch (e) {
      logWarn(`[AgentMode] ${this.backend.id} plan usage read threw`, e);
      return;
    }
    if (!this.connection) return;
    if (reading.kind === "unavailable") return;
    this.lastPlanUsage = reading.kind === "usage" ? reading.planUsage : null;
    for (const [sessionId, handler] of this.domainHandlers) {
      try {
        handler({
          sessionId,
          update: { sessionUpdate: "plan_usage_update", planUsage: this.planUsageFor(sessionId) },
        });
      } catch (e) {
        logWarn(`[AgentMode] plan usage dispatch threw for ${sessionId}`, e);
      }
    }
  }

  private planUsageFor(sessionId: SessionId): PlanUsage | null {
    if (!this.lastPlanUsage) return null;
    const applies = this.backend.planUsageAppliesTo?.(this.currentWireModelId(sessionId)) ?? true;
    return applies ? this.lastPlanUsage : null;
  }

  private republishPlanUsage(sessionId: SessionId): void {
    if (!this.lastPlanUsage || !this.backend.planUsageAppliesTo) return;
    this.domainHandlers.get(sessionId)?.({
      sessionId,
      update: { sessionUpdate: "plan_usage_update", planUsage: this.planUsageFor(sessionId) },
    });
  }

  async closeSession(params: { sessionId: SessionId }): Promise<void> {
    await this.dispatchCapability(
      "session/close",
      (connection) => connection.agent.request("session/close", params),
      {
        mustBeAdvertised: true,
      }
    );
    this.sessionWireState.delete(params.sessionId);
    this.pendingUpdates.delete(params.sessionId);
    this.clearChildRoutingState(params.sessionId);
    this.retiredChildRoutingSessionIds.add(params.sessionId);
  }

  async cancel(params: CancelInput): Promise<void> {
    return this.requireConnection().agent.notify("session/cancel", cancelInputToAcp(params));
  }

  hasCapability(cap: AcpCapability): boolean {
    return this.capabilities.get(cap) === true;
  }

  // An agent that never advertised HTTP MCP may reject the whole session, so its chat runs without Copilot's tools.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/672
  private mcpServersField(servers: ReadonlyArray<AgentMcpServer> | undefined): McpServer[] {
    if (!servers?.length || !this.hasCapability("mcp/http")) return [];
    return servers.map((server) => ({
      type: "http",
      name: server.name,
      url: server.url,
      headers: Object.entries(server.headers).map(([name, value]) => ({ name, value })),
    }));
  }

  async setSessionModel(params: { sessionId: SessionId; modelId: string }): Promise<BackendState> {
    const option = this.sessionWireState
      .get(params.sessionId)
      ?.configOptions?.find((option) => option.type === "select" && option.category === "model");
    // Current agents expose model switching only through advertised config options. https://github.com/Brevilabs/obsidian-copilot-private/issues/550
    if (!option) throw new MethodUnsupportedError("session/set_config_option");
    return this.setSessionConfigOption({
      sessionId: params.sessionId,
      configId: option.id,
      value: params.modelId,
    });
  }

  isSetSessionModelSupported(): boolean | null {
    return this.isSetSessionConfigOptionSupported();
  }

  async setSessionMode(params: { sessionId: SessionId; modeId: string }): Promise<BackendState> {
    await this.dispatchCapability("session/set_mode", (c) =>
      c.agent.request("session/set_mode", {
        sessionId: sessionIdToAcp(params.sessionId),
        modeId: params.modeId,
      })
    );
    const wire = this.sessionWireState.get(params.sessionId);
    if (wire) {
      const seed: SessionModeState = wire.modes ?? { availableModes: [], currentModeId: "" };
      wire.modes = { ...seed, currentModeId: params.modeId };
    }
    return this.computeState(params.sessionId);
  }

  isSetSessionModeSupported(): boolean | null {
    return this.capabilitySupported("session/set_mode");
  }

  async setSessionConfigOption(params: {
    sessionId: SessionId;
    configId: string;
    value: string;
  }): Promise<BackendState> {
    const resp = await this.dispatchCapability("session/set_config_option", (c) =>
      c.agent.request("session/set_config_option", {
        sessionId: sessionIdToAcp(params.sessionId),
        configId: params.configId,
        value: params.value,
      })
    );
    const wire = this.sessionWireState.get(params.sessionId);
    if (wire) {
      wire.configOptions = resp.configOptions;
    }
    this.republishPlanUsage(params.sessionId);
    return this.computeState(params.sessionId);
  }

  isSetSessionConfigOptionSupported(): boolean | null {
    return this.capabilitySupported("session/set_config_option");
  }

  private async dispatchCapability<T>(
    capability: AcpCapability,
    run: (c: ClientConnection) => Promise<T>,
    opts: { mustBeAdvertised?: boolean } = {}
  ): Promise<T> {
    const known = this.capabilities.get(capability);
    if (known === false || (opts.mustBeAdvertised && known !== true)) {
      throw new MethodUnsupportedError(capability);
    }
    try {
      const resp = await run(this.requireConnection());
      this.capabilities.set(capability, true);
      return resp;
    } catch (err) {
      if (isMethodNotFoundError(err)) {
        this.capabilities.set(capability, false);
        throw new MethodUnsupportedError(capability);
      }
      throw err;
    }
  }

  private capabilitySupported(capability: AcpCapability): boolean | null {
    return this.capabilities.has(capability) ? this.capabilities.get(capability)! : null;
  }

  async listSessions(params: ListSessionsInput): Promise<ListSessionsOutput> {
    const resp = await this.dispatchCapability(
      "session/list",
      (c) => c.agent.request("session/list", params.cwd ? { cwd: params.cwd } : {}),
      { mustBeAdvertised: true }
    );
    return {
      sessions: resp.sessions.map((s) =>
        listedSessionFromAcp({
          sessionId: s.sessionId,
          cwd: s.cwd,
          title: (s as { title?: string | null }).title ?? null,
          updatedAt: (s as { updatedAt?: string | null }).updatedAt ?? null,
        })
      ),
    };
  }

  async resumeSession(params: ResumeSessionInput): Promise<ResumeSessionOutput> {
    const systemPrompt = this.systemPromptField(params.agent, params.mcpServers);
    const wireResp = await this.dispatchCapability(
      "session/resume",
      (c) =>
        c.agent.request("session/resume", {
          sessionId: sessionIdToAcp(params.sessionId),
          cwd: params.cwd,
          mcpServers: this.mcpServersField(params.mcpServers),
          ...systemPrompt,
        }),
      { mustBeAdvertised: true }
    );
    this.hasServedSession = true;
    this.recordWireState(sessionIdToAcp(params.sessionId), {
      modes: wireResp.modes ?? null,
      configOptions: wireResp.configOptions ?? null,
    });
    await this.applyAgentMode(params.sessionId, params.agent);
    return {
      sessionId: params.sessionId,
      state: this.computeState(sessionIdToAcp(params.sessionId)),
    };
  }

  async loadSession(params: LoadSessionInput): Promise<LoadSessionOutput> {
    const systemPrompt = this.systemPromptField(params.agent, params.mcpServers);
    const sessionId = params.sessionId;
    this.loadingSessions.add(sessionId);
    const wireResp = await this.dispatchCapability(
      "session/load",
      (c) =>
        c.agent.request("session/load", {
          sessionId: sessionIdToAcp(sessionId),
          cwd: params.cwd,
          mcpServers: this.mcpServersField(params.mcpServers),
          ...systemPrompt,
        }),
      { mustBeAdvertised: true }
    ).finally(() => this.loadingSessions.delete(sessionId));
    this.hasServedSession = true;
    this.recordWireState(sessionIdToAcp(sessionId), {
      modes: wireResp.modes ?? null,
      configOptions: wireResp.configOptions ?? null,
    });
    await this.applyAgentMode(sessionId, params.agent);
    return { sessionId, state: this.computeState(sessionIdToAcp(sessionId)) };
  }

  // The agent's part rides on every session/new, load and resume, so it outlasts compaction after a resume; a backend that cannot take it would run the chat as Copilot under the agent's name.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/937
  // The backend may add to each chat's part from the tool servers the chat is given; a chat without an agent whose adapter is too old to take a part goes without.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/986
  // A chat without an agent gets no part of its own, because telling the model it is Obsidian Copilot made it open replies by announcing so.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1089
  private systemPromptField(
    agent: SessionAgent | undefined,
    servers: ReadonlyArray<AgentMcpServer> | undefined
  ): SystemPromptField {
    if (this.backend.selectAgentMode) return {};
    const agentPrompt = agent?.prompt ?? null;
    const added = this.backend.extendChatPrompt?.({
      agentPrompt,
      mcpServers: this.hasCapability("mcp/http") ? (servers ?? []) : [],
    });
    const text = [agentPrompt, added].filter(Boolean).join("\n\n");
    if (!this.hasCapability("systemPrompt")) {
      if (!agent) return {};
      throw new Error(`${this.descriptor.displayName} needs an update to run Copilot Teammates.`);
    }
    if (!text) return {};
    return { systemPrompt: { mode: "append", content: [{ type: "text", text }] } };
  }

  private async applyAgentMode(sessionId: SessionId, agent: SessionAgent | undefined) {
    const configOptions = this.sessionWireState.get(sessionId)?.configOptions;
    const mode = await this.backend.selectAgentMode?.(
      agent ?? null,
      configOptionsFromAcp(configOptions)
    );
    if (!mode) return;
    await this.untilOffered(sessionId, mode);
    await this.setSessionConfigOption({ sessionId, ...mode });
  }

  // OpenCode lists an agent just written to its watched config only after it reloads, in a later config update; choosing it sooner fails.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/937
  private untilOffered(
    sessionId: SessionId,
    { configId, value }: { configId: string; value: string }
  ) {
    const offered = () => {
      const option = configOptionsFromAcp(
        this.sessionWireState.get(sessionId)?.configOptions
      )?.find((candidate) => candidate.id === configId);
      return (
        option?.type === "select" &&
        option.options.some((entry) =>
          "options" in entry ? entry.options.some((o) => o.value === value) : entry.value === value
        )
      );
    };
    if (offered()) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const finish = () => {
        window.clearTimeout(timer);
        this.configOptionWaiters.delete(sessionId);
        resolve();
      };
      const timer = window.setTimeout(finish, ENABLED_MODEL_WAIT_MS);
      this.configOptionWaiters.set(sessionId, () => {
        if (offered()) finish();
      });
    });
  }

  async shutdown(): Promise<void> {
    this.connection = null;
    this.domainHandlers.clear();
    this.pendingUpdates.clear();
    this.sessionWireState.clear();
    this.todoToolCallIdsBySession.clear();
    this.sawLiveUsage.clear();
    this.permissionPrompter = null;
    this.askUserQuestionPrompter = null;
    this.capabilities.clear();
    this.lastPlanUsage = null;
    this.backendContextWindows.clear();
    this.childTaskBySessionId.clear();
    this.childDescriptionQueue.length = 0;
    this.unresolvedChildUpdates.clear();
    this.startedChildTaskBySessionId.clear();
    this.endedChildTaskBySessionId.clear();
    this.childParentBySessionId.clear();
    this.retiredChildRoutingSessionIds.clear();
    this.recordedChildDescriptionCalls.clear();
    this.childTaskMetadataByCall.clear();
    this.childCallOrdinalsBySession.clear();
    this.childCallOrdinalSequence = 0;
    this.displacedChildRoutingBySessionId.clear();
    this.failedChildCallIdsBySession.clear();
    if (this.process) {
      try {
        await this.process.shutdown();
      } catch (e) {
        logError("[AgentMode] backend shutdown failed", e);
      }
      this.process = null;
    }
  }

  // OpenCode 2 leaves ACP alive when its private service dies, so the process must be replaced.
  // A process that never served a session is not replaced: its replacement would fail the same
  // way and restart forever. A healthy service reports some failures with the same error as a
  // dead one, so a failed `session/list` probe decides. https://github.com/Brevilabs/obsidian-copilot-private/issues/561
  // https://github.com/anomalyco/opencode/issues/51716
  private async serviceStoppedOr(err: unknown): Promise<unknown> {
    if (
      !(err instanceof RequestError && err.code === JSONRPC_INTERNAL_ERROR) ||
      !this.hasCapability("session/list")
    ) {
      return err;
    }
    const serviceAnswers = await this.requireConnection()
      .agent.request("session/list", {})
      .then(
        () => true,
        () => false
      );
    if (serviceAnswers) return err;
    if (!this.hasServedSession) {
      return new Error(
        `${this.backend.displayName}'s internal service failed to start. Check the Copilot log for its error.`
      );
    }
    // A confirmed-dead service leaves every started child un-settleable through its own path: no
    // final per-tool update will arrive and the turn's end skips tasks with a taskId. Settle each
    // started child as failed before the restart is requested, so no card is left running with
    // nothing that can end it. Process-wide scope: service death is process-wide, and the restart
    // replaces this process. Ownership resolves along the child's routing chain (the nearest
    // mapping on it decides), so deeper descendants without a mapping of their own are settled.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    for (const [childSessionId] of this.startedChildTaskBySessionId) {
      const ownerSessionId = this.resolveChildRoutingOwner(childSessionId);
      // A child whose chain is cyclic, parentless, or ends at a session no chat registered
      // names no owner to settle on.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (!ownerSessionId) continue;
      const handler = this.domainHandlers.get(ownerSessionId);
      // Safer to skip than to guess: a settled card needs the handler it started on.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (!handler) continue;
      // Isolate each settlement like flushUnresolvedChildUpdates: one throwing owner handler must
      // not skip the remaining children or swallow the recovery request and clean error below.
      // The ended-mark add inside settleChildTaskEnd follows the emit, so a throwing child stays
      // unsettled and a false-death recovery can still settle it on retry.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      try {
        this.settleChildTaskEnd(handler, ownerSessionId, childSessionId, "failed");
      } catch (e) {
        logWarn(
          `[AgentMode] failed to settle child session ${childSessionId} while the internal service stopped`,
          e
        );
      }
    }
    this.unhealthyHandler?.();
    return new Error(`${this.backend.displayName}'s internal service stopped. Please try again.`);
  }

  private requireConnection(): ClientConnection {
    if (!this.connection) {
      throw new Error(
        this.process
          ? "AcpBackendProcess subprocess has exited"
          : "AcpBackendProcess.start() not called"
      );
    }
    return this.connection;
  }

  private recordWireState(sessionId: AcpSessionId, wire: SessionWireState): void {
    this.sessionWireState.set(sessionIdFromAcp(sessionId), wire);
  }

  private todoToolCallIdsFor(sessionId: SessionId): Set<string> {
    let ids = this.todoToolCallIdsBySession.get(sessionId);
    if (!ids) {
      ids = new Set<string>();
      this.todoToolCallIdsBySession.set(sessionId, ids);
    }
    return ids;
  }

  // A replayed compaction carries no trigger, and "manual" is the label that does not claim it ran by itself. https://github.com/Brevilabs/obsidian-copilot-private/issues/638
  private compactionTriggerFor(sessionId: SessionId): CompactionTrigger {
    return this.manualCompactSessions.has(sessionId) || this.loadingSessions.has(sessionId)
      ? "manual"
      : "auto";
  }

  private computeState(sessionId: AcpSessionId): BackendState {
    const wire = this.sessionWireState.get(sessionIdFromAcp(sessionId)) ?? {
      modes: null,
      configOptions: null,
    };
    return acpStateToBackendState(wire.modes, wire.configOptions, this.descriptor);
  }

  private routeSessionUpdate(acpSessionId: AcpSessionId, update: SessionNotification): void {
    const sessionId = sessionIdFromAcp(acpSessionId);
    if (!this.retiredChildRoutingSessionIds.has(sessionId)) {
      this.recordChildTaskMapping(sessionId, update.update);
    }

    const wire = this.sessionWireState.get(sessionId);
    if (wire) {
      const u = update.update;
      if (u.sessionUpdate === "current_mode_update") {
        const seed = wire.modes ?? { availableModes: [], currentModeId: "" };
        wire.modes = { ...seed, currentModeId: u.currentModeId };
      } else if (u.sessionUpdate === "config_option_update") {
        wire.configOptions = u.configOptions;
        this.configOptionWaiters.get(sessionId)?.();
      }
    }
    if (update.update.sessionUpdate === "usage_update") {
      this.sawLiveUsage.add(sessionId);
    }

    const handler = this.domainHandlers.get(sessionId);
    if (!handler) {
      let queue = this.pendingUpdates.get(sessionId);
      if (!queue) {
        queue = [];
        this.pendingUpdates.set(sessionId, queue);
      }
      if (queue.length >= AcpBackendProcess.PENDING_UPDATE_LIMIT) {
        const kind = update.update.sessionUpdate ?? "unknown";
        logWarn(
          `[AgentMode] dropping session/update for ${sessionId}: pending buffer full (${queue.length}, kind=${kind})`
        );
        return;
      }
      queue.push(update);
      return;
    }

    const sub = update.update.sessionUpdate;
    if (sub === "current_mode_update" || sub === "config_option_update") {
      handler({
        sessionId,
        update: { sessionUpdate: "state_changed", state: this.computeState(sessionId) },
      });
      if (sub === "config_option_update") this.republishPlanUsage(sessionId);
      return;
    }

    for (const event of acpNotificationToEvents(
      update,
      this.todoToolCallIdsFor(sessionId),
      this.compactionTriggerFor(sessionId)
    ))
      handler(this.withBackendContextWindow(this.withCopilotTools(event)));
  }

  // A chat can unregister its handler or close its session while the shared backend process stays
  // alive. Remove the child-routing records owned by or rooted at that session so they do not
  // accumulate until process exit; records belonging to sibling sessions stay untouched.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private clearChildRoutingState(sessionId: SessionId): void {
    const childSessionIds = new Set<string>();
    for (const [childSessionId, mapping] of this.childTaskBySessionId) {
      if (mapping.ownerSessionId === sessionId) childSessionIds.add(childSessionId);
    }
    for (const [childSessionId, frames] of this.unresolvedChildUpdates) {
      if (frames.some((frame) => frame.rootSessionId === sessionId)) {
        childSessionIds.add(childSessionId);
      }
    }
    for (const [childSessionId, parentSessionId] of this.childParentBySessionId) {
      if (parentSessionId === sessionId) childSessionIds.add(childSessionId);
    }
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const [childSessionId, parentSessionId] of this.childParentBySessionId) {
        if (!childSessionIds.has(childSessionId) && childSessionIds.has(parentSessionId)) {
          childSessionIds.add(childSessionId);
          expanded = true;
        }
      }
    }
    for (const childSessionId of childSessionIds) {
      // Collection follows recorded parent links, but links only claim a child: deletion
      // respects ownership. A child whose routing chain resolves to another chat belongs
      // to that chat's records, and this chat's close must not delete them through a link
      // the other chat's stream wrote. Chains that resolve to no chat (cycles, unknown
      // session names) are this subtree's garbage and go.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      const resolvedOwner = this.resolveChildRoutingOwner(childSessionId);
      if (
        resolvedOwner !== undefined &&
        this.isChatSessionId(resolvedOwner) &&
        resolvedOwner !== sessionId
      ) {
        continue;
      }
      this.childTaskBySessionId.delete(childSessionId);
      this.displacedChildRoutingBySessionId.delete(childSessionId);
      this.startedChildTaskBySessionId.delete(childSessionId);
      this.endedChildTaskBySessionId.delete(childSessionId);
      this.childParentBySessionId.delete(childSessionId);
      this.unresolvedChildUpdates.delete(childSessionId);
    }
    for (let index = this.childDescriptionQueue.length - 1; index >= 0; index--) {
      if (this.childDescriptionQueue[index].ownerSessionId === sessionId) {
        this.childDescriptionQueue.splice(index, 1);
      }
    }
    this.recordedChildDescriptionCalls.delete(sessionId);
    this.childTaskMetadataByCall.delete(sessionId);
    this.childCallOrdinalsBySession.delete(sessionId);
    this.failedChildCallIdsBySession.delete(sessionId);
  }

  // Every owner-scoped tool call receives one ordinal when first observed. Later frames of that
  // call, including a re-broadcast initial snapshot, keep the original ordinal.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private assignChildCallOrdinal(sessionId: SessionId, toolCallId: string): number {
    let ordinals = this.childCallOrdinalsBySession.get(sessionId);
    if (!ordinals) {
      ordinals = new Map();
      this.childCallOrdinalsBySession.set(sessionId, ordinals);
    }
    let ordinal = ordinals.get(toolCallId);
    if (ordinal === undefined) {
      ordinal = ++this.childCallOrdinalSequence;
      ordinals.set(toolCallId, ordinal);
    }
    return ordinal;
  }

  // A child session already mapped to one owner never moves on a frame dispatched by another
  // session: chats are isolated, and tool-call IDs are not globally unique, so neither an equal
  // ID nor a provisional mapping exempts a frame from the owner check. A same-owner frame keeps
  // its exemptions: an equal call updates, a provisional title mapping stays correctable, and an
  // older call is superseded by ordinal - a comparison that holds for the whole pre-start window
  // of a resumed mapping, not only after the resumed run's first child frame arrives.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private isSupersededChildRebind(
    childSessionId: string,
    ownerSessionId: SessionId,
    toolCallId: string,
    dispatchOrdinal: number
  ): boolean {
    const existing = this.childTaskBySessionId.get(childSessionId);
    if (!existing) return false;
    if (existing.ownerSessionId !== ownerSessionId) return true;
    if (existing.toolCallId === toolCallId) return false;
    if (!existing.authoritative) return false;
    return (
      typeof existing.dispatchOrdinal === "number" && existing.dispatchOrdinal > dispatchOrdinal
    );
  }

  // A dispatch that already reports failure must not take over a child whose card was started under
  // a different call: nothing ever ends the failed run's card, because the child's own terminal
  // belongs to the run that started it and the parent's failure only settles cards started under
  // the failed call itself.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private declinesFailedChildTakeover(
    childSessionId: string,
    toolCallId: string,
    failed: boolean
  ): boolean {
    if (!failed) return false;
    const startedToolCallId = this.startedChildTaskBySessionId.get(childSessionId);
    return startedToolCallId !== undefined && startedToolCallId !== toolCallId;
  }

  // Records the routing a legitimate rebind displaces, but only while the displaced mapping is the
  // card the child actually started under: that is the card a later failure of the new call has to
  // hand the child back to. Repeated frames of the same call leave the record alone.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private rememberDisplacedChildRouting(childSessionId: string, toolCallId: string): void {
    const existing = this.childTaskBySessionId.get(childSessionId);
    if (!existing || existing.toolCallId === toolCallId) return;
    if (this.startedChildTaskBySessionId.get(childSessionId) !== existing.toolCallId) return;
    this.displacedChildRoutingBySessionId.set(childSessionId, existing);
  }

  // A failed call that ends up holding a child it never started hands the child back to the
  // displaced mapping when that mapping still owns the child's live card, so the run's remaining
  // frames keep landing on the card they belong to. A child that never started a card has no live
  // card to return to, so the dead call's mapping is dropped instead of collecting them.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private returnDisplacedChildRouting(ownerSessionId: SessionId, toolCallId: string): void {
    for (const [childSessionId, mapping] of [...this.childTaskBySessionId]) {
      if (mapping.ownerSessionId !== ownerSessionId || mapping.toolCallId !== toolCallId) continue;
      const startedToolCallId = this.startedChildTaskBySessionId.get(childSessionId);
      if (startedToolCallId === toolCallId) continue;
      const displaced = this.displacedChildRoutingBySessionId.get(childSessionId);
      this.childTaskBySessionId.delete(childSessionId);
      this.displacedChildRoutingBySessionId.delete(childSessionId);
      if (
        displaced &&
        displaced.ownerSessionId === ownerSessionId &&
        displaced.toolCallId === startedToolCallId
      ) {
        this.childTaskBySessionId.set(childSessionId, displaced);
      }
    }
  }

  // The latest dispatching call owns a resumed child so its frames stay on the current Task card.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private recordChildTaskMapping(
    sessionId: SessionId,
    update: SessionNotification["update"]
  ): void {
    const kind = update.sessionUpdate;
    if (kind !== "tool_call" && kind !== "tool_call_update") return;
    const toolCallId = (update as { toolCallId?: unknown }).toolCallId;
    if (typeof toolCallId !== "string" || toolCallId.length === 0) return;
    const dispatchOrdinal = this.assignChildCallOrdinal(sessionId, toolCallId);
    const rawInput = update.rawInput as {
      description?: unknown;
      prompt?: unknown;
      sessionID?: unknown;
    } | null;
    // The Task card displays the dispatch prompt and agent type, so retain them by owning call
    // while the dispatching frame or its result metadata binds the child session.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    this.recordChildTaskMetadata(sessionId, toolCallId, rawInput);
    const metadataSessionId = (update.rawOutput as { metadata?: { sessionID?: unknown } } | null)
      ?.metadata?.sessionID;
    // A tool call naming the child session it addresses (a resume or result query) re-points that
    // child's map at this call before the child's new-run frames arrive, so they belong to the
    // resuming card instead of the previous run's completed one.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    const addressedSessionId = rawInput?.sessionID;
    let boundSessionId =
      typeof metadataSessionId === "string" && metadataSessionId.length > 0
        ? metadataSessionId
        : typeof addressedSessionId === "string" && addressedSessionId.length > 0
          ? addressedSessionId
          : undefined;
    // A wire frame may name any session id, but a chat session is never the child of another
    // chat's tool call: binding one as a child would hang that chat's child stream behind a
    // card gate that can never open. Treat names of known chats - registered, retired, or
    // known from this process's wire state - and of the dispatching chat itself, as frames
    // that name no child at all.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    if (boundSessionId !== undefined && this.isChatSessionId(boundSessionId, sessionId)) {
      boundSessionId = undefined;
    }
    const failed = isFailedToolUpdate(update);
    const foreignChainOwner = boundSessionId
      ? this.foreignChainOwnerOfChild(boundSessionId, sessionId)
      : undefined;

    if (boundSessionId && this.failedChildCallIdsBySession.get(sessionId)?.has(toolCallId)) {
      // A call that has already reported failure is dead for routing: a later in-progress or
      // re-broadcast frame of it must not re-acquire a live child, and it is not a fresh dispatch
      // either, so it queues nothing.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
    } else if (
      boundSessionId &&
      foreignChainOwner !== undefined &&
      (this.startedChildTaskBySessionId.has(boundSessionId) ||
        this.hasPendingForeignDispatchClaim(foreignChainOwner, boundSessionId))
    ) {
      // The named child's routing belongs to another chat: its card started there, or its stream
      // is still pairing against that chat's pending dispatches. Installing a direct map here
      // would drain that chat's buffered frames through this chat's owner gates and strand the
      // child behind them. A result-metadata claim is strong enough to recover a foreign-chained
      // child only while the chain's chat shows no live claim of its own (a bystander wire root
      // mislabelled a dispatch's real child, and the pairing doors' refusal makes result
      // metadata the only recovery door) - never strong enough to take a running card or a
      // still-pairing child. The refusal covers only the bind: when the refusing frame is this
      // chat's own call failing, that dead call's retirement (displaced routing handed back,
      // queued title dropped, pairings rescanned) still runs, or a later same-titled child of
      // this chat would pair onto the dead call instead of its live dispatch.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (failed) {
        this.returnDisplacedChildRouting(sessionId, toolCallId);
        this.discardQueuedChildDescription(sessionId, toolCallId);
        this.flushUnresolvedChildUpdatesByTitle();
      }
    } else if (
      boundSessionId &&
      !this.declinesFailedChildTakeover(boundSessionId, toolCallId, failed)
    ) {
      if (!this.isSupersededChildRebind(boundSessionId, sessionId, toolCallId, dispatchOrdinal)) {
        this.rememberDisplacedChildRouting(boundSessionId, toolCallId);
        this.childTaskBySessionId.set(boundSessionId, {
          toolCallId,
          ownerSessionId: sessionId,
          authoritative: true,
          dispatchOrdinal,
        });
        this.discardQueuedChildDescription(sessionId, toolCallId);
        this.flushUnresolvedChildUpdates(boundSessionId);
        // Removing the bound child's queued entry can turn its last same-titled sibling into a
        // unique pairing. Rescan behind the authoritative match so that sibling's already buffered
        // title stops deferring its stream until the sibling's own result metadata arrives.
        // https://github.com/logancyang/obsidian-copilot/issues/5035
        this.flushUnresolvedChildUpdatesByTitle();
      }
    } else if (failed) {
      // A failed dispatch that holds a child whose card was started under another call never began
      // that child's new run: its settlement only ends cards started under itself, so the child's
      // next frame would start the failed run's card with nothing left to end it. Hand the routing
      // back first, then retire the dead dispatch from the title queue.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      this.returnDisplacedChildRouting(sessionId, toolCallId);
      // A dispatch that failed before it ever named its child keeps no title-queue entry, whether
      // the failure lands on its initial frame or a later update: the dead call's description beside
      // a later same-titled dispatch's entry would give two candidates and defer the live child's
      // frames until result metadata arrives, where the unresolved buffer's cap drops the overflow
      // for good. Retire it and re-scan, so frames buffered behind the dead pairing bind to their
      // live dispatch at once.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      this.discardQueuedChildDescription(sessionId, toolCallId);
      this.flushUnresolvedChildUpdatesByTitle();
    } else {
      // A Task dispatch carries a prompt next to its description; other described tool calls (a
      // shell command, for instance) do not. Requiring it keeps a command's description out of the
      // Task title queue, where a later Task's child would otherwise resolve to the command's card.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      const description = rawInput?.description;
      if (typeof description !== "string" || description.trim().length === 0) return;
      const prompt = rawInput?.prompt;
      if (typeof prompt !== "string" || prompt.trim().length === 0) return;
      // A call that has reported failure is dead for routing in every branch: a later
      // re-broadcast frame must not (re)queue its description either, or the next same-titled
      // child would title-pair to a dead call's card.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (this.failedChildCallIdsBySession.get(sessionId)?.has(toolCallId)) return;
      // One queued description per dispatched tool call, ever: a later frame of the same call must
      // not re-queue the entry its child already consumed, or a later same-titled child would fold
      // into this call's card instead of its own.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      const recordedCalls = this.recordedChildDescriptionCalls.get(sessionId);
      if (recordedCalls?.has(toolCallId)) return;
      if (recordedCalls) {
        recordedCalls.add(toolCallId);
      } else {
        this.recordedChildDescriptionCalls.set(sessionId, new Set([toolCallId]));
      }
      this.childDescriptionQueue.push({ description, toolCallId, ownerSessionId: sessionId });
      if (this.childDescriptionQueue.length > AcpBackendProcess.CHILD_DESCRIPTION_QUEUE_LIMIT) {
        this.evictChildDescriptionFromLargestOwner(sessionId);
      }
      this.flushUnresolvedChildUpdatesByTitle();
    }

    if (failed) {
      let failedCalls = this.failedChildCallIdsBySession.get(sessionId);
      if (!failedCalls) {
        failedCalls = new Set();
        this.failedChildCallIdsBySession.set(sessionId, failedCalls);
      }
      failedCalls.add(toolCallId);
      this.settleStartedDescendantsOnParentFailure(sessionId, toolCallId);
    }
  }

  // All chats' pending title pairings share one FIFO, so oldest-first eviction lets a busy chat
  // silently delete another chat's only pending pairing - that chat's child then never maps by
  // title and its card never appears. Evict oldest-first but from the owner currently holding the
  // most entries (the pushing chat on a tie): under pressure the busiest chat loses its pairings
  // first, and a quiet chat's pending pairing outlives a busy chat's dispatch storm.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private evictChildDescriptionFromLargestOwner(pushingOwner: SessionId): void {
    const counts = new Map<SessionId, number>();
    for (const entry of this.childDescriptionQueue) {
      counts.set(entry.ownerSessionId, (counts.get(entry.ownerSessionId) ?? 0) + 1);
    }
    let victimOwner = pushingOwner;
    let victimCount = counts.get(pushingOwner) ?? 0;
    for (const [owner, count] of counts) {
      if (count > victimCount) {
        victimOwner = owner;
        victimCount = count;
      }
    }
    const index = this.childDescriptionQueue.findIndex(
      (entry) => entry.ownerSessionId === victimOwner
    );
    if (index >= 0) {
      this.childDescriptionQueue.splice(index, 1);
    }
  }

  // Every producer of a child terminal shares one settlement boundary: the first terminal wins,
  // while late non-terminal content remains deliverable to the settled card.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private settleChildTaskEnd(
    handler: DomainSessionUpdateHandler,
    ownerSessionId: SessionId,
    childSessionId: string,
    status: TaskEndStatus
  ): void {
    if (this.endedChildTaskBySessionId.has(childSessionId)) return;
    handler({
      sessionId: ownerSessionId,
      update: {
        sessionUpdate: "task_ended",
        taskId: childSessionId,
        status,
      },
    });
    this.endedChildTaskBySessionId.add(childSessionId);
  }

  // A failed parent dispatch settles whatever its own call started. The started record, not the
  // current mapping, is the ground truth of which call owns live child state: a mapping may
  // already point at a resume that never launched its first frame, and deferring to it would
  // hide the state from the failure that ends its run. Direct children own a card at the
  // consumer; deeper descendants share the ancestor's card, and settling them records the
  // run's terminal once and suppresses repeats of it. Tool-call IDs are not globally unique,
  // so the chat the child's routing chain resolves to must be this owner before its state is
  // touched.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private settleStartedDescendantsOnParentFailure(
    ownerSessionId: SessionId,
    toolCallId: string
  ): void {
    const handler = this.domainHandlers.get(ownerSessionId);
    if (!handler) return;
    for (const [childSessionId, startedToolCallId] of [...this.startedChildTaskBySessionId]) {
      if (startedToolCallId !== toolCallId) continue;
      if (this.resolveChildRoutingOwner(childSessionId) !== ownerSessionId) continue;
      this.settleChildTaskEnd(handler, ownerSessionId, childSessionId, "failed");
    }
  }

  // A session id this process has seen used as a chat: a currently registered handler, a
  // retired one whose marker still stands, or a session it created on the wire itself. Chat
  // sessions are never children of another chat's tool call.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private isChatSessionId(candidate: string, selfSessionId?: SessionId): boolean {
    return (
      candidate === selfSessionId ||
      this.domainHandlers.has(candidate) ||
      this.retiredChildRoutingSessionIds.has(candidate) ||
      this.sessionWireState.has(candidate)
    );
  }

  // The chat whose card a started child belongs to: the nearest mapped session on the child's
  // recorded parent chain decides (a direct or ancestor binding names the owner outright, and
  // deeper descendants inherit it), so no forged link below the mapping can move the card to
  // another chat. A chain that never meets a mapping returns the terminal session on it,
  // which callers must not treat as a chat without checking. A cyclic chain, or a child with
  // no parent link and no mapping, returns undefined.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private resolveChildRoutingOwner(childSessionId: string): string | undefined {
    const direct = this.childTaskBySessionId.get(childSessionId);
    if (direct) return direct.ownerSessionId;
    const visited = new Set<string>([childSessionId]);
    let current: string | undefined = this.childParentBySessionId.get(childSessionId);
    while (current !== undefined && !visited.has(current)) {
      visited.add(current);
      const mapped = this.childTaskBySessionId.get(current);
      if (mapped) return mapped.ownerSessionId;
      const next: string | undefined = this.childParentBySessionId.get(current);
      if (next === undefined) return current;
      current = next;
    }
    return undefined;
  }

  // A child whose recorded routing chain resolves to a chat other than the claimant is that
  // chat's stream: this tells a door whether a claim crosses an ownership boundary, whether or
  // not the child has a direct mapping of its own yet - an inherited descendant carries its
  // ownership in the chain. The pairing doors refuse on this alone; the addressed door applies
  // it only while the child's routing is live or the owning chat still shows a live dispatch
  // claim on it - which is the difference between taking a running or still-pairing child and
  // recovering a never-started child whose wire root mislabelled it. Chains that
  // resolve to no chat at all (absent, cyclic, or landing on unknown sessions) name no owner
  // and stay claimable.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private foreignChainOwnerOfChild(
    childSessionId: string,
    claimerSessionId: SessionId
  ): SessionId | undefined {
    const chainOwner = this.resolveChildRoutingOwner(childSessionId);
    return chainOwner !== undefined &&
      chainOwner !== claimerSessionId &&
      this.isChatSessionId(chainOwner)
      ? chainOwner
      : undefined;
  }

  private isForeignChainOwnedChild(childSessionId: string, claimerSessionId: SessionId): boolean {
    return this.foreignChainOwnerOfChild(childSessionId, claimerSessionId) !== undefined;
  }

  // Whether the chat a foreign chain lands on still shows a live claim on this child: one of
  // its pending dispatches carries a title the child's buffered frames carry, or - while the
  // child has no title in its buffer at all - the chat has any pending dispatch at all. A
  // child whose buffered titles all differ from that chat's pending claims marks the chat a
  // bystander whose wire root mislabelled it, which is the one state result metadata outranks
  // the chain for. The comparison mirrors the pairing door's equality - exact title against
  // the queued description - without repeating its depth and root guards.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private hasPendingForeignDispatchClaim(
    chainOwnerSessionId: SessionId,
    childSessionId: string
  ): boolean {
    const pending = this.childDescriptionQueue.filter(
      (entry) => entry.ownerSessionId === chainOwnerSessionId
    );
    if (pending.length === 0) return false;
    const titles = new Set(
      (this.unresolvedChildUpdates.get(childSessionId) ?? [])
        .map((frame) => frame.title)
        .filter((title): title is string => typeof title === "string" && title.length > 0)
    );
    if (titles.size === 0) return true;
    return pending.some((entry) => titles.has(entry.description));
  }

  // The dispatching call carries the task description, prompt, and agent type the Task card
  // displays. Keep them keyed by the owning session and tool call for the synthetic start.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private recordChildTaskMetadata(
    sessionId: SessionId,
    toolCallId: string,
    rawInput: unknown
  ): void {
    const fields = rawInput as {
      description?: unknown;
      prompt?: unknown;
      subagent_type?: unknown;
      agent?: unknown;
    } | null;
    const description =
      typeof fields?.description === "string" && fields.description.trim().length > 0
        ? fields.description
        : undefined;
    const prompt =
      typeof fields?.prompt === "string" && fields.prompt.trim().length > 0
        ? fields.prompt
        : undefined;
    const subagentTypeCandidate =
      typeof fields?.subagent_type === "string" && fields.subagent_type.trim().length > 0
        ? fields.subagent_type
        : fields?.agent;
    const subagentType =
      typeof subagentTypeCandidate === "string" && subagentTypeCandidate.trim().length > 0
        ? subagentTypeCandidate
        : undefined;
    if (!description && !prompt && !subagentType) return;
    let byCall = this.childTaskMetadataByCall.get(sessionId);
    if (!byCall) {
      byCall = new Map();
      this.childTaskMetadataByCall.set(sessionId, byCall);
    }
    const existing = byCall.get(toolCallId);
    byCall.set(toolCallId, {
      description: description ?? existing?.description,
      prompt: prompt ?? existing?.prompt,
      subagentType: subagentType ?? existing?.subagentType,
    });
  }

  private childTaskMetadataFor(
    sessionId: SessionId,
    toolCallId: string
  ): ChildTaskDispatchMetadata | undefined {
    return this.childTaskMetadataByCall.get(sessionId)?.get(toolCallId);
  }

  // An authoritative mapping makes the call's queued description dead weight: keeping it would
  // let a later same-titled child fold into a call that already owns a card.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private discardQueuedChildDescription(sessionId: SessionId, toolCallId: string): void {
    for (let index = this.childDescriptionQueue.length - 1; index >= 0; index--) {
      const entry = this.childDescriptionQueue[index];
      if (entry.ownerSessionId === sessionId && entry.toolCallId === toolCallId) {
        this.childDescriptionQueue.splice(index, 1);
      }
    }
  }

  // Resolution order: an authoritative child mapping; the child's OWN recorded parent chain;
  // the frame's declared parent chain only when the recorded one names no mapping (no chain
  // yet, a cyclic one, or one dead-ending on unmapped sessions); then a direct child's
  // provisional title match. A title mapping yields to a re-dispatched ancestor so
  // descendants move with it.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private resolveChildTaskMapping(
    frame: OpencodeChildUpdateNotification
  ): ResolvedChildTaskMapping | null {
    const direct = this.childTaskBySessionId.get(frame.childSessionId);
    if (direct?.authoritative) return { mapping: direct, mappedSessionId: frame.childSessionId };
    // The frame's declared parent is a claim; the child's recorded chain is the record.
    // Resolving through the claim would let a frame naming another chat's mapped ancestor
    // deliver this chat's descendant into that chat's card, so the recorded chain is walked
    // first, and the declared chain only serves children whose recorded chain (if any)
    // reaches no mapping.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    const visited = new Set<string>();
    const walkAncestors = (startSessionId: string | undefined): ResolvedChildTaskMapping | null => {
      let ancestorSessionId = startSessionId;
      while (ancestorSessionId && !visited.has(ancestorSessionId)) {
        visited.add(ancestorSessionId);
        const ancestor = this.childTaskBySessionId.get(ancestorSessionId);
        if (ancestor) return { mapping: ancestor, mappedSessionId: ancestorSessionId };
        ancestorSessionId = this.childParentBySessionId.get(ancestorSessionId);
      }
      return null;
    };
    const viaRecorded = walkAncestors(this.childParentBySessionId.get(frame.childSessionId));
    if (viaRecorded) return viaRecorded;
    const viaDeclared = walkAncestors(frame.parentSessionId);
    if (viaDeclared) return viaDeclared;
    if (direct) return { mapping: direct, mappedSessionId: frame.childSessionId };
    const title = frame.title;
    if (frame.depth === 1 && title) {
      const candidates = this.childDescriptionQueue.filter(
        (entry) => entry.description === title && entry.ownerSessionId === frame.rootSessionId
      );
      const siblingBuffered = [...this.unresolvedChildUpdates.entries()].some(
        ([childSessionId, queued]) =>
          childSessionId !== frame.childSessionId &&
          queued.some(
            (buffered) =>
              buffered.depth === 1 &&
              buffered.title === title &&
              buffered.rootSessionId === frame.rootSessionId
          )
      );
      // A title shared by several pending dispatches, or by another buffered direct child, cannot
      // identify this child. Defer it for the dispatching calls' authoritative result metadata
      // instead of consuming whichever same-titled entry happens to be first. A chat's own
      // session id is never a child, whichever door pairs it, and a child whose own recorded
      // parent chain lands on another CHAT is that chat's stream - this chat must not pair it
      // to its own dispatch and end up owning records the other chat's cleanup sweeps. A chain
      // that lands on no chat at all is not a foreign claim and must not block pairing.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (this.isForeignChainOwnedChild(frame.childSessionId, frame.rootSessionId)) {
        return null;
      }
      if (
        candidates.length === 1 &&
        !siblingBuffered &&
        !this.isChatSessionId(frame.childSessionId)
      ) {
        const [entry] = candidates;
        const entryIndex = this.childDescriptionQueue.indexOf(entry);
        if (entryIndex >= 0) {
          this.childDescriptionQueue.splice(entryIndex, 1);
          const mapping: ChildTaskMapping = {
            toolCallId: entry.toolCallId,
            ownerSessionId: entry.ownerSessionId,
            authoritative: false,
          };
          this.childTaskBySessionId.set(frame.childSessionId, mapping);
          return { mapping, mappedSessionId: frame.childSessionId };
        }
      }
    }
    return null;
  }

  private flushUnresolvedChildUpdates(childSessionId: string): void {
    const queued = this.takeUnresolvedChildUpdates(childSessionId) ?? [];
    // The take already removed these frames, so a throw escaping this loop would discard the rest
    // of the queue (including a terminal status) and the parent update that triggered the replay,
    // leaving the started task card running forever. Isolate each frame so one malformed frame
    // costs only itself. https://github.com/logancyang/obsidian-copilot/issues/5035
    for (const frame of queued) {
      try {
        this.dispatchChildUpdate(frame);
      } catch (e) {
        logWarn(
          `[AgentMode] dropping child session update for ${frame.childSessionId}: buffered replay threw`,
          e
        );
      }
    }
    // A nested child buffered behind this one resolves through the parent map now that this child
    // has a Task card of its own; recursing carries the same drain to deeper descendants.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    for (const [nestedId, frames] of [...this.unresolvedChildUpdates]) {
      if (!this.unresolvedChildUpdates.has(nestedId)) continue;
      if (frames[frames.length - 1]?.parentSessionId !== childSessionId) continue;
      this.flushUnresolvedChildUpdates(nestedId);
    }
  }

  private flushUnresolvedChildUpdatesByTitle(): void {
    for (const entry of [...this.childDescriptionQueue]) {
      if (!this.childDescriptionQueue.includes(entry)) continue;
      const matchingEntries = this.childDescriptionQueue.filter(
        (candidate) =>
          candidate.description === entry.description &&
          candidate.ownerSessionId === entry.ownerSessionId
      );
      // Only a unique title-to-dispatch pairing is safe to bind by title; ambiguous siblings
      // wait for their dispatching calls' result metadata. https://github.com/logancyang/obsidian-copilot/issues/5035
      if (matchingEntries.length !== 1) continue;
      const matchingChildren = [...this.unresolvedChildUpdates.entries()].filter(([, frames]) =>
        frames.some(
          (frame) =>
            frame.depth === 1 &&
            frame.title === entry.description &&
            frame.rootSessionId === entry.ownerSessionId
        )
      );
      if (matchingChildren.length !== 1) continue;
      const [childSessionId] = matchingChildren[0];
      // A chat's own session id is never a child, whichever door pairs it, and a child whose
      // recorded parent chain lands on another chat than the dispatch's owner stays there.
      // Chains landing on no chat are not foreign claims.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (this.isChatSessionId(childSessionId)) continue;
      if (this.isForeignChainOwnedChild(childSessionId, entry.ownerSessionId)) {
        continue;
      }
      const entryIndex = this.childDescriptionQueue.indexOf(entry);
      if (entryIndex < 0) continue;
      // Consume the entry before mapping, so a second same-titled child stays buffered for the
      // next queued dispatch instead of folding into this one's card.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      this.childDescriptionQueue.splice(entryIndex, 1);
      this.childTaskBySessionId.set(childSessionId, {
        toolCallId: entry.toolCallId,
        ownerSessionId: entry.ownerSessionId,
        authoritative: false,
      });
      this.flushUnresolvedChildUpdates(childSessionId);
    }
  }

  private takeUnresolvedChildUpdates(
    childSessionId: string
  ): OpencodeChildUpdateNotification[] | undefined {
    const queued = this.unresolvedChildUpdates.get(childSessionId);
    if (!queued) return undefined;
    this.unresolvedChildUpdates.delete(childSessionId);
    return queued;
  }

  private bufferUnresolvedChildUpdate(frame: OpencodeChildUpdateNotification): void {
    let queue = this.unresolvedChildUpdates.get(frame.childSessionId);
    if (!queue) {
      queue = [];
      this.unresolvedChildUpdates.set(frame.childSessionId, queue);
    }
    if (queue.length >= AcpBackendProcess.PENDING_UPDATE_LIMIT) {
      // A terminal status must survive a full buffer: dropping it would replay task_started
      // without task_ended and leave the Task card running forever. Evict the oldest buffered
      // frames instead of the terminal one.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      const status = frame.type === "status" ? opencodeChildStatus(frame.status ?? "") : null;
      if (!status || !opencodeChildEndStatus(status)) {
        logWarn(
          `[AgentMode] dropping child session update for ${frame.childSessionId}: unresolved buffer full (${queue.length})`
        );
        return;
      }
      while (queue.length >= AcpBackendProcess.PENDING_UPDATE_LIMIT) {
        queue.shift();
        logWarn(
          `[AgentMode] evicting oldest child session update for ${frame.childSessionId}: unresolved buffer full, preserving terminal status`
        );
      }
    }
    queue.push(frame);
  }

  // Child frames reuse the Claude backend's task-card wiring so their activity stays ordered with the parent.
  // https://github.com/logancyang/obsidian-copilot/issues/5035
  private routeChildUpdate(params: OpencodeChildUpdateNotification): void {
    if (this.retiredChildRoutingSessionIds.has(params.rootSessionId)) return;
    // A frame whose declared root session contradicts the owner its child is already mapped to
    // comes from another chat's stream: recording its parent link would re-hang this chat's
    // subtree under the other one, so it is dropped before any state write.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    const directMapping = this.childTaskBySessionId.get(params.childSessionId);
    if (directMapping && directMapping.ownerSessionId !== params.rootSessionId) {
      logWarn(
        `[AgentMode] dropping child session update for ${params.childSessionId}: root ${params.rootSessionId} is not the mapping owner`
      );
      return;
    }
    // Every frame records its parent link so a deeper descendant can walk the chain up to the
    // nearest mapped ancestor. The link is a claim, not an ownership record: the first record
    // is the one that sticks (later frames never rewrite it), and a first record whose parent
    // is another chat than the frame's root is refused outright. A chat that claims the child
    // as its own child may record the link, and close-time cleanup gates on the resolved
    // owner, so links alone can neither move ownership nor delete another chat's records.
    // Frames that contradict the recorded link still flow: delivery resolves through the
    // child's recorded chain, not the frame's declared parent, so a mislabelled parent costs
    // the true owner's frames nothing, while a frame declaring another chat's root is dropped
    // outright when the child's direct mapping names this chat, dropped at the resolution
    // owner gate when a recorded chain resolves it here, or buffered when nothing resolves.
    // Dropping contradicting frames outright could hang a live card whose parent field merely
    // contradicts what was recorded first.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    const recordedParent = this.childParentBySessionId.get(params.childSessionId);
    if (recordedParent === undefined) {
      if (
        params.parentSessionId !== params.rootSessionId &&
        this.isChatSessionId(params.parentSessionId)
      ) {
        logWarn(
          `[AgentMode] not recording parent link for ${params.childSessionId}: ${params.parentSessionId} is a chat session`
        );
      } else {
        this.childParentBySessionId.set(params.childSessionId, params.parentSessionId);
      }
    } else if (recordedParent !== params.parentSessionId) {
      logWarn(
        `[AgentMode] keeping recorded parent link for ${params.childSessionId}: ${recordedParent}, not ${params.parentSessionId}`
      );
    }
    this.dispatchChildUpdate(params);
    if (
      this.unresolvedChildUpdates.size > 0 &&
      !this.unresolvedChildUpdates.has(params.childSessionId)
    ) {
      this.flushUnresolvedChildUpdates(params.childSessionId);
    }
  }

  private dispatchChildUpdate(frame: OpencodeChildUpdateNotification): void {
    const resolved = this.resolveChildTaskMapping(frame);
    if (!resolved) {
      this.bufferUnresolvedChildUpdate(frame);
      return;
    }
    const { mapping, mappedSessionId } = resolved;
    // Resolution may have walked to an ancestor's mapping; a frame whose declared root is not
    // that mapping's owner belongs to another chat's stream and must not fold into this chat's
    // card, however its parent chain is shaped.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    if (mapping.ownerSessionId !== frame.rootSessionId) {
      logWarn(
        `[AgentMode] dropping child session update for ${frame.childSessionId}: root ${frame.rootSessionId} is not the mapping owner`
      );
      return;
    }
    // A descendant's frames fold into its mapped ancestor's card, so they must not start that
    // card first: the direct child owns the card's task identity. Hold them until the mapped
    // ancestor session itself starts on this mapping.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    if (
      mappedSessionId !== frame.childSessionId &&
      this.startedChildTaskBySessionId.get(mappedSessionId) !== mapping.toolCallId
    ) {
      this.bufferUnresolvedChildUpdate(frame);
      return;
    }
    // Frames buffered before this child's mapping was known must not be overtaken by the frame
    // that resolves it: deliver the earlier frames first, then this one.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    if (this.unresolvedChildUpdates.has(frame.childSessionId)) {
      this.flushUnresolvedChildUpdates(frame.childSessionId);
    }
    const handler = this.domainHandlers.get(mapping.ownerSessionId);
    if (!handler) {
      logWarn(
        `[AgentMode] dropping child session update for ${frame.childSessionId}: no handler for ${mapping.ownerSessionId}`
      );
      return;
    }
    const ownerSessionId = mapping.ownerSessionId;
    const previousToolCallId = this.startedChildTaskBySessionId.get(frame.childSessionId);
    if (previousToolCallId !== mapping.toolCallId) {
      // A resumed run replaces its previous card, so settle an earlier live card first.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (previousToolCallId) {
        this.settleChildTaskEnd(handler, ownerSessionId, frame.childSessionId, "stopped");
      }
      this.endedChildTaskBySessionId.delete(frame.childSessionId);
      this.startedChildTaskBySessionId.set(frame.childSessionId, mapping.toolCallId);
      const metadata = this.childTaskMetadataFor(mapping.ownerSessionId, mapping.toolCallId);
      const title = frame.title?.trim() ? frame.title : undefined;
      handler({
        sessionId: ownerSessionId,
        update: {
          sessionUpdate: "task_started",
          toolCallId: mapping.toolCallId,
          taskId: frame.childSessionId,
          kind: "subagent",
          description: title ?? metadata?.description ?? "",
          ...(metadata?.prompt ? { prompt: metadata.prompt } : {}),
          ...(metadata?.subagentType ? { subagentType: metadata.subagentType } : {}),
        },
      });
      // The owning dispatch had already reported failure before this child first started: the
      // card is kept only as a visible record of the run, settled at start, because no future
      // frame of a dead call will ever end it.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (this.failedChildCallIdsBySession.get(ownerSessionId)?.has(mapping.toolCallId)) {
        this.settleChildTaskEnd(handler, ownerSessionId, frame.childSessionId, "failed");
      }
    }
    if (frame.type === "status") {
      const status = opencodeChildStatus(frame.status ?? "");
      const endStatus = status ? opencodeChildEndStatus(status) : null;
      // created/running keep the card live; only the terminal statuses end it.
      // https://github.com/logancyang/obsidian-copilot/issues/5035
      if (!endStatus) return;
      this.settleChildTaskEnd(handler, ownerSessionId, frame.childSessionId, endStatus);
      return;
    }
    const inner = frame.update;
    if (!inner) return;
    const update = acpUpdateToSessionUpdate(inner, this.compactionTriggerFor(ownerSessionId));
    if (!update) return;
    // Child tool calls receive the same backend enrichment as the parent session's tool calls.
    // https://github.com/logancyang/obsidian-copilot/issues/5035
    handler(
      this.withCopilotTools({
        sessionId: ownerSessionId,
        update,
        taskToolCallId: mapping.toolCallId,
      })
    );
  }

  private withCopilotTools(event: SessionEvent): SessionEvent {
    const update = event.update;
    if (update.sessionUpdate !== "tool_call" && update.sessionUpdate !== "tool_call_update") {
      return event;
    }
    if (!this.backend.readCopilotTools || update.rawInput === undefined) return event;
    const copilotTools = this.backend.readCopilotTools(update.rawInput, update.title);
    return copilotTools ? { ...event, update: { ...update, copilotTools } } : event;
  }

  private withBackendContextWindow(event: SessionEvent): SessionEvent {
    if (!this.backend.readContextWindow) return event;
    if (event.update.sessionUpdate !== "usage_update") return event;
    const usage = event.update.usage;
    if (usage.contextWindow) return event;
    const wireModelId = this.currentWireModelId(event.sessionId);
    if (!wireModelId) return event;
    const known = this.backendContextWindows.get(wireModelId);
    if (known === undefined) {
      void this.resolveBackendContextWindow(event.sessionId, wireModelId, usage);
      return event;
    }
    return {
      sessionId: event.sessionId,
      update: { sessionUpdate: "usage_update", usage: { ...usage, contextWindow: known } },
    };
  }

  async readContextWindow(wireModelId: string | null | undefined): Promise<number | null> {
    if (!wireModelId || !this.backend.readContextWindow) return null;
    const known = this.backendContextWindows.get(wireModelId);
    if (known !== undefined) return known;
    let contextWindow: number | null;
    try {
      contextWindow = (await this.backend.readContextWindow(wireModelId)) ?? null;
    } catch (e) {
      logWarn(`[AgentMode] ${this.backend.id} context window read threw for ${wireModelId}`, e);
      return null;
    }
    if (contextWindow) this.backendContextWindows.set(wireModelId, contextWindow);
    return contextWindow;
  }

  private async resolveBackendContextWindow(
    sessionId: SessionId,
    wireModelId: string,
    usage: SessionUsage
  ): Promise<void> {
    const contextWindow = await this.readContextWindow(wireModelId);
    if (!contextWindow) return;
    if (this.currentWireModelId(sessionId) !== wireModelId) return;
    this.domainHandlers.get(sessionId)?.({
      sessionId,
      update: { sessionUpdate: "usage_update", usage: { ...usage, contextWindow } },
    });
  }

  private currentWireModelId(sessionId: SessionId): string | null {
    const wire = this.sessionWireState.get(sessionId);
    if (!wire) return null;
    for (const option of wire.configOptions ?? []) {
      if (option.type === "select" && option.category === "model" && option.currentValue) {
        return option.currentValue;
      }
    }
    return null;
  }

  private async handlePermission(
    req: RequestPermissionRequest
  ): Promise<RequestPermissionResponse> {
    if (!this.permissionPrompter) {
      logWarn(`[AgentMode] permission requested but no prompter is registered; auto-cancelling`);
      return { outcome: { outcome: "cancelled" } };
    }
    const decision = await this.permissionPrompter(
      acpPermissionRequestToPrompt(
        req,
        (option, metadata) => this.descriptor.presentPermissionOption?.(option, metadata) ?? option
      )
    );
    return decisionToAcpResponse(decision);
  }

  private async handleElicitation(
    request: CreateElicitationRequest,
    requestId: string,
    signal: AbortSignal
  ): Promise<CreateElicitationResponse> {
    const form = formToQuestionPrompt(request, requestId);
    if (!form) return { action: "decline" };
    if (!this.askUserQuestionPrompter) return { action: "cancel" };
    const answers = await this.askUserQuestionPrompter({ ...form.prompt, signal });
    if (Object.keys(answers).length === 0) return { action: "cancel" };
    return { action: "accept", content: form.toContent(answers) };
  }
}
