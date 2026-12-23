import type {
  CancelNotification,
  ContentBlock,
  PermissionOption as AcpPermissionOption,
  Plan as AcpPlan,
  RequestPermissionRequest,
  RequestPermissionResponse,
  SessionConfigOption,
  SessionId as AcpSessionId,
  SessionModeState,
  SessionNotification,
  StopReason as AcpStopReason,
  ToolCall,
  ToolCallContent as AcpToolCallContent,
  ToolCallUpdate,
  ToolKind as AcpToolKind,
  UsageUpdate,
} from "@agentclientprotocol/sdk";
import type {
  AgentPlanEntry,
  AgentToolKind,
  AgentToolStatus,
  BackendConfigOption,
  BackendDescriptor,
  RawModeState,
  BackendState,
  CancelInput,
  CompactionStatus,
  CompactionTrigger,
  ListedSessionInfo,
  PermissionDecision,
  PermissionOption,
  PermissionPrompt,
  PromptContent,
  SessionEvent,
  SessionId,
  SessionUpdate,
  StopReason,
  TaskEndStatus,
  ToolCallContent,
  ToolCallDelta,
  ToolCallSnapshot,
} from "@/agentMode/session/types";
import { PERMISSION_OPTION_KINDS } from "@/agentMode/session/types";
import { resolveToolName } from "@/agentMode/session/toolName";
import { translateBackendState } from "@/agentMode/session/translateBackendState";

function modeStateFromAcp(state: SessionModeState | null | undefined): RawModeState | null {
  if (!state) return null;
  return {
    currentModeId: state.currentModeId,
    availableModes: state.availableModes.map((m) => ({
      id: m.id,
      name: m.name,
      description: m.description ?? undefined,
    })),
  };
}

export function configOptionsFromAcp(
  options: SessionConfigOption[] | null | undefined
): BackendConfigOption[] | null {
  if (!options) return null;
  return options.map(configOptionFromAcp);
}

function configOptionFromAcp(opt: SessionConfigOption): BackendConfigOption {
  if (opt.type === "select") {
    return {
      id: opt.id,
      type: "select",
      name: opt.name,
      description: opt.description ?? undefined,
      category: opt.category ?? null,
      currentValue: String(opt.currentValue),
      options: opt.options.map((entry) => {
        if ("options" in entry) {
          return {
            name: entry.name,
            options: entry.options.map((inner) => ({
              value: inner.value,
              name: inner.name,
              description: inner.description ?? undefined,
            })),
          };
        }
        return {
          value: entry.value,
          name: entry.name,
          description: entry.description ?? undefined,
        };
      }),
    };
  }
  return {
    id: opt.id,
    type: "boolean",
    name: opt.name,
    description: opt.description ?? undefined,
    category: opt.category ?? null,
    currentValue: Boolean((opt as { currentValue: unknown }).currentValue),
  };
}

export function acpStateToBackendState(
  modes: SessionModeState | null | undefined,
  configOptions: SessionConfigOption[] | null | undefined,
  descriptor: BackendDescriptor
): BackendState {
  return translateBackendState(
    {
      models: null,
      modes: modeStateFromAcp(modes),
      configOptions: configOptionsFromAcp(configOptions),
    },
    descriptor
  );
}

export function stopReasonFromAcp(reason: AcpStopReason): StopReason {
  switch (reason) {
    case "end_turn":
    case "cancelled":
    case "refusal":
    case "max_tokens":
    case "max_turn_requests":
      return reason;
    default:
      return "end_turn";
  }
}

function toolKindFromAcp(kind: AcpToolKind | undefined): AgentToolKind | undefined {
  if (kind == null) return undefined;
  return kind;
}

function toolStatusFromAcp(
  status: string | undefined,
  rawOutput?: unknown
): AgentToolStatus | undefined {
  // OpenCode marks a failed tool call completed and flags the error in the result's metadata.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/735
  if (
    status === "completed" &&
    (rawOutput as { metadata?: { error?: unknown } } | null)?.metadata?.error === true
  ) {
    return "failed";
  }
  if (!status) return undefined;
  return status as AgentToolStatus;
}

