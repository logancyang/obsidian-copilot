import {
  emptyTaskState,
  isEmptyTaskState,
  parseTaskState,
  sidecarPathFor,
  stringifyTaskState,
  taskStateSignature,
  TASK_STATE_VERSION,
  type PersistedTaskState,
} from "./taskPersistence";

// These tests cover the pure half of the fix — the snapshot
// format, the sidecar path, and defensive parsing of untrusted note-adjacent JSON. The full
// live→snapshot→restore→identical-card round trip is proven in AgentSession.test.ts.
// https://github.com/logancyang/obsidian-copilot/issues/5044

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

describe("sidecarPathFor()", () => {
  it("replaces the .md extension with .tasks.json", () => {
    expect(sidecarPathFor("copilot/copilot-conversations/agent__chat-1.md")).toBe(
      "copilot/copilot-conversations/agent__chat-1.tasks.json"
    );
  });

  it("is case-insensitive on the extension and appends when there is none", () => {
    expect(sidecarPathFor("vault/Chat.MD")).toBe("vault/Chat.tasks.json");
    expect(sidecarPathFor("vault/noext")).toBe("vault/noext.tasks.json");
  });
});

describe("isEmptyTaskState()", () => {
  it("treats null, undefined, and an empty store as empty", () => {
    expect(isEmptyTaskState(null)).toBe(true);
    expect(isEmptyTaskState(undefined)).toBe(true);
    expect(isEmptyTaskState(emptyTaskState())).toBe(true);
  });

  it("is non-empty when there is a task or any content", () => {
    expect(isEmptyTaskState(sampleState())).toBe(false);
    expect(isEmptyTaskState({ version: 1, tasks: [], taskContent: { t: [] } })).toBe(false);
  });
});

describe("parseTaskState()", () => {
  it("round-trips a valid snapshot", () => {
    const state = sampleState();
    expect(parseTaskState(stringifyTaskState(state))).toEqual(state);
  });

  it("returns null for malformed JSON rather than throwing", () => {
    expect(parseTaskState("{not json")).toBeNull();
    expect(parseTaskState("")).toBeNull();
  });

  it("returns null for a future or missing version", () => {
    expect(parseTaskState(JSON.stringify({ ...sampleState(), version: 999 }))).toBeNull();
    expect(parseTaskState(JSON.stringify({ tasks: [], taskContent: {} }))).toBeNull();
  });

  it("returns null for a structurally wrong payload", () => {
    expect(parseTaskState(JSON.stringify({ version: 1, tasks: {}, taskContent: {} }))).toBeNull();
    expect(parseTaskState(JSON.stringify({ version: 1, tasks: [{}], taskContent: {} }))).toBeNull();
    expect(parseTaskState(JSON.stringify({ version: 1, tasks: [], taskContent: [] }))).toBeNull();
    expect(
      parseTaskState(JSON.stringify({ version: 1, tasks: [], taskContent: { t: "not an array" } }))
    ).toBeNull();
  });

  it("rejects an unknown task kind, an idless tool_call part, and duplicate tool-call ids", () => {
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
});

describe("taskStateSignature()", () => {
  it("is stable for the same state", () => {
    const state = sampleState();
    expect(taskStateSignature(state)).toBe(taskStateSignature(sampleState()));
  });

  it("changes when a task's status changes", () => {
    const before = sampleState();
    const after: PersistedTaskState = {
      ...before,
      tasks: [{ ...before.tasks[0], status: "stopped" }],
    };
    expect(taskStateSignature(after)).not.toBe(taskStateSignature(before));
  });

  it("changes when a task's transcript length changes", () => {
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
