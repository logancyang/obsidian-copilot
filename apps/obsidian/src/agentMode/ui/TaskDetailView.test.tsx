import { AgentSession, type AgentTask } from "@/agentMode/session/AgentSession";
import type { AgentChatMessage, BackendProcess, SessionEvent } from "@/agentMode/session/types";
import { TaskOutputReaderContext } from "@/agentMode/ui/hooks/useTaskOutputTail";
import {
  COMMAND_OUTPUT_MAX_BYTES,
  TaskDetailFrame,
  TaskDetailView,
} from "@/agentMode/ui/TaskDetailView";
import { makeCommandTask, makeTask, textOutputReader } from "@/agentMode/ui/testing/taskFixtures";
import { AppContext } from "@/context";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { openTurnDiff } from "@/agentMode/ui/TurnDiffView";
import React from "react";

jest.mock("@/components/chat-components/ChatSingleMessage", () => ({
  __esModule: true,
  default: ({ message }: { message: { sender: string; message: string } }) => (
    <div data-testid={`message-${message.sender}`}>{message.message}</div>
  ),
}));

jest.mock("@/agentMode/ui/AgentTrailView", () => ({
  AgentTrail: ({
    parts,
    isStreaming,
  }: {
    parts: Array<{ kind: string; title?: string; text?: string }>;
    isStreaming: boolean;
  }) => (
    <div data-testid="trail" data-streaming={String(isStreaming)}>
      {parts.map((p) => p.title ?? p.text).join(" | ")}
    </div>
  ),
}));

jest.mock("@/agentMode/ui/TurnDiffView", () => ({
  openTurnDiff: jest.fn(() => Promise.resolve()),
}));

const ISSUE_669 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/669";
const ISSUE_749 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/749";
const OUTPUT = "/tmp/tasks/task-2.output";

const SUBAGENT_MESSAGES: AgentChatMessage[] = [
  {
    id: "m1",
    sender: "ai",
    timestamp: null,
    isVisible: true,
    message: "",
    parts: [
      { kind: "tool_call", id: "t1", title: "Bash: wc -w Welcome.md", status: "completed" },
      { kind: "text", text: "Welcome.md has 9 words." },
    ],
  },
];

// Feed the exact task-card and routed-content frames OpenCode child sessions produce, then read the
// task and messages the session keeps for that launching call.
// https://github.com/logancyang/obsidian-copilot/issues/5035
function routedOpenCodeTask(): { task: AgentTask; messages: readonly AgentChatMessage[] } {
  let handler!: (event: SessionEvent) => void;
  const backend = {
    isRunning: () => true,
    onExit: () => () => undefined,
    registerSessionHandler: (_sessionId: string, registered: (event: SessionEvent) => void) => {
      handler = registered;
      return () => undefined;
    },
  } as unknown as BackendProcess;
  const session = new AgentSession({
    backend,
    backendSessionId: "ses_root",
    internalId: "opencode-subagent",
    backendId: "opencode",
  });
  session.completeResume({ model: null, mode: null });
  handler({
    sessionId: "ses_root",
    update: {
      sessionUpdate: "task_started",
      toolCallId: "call_A",
      taskId: "ses_child1",
      kind: "subagent",
      description: "Read notes",
      prompt: "Read the architecture notes",
      subagentType: "general",
    },
  });
  handler({
    sessionId: "ses_root",
    update: {
      sessionUpdate: "tool_call",
      toolCallId: "tool-1",
      title: "Read notes.md",
      kind: "read",
      status: "completed",
    },
    taskToolCallId: "call_A",
  });
  handler({
    sessionId: "ses_root",
    update: {
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "Welcome.md has 9 words." },
    },
    taskToolCallId: "call_A",
  });
  handler({
    sessionId: "ses_root",
    update: {
      sessionUpdate: "task_ended",
      taskId: "ses_child1",
      status: "completed",
    },
  });
  return { task: session.getTasks()[0], messages: session.getTaskMessages("call_A") };
}

function renderDetail(
  props: Partial<React.ComponentProps<typeof TaskDetailView>>,
  files: Record<string, string> = {}
) {
  const onBack = jest.fn();
  const app = {} as never;
  render(
    <AppContext.Provider value={app}>
      <TaskOutputReaderContext.Provider value={textOutputReader(files)}>
        <TaskDetailView task={makeTask()} messages={[]} app={app} onBack={onBack} {...props} />
      </TaskOutputReaderContext.Provider>
    </AppContext.Provider>
  );
  return { onBack };
}

const resizeCallbacks: ResizeObserverCallback[] = [];