// Consumers that act on failure must see the same normalized status the Task card receives,
// including OpenCode's completed-with-error result shape.
// https://github.com/logancyang/obsidian-copilot/issues/5035
export function isFailedToolUpdate(update: { status?: unknown; rawOutput?: unknown }): boolean {
  return toolStatusFromAcp(update.status as string | undefined, update.rawOutput) === "failed";
}

export function promptContentToAcp(blocks: PromptContent[]): ContentBlock[] {
  return blocks.map((b): ContentBlock => {
    if (b.type === "text") return { type: "text", text: b.text };
    if (b.type === "image") return { type: "image", mimeType: b.mimeType, data: b.data };
    return { type: "resource_link", uri: b.uri, name: b.name ?? b.uri };
  });
}

function promptContentFromAcp(block: ContentBlock): PromptContent | null {
  if (block.type === "text") return { type: "text", text: block.text };
  if (block.type === "image") return { type: "image", mimeType: block.mimeType, data: block.data };
  if (block.type === "resource_link")
    return { type: "resource_link", uri: block.uri, name: block.name ?? undefined };
  return null;
}

function toolCallContentFromAcp(
  content: AcpToolCallContent[] | null | undefined
): ToolCallContent[] | undefined {
  if (!content) return undefined;
  const out: ToolCallContent[] = [];
  for (const item of content) {
    if (item.type === "content" && item.content.type === "text") {
      out.push({ type: "content", content: { type: "text", text: item.content.text } });
    } else if (item.type === "diff") {
      out.push({
        type: "diff",
        path: item.path,
        oldText: item.oldText ?? null,
        newText: item.newText,
      });
    }
  }
  return out.length > 0 ? out : undefined;
}

// codex-acp reports an MCP tool's result text only in rawOutput.result.content.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/735
function mcpResultContent(rawOutput: unknown): ToolCallContent[] | undefined {
  const parts = (rawOutput as { result?: { content?: unknown } } | null)?.result?.content;
  if (!Array.isArray(parts)) return undefined;
  const out = parts.flatMap((part: { type?: unknown; text?: unknown } | null): ToolCallContent[] =>
    part?.type === "text" && typeof part.text === "string"
      ? [{ type: "content", content: { type: "text", text: part.text } }]
      : []
  );
  return out.length > 0 ? out : undefined;
}

function toolCallSnapshotFromAcp(
  call: ToolCall & { sessionUpdate?: "tool_call" }
): ToolCallSnapshot {
  const { tool: title, mcpServer } = resolveToolName(call.title);
  return {
    toolCallId: call.toolCallId,
    title,
    kind: toolKindFromAcp(call.kind),
    status: toolStatusFromAcp(call.status, call.rawOutput),
    rawInput: call.rawInput,
    content: toolCallContentFromAcp(call.content) ?? mcpResultContent(call.rawOutput),
    locations: call.locations?.map((l) => ({ path: l.path, line: l.line ?? undefined })),
    mcpServer,
  };
}

function mapNullable<T, R>(value: T | null | undefined, fn: (value: T) => R): R | null | undefined {
  if (value === null) return null;
  if (value === undefined) return undefined;
  return fn(value);
}

// Copilot's OpenCode plugin writes each file's text from just before the tool changed it here.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/687
function copilotOriginalFiles(rawOutput: unknown): Record<string, string | null> | undefined {
  const files = (rawOutput as { metadata?: { copilot?: { originalFiles?: unknown } } } | null)
    ?.metadata?.copilot?.originalFiles;
  if (typeof files !== "object" || files === null) return undefined;
  const texts = Object.values(files);
  return texts.every((text) => typeof text === "string" || text === null)
    ? (files as Record<string, string | null>)
    : undefined;
}

