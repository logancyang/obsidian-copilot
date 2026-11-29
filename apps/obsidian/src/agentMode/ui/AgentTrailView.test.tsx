import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppContext } from "@/context";
import { AgentTrail } from "@/agentMode/ui/AgentTrailView";
import { formatMessageClock } from "@/lib/messageTime";
import type { AgentMessagePart, TurnFileChange } from "@/agentMode/session/types";
import { miyoSearchCall } from "@/miyo/agentMode/testing/miyoSearchCall";
import { excalidrawToolCall } from "@/excalidraw/agentMode/testing/excalidrawToolCall";
import { AgentTasksProvider } from "@/agentMode/ui/AgentTasksContext";
import { makeCommandTask, makeTask } from "@/agentMode/ui/testing/taskFixtures";
import { ToolCardKindsContext } from "@/agentMode/ui/toolCardKinds";
import type { ToolCardKind } from "@/agentMode/ui/activityGroups";
import { TOOL_CARD_KINDS } from "@/agentMode/toolCardKindOrder";

jest.mock("@/agentMode/ui/AgentMarkdownText", () => ({
  AgentMarkdownText: ({
    text,
    miyoPaths,
    streaming,
  }: {
    text: string;
    miyoPaths?: string[];
    streaming?: boolean;
  }) => (
    <div data-testid="agent-md" data-streaming={streaming} data-miyo-paths={miyoPaths?.join("|")}>
      {text}
    </div>
  ),
}));

jest.mock("@/utils", () => ({
  cleanMessageForCopy: (s: string) => s.trim(),
  insertAtCursor: jest.fn(),
}));

jest.mock("obsidian", () => {
  class MarkdownView {}
  return {
    Keymap: jest.requireActual<typeof import("obsidian")>("obsidian").Keymap,
    MarkdownView,
    Component: class {
      load() {}
      unload() {}
      register() {}
    },
    App: class {},
    Modal: class {},
    FileSystemAdapter: class {},
    WorkspaceLeaf: class {},
    Notice: class {},
    Platform: { isMobile: false },
  };
});

const { insertAtCursor } = jest.requireMock<{ insertAtCursor: jest.Mock }>("@/utils");

const SENT_AT = new Date(2026, 7, 7, 20, 31, 10).getTime();
const SENT_CLOCK = formatMessageClock(SENT_AT);

const text = (value: string): AgentMessagePart => ({ kind: "text", text: value });

function makeApp() {
  return { workspace: { getActiveFile: jest.fn(() => null) } } as never;
}

type TrailProps = Partial<React.ComponentProps<typeof AgentTrail>>;
type TrailApp = React.ComponentProps<typeof AgentTrail>["app"];

function trailElement(app: TrailApp, props: TrailProps) {
  return (
    <AppContext.Provider value={app}>
      <TooltipProvider>
        <ToolCardKindsContext.Provider value={TOOL_CARD_KINDS}>
          <AgentTrail
            parts={[text("The final answer.  ")]}
            isStreaming={false}
            turnStopReason="end_turn"
            app={app}
            {...props}
          />
        </ToolCardKindsContext.Provider>
      </TooltipProvider>
    </AppContext.Provider>
  );
}

function renderTrail(props: TrailProps = {}) {
  const app = props.app ?? makeApp();
  const result = render(trailElement(app, props));
  return {
    ...result,
    app,
    rerenderTrail: (next: TrailProps) => result.rerender(trailElement(app, next)),
  };
}

type ToolCallPart = Extract<AgentMessagePart, { kind: "tool_call" }>;

function toolCall(id: string, overrides: Partial<ToolCallPart> = {}): ToolCallPart {
  return { kind: "tool_call", id, title: id, status: "completed", ...overrides };
}

const READ_A = toolCall("r1", {
  vendorToolName: "Read",
  locations: [{ path: "notes/a.md" }],
});
const READ_B = toolCall("r2", {
  vendorToolName: "Read",
  locations: [{ path: "notes/b.md" }],
});
const LINT = toolCall("b1", {
  vendorToolName: "Bash",
  input: { command: "npm run lint" },
});

