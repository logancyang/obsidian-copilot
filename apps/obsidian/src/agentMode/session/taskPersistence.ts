// Task cards (the launching task's metadata and the subagent transcript rendered inside it)
// are live-session state today: `AgentSession.tasks` and `AgentSession.taskContent` are
// in-memory maps that never reach the chat note, and the restore path (`SessionHistoryReplay`)
// rebuilds only the main bubbles. Reopening a saved chat therefore shows the transcript but an
// empty task store, so the cards render nothing.
// https://github.com/logancyang/obsidian-copilot/issues/5044
//
// This module is the pure half of the fix: a versioned, JSON-serialisable snapshot of the task
// store plus the sidecar path/parse helpers. The file I/O lives in `AgentChatPersistenceManager`
// (it owns the vault); the snapshot/restore lives on `AgentSession` (it owns the private maps).
//
// Full fidelity is the goal: the snapshot carries every `AgentTask` field and each task's
// `getDisplayMessages()` output, so a restored card expands to the same transcript it had live.
import type { AgentChatMessage, TaskEndStatus, TaskStart } from "./types";

// Mirrors `AgentTask` (which extends `TaskStart`) structurally, so this module does not import
// from `AgentSession` and create an import cycle. Keep the two in sync.
// https://github.com/logancyang/obsidian-copilot/issues/5044
export interface PersistedTask extends TaskStart {
  status: "running" | TaskEndStatus;
  model?: string;
  outputFile?: string;
  summary?: string;
}

export interface PersistedTaskState {
  version: 1;
  tasks: PersistedTask[];
  // key: toolCallId; the same key `AgentSession.taskContent` uses.
  // https://github.com/logancyang/obsidian-copilot/issues/5044
  taskContent: Record<string, AgentChatMessage[]>;
}

export const TASK_STATE_VERSION = 1 as const;

export const TASK_STATUSES: readonly string[] = ["running", "completed", "failed", "stopped"];

// Mirrors AgentToolStatus (types.ts). A persisted tool_call status outside this set would feed
// the card's lifecycle an unknown state, so the payload is rejected like any other wrong-typed
// field.
// https://github.com/logancyang/obsidian-copilot/issues/5044
const TOOL_STATUSES: readonly string[] = [
  "pending",
  "in_progress",
  "completed",
  "failed",
  "cancelled",
];

// A sidecar above this size is not parsed: subagent transcripts are machine-generated and can
// grow to megabytes, and parsing one on the chat-open path would block the main thread. The
// payload degrades to "no task cards" (today's behaviour) instead.
// https://github.com/logancyang/obsidian-copilot/issues/5044
export const MAX_SIDECAR_CHARS = 8_000_000;

const EMPTY_TASK_STATE = Object.freeze({
  version: TASK_STATE_VERSION,
  tasks: Object.freeze([]),
  taskContent: Object.freeze({}),
}) as unknown as PersistedTaskState;

export function emptyTaskState(): PersistedTaskState {
  return EMPTY_TASK_STATE;
}

// A chat that never ran a subagent has nothing to persist; skipping the sidecar keeps ordinary
// chats byte-identical to today and avoids orphan files.
// https://github.com/logancyang/obsidian-copilot/issues/5044
export function isEmptyTaskState(state: PersistedTaskState | null | undefined): boolean {
  if (!state) return true;
  return state.tasks.length === 0 && Object.keys(state.taskContent).length === 0;
}

// The sidecar sits beside the note it belongs to: "…/Agent chat-1700000000.md" becomes
// "…/Agent chat-1700000000.tasks.json". A .json file is not indexed as a note, so the
// conversations folder stays clean.
// https://github.com/logancyang/obsidian-copilot/issues/5044
export function sidecarPathFor(notePath: string): string {
  const withoutExtension = notePath.replace(/\.md$/i, "");
  return `${withoutExtension}.tasks.json`;
}

