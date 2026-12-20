import {
  emptyTaskState,
  isEmptyTaskState,
  MAX_SIDECAR_CHARS,
  parseTaskState,
  sidecarPathFor,
  stringifyTaskState,
  taskStateSignature,
  TASK_STATE_VERSION,
  type PersistedTaskState,
} from "./taskPersistence";
import type { AgentToolKind, CompactionStatus, CompactionTrigger } from "./types";

// These tests cover the pure half of the fix: the snapshot format, the sidecar path, and
// defensive parsing of untrusted note-adjacent JSON. The full round trip from a live
// session through snapshot and restore to identical cards is proven in AgentSession.test.ts.
// https://github.com/logancyang/obsidian-copilot/issues/5067

const sampleState = (): PersistedTaskState => ({
  version: TASK_STATE_VERSION,
  tasks: [
    {
      toolCallId: "tool-agent",
      kind: "subagent",
      taskId: "task-1",
      description: "Count words",
      status: "completed",
      summary: "13 words.",
    },
  ],
  taskContent: {
    "tool-agent": [
      {
        id: "m1",
        sender: "ai",
        timestamp: null,
        isVisible: true,
        message: "13 words.",
        parts: [{ kind: "text", text: "13 words." }],
      },
    ],
  },
});

describe("taskPersistence", () => {
  describe("sidecarPathFor()", () => {
    it("replaces the .md extension with .tasks.json, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      expect(sidecarPathFor("copilot/copilot-conversations/agent__chat-1.md")).toBe(
        "copilot/copilot-conversations/agent__chat-1.tasks.json"
      );
    });

    it("is case-insensitive on the extension and appends when there is none, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      expect(sidecarPathFor("vault/Chat.MD")).toBe("vault/Chat.tasks.json");
      expect(sidecarPathFor("vault/noext")).toBe("vault/noext.tasks.json");
    });
  });

  describe("emptyTaskState()", () => {
    it("returns the same frozen empty snapshot every time, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const first = emptyTaskState();
      expect(first).toBe(emptyTaskState());
      expect(Object.isFrozen(first)).toBe(true);
      expect(first.version).toBe(TASK_STATE_VERSION);
      expect(first.tasks).toEqual([]);
      expect(first.taskContent).toEqual({});
    });
  });

  describe("isEmptyTaskState()", () => {
    it("treats null, undefined, and an empty store as empty, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      expect(isEmptyTaskState(null)).toBe(true);
      expect(isEmptyTaskState(undefined)).toBe(true);
      expect(isEmptyTaskState(emptyTaskState())).toBe(true);
    });

    it("is non-empty when there is a task or any content, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      expect(isEmptyTaskState(sampleState())).toBe(false);
      expect(isEmptyTaskState({ version: 1, tasks: [], taskContent: { t: [] } })).toBe(false);
    });
  });

  describe("parseTaskState()", () => {
    it("round-trips a valid snapshot, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      expect(parseTaskState(stringifyTaskState(state))).toEqual(state);
    });

    it("returns null for malformed JSON rather than throwing, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      expect(parseTaskState("{not json")).toBeNull();
      expect(parseTaskState("")).toBeNull();
    });

    it("returns null for a future or missing version, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      expect(parseTaskState(JSON.stringify({ ...sampleState(), version: 999 }))).toBeNull();
      expect(parseTaskState(JSON.stringify({ tasks: [], taskContent: {} }))).toBeNull();
    });

    it("returns null for a structurally wrong payload, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      expect(parseTaskState(JSON.stringify({ version: 1, tasks: {}, taskContent: {} }))).toBeNull();
      expect(
        parseTaskState(JSON.stringify({ version: 1, tasks: [{}], taskContent: {} }))
      ).toBeNull();
      expect(parseTaskState(JSON.stringify({ version: 1, tasks: [], taskContent: [] }))).toBeNull();
      expect(
        parseTaskState(
          JSON.stringify({ version: 1, tasks: [], taskContent: { t: "not an array" } })
        )
      ).toBeNull();
    });

    it("rejects an unknown task kind, an idless tool_call part, and duplicate tool-call ids, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      expect(
        parseTaskState(JSON.stringify({ ...state, tasks: [{ ...state.tasks[0], kind: "wizard" }] }))
      ).toBeNull();
      expect(
        parseTaskState(
          JSON.stringify({
            ...state,
            taskContent: {
              "tool-agent": [
                {
                  ...state.taskContent["tool-agent"][0],
                  parts: [{ kind: "tool_call", title: "x", status: "completed" }],
                },
              ],
            },
          })
        )
      ).toBeNull();
      expect(
        parseTaskState(JSON.stringify({ ...state, tasks: [state.tasks[0], state.tasks[0]] }))
      ).toBeNull();
    });

    // Codex review found a completed subagent with summary: 123 and no persisted parts
    // passing validation: SubagentDetail synthesizes a transcript part from the summary
    // and buildAgentTrail crashes on it. Task metadata is validated like the parts: the
    // renderer-facing fields must be strings or absent, or the payload degrades to "no
    // task cards" like any other malformed data.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    it("rejects a snapshot whose renderer-facing task metadata is wrong-typed, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const withTask = (task: Record<string, unknown>): string =>
        JSON.stringify({ ...state, tasks: [{ ...state.tasks[0], ...task }] });

      expect(parseTaskState(withTask({ summary: 123 }))).toBeNull();
      expect(parseTaskState(withTask({ description: 123 }))).toBeNull();
      expect(parseTaskState(withTask({ taskId: 42 }))).toBeNull();
      expect(parseTaskState(withTask({ prompt: 42 }))).toBeNull();
      expect(parseTaskState(withTask({ subagentType: 42 }))).toBeNull();
      expect(parseTaskState(withTask({ command: 42 }))).toBeNull();
      expect(parseTaskState(withTask({ model: 42 }))).toBeNull();
      expect(parseTaskState(withTask({ outputFile: 42 }))).toBeNull();
      expect(parseTaskState(withTask({ description: undefined }))).toBeNull();
    });

    it("accepts every optional metadata field as a string, so the stricter parse does not over-reject, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const task = {
        ...state.tasks[0],
        prompt: "count the words",
        subagentType: "counter",
        model: "claude-x",
        outputFile: "out.txt",
      };
      expect(parseTaskState(JSON.stringify({ ...state, tasks: [task] }))).toEqual({
        ...state,
        tasks: [task],
      });
    });

    // Codex review found parts: [{ kind: "text", text: 123 }] passing validation and then
    // crashing a renderer that calls .trim() on the payload. Parts are now validated kind by
    // kind against the AgentMessagePart union: text/thought need a string text, tool_call a
    // string id/title and a known status, plan an entries array of string-content entries,
    // compaction a number startedAtMs and string id/status/trigger; an unknown kind is
    // rejected. A wrong-typed payload degrades to "no task cards" like any other malformed
    // data.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    it("rejects a wrong-typed payload in any part kind, including the reported text: 123 case, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const withParts = (parts: unknown[]): string =>
        JSON.stringify({
          ...state,
          taskContent: { "tool-agent": [{ ...state.taskContent["tool-agent"][0], parts }] },
        });

      expect(parseTaskState(withParts([{ kind: "text", text: 123 }]))).toBeNull();
      expect(parseTaskState(withParts([{ kind: "text" }]))).toBeNull();
      expect(parseTaskState(withParts([{ kind: "thought", text: { nested: true } }]))).toBeNull();
      expect(
        parseTaskState(withParts([{ kind: "tool_call", id: "t1", title: 7, status: "completed" }]))
      ).toBeNull();
      expect(
        parseTaskState(withParts([{ kind: "tool_call", id: "t1", title: "x", status: "exploded" }]))
      ).toBeNull();
      expect(parseTaskState(withParts([{ kind: "plan", entries: "not an array" }]))).toBeNull();
      expect(
        parseTaskState(withParts([{ kind: "plan", entries: [{ content: 5, priority: "high" }] }]))
      ).toBeNull();
      expect(
        parseTaskState(
          withParts([
            {
              kind: "compaction",
              startedAtMs: "now",
              id: "c1",
              status: "completed",
              trigger: "auto",
            },
          ])
        )
      ).toBeNull();
      expect(parseTaskState(withParts([{ kind: "wizard", text: "hi" }]))).toBeNull();
    });

    it("accepts one valid part of every kind, so the stricter parse does not over-reject, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const parts = [
        { kind: "text", text: "13 words." },
        { kind: "thought", text: "counting", startedAtMs: 1, durationMs: 2 },
        { kind: "tool_call", id: "t1", title: "Count", status: "completed" },
        { kind: "plan", entries: [{ content: "step", priority: "high", status: "pending" }] },
        {
          kind: "compaction",
          startedAtMs: 1,
          id: "c1",
          status: "completed",
          trigger: "auto",
        },
      ];

      const json = JSON.stringify({
        ...state,
        taskContent: { "tool-agent": [{ ...state.taskContent["tool-agent"][0], parts }] },
      });
      const parsed = parseTaskState(json);
      expect(parsed).not.toBeNull();
      expect(parsed?.taskContent["tool-agent"][0].parts).toEqual(parts);
    });

    // Codex review found fileChanges: [null] passing validation even with no parts: the
    // lossless loadMessages path preserves the array, SubagentDetail forwards it to
    // FilesChangedCard, and opening the restored task throws when the renderer reads
    // row.additions. The message-level fileChanges array is validated against the full
    // TurnFileChange contract (the writer always emits every field), so a malformed
    // sidecar degrades to "no task cards" rather than crashing the task view.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    it("rejects a malformed message-level fileChanges array, including the reported [null] case, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const message = state.taskContent["tool-agent"][0];
      const withFileChanges = (fileChanges: unknown): string =>
        JSON.stringify({
          ...state,
          taskContent: { "tool-agent": [{ ...message, fileChanges }] },
        });

      expect(parseTaskState(withFileChanges([null]))).toBeNull();
      expect(parseTaskState(withFileChanges("not an array"))).toBeNull();
      expect(
        parseTaskState(
          withFileChanges([
            { path: 7, status: "modified", before: null, after: null, additions: 1, deletions: 0 },
          ])
        )
      ).toBeNull();
      expect(
        parseTaskState(
          withFileChanges([
            {
              path: "a.md",
              status: "rewritten",
              before: null,
              after: null,
              additions: 1,
              deletions: 0,
            },
          ])
        )
      ).toBeNull();
      expect(
        parseTaskState(
          withFileChanges([
            {
              path: "a.md",
              status: "modified",
              before: 5,
              after: null,
              additions: 1,
              deletions: 0,
            },
          ])
        )
      ).toBeNull();
      expect(
        parseTaskState(
          withFileChanges([
            {
              path: "a.md",
              status: "modified",
              before: null,
              after: "x",
              additions: "1",
              deletions: 0,
            },
          ])
        )
      ).toBeNull();
      expect(
        parseTaskState(
          withFileChanges([
            { path: "a.md", status: "modified", before: null, after: null, additions: 1 },
          ])
        )
      ).toBeNull();
    });

    it("accepts a valid fileChanges array, so the stricter parse does not over-reject, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const message = state.taskContent["tool-agent"][0];
      const fileChanges = [
        { path: "a.md", status: "modified", before: "x", after: "y", additions: 1, deletions: 2 },
        { path: "b.md", status: "created", before: null, after: "z", additions: 3, deletions: 0 },
        { path: "c.md", status: "deleted", before: "w", after: null, additions: 0, deletions: 4 },
      ];
      const json = JSON.stringify({
        ...state,
        taskContent: { "tool-agent": [{ ...message, fileChanges }] },
      });
      expect(parseTaskState(json)).toEqual({
        ...state,
        taskContent: { "tool-agent": [{ ...message, fileChanges }] },
      });
    });

    // The same lossless path preserves a tool_call part's output and locations; ActionCard
    // maps over output entries and reads their fields, activityGroups reads location.path,
    // and diffTargetPaths reads output.type, so a null entry or a wrong-typed field would
    // crash the restored card. They are validated against the AgentToolCallOutput union and
    // the locations entry shape the writer (messageParts.ts) emits.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    it("rejects a malformed tool_call output or locations array, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const withToolCall = (part: Record<string, unknown>): string =>
        JSON.stringify({
          ...state,
          taskContent: {
            "tool-agent": [
              {
                ...state.taskContent["tool-agent"][0],
                parts: [{ kind: "tool_call", id: "t1", title: "x", status: "completed", ...part }],
              },
            ],
          },
        });

      expect(parseTaskState(withToolCall({ output: [null] }))).toBeNull();
      expect(parseTaskState(withToolCall({ output: "not an array" }))).toBeNull();
      expect(parseTaskState(withToolCall({ output: [{ type: "text", text: 7 }] }))).toBeNull();
      expect(
        parseTaskState(withToolCall({ output: [{ type: "screenshot", path: "a.png" }] }))
      ).toBeNull();
      expect(
        parseTaskState(
          withToolCall({ output: [{ type: "diff", path: 7, oldText: null, newText: "x" }] })
        )
      ).toBeNull();
      expect(
        parseTaskState(
          withToolCall({ output: [{ type: "diff", path: "a.md", oldText: 5, newText: "x" }] })
        )
      ).toBeNull();
      expect(parseTaskState(withToolCall({ locations: [null] }))).toBeNull();
      expect(parseTaskState(withToolCall({ locations: "not an array" }))).toBeNull();
      expect(parseTaskState(withToolCall({ locations: [{ path: 7 }] }))).toBeNull();
      expect(
        parseTaskState(withToolCall({ locations: [{ path: "a.md", line: null }] }))
      ).toBeNull();
    });

    it("accepts valid output and locations entries, so the stricter parse does not over-reject, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const part = {
        kind: "tool_call",
        id: "t1",
        title: "Count",
        status: "completed",
        output: [
          { type: "text", text: "13 words." },
          { type: "diff", path: "a.md", oldText: null, newText: "x" },
        ],
        locations: [{ path: "a.md", line: 3 }, { path: "b.md" }],
      };
      const json = JSON.stringify({
        ...state,
        taskContent: { "tool-agent": [{ ...state.taskContent["tool-agent"][0], parts: [part] }] },
      });
      const parsed = parseTaskState(json);
      expect(parsed).not.toBeNull();
      expect(parsed?.taskContent["tool-agent"][0].parts).toEqual([part]);
    });

    it("rejects tool_call payloads whose renderer-facing fields are wrong-typed, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const withToolCall = (part: Record<string, unknown>): string =>
        JSON.stringify({
          ...state,
          taskContent: {
            "tool-agent": [
              {
                ...state.taskContent["tool-agent"][0],
                parts: [{ kind: "tool_call", id: "t1", title: "x", status: "completed", ...part }],
              },
            ],
          },
        });

      expect(parseTaskState(withToolCall({ copilotTools: {} }))).toBeNull();
      expect(parseTaskState(withToolCall({ copilotTools: { calls: "not an array" } }))).toBeNull();
      expect(parseTaskState(withToolCall({ copilotTools: { calls: [null] } }))).toBeNull();
      expect(parseTaskState(withToolCall({ copilotTools: { calls: [{ name: 7 }] } }))).toBeNull();
      expect(parseTaskState(withToolCall({ copilotTools: { wrapper: 7, calls: [] } }))).toBeNull();
      expect(parseTaskState(withToolCall({ vendorToolName: 7 }))).toBeNull();
      expect(parseTaskState(withToolCall({ userResponse: { answer: "x" } }))).toBeNull();
      expect(parseTaskState(withToolCall({ progress: 7 }))).toBeNull();
      expect(parseTaskState(withToolCall({ progress: { description: 7 } }))).toBeNull();
    });

    it("rejects a tool_call entry that lacks the args-or-code discriminator the cards read, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const withToolCall = (part: Record<string, unknown>): string =>
        JSON.stringify({
          ...state,
          taskContent: {
            "tool-agent": [
              {
                ...state.taskContent["tool-agent"][0],
                parts: [{ kind: "tool_call", id: "t1", title: "x", status: "completed", ...part }],
              },
            ],
          },
        });

      // The cards read call.args even when a code is present, so a null args
      // and an entry with neither key both crash the card instead of
      // degrading to "no task cards".
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      expect(
        parseTaskState(withToolCall({ copilotTools: { calls: [{ name: "search" }] } }))
      ).toBeNull();
      expect(
        parseTaskState(withToolCall({ copilotTools: { calls: [{ name: "search", args: null }] } }))
      ).toBeNull();
      expect(
        parseTaskState(
          withToolCall({ copilotTools: { calls: [{ name: "search", code: "x", args: null }] } })
        )
      ).toBeNull();
    });

    it("accepts a tool_call entry that carries code instead of args, so the discriminator check does not over-reject, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const part = {
        kind: "tool_call",
        id: "t1",
        title: "Count",
        status: "completed",
        copilotTools: {
          calls: [{ name: "search", code: 'tools["obsidian-copilot"].search({});' }],
        },
      };
      const json = JSON.stringify({
        ...state,
        taskContent: { "tool-agent": [{ ...state.taskContent["tool-agent"][0], parts: [part] }] },
      });
      const parsed = parseTaskState(json);
      expect(parsed).not.toBeNull();
      expect(parsed?.taskContent["tool-agent"][0].parts).toEqual([part]);
    });

    it("rejects a tool_call whose toolKind names something outside the union the card's tables are keyed by, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const withToolCall = (part: Record<string, unknown>): string =>
        JSON.stringify({
          ...state,
          taskContent: {
            "tool-agent": [
              {
                ...state.taskContent["tool-agent"][0],
                parts: [{ kind: "tool_call", id: "t1", title: "x", status: "completed", ...part }],
              },
            ],
          },
        });

      // The summary and icon tables are plain objects: a kind outside AgentToolKind such as
      // "constructor" resolves to an inherited Object member through them, and the card
      // would call a method on that member and crash instead of degrading to "no task cards".
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      expect(parseTaskState(withToolCall({ toolKind: "constructor" }))).toBeNull();
      expect(parseTaskState(withToolCall({ toolKind: "toString" }))).toBeNull();
      expect(parseTaskState(withToolCall({ toolKind: "__proto__" }))).toBeNull();
      expect(parseTaskState(withToolCall({ toolKind: "reads" }))).toBeNull();
      expect(parseTaskState(withToolCall({ toolKind: 7 }))).toBeNull();
    });

    it("accepts every tool kind the union declares, so the union check does not over-reject, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const kinds: AgentToolKind[] = [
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
      for (const kind of kinds) {
        const part = {
          kind: "tool_call",
          id: "t1",
          title: "Count",
          status: "completed",
          toolKind: kind,
        };
        const parsed = parseTaskState(
          JSON.stringify({
            ...state,
            taskContent: {
              "tool-agent": [{ ...state.taskContent["tool-agent"][0], parts: [part] }],
            },
          })
        );
        expect(parsed).not.toBeNull();
        expect(parsed?.taskContent["tool-agent"][0].parts).toEqual([part]);
      }
    });

    it("rejects a compaction status or trigger outside its closed union, including inherited-member keys, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const withCompaction = (part: Record<string, unknown>): string =>
        JSON.stringify({
          ...state,
          taskContent: {
            "tool-agent": [
              {
                ...state.taskContent["tool-agent"][0],
                parts: [{ kind: "compaction", startedAtMs: 1, id: "c1", ...part }],
              },
            ],
          },
        });

      // The running row's label table is a plain object keyed by the trigger union: a
      // trigger outside it resolves an inherited member ("__proto__" and friends), and the
      // row hands that object to React as its label and crashes the task view. The row's
      // status switch has no default either, so a status outside the union makes the row
      // render nothing, which React throws on.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      expect(
        parseTaskState(withCompaction({ status: "in_progress", trigger: "__proto__" }))
      ).toBeNull();
      expect(
        parseTaskState(withCompaction({ status: "in_progress", trigger: "constructor" }))
      ).toBeNull();
      expect(
        parseTaskState(withCompaction({ status: "in_progress", trigger: "toString" }))
      ).toBeNull();
      expect(
        parseTaskState(withCompaction({ status: "in_progress", trigger: "manual-ish" }))
      ).toBeNull();
      expect(parseTaskState(withCompaction({ status: "in_progress", trigger: 7 }))).toBeNull();
      expect(parseTaskState(withCompaction({ status: "exploded", trigger: "manual" }))).toBeNull();
      // "pending" is a tool status, not a compaction status: the unions are checked per kind.
      // https://github.com/logancyang/obsidian-copilot/issues/5067
      expect(parseTaskState(withCompaction({ status: "pending", trigger: "auto" }))).toBeNull();
      expect(parseTaskState(withCompaction({ status: 7, trigger: "auto" }))).toBeNull();
    });

    it("accepts every compaction status and trigger the unions declare, so the union check does not over-reject, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const statuses: CompactionStatus[] = [
        "in_progress",
        "completed",
        "failed",
        "cancelled",
        "skipped",
      ];
      const triggers: CompactionTrigger[] = ["manual", "auto"];
      for (const status of statuses) {
        for (const trigger of triggers) {
          const part = { kind: "compaction", startedAtMs: 1, id: "c1", status, trigger };
          const parsed = parseTaskState(
            JSON.stringify({
              ...state,
              taskContent: {
                "tool-agent": [{ ...state.taskContent["tool-agent"][0], parts: [part] }],
              },
            })
          );
          expect(parsed).not.toBeNull();
          expect(parsed?.taskContent["tool-agent"][0].parts).toEqual([part]);
        }
      }
    });

    it("accepts the writer's tool_call fields, so the stricter parse does not over-reject, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const part = {
        kind: "tool_call",
        id: "t1",
        title: "Count",
        status: "completed",
        vendorToolName: "Bash",
        userResponse: "Working on it",
        copilotTools: { wrapper: "relay", calls: [{ name: "search", args: { query: "x" } }] },
        progress: { description: "Scanning", toolUses: 2, durationMs: 1500, toolName: "Bash" },
      };
      const json = JSON.stringify({
        ...state,
        taskContent: { "tool-agent": [{ ...state.taskContent["tool-agent"][0], parts: [part] }] },
      });
      const parsed = parseTaskState(json);
      expect(parsed).not.toBeNull();
      expect(parsed?.taskContent["tool-agent"][0].parts).toEqual([part]);
    });

    // The fixture is oversized but otherwise valid: without the size guard the parse would
    // succeed, so the refusal proves the guard and not the JSON parse.
    // https://github.com/logancyang/obsidian-copilot/issues/5067
    it("refuses an oversized but otherwise valid payload, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const oversized = JSON.stringify({
        version: TASK_STATE_VERSION,
        tasks: [],
        taskContent: {
          "tool-agent": [
            {
              id: "m1",
              sender: "ai",
              timestamp: null,
              isVisible: true,
              message: "x".repeat(MAX_SIDECAR_CHARS + 1),
              parts: [],
            },
          ],
        },
      });

      expect(oversized.length).toBeGreaterThan(MAX_SIDECAR_CHARS);
      expect(parseTaskState(oversized)).toBeNull();
    });
  });

  describe("stringifyTaskState()", () => {
    it("serializes a snapshot to JSON that parses back to an equal snapshot, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      const json = stringifyTaskState(state);
      expect(json).toBe(JSON.stringify(state));
      expect(parseTaskState(json)).toEqual(state);
    });
  });

  describe("taskStateSignature()", () => {
    it("is stable for the same state, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const state = sampleState();
      expect(taskStateSignature(state)).toBe(taskStateSignature(sampleState()));
    });

    it("changes when a task's status changes, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const before = sampleState();
      const after: PersistedTaskState = {
        ...before,
        tasks: [{ ...before.tasks[0], status: "stopped" }],
      };
      expect(taskStateSignature(after)).not.toBe(taskStateSignature(before));
    });

    it("changes when a task's transcript length changes, for https://github.com/logancyang/obsidian-copilot/issues/5067", () => {
      const before = sampleState();
      const after: PersistedTaskState = {
        ...before,
        taskContent: {
          "tool-agent": [
            ...before.taskContent["tool-agent"],
            { ...before.taskContent["tool-agent"][0], id: "m2" },
          ],
        },
      };
      expect(taskStateSignature(after)).not.toBe(taskStateSignature(before));
    });
  });
});