describe("AgentTrail", () => {
  it("draws each tool call with the card kind its provider hands it, passing the trail's extras to the kind (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", () => {
    const app = makeApp();
    const NOTE_CARD: ToolCardKind<{ label: string }> = {
      place: (part) => (part.vendorToolName === "note_tool" ? { joinKey: null } : null),
      render: ([part], { extras }) => <p>{`${extras?.label ?? "no label"}: ${part.id}`}</p>,
    };
    render(
      <AppContext.Provider value={app}>
        <ToolCardKindsContext.Provider value={[NOTE_CARD]}>
          <AgentTrail
            parts={[toolCall("n1", { vendorToolName: "note_tool" }), text("Done.")]}
            isStreaming
            app={app}
            extras={{ label: "Note card" }}
          />
        </ToolCardKindsContext.Provider>
      </AppContext.Provider>
    );

    expect(screen.getByText("Note card: n1")).toBeTruthy();
  });

  it("throws, naming the missing provider, when it places a tool call with no card kinds provided, instead of showing every call as a plain row (https://github.com/Brevilabs/obsidian-copilot-private/issues/995)", () => {
    const app = makeApp();
    const reactErrorLog = jest.spyOn(console, "error").mockImplementation(() => {});

    expect(() =>
      render(
        <AppContext.Provider value={app}>
          <AgentTrail parts={[READ_A, text("Done.")]} isStreaming={false} app={app} />
        </AppContext.Provider>
      )
    ).toThrow("ToolCardKindsContext.Provider");
    reactErrorLog.mockRestore();
  });

  it("ends the live text lifecycle when the turn stops (https://github.com/Brevilabs/obsidian-copilot-private/issues/883)", () => {
    const parts = [text("Earlier"), text("Arriving")];
    const view = renderTrail({ parts, isStreaming: true });
    const live = screen.getAllByTestId("agent-md");
    expect(live[live.length - 1].getAttribute("data-streaming")).toBe("true");
    view.rerenderTrail({ parts, isStreaming: false });
    expect(
      screen.getAllByTestId("agent-md").every((el) => el.getAttribute("data-streaming") === "false")
    ).toBe(true);
  });
  let writeText: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    (window as unknown as { activeDocument: Document }).activeDocument = window.document;
    writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
  });

  it("renders both buttons under a completed message and wires each to the cleaned final text", () => {
    const { app } = renderTrail();

    expect(screen.getByTitle("Copy")).toBeTruthy();
    expect(screen.getByTitle("Insert / Replace at cursor")).toBeTruthy();

    fireEvent.click(screen.getByTitle("Copy"));
    expect(writeText).toHaveBeenCalledWith("The final answer.");

    fireEvent.click(screen.getByTitle("Insert / Replace at cursor"));
    expect(insertAtCursor).toHaveBeenCalledWith(app, "The final answer.");
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/971 copies and inserts the whole response's text when the reply ends a response", () => {
    const { app } = renderTrail({
      parts: [text("Maya found one wrong year.")],
      responseText: "I asked Maya.\n\nMaya found one wrong year.",
    });

    fireEvent.click(screen.getByTitle("Copy"));
    expect(writeText).toHaveBeenCalledWith("I asked Maya.\n\nMaya found one wrong year.");

    fireEvent.click(screen.getByTitle("Insert / Replace at cursor"));
    expect(insertAtCursor).toHaveBeenCalledWith(app, "I asked Maya.\n\nMaya found one wrong year.");
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/971 renders no row under a reply inside a response, whose row sits at the response's end", () => {
    renderTrail({ hideFooter: true, turnDurationMs: 12_000, timestampMs: SENT_AT });

    expect(screen.queryByTitle("Copy")).toBeNull();
    expect(screen.queryByText("Worked for")).toBeNull();
    expect(screen.queryByText(SENT_CLOCK)).toBeNull();
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/908 shows Continue from here in a new chat beside Copy only when the chat offers it, and runs it on click", () => {
    const onContinue = jest.fn();
    const view = renderTrail();
    expect(screen.queryByTitle("Continue from here in a new chat")).toBeNull();

    view.rerenderTrail({ onContinue });
    fireEvent.click(screen.getByTitle("Continue from here in a new chat"));

    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  const EDITED_NOTE: TurnFileChange = {
    path: "notes/diff-demo/alpha.md",
    status: "modified",
    before: "before",
    after: "after",
    additions: 3,
    deletions: 1,
  };

  it("shows the one file a finished turn changed as a single unheaded card", () => {
    renderTrail({ fileChanges: [EDITED_NOTE] });

    expect(screen.queryByText(/Files changed/)).toBeNull();
    expect(screen.getByRole("button", { name: /alpha\.md/ })).toBeTruthy();
  });

  it("lists the files under a Files changed header when a finished turn changed several", () => {
    renderTrail({
      fileChanges: [EDITED_NOTE, { ...EDITED_NOTE, path: "notes/diff-demo/beta.md" }],
    });

    expect(screen.getByText("Files changed (2)")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /\.md/ })).toHaveLength(2);
  });

  it("hands the clicked file to the caller so it can open the diff", () => {
    const onOpenFileChange = jest.fn();
    renderTrail({ fileChanges: [EDITED_NOTE], onOpenFileChange });

    fireEvent.click(screen.getByRole("button", { name: /alpha\.md/ }));

    expect(onOpenFileChange).toHaveBeenCalledWith(EDITED_NOTE);
  });

  it("withholds the changed-files card until the turn has stopped", () => {
    renderTrail({ isStreaming: true, turnStopReason: undefined, fileChanges: [EDITED_NOTE] });

    expect(screen.queryByText(/Files changed/)).toBeNull();
  });

  it("shows no changed-files card when the turn changed nothing", () => {
    renderTrail({ fileChanges: [] });
    expect(screen.queryByText(/Files changed/)).toBeNull();

    renderTrail({ fileChanges: undefined });
    expect(screen.queryByText(/Files changed/)).toBeNull();
  });

  it("renders neither button while the message is still streaming", () => {
    renderTrail({ isStreaming: true, turnStopReason: undefined });
    expect(screen.queryByTitle("Copy")).toBeNull();
    expect(screen.queryByTitle("Insert / Replace at cursor")).toBeNull();
  });

  it("shows the running duration instead of the timestamp while streaming", () => {
    renderTrail({
      isStreaming: true,
      turnStopReason: undefined,
      turnStartedAtMs: Date.now() - 24_000,
      timestampMs: SENT_AT,
    });

    expect(screen.getByText("Worked for")).toBeTruthy();
    expect(screen.queryByText(SENT_CLOCK)).toBeNull();
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/971 renders no row for a cancelled turn without a duration, since a row of only a hidden time would leave a blank line", () => {
    renderTrail({ turnStopReason: "cancelled", timestampMs: SENT_AT });
    expect(screen.queryByTitle("Copy")).toBeNull();
    expect(screen.queryByTitle("Insert / Replace at cursor")).toBeNull();
    expect(screen.queryByText(SENT_CLOCK)).toBeNull();
  });

  it("renders neither button when the turn produced no trailing prose", () => {
    renderTrail({ parts: [{ kind: "tool_call", id: "t1", title: "Read", status: "completed" }] });
    expect(screen.queryByTitle("Copy")).toBeNull();
    expect(screen.queryByTitle("Insert / Replace at cursor")).toBeNull();
  });

  it("shows the timestamp with response controls when a completed duration is unavailable", () => {
    renderTrail({ timestampMs: SENT_AT });

    expect(screen.getByText(SENT_CLOCK)).toBeTruthy();
    expect(screen.getByTitle("Copy")).toBeTruthy();
    expect(screen.queryByText("Worked for")).toBeNull();
  });

  it("keeps research inline while showing a non-collapsible completed duration", () => {
    renderTrail({
      parts: [
        { kind: "tool_call", id: "t1", title: "Search vault", status: "completed" },
        text("The final answer."),
      ],
      turnStopReason: "end_turn",
      turnDurationMs: 138_000,
      timestampMs: SENT_AT,
    });

    expect(screen.getByText("Worked for")).toBeTruthy();
    expect(screen.getByText("2m 18s")).toBeTruthy();
    expect(screen.queryByText(SENT_CLOCK)).toBeNull();
    expect(screen.queryByRole("button", { name: /Worked for/i })).toBeNull();
    const footer = screen.getByText("Worked for").closest(".tw-justify-between");
    expect(footer?.classList.contains("tw-items-center")).toBe(true);
    expect(footer?.contains(screen.getByTitle("Copy"))).toBe(true);
    expect(footer?.contains(screen.getByTitle("Insert / Replace at cursor"))).toBe(true);
    expect(screen.getByText("The final answer.")).toBeTruthy();
    expect(screen.getByText("Search vault")).toBeTruthy();
  });

  const compaction = (
    overrides: Partial<Extract<AgentMessagePart, { kind: "compaction" }>> = {}
  ): AgentMessagePart => ({
    kind: "compaction",
    id: "c1",
    status: "completed",
    trigger: "manual",
    startedAtMs: 0,
    ...overrides,
  });

  it("renders a compaction row in line with the surrounding answer", () => {
    renderTrail({ parts: [text("Before."), compaction(), text("After.")] });

    expect(screen.getByText("Context compacted")).toBeTruthy();
    expect(screen.getAllByTestId("agent-md").map((el) => el.textContent)).toEqual([
      "Before.",
      "After.",
    ]);
  });

  it("keeps the Worked for line and copy actions on a reply that also holds an answer", () => {
    renderTrail({
      parts: [compaction({ trigger: "auto" }), text("The final answer.")],
      turnDurationMs: 138_000,
    });

    expect(screen.getByText("Worked for")).toBeTruthy();
    expect(screen.getByTitle("Copy")).toBeTruthy();
  });

  it.each([
    { scenario: "only a compaction", parts: [compaction()] },
    {
      scenario: "a compaction beside a hidden ToolSearch call and blank text",
      parts: [
        compaction(),
        {
          kind: "tool_call",
          id: "ts1",
          title: "ToolSearch",
          status: "completed",
          vendorToolName: "ToolSearch",
        },
        text("  "),
      ] satisfies AgentMessagePart[],
    },
  ])(
    "https://github.com/Brevilabs/obsidian-copilot-private/issues/633 hides Worked for and the copy action on a completed reply that renders $scenario",
    ({ parts }) => {
      renderTrail({
        parts,
        turnDurationMs: 138_000,
        timestampMs: SENT_AT,
      });

      expect(screen.getByText("Context compacted")).toBeTruthy();
      expect(screen.queryByText("Worked for")).toBeNull();
      expect(screen.queryByTitle("Copy")).toBeNull();
      expect(screen.queryByText(SENT_CLOCK)).toBeNull();
    }
  );

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/633 restores Worked for and the copy action once an answer streams into the same parts list after a compaction", () => {
    const parts: AgentMessagePart[] = [compaction({ trigger: "auto" })];
    const { rerenderTrail } = renderTrail({ parts, turnDurationMs: 138_000 });
    expect(screen.queryByTitle("Copy")).toBeNull();

    parts.push(text("The final answer."));
    rerenderTrail({ parts, turnDurationMs: 138_000 });

    expect(screen.getByText("Worked for")).toBeTruthy();
    expect(screen.getByTitle("Copy")).toBeTruthy();
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/633 shows only the compaction's own elapsed time while a compaction-only reply is running", () => {
    renderTrail({
      parts: [compaction({ status: "in_progress", startedAtMs: Date.now() - 5_000 })],
      isStreaming: true,
      turnStopReason: undefined,
      turnStartedAtMs: Date.now() - 5_000,
    });

    expect(screen.getByRole("status").textContent).toBe("Compacting conversation…");
    expect(screen.queryByText("Worked for")).toBeNull();
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/633 shows a failed turn's error under a reply that holds parts but no answer text", () => {
    renderTrail({
      parts: [compaction()],
      errorText: "**Error:** stream error",
      turnDurationMs: 4_000,
    });

    expect(screen.getByText("Context compacted")).toBeTruthy();
    expect(screen.getByTestId("agent-md").textContent).toBe("**Error:** stream error");
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/633 leaves a reply that has answer text alone, since its error text would repeat the answer", () => {
    renderTrail({
      parts: [text("Partial answer."), compaction()],
      errorText: "Partial answer.\n\n**Error:** stream error",
    });

    expect(screen.getAllByTestId("agent-md").map((el) => el.textContent)).toEqual([
      "Partial answer.",
    ]);
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/739 says the turn stopped at the output limit under a reply that already has answer text, rendering the answer once", () => {
    renderTrail({
      parts: [
        text("I'll load the meeting note skill first."),
        toolCall("w1", { status: "failed" }),
      ],
      turnStopReason: "max_tokens",
    });

    expect(screen.getAllByTestId("agent-md").map((el) => el.textContent)).toEqual([
      "I'll load the meeting note skill first.",
      "**Stopped early:** the model hit its output limit, so its last step may not have run. Send another message to continue.",
    ]);
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/739 says why the turn stopped at the agent's step limit or a safety stop", () => {
    const { rerenderTrail } = renderTrail({ turnStopReason: "max_turn_requests" });
    expect(screen.getAllByTestId("agent-md")[1].textContent).toBe(
      "**Stopped early:** the agent hit its step limit, so its last step may not have run. Send another message to continue."
    );

    rerenderTrail({ turnStopReason: "refusal" });
    expect(screen.getAllByTestId("agent-md")[1].textContent).toBe(
      "**Stopped early:** the model's safety system stopped it, so its last step may not have run. Send another message to continue."
    );
  });

  it("https://github.com/Brevilabs/obsidian-copilot-private/issues/739 shows no stop notice for a reply that ended normally or was cancelled", () => {
    const { rerenderTrail } = renderTrail({ turnStopReason: "end_turn" });
    expect(screen.getAllByTestId("agent-md")).toHaveLength(1);

    rerenderTrail({ turnStopReason: "cancelled" });
    expect(screen.getAllByTestId("agent-md")).toHaveLength(1);
  });

  it("https://github.com/logancyang/obsidian-copilot/issues/4062 says the reply ended after a declined permission, so a reply the agent cancelled does not look frozen", () => {
    renderTrail({
      parts: [text("I'll ask before running it."), toolCall("x1", { status: "failed" })],
      turnStopReason: "cancelled",
      agentCancelCause: "permission_declined",
    });

    expect(screen.getAllByTestId("agent-md").map((el) => el.textContent)).toEqual([
      "I'll ask before running it.",
      "**Stopped:** the reply ended after you declined a permission. Send a message to say what to do next.",
    ]);
  });

  it("https://github.com/logancyang/obsidian-copilot/issues/4062 says only that the reply ended when no permission was declined, even before any text or tool activity", () => {
    renderTrail({ parts: [], turnStopReason: "cancelled", agentCancelCause: "unspecified" });

    expect(screen.getAllByTestId("agent-md").map((el) => el.textContent)).toEqual([
      "**Stopped:** the reply ended early. Send a message to continue.",
    ]);
  });

  it("uses one aligned folding header for reasoning and every tool-card family", () => {
    const { container } = renderTrail({
      parts: [
        { kind: "thought", text: "Inspect the trail first." },
        text("Reasoning complete."),
        { ...READ_A, output: [{ type: "text", text: "file contents" }] },
        text("Single tool complete."),
        READ_B,
        LINT,
        text("Grouped tools complete."),
        toolCall("task1", {
          vendorToolName: "Task",
          input: { subagent_type: "Explore", description: "Check nested cards" },
        }),
        { ...READ_A, id: "nested-read", parentToolCallId: "task1" },
      ],
    });

    const headers = [...container.querySelectorAll("[data-agent-activity-card-header]")];
    expect(headers).toHaveLength(4);
    expect(headers.every((header) => header.classList.contains("tw-pl-1"))).toBe(true);
    expect(headers.every((header) => header.getAttribute("aria-expanded") === "false")).toBe(true);
    expect(container.querySelectorAll(".lucide-chevron-right")).toHaveLength(4);
  });

  it("shows progress on a childless background subagent card", () => {
    renderTrail({
      parts: [
        {
          kind: "tool_call",
          id: "launch",
          title: "Agent",
          vendorToolName: "Agent",
          status: "in_progress",
          input: { subagent_type: "Explore", description: "Analyze notes" },
          progress: {
            description: "Running Count markdown files",
            toolUses: 3,
            durationMs: 9851,
          },
        },
      ],
      isStreaming: true,
      turnStopReason: undefined,
    });

    expect(screen.getByText("Running Count markdown files · 3 tools · 9s")).toBeTruthy();
  });
  const STREAMING_PARTS: AgentMessagePart[] = [
    READ_A,
    { kind: "thought", text: "still mulling it over" },
    text("Halfway there."),
    READ_B,
    { ...LINT, status: "in_progress" },
  ];

  it("shows the live row on the group at the live edge only", () => {
    renderTrail({ parts: STREAMING_PARTS, isStreaming: true, turnStopReason: undefined });

    expect(screen.getByText("Running `npm run lint`")).toBeTruthy();
    expect(screen.queryByText("Reasoning")).toBeNull();
  });

  it("keeps trailing reasoning live when the streaming group is expanded", () => {
    renderTrail({
      parts: [READ_A, { kind: "thought", text: "still mulling it over" }],
      isStreaming: true,
      turnStopReason: undefined,
    });

    fireEvent.click(screen.getByRole("button", { name: /read 1 file/i }));

    expect(screen.getByText("Reasoning")).toBeTruthy();
    expect(screen.queryByText("Thought for")).toBeNull();
  });

  it("does not restart a frozen thought when a hidden tool trails it (https://github.com/Brevilabs/obsidian-copilot-private/issues/336)", () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(30_000);
      renderTrail({
        parts: [
          READ_A,
          {
            kind: "thought",
            text: "Finished reasoning",
            startedAtMs: 12_000,
            durationMs: 18_000,
          },
          toolCall("hidden", { vendorToolName: "ToolSearch", status: "in_progress" }),
        ],
        isStreaming: true,
        turnStopReason: undefined,
      });

      expect(screen.getByText("Ran 1 command, read 1 file, thought for 18s")).toBeTruthy();
      expect(screen.queryByText("Reasoning")).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("renders a frozen standalone trailing thought as complete (https://github.com/Brevilabs/obsidian-copilot-private/issues/336)", () => {
    renderTrail({
      parts: [
        {
          kind: "plan",
          entries: [{ content: "Inspect the result", priority: "medium", status: "pending" }],
        },
        {
          kind: "thought",
          text: "Finished reasoning",
          startedAtMs: 12_000,
          durationMs: 18_000,
        },
      ],
      isStreaming: true,
      turnStopReason: undefined,
    });

    expect(screen.getByText("Thought for")).toBeTruthy();
    expect(screen.getByText("18s")).toBeTruthy();
    expect(screen.queryByText("Reasoning")).toBeNull();
  });

  it("renders prose between two groups at full size", () => {
    renderTrail({ parts: STREAMING_PARTS, isStreaming: true, turnStopReason: undefined });

    const prose = screen.getByText("Halfway there.");
    expect(prose.getAttribute("data-testid")).toBe("agent-md");
    expect(screen.getByText("Ran 1 command, read 1 file")).toBeTruthy();
    expect(screen.getByText("Ran 2 commands, read 1 file")).toBeTruthy();
  });

  it("keeps a group the user opened open as more parts stream into it", () => {
    const { rerenderTrail } = renderTrail({
      parts: [READ_A, LINT],
      isStreaming: true,
      turnStopReason: undefined,
    });

    fireEvent.click(screen.getByRole("button", { name: /read 1 file/i }));
    expect(screen.getByRole("link", { name: "a.md" })).toBeTruthy();

    rerenderTrail({
      parts: [READ_A, LINT, READ_B],
      isStreaming: true,
      turnStopReason: undefined,
    });

    const grown = screen.getByRole("button", { name: /read 2 files/i });
    expect(grown.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: "b.md" })).toBeTruthy();
  });

  it("groups a sub-agent's children too", () => {
    renderTrail({
      parts: [
        toolCall("task1", {
          vendorToolName: "Task",
          input: { subagent_type: "Explore", description: "Look around" },
        }),
        { ...READ_A, parentToolCallId: "task1" },
        { ...LINT, parentToolCallId: "task1" },
      ],
    });

    fireEvent.click(screen.getByText('Explore · "Look around"'));

    expect(screen.getByText("2 tools")).toBeTruthy();
    expect(screen.getByText("Ran 2 commands, read 1 file")).toBeTruthy();
  });

  it("counts each call folded into a sub-agent's Excalidraw card as a tool (https://github.com/Brevilabs/obsidian-copilot-private/issues/787)", () => {
    const board = { path: "Boards/Launch board.excalidraw.md", operations: [] };
    renderTrail({
      parts: [
        toolCall("task1", {
          vendorToolName: "Task",
          input: { subagent_type: "Explore", description: "Draw it" },
        }),
        excalidrawToolCall("excalidraw_write", board, { id: "w1", parentToolCallId: "task1" }),
        excalidrawToolCall("excalidraw_render", board, { id: "r1", parentToolCallId: "task1" }),
      ],
    });

    fireEvent.click(screen.getByText('Explore · "Draw it"'));

    expect(screen.getByText("2 tools")).toBeTruthy();
  });

  it("keeps an opened tool visible when streaming turns it into a group", () => {
    const readWithOutput = {
      ...READ_A,
      output: [{ type: "text" as const, text: "file contents" }],
    };
    const { rerenderTrail } = renderTrail({
      parts: [readWithOutput],
      isStreaming: true,
      turnStopReason: undefined,
    });

    fireEvent.click(screen.getByRole("button", { name: /Read a\.md/ }));
    expect(screen.getByText("file contents")).toBeTruthy();

    rerenderTrail({
      parts: [readWithOutput, LINT],
      isStreaming: true,
      turnStopReason: undefined,
    });

    const group = screen.getByRole("button", { name: /Ran 2 commands, read 1 file/ });
    expect(group.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("file contents")).toBeTruthy();

    fireEvent.click(group);
    expect(screen.queryByText("file contents")).toBeNull();
  });

  it("keeps nested group expansion independent from the root trail", () => {
    renderTrail({
      parts: [
        READ_A,
        LINT,
        toolCall("task1", {
          vendorToolName: "Task",
          input: { subagent_type: "Explore", description: "Look around" },
        }),
        { ...READ_B, parentToolCallId: "task1" },
        {
          ...toolCall("b2", { vendorToolName: "Bash", input: { command: "npm test" } }),
          parentToolCallId: "task1",
        },
      ],
    });

    fireEvent.click(screen.getByRole("button", { name: /Ran 2 commands, read 1 file/ }));
    fireEvent.click(screen.getByText('Explore · "Look around"'));

    const groups = screen.getAllByRole("button", { name: /Ran 2 commands, read 1 file/ });
    expect(groups.map((group) => group.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
  });

  it("keeps live activity inside an earlier sub-agent quiet", () => {
    renderTrail({
      parts: [
        toolCall("task1", {
          vendorToolName: "Task",
          input: { subagent_type: "Explore", description: "Look around" },
        }),
        { ...READ_A, parentToolCallId: "task1" },
        {
          ...toolCall("child-command", {
            vendorToolName: "Bash",
            status: "in_progress",
            input: { command: "npm run child" },
          }),
          parentToolCallId: "task1",
        },
        text("Moved on."),
        READ_B,
        toolCall("root-command", {
          vendorToolName: "Bash",
          status: "in_progress",
          input: { command: "npm run root" },
        }),
      ],
      isStreaming: true,
      turnStopReason: undefined,
    });

    fireEvent.click(screen.getByText('Explore · "Look around"'));

    expect(screen.queryByText("Running `npm run child`")).toBeNull();
    expect(screen.getByText("Running `npm run root`")).toBeTruthy();
  });

  it("renders a Miyo search as its own card between grouped work, with its query and note count (https://github.com/Brevilabs/obsidian-copilot-private/issues/735)", () => {
    const miyo = miyoSearchCall({ notes: [{ path: "v/a.md" }, { path: "v/b.md" }] });
    renderTrail({ parts: [READ_A, LINT, miyo, READ_B, LINT, text("Found it.")] });

    expect(screen.getByText("Searched with Miyo")).toBeTruthy();
    expect(screen.getByText("“standing desk”")).toBeTruthy();
    expect(screen.getByText("2 notes")).toBeTruthy();
    expect(screen.getAllByText("Ran 2 commands, read 1 file")).toHaveLength(2);
  });

  it("unfolds a Miyo search card to list its notes and opens a clicked note in a new tab (https://github.com/Brevilabs/obsidian-copilot-private/issues/750)", () => {
    const openLinkText = jest.fn();
    const app = {
      workspace: { getActiveFile: jest.fn(() => null), openLinkText },
      vault: { getAbstractFileByPath: jest.fn(() => ({})) },
      metadataCache: { getFirstLinkpathDest: jest.fn(() => null) },
    } as never;
    renderTrail({
      app,
      parts: [miyoSearchCall({ notes: [{ path: "v/a.md" }, { path: "v/b.md" }] }), text("Done.")],
    });

    expect(screen.queryByText("a")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Searched with Miyo/ }));
    fireEvent.click(screen.getByRole("button", { name: /^a/ }));

    expect(screen.getByText("b")).toBeTruthy();
    expect(openLinkText).toHaveBeenCalledWith("v/a.md", "", "tab");
  });

  it("renders a failed Miyo search as a failed card with its reason and no badge paths (https://github.com/Brevilabs/obsidian-copilot-private/issues/735)", () => {
    renderTrail({
      parts: [miyoSearchCall({ failureReason: "net::ERR_CONNECTION_REFUSED" }), text("See [[a]].")],
      isStreaming: false,
    });

    expect(screen.getByText("Miyo search failed")).toBeTruthy();
    expect(screen.getByText("net::ERR_CONNECTION_REFUSED")).toBeTruthy();
    expect(screen.getByTestId("agent-md").getAttribute("data-miyo-paths")).toBe("");
  });

  it("gives the answer text the note paths of the turn's Miyo searches, as when the chat is reopened from history (https://github.com/Brevilabs/obsidian-copilot-private/issues/735)", () => {
    renderTrail({
      parts: [
        miyoSearchCall({ notes: [{ path: "v/a.md" }, { path: "v/b.md" }] }),
        text("See [[a]]."),
      ],
      isStreaming: false,
    });

    expect(screen.getByTestId("agent-md").getAttribute("data-miyo-paths")).toBe("v/a.md|v/b.md");
  });

  it("shows a custom agent's saved rule in place of the save_memory call that saved it, in the turn's order (https://github.com/Brevilabs/obsidian-copilot-private/issues/988)", () => {
    const rule = "Launch videos lead with user value.";
    const save = toolCall("save", {
      title: "save_memory",
      mcpServer: "obsidian-copilot",
      copilotTools: { calls: [{ name: "save_memory", args: { rule } }] },
    });
    const saved = { agentName: "Coco", memoryPath: "copilot/teammates/coco/MEMORY.md", rule };
    const { container } = renderTrail({
      parts: [READ_A, save, text("Reworked the outline.")],
      extras: {
        memorySaves: { saves: [saved], byCall: new Map([["save", [saved]]]), unplaced: [] },
      },
    });

    const shown = container.textContent ?? "";
    expect(shown).not.toContain("Save memory");
    expect(shown.indexOf("Coco remembered")).toBeGreaterThan(-1);
    expect(shown.indexOf("Coco remembered")).toBeLessThan(shown.indexOf("Reworked the outline."));
  });

  it("keeps the edit card of a save whose rule is not known yet, as while its turn runs", () => {
    const save = toolCall("save", {
      vendorToolName: "Edit",
      toolKind: "edit",
      title: "Edit MEMORY.md",
      locations: [{ path: "copilot/teammates/coco/MEMORY.md" }],
    });
    const { container } = renderTrail({
      parts: [save, text("Reworked the outline.")],
      extras: { memorySaves: null },
    });

    expect(container.textContent).toContain("MEMORY.md");
    expect(screen.queryByText("Coco remembered")).toBeNull();
  });

  it("renders an Excalidraw write as a Copilot card between grouped work and opens the drawing in a new tab (https://github.com/Brevilabs/obsidian-copilot-private/issues/787)", () => {
    const openLinkText = jest.fn();
    const app = {
      workspace: { getActiveFile: jest.fn(() => null), openLinkText },
      vault: { getAbstractFileByPath: jest.fn(() => ({})) },
      metadataCache: { getFirstLinkpathDest: jest.fn(() => null) },
    } as never;
    const write = excalidrawToolCall("excalidraw_write", {
      path: "Drawings/Release plan.excalidraw.md",
      elements: [],
    });
    renderTrail({ app, parts: [READ_A, LINT, write, READ_B, LINT, text("Drew it.")] });

    expect(screen.getByText("Drew in Excalidraw")).toBeTruthy();
    expect(screen.getAllByText("Ran 2 commands, read 1 file")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Release plan" }));
    expect(openLinkText).toHaveBeenCalledWith("Drawings/Release plan.excalidraw.md", "", "tab");
  });

  it("shows an agent's uninterrupted work on one drawing as one card whose steps include a failed write's error (https://github.com/Brevilabs/obsidian-copilot-private/issues/787)", () => {
    const board = { path: "Boards/Launch board.excalidraw.md", operations: [] };
    renderTrail({
      parts: [
        excalidrawToolCall("excalidraw_write", board, { id: "w1" }),
        excalidrawToolCall("excalidraw_render", board, { id: "render-1" }),
        excalidrawToolCall("excalidraw_write", board, {
          id: "w2",
          status: "failed",
          output: [{ type: "text", text: "INVALID_INPUT: Unsupported field" }],
        }),
        READ_A,
        excalidrawToolCall("excalidraw_write", board, { id: "w3" }),
        text("Updated the board."),
      ],
    });

    expect(screen.getAllByText("Edited in Excalidraw")).toHaveLength(1);
    expect(screen.getByText("1 failed")).toBeTruthy();
    expect(screen.queryByText(/Unsupported field/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Show Excalidraw steps" }));
    fireEvent.click(screen.getAllByText(/Excalidraw write/)[1]);

    expect(screen.getByText(/Unsupported field/)).toBeTruthy();
  });

  describe("with task state from the session", () => {
    const AGENT_LAUNCH = toolCall("call-1", {
      vendorToolName: "Agent",
      status: "in_progress",
      input: { description: "Count words in Welcome", subagent_type: "general-purpose" },
    });
    const BASH_LAUNCH = toolCall("call-2", {
      vendorToolName: "Bash",
      status: "in_progress",
      input: { command: "for i in $(seq 1 30); do echo $i; done" },
    });

    function renderWithTasks(parts: AgentMessagePart[], tasks = [makeTask(), makeCommandTask()]) {
      const openTask = jest.fn();
      const app = makeApp();
      render(
        <AppContext.Provider value={app}>
          <TooltipProvider>
            <ToolCardKindsContext.Provider value={TOOL_CARD_KINDS}>
              <AgentTasksProvider tasks={tasks} openTask={openTask}>
                <AgentTrail parts={parts} isStreaming={false} turnStopReason="end_turn" app={app} />
              </AgentTasksProvider>
            </ToolCardKindsContext.Provider>
          </TooltipProvider>
        </AppContext.Provider>
      );
      return { openTask };
    }

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 shows a task's launching call as a compact card with the task's status that opens the task", () => {
      const { openTask } = renderWithTasks([AGENT_LAUNCH, text("Started.")]);

      expect(screen.getByText("general-purpose · Count words in Welcome")).toBeTruthy();
      expect(screen.getByText("Running")).toBeTruthy();
      expect(screen.queryByText(/Sub-agent/)).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: /Count words in Welcome/ }));

      expect(openTask).toHaveBeenCalledWith("call-1");
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/749 keeps a background command's card out of the surrounding command group", () => {
      renderWithTasks([READ_A, BASH_LAUNCH, LINT, text("Started.")]);

      expect(screen.getByText("Print 30 progress lines")).toBeTruthy();
      expect(screen.queryByText(/Ran 2 commands/)).toBeNull();
    });

    it("https://github.com/Brevilabs/obsidian-copilot-private/issues/793 shows a task a sub-agent launched as its task card inside the sub-agent, not folded into its command group", () => {
      renderWithTasks([
        toolCall("task1", {
          vendorToolName: "Task",
          input: { subagent_type: "Explore", description: "Look around" },
        }),
        { ...READ_A, parentToolCallId: "task1" },
        { ...BASH_LAUNCH, parentToolCallId: "task1" },
        { ...LINT, parentToolCallId: "task1" },
        text("Started."),
      ]);

      fireEvent.click(screen.getByText('Explore · "Look around"'));

      expect(screen.getByText("Print 30 progress lines")).toBeTruthy();
      expect(screen.queryByText(/Ran \d commands/)).toBeNull();
    });

    it("renders a launching call that has no task as before", () => {
      renderWithTasks([AGENT_LAUNCH, text("Started.")], []);

      expect(screen.getByText('general-purpose · "Count words in Welcome"')).toBeTruthy();
    });
  });
});