class MockResizeObserver {
  constructor(callback: ResizeObserverCallback) {
    resizeCallbacks.push(callback);
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

function contentResized() {
  act(() => resizeCallbacks.forEach((callback) => callback([], {} as ResizeObserver)));
}

function fakeScrollGeometry(el: HTMLElement) {
  const geometry = { scrollHeight: 200, clientHeight: 100, scrollTop: 100 };
  Object.defineProperties(el, {
    scrollHeight: { get: () => geometry.scrollHeight },
    clientHeight: { get: () => geometry.clientHeight },
    scrollTop: {
      get: () => geometry.scrollTop,
      set: (value: number) => {
        geometry.scrollTop = Math.min(value, geometry.scrollHeight - geometry.clientHeight);
      },
    },
  });
  return geometry;
}

describe("TaskDetailView", () => {
  beforeEach(() => {
    resizeCallbacks.length = 0;
    window.ResizeObserver = MockResizeObserver;
  });

  afterEach(() => {
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
  });

  it(`shows a subagent's title and model, that it runs only by its spinner, its task as the first user message, then its work, live while it runs (${ISSUE_749})`, () => {
    renderDetail({
      task: makeTask({ prompt: "Count the words in Welcome.md", model: "claude-haiku-9" }),
      messages: SUBAGENT_MESSAGES,
    });

    expect(screen.getByText("Count words in Welcome")).toBeTruthy();
    expect(screen.getByText("general-purpose · claude-haiku-9")).toBeTruthy();
    expect(screen.getByText("Running").classList.contains("tw-sr-only")).toBe(true);
    expect(screen.getByTestId("message-user").textContent).toBe("Count the words in Welcome.md");
    expect(screen.getByTestId("trail").textContent).toBe(
      "Bash: wc -w Welcome.md | Welcome.md has 9 words."
    );
    expect(screen.getByTestId("trail").getAttribute("data-streaming")).toBe("true");
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it(`shows an OpenCode subagent's prompt, its steps, and its answer when its routed frames open it (https://github.com/logancyang/obsidian-copilot/issues/5035)`, () => {
    const { task, messages } = routedOpenCodeTask();

    renderDetail({ task, messages });

    expect(screen.getByText("Read notes")).toBeTruthy();
    expect(screen.getByText("general")).toBeTruthy();
    expect(screen.getByText("Completed").classList.contains("tw-sr-only")).toBe(true);
    expect(screen.getByTestId("message-user").textContent).toBe("Read the architecture notes");
    expect(screen.getByTestId("trail").textContent).toBe("Read notes.md | Welcome.md has 9 words.");
  });

  it(`stays open when its subagent ends and shows the final status by its check (${ISSUE_749})`, () => {
    renderDetail({ task: makeTask({ status: "completed" }), messages: SUBAGENT_MESSAGES });

    expect(screen.getByText("Completed").classList.contains("tw-sr-only")).toBe(true);
    expect(screen.getByTestId("trail").getAttribute("data-streaming")).toBe("false");
  });

  it(`shows a finished subagent's notification summary as its report when it shared no messages (${ISSUE_749})`, () => {
    renderDetail({
      task: makeTask({ status: "completed", summary: "Welcome.md has 9 words." }),
    });

    expect(screen.getByTestId("trail").textContent).toBe("Welcome.md has 9 words.");
    expect(screen.queryByText("No activity")).toBeNull();
  });

  it(`lists the files an ended subagent changed below its work and opens a file's diff from its row (${ISSUE_669})`, () => {
    const change = {
      path: "notes/b.md",
      status: "modified" as const,
      before: "b\n",
      after: "B\n",
      additions: 1,
      deletions: 1,
    };
    renderDetail({
      task: makeTask({ status: "completed" }),
      messages: [{ ...SUBAGENT_MESSAGES[0], fileChanges: [change] }],
    });

    fireEvent.click(screen.getByRole("button", { name: /b\.md/ }));

    expect(openTurnDiff).toHaveBeenCalledWith({}, change, "call-1");
  });

  it("shows no Files changed card for a subagent that changed no files", () => {
    renderDetail({ task: makeTask({ status: "completed" }), messages: SUBAGENT_MESSAGES });

    expect(screen.queryByRole("button", { name: /\.md/ })).toBeNull();
  });

  it("says a subagent is starting before it has done anything", () => {
    renderDetail({ task: makeTask() });

    expect(screen.getByText("Starting…")).toBeTruthy();
  });

  it(`shows a command and its output read from its output file (${ISSUE_749})`, async () => {
    renderDetail({ task: makeCommandTask() }, { [OUTPUT]: "line 1\nline 2\n" });

    expect(screen.getByText("Background command")).toBeTruthy();
    expect(screen.getByText(/\$ for i in/)).toBeTruthy();
    await screen.findByText(/line 2/);
    expect(screen.getByTestId("task-command-output").textContent).toBe("line 1\nline 2\n");
    expect(screen.queryByText(/Showing the last/)).toBeNull();
  });

  it(`notes when a long command output is cut to its newest part (${ISSUE_749})`, async () => {
    const long = "x".repeat(100) + "\n";
    renderDetail(
      { task: makeCommandTask({ status: "completed" }) },
      { [OUTPUT]: long.repeat(Math.ceil(COMMAND_OUTPUT_MAX_BYTES / long.length) + 10) }
    );

    expect(await screen.findByText("Showing the last 256 KB of output.")).toBeTruthy();
    expect(screen.getByText("Completed")).toBeTruthy();
  });

  it(`keeps following the bottom when the report grows after it renders, such as rendered Markdown (${ISSUE_749})`, () => {
    renderDetail({ task: makeTask({ status: "completed" }), messages: SUBAGENT_MESSAGES });
    const scroller = screen.getByTestId("trail").closest<HTMLElement>(".tw-overflow-y-auto")!;
    const geometry = fakeScrollGeometry(scroller);

    geometry.scrollHeight = 400;
    contentResized();

    expect(geometry.scrollTop).toBe(300);
  });

  it("leaves the reader's position alone when the content grows while they are scrolled up", () => {
    renderDetail({ task: makeTask({ status: "completed" }), messages: SUBAGENT_MESSAGES });
    const scroller = screen.getByTestId("trail").closest<HTMLElement>(".tw-overflow-y-auto")!;
    const geometry = fakeScrollGeometry(scroller);
    geometry.scrollTop = 20;
    fireEvent.scroll(scroller);

    geometry.scrollHeight = 400;
    contentResized();

    expect(geometry.scrollTop).toBe(20);
  });

  it("returns to the chat from its back button", () => {
    const { onBack } = renderDetail({});

    fireEvent.click(screen.getByRole("button", { name: "Back to chat" }));

    expect(onBack).toHaveBeenCalled();
  });

  it(`focuses its back button on open and returns to the chat on Escape (${ISSUE_749})`, () => {
    const { onBack } = renderDetail({});
    const back = screen.getByRole("button", { name: "Back to chat" });

    expect(back.ownerDocument.activeElement).toBe(back);
    fireEvent.keyDown(back, { key: "Escape" });

    expect(onBack).toHaveBeenCalled();
  });

  it(`points back to the chat while the chat waits for a permission answer, which it shows only there (${ISSUE_749})`, () => {
    const { onBack } = renderDetail({ chatAwaitsAnswer: true });

    expect(screen.getByText(/The chat is waiting for your answer/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open chat" }));

    expect(onBack).toHaveBeenCalled();
  });

  it("shows no answer cue while the chat waits for nothing", () => {
    renderDetail({});

    expect(screen.queryByText(/The chat is waiting for your answer/)).toBeNull();
  });

  describe("TaskDetailFrame()", () => {
    it(`names Back after the chat it returns to, and its banner's action goes back there (https://github.com/Brevilabs/obsidian-copilot-private/issues/948)`, () => {
      const onBack = jest.fn();
      render(
        <TaskDetailFrame
          icon={null}
          title="Leo"
          subtitle="Sent by Coco"
          status="Working"
          onBack={onBack}
          backLabel="Back to Coco"
          banner={{ text: "Leo asked a question in Coco's chat.", action: "Answer there" }}
        >
          Leo's steps
        </TaskDetailFrame>
      );

      fireEvent.click(screen.getByRole("button", { name: "Answer there" }));
      fireEvent.click(screen.getByRole("button", { name: "Back to Coco" }));

      expect(onBack).toHaveBeenCalledTimes(2);
      expect(screen.getByText("Leo's steps")).toBeTruthy();
    });

    it("heads the view with its title alone when it has no subtitle or status, as one row naming both agents of a conversation (https://github.com/Brevilabs/obsidian-copilot-private/issues/967)", () => {
      render(
        <TaskDetailFrame title="Coco and Leo" onBack={jest.fn()} backLabel="Back to Coco">
          Leo's steps
        </TaskDetailFrame>
      );

      expect(screen.getByRole("button", { name: "Back to Coco" }).parentElement?.textContent).toBe(
        "Coco and Leo"
      );
    });

    it("slides in from the right with a fade as it opens, and holds still when the system asks for reduced motion (https://github.com/Brevilabs/obsidian-copilot-private/issues/967)", () => {
      render(
        <TaskDetailFrame title="Coco and Leo" onBack={jest.fn()}>
          Leo's steps
        </TaskDetailFrame>
      );

      const frame = screen.getByTestId("agent-task-detail");
      expect(frame.className.split(" ")).toEqual(
        expect.arrayContaining([
          "tw-animate-in",
          "tw-fade-in-25",
          "tw-slide-in-from-right-1/4",
          "motion-reduce:tw-animate-none",
        ])
      );
    });
  });
});
