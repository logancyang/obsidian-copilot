// Task cards (the launching task's metadata and the subagent transcript rendered inside it)
// are live-session state today: `AgentSession.tasks` and `AgentSession.taskContent` are
// in-memory maps that never reach the chat note, and the restore path (`SessionHistoryReplay`)
// rebuilds only the main bubbles. Reopening a saved chat therefore shows the transcript but an
// empty task store, so the cards render nothing.
// https://github.com/logancyang/obsidian-copilot/issues/5067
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
// https://github.com/logancyang/obsidian-copilot/issues/5067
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
  // https://github.com/logancyang/obsidian-copilot/issues/5067
  taskContent: Record<string, AgentChatMessage[]>;
}

export const TASK_STATE_VERSION = 1 as const;

export const TASK_STATUSES: readonly string[] = ["running", "completed", "failed", "stopped"];

// Mirrors AgentToolStatus (types.ts). A persisted tool_call status outside this set would feed
// the card's lifecycle an unknown state, so the payload is rejected like any other wrong-typed
// field.
// https://github.com/logancyang/obsidian-copilot/issues/5067
const TOOL_STATUSES: readonly string[] = [
  "pending",
  "in_progress",
  "completed",
  "failed",
  "cancelled",
];

// Mirrors AgentToolKind (types.ts). The restored card's summary and icon tables are keyed by
// this union, and a lookup through a plain object resolves inherited members ("constructor"
// and friends) for a kind outside it, handing the card an inherited function as its summary.
// The union is closed, so an unknown kind is rejected like any other wrong-typed field.
// https://github.com/logancyang/obsidian-copilot/issues/5067
const TOOL_KINDS: readonly string[] = [
  "read",
  "edit",
  "delete",
  "move",
  "search",
  "execute",
  "think",
  "fetch",
  "switch_mode",
  "other",
];

// Mirrors TurnFileChange["status"] (types.ts). FilesChangedCard sorts rows by path and sums
// additions/deletions, so an entry outside this contract would crash the restored task view;
// it is rejected like any other malformed shape.
// https://github.com/logancyang/obsidian-copilot/issues/5067
const FILE_CHANGE_STATUSES: readonly string[] = ["modified", "created", "deleted"];

// Mirrors CompactionStatus and CompactionTrigger (types.ts). The running row's label table
// is keyed by the trigger union, and a lookup through a plain object resolves inherited
// members ("__proto__" and friends) for a trigger outside it, handing the row an inherited
// object as its label, which crashes the task view as a React child. The row's status switch
// has no default either, so a status outside the closed union makes the row render nothing,
// which React throws on.
// https://github.com/logancyang/obsidian-copilot/issues/5067
const COMPACTION_STATUSES: readonly string[] = [
  "in_progress",
  "completed",
  "failed",
  "cancelled",
  "skipped",
];
const COMPACTION_TRIGGERS: readonly string[] = ["manual", "auto"];

// A sidecar above this size is not parsed: subagent transcripts are machine-generated and can
// grow to megabytes, and parsing one on the chat-open path would block the main thread. The
// payload degrades to "no task cards" (today's behaviour) instead.
// https://github.com/logancyang/obsidian-copilot/issues/5067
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
// https://github.com/logancyang/obsidian-copilot/issues/5067
export function isEmptyTaskState(state: PersistedTaskState | null | undefined): boolean {
  if (!state) return true;
  return state.tasks.length === 0 && Object.keys(state.taskContent).length === 0;
}

// The sidecar sits beside the note it belongs to: "…/Agent chat-1700000000.md" becomes
// "…/Agent chat-1700000000.tasks.json". A .json file is not indexed as a note, so the
// conversations folder stays clean.
// https://github.com/logancyang/obsidian-copilot/issues/5067
export function sidecarPathFor(notePath: string): string {
  const withoutExtension = notePath.replace(/\.md$/i, "");
  return `${withoutExtension}.tasks.json`;
}