// Parses untrusted note-adjacent JSON defensively: the sidecar is a user file like the note
// itself, so a malformed, truncated, or future-version payload degrades to "no task cards"
// (today's behaviour) rather than throwing on chat open. Element shapes are checked too: a
// crafted message with string parts or an unknown status would otherwise flow into stores and
// renderers and crash a later task lifecycle event.
// https://github.com/logancyang/obsidian-copilot/issues/5044
export function parseTaskState(json: string): PersistedTaskState | null {
  if (json.length > MAX_SIDECAR_CHARS) return null;
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRecord(data)) return null;
  if (data.version !== TASK_STATE_VERSION) return null;
  if (!Array.isArray(data.tasks) || !isRecord(data.taskContent)) return null;
  const seenToolCallIds = new Set<string>();
  for (const task of data.tasks) {
    if (!isRecord(task) || typeof task.toolCallId !== "string") return null;
    if (typeof task.status !== "string" || !TASK_STATUSES.includes(task.status)) return null;
    if (task.kind !== "subagent" && task.kind !== "command") return null;
    // Task metadata feeds the renderers directly: SubagentDetail synthesizes a transcript
    // part from a wrong-typed summary and buildAgentTrail crashes on it. description is
    // required and every renderer-facing optional field must be a string when present, or
    // the payload degrades to "no task cards" like any other malformed data.
    // https://github.com/logancyang/obsidian-copilot/issues/5044
    if (typeof task.description !== "string") return null;
    const optionalStringFields = [
      "taskId",
      "prompt",
      "subagentType",
      "command",
      "model",
      "outputFile",
      "summary",
    ] as const;
    for (const field of optionalStringFields) {
      if (task[field] !== undefined && typeof task[field] !== "string") return null;
    }
    // A duplicate tool-call id would silently last-win through the restore Map.set; the
    // file is corrupt, so it degrades to "no task cards" like every other malformed shape.
    // https://github.com/logancyang/obsidian-copilot/issues/5044
    if (seenToolCallIds.has(task.toolCallId)) return null;
    seenToolCallIds.add(task.toolCallId);
  }
  for (const messages of Object.values(data.taskContent)) {
    if (!Array.isArray(messages)) return null;
    for (const message of messages) {
      if (!isRecord(message)) return null;
      if (typeof message.sender !== "string" || typeof message.message !== "string") return null;
      if (message.parts !== undefined) {
        if (!Array.isArray(message.parts)) return null;
        for (const part of message.parts) {
          if (!isRecord(part) || typeof part.kind !== "string") return null;
          // Validate each kind's payload fields: the renderers call string/number methods
          // on them, so a wrong-typed payload (e.g. a text part carrying a number) would
          // crash a restored card instead of degrading to "no task cards". A tool_call's
          // status is checked against the status union as well. The kind union is closed
          // for version 1, so an unknown kind is rejected too.
          // https://github.com/logancyang/obsidian-copilot/issues/5044
          switch (part.kind) {
            case "text":
            case "thought":
              if (typeof part.text !== "string") return null;
              break;
            case "tool_call":
              // A tool_call part without a string id breaks the merge lookups in the task
              // lifecycle after restore; title and status feed the card's rendering.
              // https://github.com/logancyang/obsidian-copilot/issues/5044
              if (
                typeof part.id !== "string" ||
                typeof part.title !== "string" ||
                typeof part.status !== "string" ||
                !TOOL_STATUSES.includes(part.status)
              )
                return null;
              break;
            case "plan":
              if (!Array.isArray(part.entries)) return null;
              for (const entry of part.entries) {
                if (!isRecord(entry) || typeof entry.content !== "string") return null;
              }
              break;
            case "compaction":
              if (
                typeof part.startedAtMs !== "number" ||
                typeof part.id !== "string" ||
                typeof part.status !== "string" ||
                typeof part.trigger !== "string"
              )
                return null;
              break;
            default:
              return null;
          }
        }
      }
    }
  }
  return data as unknown as PersistedTaskState;
}

export function stringifyTaskState(state: PersistedTaskState): string {
  return JSON.stringify(state);
}

// A coarse, stable fingerprint of the task store's shape for the autosave signature. It is
// deliberately cheap; the session's revision counter (AgentSession.getTaskRevision) is the exact
// signal that catches metadata-only changes like a model or output-file update.
// https://github.com/logancyang/obsidian-copilot/issues/5044
export function taskStateSignature(state: PersistedTaskState): string {
  const statuses = state.tasks.map((t) => `${t.toolCallId}:${t.status}`).join(",");
  const contentShapes = Object.keys(state.taskContent)
    .sort()
    .map((id) => {
      const messages = state.taskContent[id];
      const bulk = messages.reduce(
        (sum, m) => sum + (m.message?.length ?? 0) + (m.parts?.length ?? 0),
        0
      );
      return `${id}:${messages.length}:${bulk}`;
    })
    .join(",");
  return `${state.tasks.length}|${statuses}|${contentShapes}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
