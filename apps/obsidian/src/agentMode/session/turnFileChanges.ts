import { toVaultTargetPath } from "@/agentMode/session/editTargets";
import type { AgentChatMessage, TurnDiff, TurnFileChange } from "@/agentMode/session/types";
import { applyPatch, diffLines, parsePatch, reversePatch, type StructuredPatch } from "diff";

export interface TurnFileCapture {
  edited: boolean;
  snapshot: Promise<string | null>;
  writeTimeBefore?: string | null;
}

export type FileCaptures = Map<string, TurnFileCapture>;

export function buildTurnFileChange(
  path: string,
  before: string | null,
  after: string | null
): TurnFileChange | null {
  if (before === after) return null;
  let additions = 0;
  let deletions = 0;
  for (const part of diffLines(before ?? "", after ?? "")) {
    if (part.added) additions += part.count ?? 0;
    else if (part.removed) deletions += part.count ?? 0;
  }
  // A null side means the file was absent, so emptying a file stays a modification, not a delete.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/347
  const status = before === null ? "created" : after === null ? "deleted" : "modified";
  return { path, status, before, after, additions, deletions };
}

const EMPTY_CHAT_FILE_CHANGES: readonly TurnFileChange[] = Object.freeze([]);

// A file changed in several turns reads as one change from before its first change to after its last, as a turn
// folds its own edits, so a file the chat created stays new. https://github.com/Brevilabs/obsidian-copilot-private/issues/839
function chatFileSpans(
  messages: readonly AgentChatMessage[]
): Map<string, { first: TurnFileChange; last: TurnFileChange }> {
  const spans = new Map<string, { first: TurnFileChange; last: TurnFileChange }>();
  for (const message of [...messages].reverse()) {
    const changes = [...(message.fileChanges ?? [])].sort((a, b) => a.path.localeCompare(b.path));
    for (const change of changes) {
      const span = spans.get(change.path);
      if (span) span.first = change;
      else spans.set(change.path, { first: change, last: change });
    }
  }
  return spans;
}

export function buildChatFileChanges(
  messages: readonly AgentChatMessage[]
): readonly TurnFileChange[] {
  const merged = [...chatFileSpans(messages).values()].flatMap(
    ({ first, last }) => buildTurnFileChange(last.path, first.before, last.after) ?? []
  );
  return merged.length > 0 ? merged : EMPTY_CHAT_FILE_CHANGES;
}

// Counting skips the line diffs, since the count re-runs on every streamed message update.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
export function countChatFileChanges(messages: readonly AgentChatMessage[]): number {
  let count = 0;
  for (const { first, last } of chatFileSpans(messages).values()) {
    if (first.before !== last.after) count += 1;
  }
  return count;
}

function diffSidePath(fileName: string | undefined): string | null {
  if (!fileName || fileName === "/dev/null") return null;
  return fileName.replace(/^[ab]\//, "");
}

export function filePatchesByVaultPath(
  turnDiff: TurnDiff,
  vaultBase: string | null
): ReadonlyMap<string, StructuredPatch> {
  const root = turnDiff.root.replace(/[\\/]+$/, "");
  const patches = new Map<string, StructuredPatch>();
  for (const patch of parsePatch(turnDiff.unifiedDiff)) {
    const oldPath = diffSidePath(patch.oldFileName);
    const newPath = diffSidePath(patch.newFileName);
    // A rename is a delete plus a create, so each path keeps its own snapshot.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/347
    if (oldPath !== null && newPath !== null && oldPath !== newPath) continue;
    const relativePath = newPath ?? oldPath;
    if (relativePath === null) continue;
    patches.set(toVaultTargetPath(`${root}/${relativePath}`, vaultBase), patch);
  }
  return patches;
}

export function revertFilePatch(
  patch: StructuredPatch,
  after: string | null
): string | null | undefined {
  if (diffSidePath(patch.oldFileName) === null) return null;
  const deleted = diffSidePath(patch.newFileName) === null;
  if (deleted !== (after === null)) return undefined;
  const before = applyPatch(after ?? "", reversePatch(patch));
  return before === false ? undefined : before;
}