// Parses untrusted note-adjacent JSON defensively: the sidecar is a user file like the note
// itself, so a malformed, truncated, or future-version payload degrades to "no task cards"
// (today's behaviour) rather than throwing on chat open. Element shapes are checked too: a
// crafted message with string parts or an unknown status would otherwise flow into stores and
// renderers and crash a later task lifecycle event.
// https://github.com/logancyang/obsidian-copilot/issues/5067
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
    // https://github.com/logancyang/obsidian-copilot/issues/5067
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
    // https://github.com/logancyang/obsidian-copilot/issues/5067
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
          // https://github.com/logancyang/obsidian-copilot/issues/5067
          switch (part.kind) {
            case "text":
            case "thought":
              if (typeof part.text !== "string") return null;
              break;
            case "tool_call":
              // A tool_call part without a string id breaks the merge lookups in the task
              // lifecycle after restore; title and status feed the card's rendering.
              // https://github.com/logancyang/obsidian-copilot/issues/5067
              if (
                typeof part.id !== "string" ||
                typeof part.title !== "string" ||
                typeof part.status !== "string" ||
                !TOOL_STATUSES.includes(part.status)
              )
                return null;
              // output and locations feed the restored card's renderers and the file-capture
              // lookups: ActionCard maps over output entries and reads their fields,
              // activityGroups reads location.path, and diffTargetPaths reads output.type, so
              // a null entry or a wrong-typed field would crash the task view instead of
              // degrading to "no task cards". The writer (messageParts.ts) emits exactly the
              // AgentToolCallOutput union and { path, line?: number } locations, so this check
              // never rejects our own snapshot.
              // https://github.com/logancyang/obsidian-copilot/issues/5067
              if (part.output !== undefined) {
                if (!Array.isArray(part.output)) return null;
                for (const output of part.output) {
                  if (!isRecord(output)) return null;
                  if (output.type === "text") {
                    if (typeof output.text !== "string") return null;
                  } else if (output.type === "diff") {
                    if (
                      typeof output.path !== "string" ||
                      (output.oldText !== null && typeof output.oldText !== "string") ||
                      typeof output.newText !== "string"
                    )
                      return null;
                  } else {
                    return null;
                  }
                }
              }
              if (part.locations !== undefined) {
                if (!Array.isArray(part.locations)) return null;
                for (const location of part.locations) {
                  if (!isRecord(location) || typeof location.path !== "string") return null;
                  if (location.line !== undefined && !isFiniteNumber(location.line)) return null;
                }
              }
              // The restored card's renderers consume these fields directly: copilotTools
              // feeds the copilotToolCall lookup and the label builder, vendorToolName feeds
              // the title comparison, progress.description is trimmed for the card's outcome,
              // and userResponse renders as the card's line. A null call entry or a wrong-typed
              // field would crash the task view instead of degrading to "no task cards". The
              // cards read the entry's args even when it carries a code, so an entry whose
              // args is null, or that carries neither key, is refused too. The writer emits
              // the declared contracts, so these checks never reject our own snapshot.
              // https://github.com/logancyang/obsidian-copilot/issues/5067
              if (part.vendorToolName !== undefined && typeof part.vendorToolName !== "string")
                return null;
              // A toolKind outside the union resolves to an inherited Object member through the
              // plain-object summary and icon tables, so it is refused like any wrong-typed field.
              // https://github.com/logancyang/obsidian-copilot/issues/5067
              if (
                part.toolKind !== undefined &&
                (typeof part.toolKind !== "string" || !TOOL_KINDS.includes(part.toolKind))
              )
                return null;
              if (part.userResponse !== undefined && typeof part.userResponse !== "string")
                return null;
              if (part.copilotTools !== undefined) {
                if (!isRecord(part.copilotTools)) return null;
                if (
                  part.copilotTools.wrapper !== undefined &&
                  typeof part.copilotTools.wrapper !== "string"
                )
                  return null;
                if (!Array.isArray(part.copilotTools.calls)) return null;
                for (const call of part.copilotTools.calls) {
                  if (!isRecord(call) || typeof call.name !== "string") return null;
                  if ("args" in call && call.args === null) return null;
                  if (!("code" in call) && !("args" in call)) return null;
                }
              }
              if (part.progress !== undefined) {
                if (!isRecord(part.progress)) return null;
                if (
                  part.progress.description !== undefined &&
                  typeof part.progress.description !== "string"
                )
                  return null;
              }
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
                !COMPACTION_STATUSES.includes(part.status) ||
                typeof part.trigger !== "string" ||
                !COMPACTION_TRIGGERS.includes(part.trigger)
              )
                return null;
              break;
            default:
              return null;
          }
        }
      }
      // A message-level fileChanges array feeds FilesChangedCard and the chat file-change
      // merge directly: both sort rows by path.localeCompare and sum additions/deletions, so
      // a null entry or a wrong-typed field would crash the task view (or the next note save)
      // instead of degrading to "no task cards". The writer always emits the full
      // TurnFileChange contract, so requiring every field never rejects our own snapshot.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      if (message.fileChanges !== undefined) {
        if (!Array.isArray(message.fileChanges)) return null;
        for (const change of message.fileChanges) {
          if (!isRecord(change)) return null;
          if (typeof change.path !== "string") return null;
          if (typeof change.status !== "string" || !FILE_CHANGE_STATUSES.includes(change.status))
            return null;
          if (change.before !== null && typeof change.before !== "string") return null;
          if (change.after !== null && typeof change.after !== "string") return null;
          if (!isFiniteNumber(change.additions) || !isFiniteNumber(change.deletions)) return null;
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
// https://github.com/logancyang/obsidian-copilot/issues/5067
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

// JSON.parse can still produce Infinity (an exponent literal like 1e400), so a plain typeof
// check is not enough for the numeric contract fields.
// https://github.com/logancyang/obsidian-copilot/issues/5067
function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