function toolCallDeltaFromAcp(
  upd: ToolCallUpdate & { sessionUpdate?: "tool_call_update" }
): ToolCallDelta {
  const resolved = upd.title != null ? resolveToolName(upd.title) : null;
  const originalFiles = copilotOriginalFiles(upd.rawOutput);
  const mcpResult = mcpResultContent(upd.rawOutput);
  return {
    toolCallId: upd.toolCallId,
    title: resolved?.tool,
    kind: toolKindFromAcp(upd.kind ?? undefined),
    status: toolStatusFromAcp(upd.status as string | undefined, upd.rawOutput),
    rawInput: upd.rawInput,
    content:
      upd.content == null && mcpResult
        ? mcpResult
        : mapNullable(upd.content, toolCallContentFromAcp),
    locations: mapNullable(upd.locations, (locs) =>
      locs.map((l) => ({ path: l.path, line: l.line ?? undefined }))
    ),
    mcpServer: resolved?.mcpServer,
    ...(originalFiles ? { originalFiles } : {}),
  };
}

export function acpNotificationToEvents(
  n: SessionNotification,
  todoToolCallIds?: Set<string>,
  compactionTrigger: CompactionTrigger = "auto"
): SessionEvent[] {
  const kind = n.update.sessionUpdate;
  if (kind === "plan_update" || kind === "plan_removed") {
    return [];
  }
  const sessionId = sessionIdFromAcp(n.sessionId);
  const update = acpUpdateToSessionUpdate(n.update, compactionTrigger);
  if (!update) return [];
  const events: SessionEvent[] = [{ sessionId, update }];
  const todoPlan = todoToolPlanFromAcp(n.update, todoToolCallIds);
  if (todoPlan) events.push({ sessionId, update: todoPlan });
  return events;
}

function todoToolPlanFromAcp(
  update: SessionNotification["update"],
  todoToolCallIds?: Set<string>
): SessionUpdate | null {
  if (update.sessionUpdate !== "tool_call" && update.sessionUpdate !== "tool_call_update") {
    return null;
  }
  const toolCallId = (update as { toolCallId?: string }).toolCallId;
  const title = (update as { title?: string | null }).title;
  const isTodoTitle =
    title != null &&
    (() => {
      const { tool, mcpServer } = resolveToolName(title);
      return !mcpServer && tool.toLowerCase() === "todowrite";
    })();

  if (isTodoTitle && toolCallId) todoToolCallIds?.add(toolCallId);

  const recognized =
    isTodoTitle || (toolCallId != null && todoToolCallIds?.has(toolCallId) === true);
  if (!recognized) return null;

  const todos = (update.rawInput as { todos?: unknown } | undefined)?.todos;
  if (!Array.isArray(todos)) return null;
  const entries: AgentPlanEntry[] = [];
  for (const todo of todos) {
    if (typeof todo !== "object" || todo === null) continue;
    const t = todo as { content?: unknown; status?: unknown; priority?: unknown };
    if (typeof t.content !== "string" || t.content.length === 0) continue;
    if (t.status !== "pending" && t.status !== "in_progress" && t.status !== "completed") continue;
    entries.push({
      content: t.content,
      status: t.status,
      priority:
        t.priority === "high" || t.priority === "medium" || t.priority === "low"
          ? t.priority
          : "medium",
    });
  }
  if (entries.length === 0 && todos.length > 0) return null;
  return { sessionUpdate: "plan", entries };
}

const ACP_COMPACTION_STATUSES: readonly CompactionStatus[] = [
  "in_progress",
  "completed",
  "failed",
  "cancelled",
];

function isCompactionStatus(status: string): status is CompactionStatus {
  return (ACP_COMPACTION_STATUSES as readonly string[]).includes(status);
}

interface OpencodeCompactionMarker {
  status?: string;
  messageId?: string;
  reason?: string;
  error?: { type?: string; message?: string };
}

