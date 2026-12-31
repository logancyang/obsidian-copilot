import type { HostedTool } from "@/agentMode/session/copilotMcpServer";
import {
  AI_PATTERNS,
  patternName,
  smellOf,
  type Lang,
  type PatternKey,
} from "@/slopCheck/ui/patterns";
import {
  FAILURES,
  type SlopCheckFailure,
  type SlopCheckState,
  type SlopReading,
} from "@/slopCheck/ui/slopCheckState";

export const READ_SLOP_MARKS_TOOL_NAME = "read_slop_marks";

// Codex cuts the middle out of any MCP output over about 40,000 UTF-8 bytes, so a note with more marks than fit is read in parts.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const MAX_MARKS_BYTES = 28_000;
// One beat can run through a whole note, so an agent gets its start and reads the rest in the note.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
const MAX_MARK_LENGTH = 2_000;

const HOW_TO_EDIT =
  "Rewrite a mark's text in the note itself with your file tools. Keep the facts, the meaning, the language and the writer's voice, leave unmarked sentences alone, and don't trade one type for another. Marks are suggestions, because people use these patterns too, so a sentence that earns its place can stay. Call this tool again after editing to see the new score.";

const NOT_NOW: Record<"nothingToCheck" | "otherLanguage" | "checking", string> = {
  nothingToCheck: "This note has no sentences to check yet.",
  otherLanguage:
    "The AI slop check reads English and Chinese, and this note is mostly in another language. Tell the user.",
  checking: "The note changed while it was being checked. Call this tool again.",
};

export interface CheckedNote {
  path: string;
  markdown: string;
  state: SlopCheckState;
  openedId?: string;
}

export interface CheckedNotes {
  readChecked: (path?: string) => Promise<CheckedNote | null>;
  checkedPaths: () => readonly string[];
}

const typeOf = (pattern: PatternKey, lang: Lang) => {
  const { meaning, fix, points } = AI_PATTERNS[pattern];
  return { name: patternName(pattern, lang), smell: points[lang], why: meaning, try: fix };
};

const failureText = (failure: SlopCheckFailure) =>
  `The AI slop check failed: ${FAILURES[failure]} Tell the user.`;

function describe(
  { path, markdown, openedId }: CheckedNote,
  { lang, score, marks, unmarked, dismissed }: SlopReading,
  skip: number
) {
  let line = 1;
  let at = 0;
  let bytes = 0;
  const shown = marks
    .map(({ id, from, to, pattern, strength }) => {
      for (; at < from; at++) if (markdown[at] === "\n") line++;
      const text = markdown.slice(from, to);
      const lastLine = line + text.split("\n").length - 1;
      return {
        line,
        ...(lastLine > line && { last_line: lastLine }),
        text: text.slice(0, MAX_MARK_LENGTH),
        ...(text.length > MAX_MARK_LENGTH && { text_continues_in_note: true }),
        type: pattern,
        strength,
        ...(id === openedId && { opened_by_user: true }),
      };
    })
    .slice(skip)
    .filter((mark) => (bytes += new Blob([JSON.stringify(mark)]).size) <= MAX_MARKS_BYTES);
  const next = skip + shown.length;
  const types = [...new Set(shown.map(({ type }) => type))];
  return {
    note: path,
    slop_score: score,
    slop_score_means: `${smellOf(score)}, on a scale from 0 (fresh) to 100 (strong smell)`,
    marks_in_note: marks.length,
    marks: shown,
    ...(next < marks.length && { read_the_rest_with_skip: next }),
    types: Object.fromEntries(types.map((type) => [type, typeOf(type, lang)])),
    in_the_score_but_too_faint_to_mark: unmarked.map((type) => patternName(type, lang)),
    marks_dismissed_by_user: dismissed,
    how_to_edit: HOW_TO_EDIT,
  };
}

export function createReadSlopMarksTool(notes: CheckedNotes): HostedTool {
  return {
    definition: {
      name: READ_SLOP_MARKS_TOOL_NAME,
      description:
        "Read what the AI slop check marked in a note: its slop score, and each marked sentence word for word with its line, its type, how strongly it smells and how to fix it. AI slop is text that sounds like nobody meant it. Use it when the user asks about the marks or the score, or wants a note to sound less like AI. It works on notes the user has the check on for, and reads the saved file, so your own edits count at once.",
      inputSchema: {
        type: "object",
        properties: {
          path: {
            type: "string",
            description:
              "Path of the note. Leave it out for the note the AI slop check panel shows.",
          },
          skip: {
            type: "integer",
            minimum: 0,
            description: "How many marks to skip, for a note with too many to return at once.",
          },
        },
      },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      // Claude Code defers MCP tools behind tool search, hiding the description that says when to call it.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
      _meta: { "anthropic/alwaysLoad": true },
    } as HostedTool["definition"],
    turnedOffText:
      "The AI slop check is a preview for Copilot Supporters, and this user's license doesn't include it. Tell the user; don't call this tool again.",
    promptHint:
      "When the user asks about AI slop, the slop score or the marked sentences in a note, or wants a note to sound less like AI, read the marks with read_slop_marks from obsidian-copilot.",
    call: async (args) => {
      const { path, skip } = (args ?? {}) as Record<string, unknown>;
      const answer = (text: string) => ({ text, isError: false });
      const note = await notes.readChecked(typeof path === "string" && path ? path : undefined);
      if (!note) {
        const checked = notes.checkedPaths();
        // A note's sentences go to another company to be checked, so only the user turns the check on.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1185
        return answer(
          `The AI slop check isn't on for this note, and only the user can turn it on. Ask them to open the note and click "Check for AI slop" at the top of it, then call this tool again.${
            checked.length > 0 ? ` It is on for: ${checked.join(", ")}` : ""
          }`
        );
      }
      const { state } = note;
      if (state.kind === "failed") return answer(failureText(state.failure));
      if (state.kind !== "ready") return answer(NOT_NOW[state.kind]);
      if (state.recheck === "running") return answer(NOT_NOW.checking);
      if (state.recheck !== "none") return answer(failureText(state.recheck));
      const reading = describe(note, state.reading, typeof skip === "number" ? skip : 0);
      return answer(JSON.stringify(reading, null, 1));
    },
  };
}