// opencode reports compaction as a session_info_update marker; markers from a subagent belong to #639. https://github.com/Brevilabs/obsidian-copilot-private/issues/637
function opencodeCompactionFromMeta(meta: Record<string, unknown>): SessionUpdate | null {
  if (meta["opencode/child-session"]) return null;
  const marker = meta["opencode/compaction"] as OpencodeCompactionMarker;
  if (!marker.messageId) return null;
  const trigger: CompactionTrigger = marker.reason === "manual" ? "manual" : "auto";
  const base = { sessionUpdate: "compaction" as const, id: marker.messageId, trigger };
  if (marker.status === "started") return { ...base, status: "in_progress" };
  if (marker.status === "completed") return { ...base, status: "completed" };
  if (marker.status !== "failed") return null;
  switch (marker.error?.type) {
    case "aborted":
      return { ...base, status: "cancelled" };
    // opencode returns this only for a history with no text, and an automatic compaction always runs inside a prompt that has a user message, so it never fires for auto. https://github.com/Brevilabs/obsidian-copilot-private/issues/637
    case "compaction.unavailable":
      return { ...base, status: "skipped" };
    default:
      return {
        ...base,
        status: "failed",
        ...(marker.error?.message ? { error: marker.error.message } : {}),
      };
  }
}

// OpenCode sends child-session activity through this namespaced extension only when the client declares it.
// https://github.com/logancyang/obsidian-copilot/issues/5035

export const OPENCODE_CHILD_SESSION_UPDATES_CAPABILITY = "opencode/child-session-updates";
export const OPENCODE_CHILD_UPDATE_METHOD = "opencode/session/child_update";

export interface OpencodeChildUpdateNotification {
  rootSessionId: string;
  childSessionId: string;
  parentSessionId: string;
  depth: number;
  title?: string;
  type: "status" | "update";
  status?: string;
  update?: SessionNotification["update"];
}

export type OpencodeChildStatus = "created" | "running" | "completed" | "failed" | "interrupted";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

// opencode delivers a child session's events on this extension notification when the client declares
// the capability at initialize; the method is opencode-namespaced, so no other backend can reach it.
// https://github.com/logancyang/obsidian-copilot/issues/5035
export function isOpencodeChildUpdateNotification(
  params: unknown
): params is OpencodeChildUpdateNotification {
  if (!isRecord(params)) return false;
  if (!nonEmptyString(params.rootSessionId)) return false;
  if (!nonEmptyString(params.childSessionId)) return false;
  if (!nonEmptyString(params.parentSessionId)) return false;
  if (typeof params.depth !== "number" || !Number.isFinite(params.depth)) return false;
  if (params.title !== undefined && typeof params.title !== "string") return false;
  if (params.type === "status") return typeof params.status === "string";
  if (params.type === "update") {
    return isRecord(params.update) && typeof params.update.sessionUpdate === "string";
  }
  return false;
}

// created/running keep the child's card live; the terminal statuses map onto the task card's end
// statuses, an interrupted child reading stopped as after Stop.
// https://github.com/logancyang/obsidian-copilot/issues/5035
export function opencodeChildStatus(status: string): OpencodeChildStatus | null {
  switch (status) {
    case "created":
      return "created";
    case "running":
      return "running";
    case "completed":
      return "completed";
    case "failed":
      return "failed";
    case "interrupted":
      return "interrupted";
    default:
      return null;
  }
}

export function opencodeChildEndStatus(status: OpencodeChildStatus): TaskEndStatus | null {
  switch (status) {
    case "completed":
      return "completed";
    case "failed":
      return "failed";
    case "interrupted":
      return "stopped";
    default:
      return null;
  }
}

// A child session's projected frames translate through this same normalizer; the child marker only
// guards the compaction path, dropping the child's compaction markers, which belong to its own
// history and not to the chat's. https://github.com/logancyang/obsidian-copilot/issues/5035
export function acpUpdateToSessionUpdate(
  update: SessionNotification["update"],
  compactionTrigger: CompactionTrigger
): SessionUpdate | null {
  switch (update.sessionUpdate) {
    case "user_message_chunk":
    case "agent_message_chunk":
    case "agent_thought_chunk":
      return {
        sessionUpdate: update.sessionUpdate,
        content: promptContentFromAcp(update.content) ?? { type: "text", text: "" },
        messageId: update.messageId ?? undefined,
      };
    case "tool_call":
      return {
        sessionUpdate: "tool_call",
        ...toolCallSnapshotFromAcp(update),
      };
    case "tool_call_update":
      return {
        sessionUpdate: "tool_call_update",
        ...toolCallDeltaFromAcp(update),
      };
    case "plan":
      return {
        sessionUpdate: "plan",
        entries: update.entries.map((e: AcpPlan["entries"][number]) => ({
          content: e.content,
          priority: e.priority,
          status: e.status,
        })),
      };
    case "compaction_update": {
      // ACP leaves the status set open, so an unrecognised value is dropped rather than guessed. https://github.com/Brevilabs/obsidian-copilot-private/issues/636
      if (!isCompactionStatus(update.status)) return null;
      return {
        sessionUpdate: "compaction",
        id: update.compactionId,
        status: update.status,
        trigger: compactionTrigger,
        ...(update.error ? { error: update.error } : {}),
      };
    }
    case "session_info_update": {
      const meta = update._meta;
      if (meta?.["opencode/compaction"]) return opencodeCompactionFromMeta(meta);
      return { sessionUpdate: "session_info_update", title: update.title };
    }
    case "current_mode_update":
      return {
        sessionUpdate: "current_mode_update",
        currentModeId: update.currentModeId,
      };
    case "config_option_update":
      return {
        sessionUpdate: "config_option_update",
        configOptions: configOptionsFromAcp(update.configOptions) ?? [],
      };
    case "usage_update": {
      const usage = update as UsageUpdate;
      return {
        sessionUpdate: "usage_update",
        usage: {
          usedTokens: usage.used,
          contextWindow: usage.size,
          updatedAt: Date.now(),
        },
      };
    }
    default:
      // Mapping unknown update kinds to a title-less session_info_update cleared the chat title. https://github.com/Brevilabs/obsidian-copilot-private/issues/632
      return null;
  }
}

export function acpPermissionRequestToPrompt(
  req: RequestPermissionRequest,
  presentPermissionOption?: (option: PermissionOption, metadata: unknown) => PermissionOption
): PermissionPrompt {
  const call = req.toolCall;
  return {
    sessionId: sessionIdFromAcp(req.sessionId),
    toolCall: {
      toolCallId: call.toolCallId,
      title: call.title ?? "Tool call",
      kind: toolKindFromAcp(call.kind ?? undefined),
      status: toolStatusFromAcp(call.status as string | undefined) ?? "pending",
      rawInput: call.rawInput,
      content: toolCallContentFromAcp(call.content),
      locations: call.locations?.map((l) => ({ path: l.path, line: l.line ?? undefined })),
    },
    options: req.options.map((option) => permissionOptionFromAcp(option, presentPermissionOption)),
  };
}

function permissionOptionFromAcp(
  opt: AcpPermissionOption,
  presentPermissionOption?: (option: PermissionOption, metadata: unknown) => PermissionOption
): PermissionOption {
  const option: PermissionOption = {
    optionId: opt.optionId,
    name: opt.name,
    kind: (PERMISSION_OPTION_KINDS as readonly string[]).includes(opt.kind)
      ? opt.kind
      : "reject_once",
  };
  return presentPermissionOption?.(option, opt._meta) ?? option;
}

export function decisionToAcpResponse(decision: PermissionDecision): RequestPermissionResponse {
  return decision;
}

export function sessionIdFromAcp(id: AcpSessionId): SessionId {
  return id;
}

export function sessionIdToAcp(id: SessionId): AcpSessionId {
  return id;
}

export function cancelInputToAcp(input: CancelInput): CancelNotification {
  return { sessionId: sessionIdToAcp(input.sessionId) };
}

export function listedSessionFromAcp(s: {
  sessionId: AcpSessionId;
  cwd: string;
  title?: string | null;
  updatedAt?: string | null;
}): ListedSessionInfo {
  return {
    sessionId: sessionIdFromAcp(s.sessionId),
    cwd: s.cwd,
    title: s.title ?? null,
    updatedAt: s.updatedAt ?? null,
  };
}
