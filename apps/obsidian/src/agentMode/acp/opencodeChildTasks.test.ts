import type {
  SessionNotification,
  SessionUpdate as AcpSessionUpdate,
} from "@agentclientprotocol/sdk";
import { OpencodeChildTasks } from "./opencodeChildTasks";
import { acpNotificationToEvents } from "./wireTranslate";

function tracker(): OpencodeChildTasks {
  return new OpencodeChildTasks((n: SessionNotification) => acpNotificationToEvents(n));
}

function status(status: string, childSessionId = "child-1") {
  return {
    rootSessionId: "root",
    childSessionId,
    parentSessionId: "root",
    depth: 1,
    title: "Slow count",
    type: "status",
    status,
  };
}

function childUpdate(update: AcpSessionUpdate, childSessionId = "child-1") {
  return { ...status("running", childSessionId), type: "update", update };
}

function text(value: string): AcpSessionUpdate {
  return { sessionUpdate: "agent_message_chunk", content: { type: "text", text: value } };
}

function launchResult(toolCallId: string, sessionID = "child-1"): SessionNotification {
  return {
    sessionId: "root",
    update: {
      sessionUpdate: "tool_call_update",
      toolCallId,
      status: "completed",
      content: [{ type: "content", content: { type: "text", text: "working in the background" } }],
      rawOutput: { metadata: { sessionID, status: "running" } },
    },
  };
}

function launched(tasks = tracker(), toolCallId = "launch"): OpencodeChildTasks {
  tasks.acceptChildUpdate(status("created"));
  tasks.acceptUpdate(launchResult(toolCallId));
  tasks.acceptChildUpdate(status("running"));
  return tasks;
}

const TEXT_DONE = {
  sessionUpdate: "agent_message_chunk",
  content: { type: "text", text: "DONE" },
};

describe("opencodeChildTasks", () => {
  describe("OpencodeChildTasks", () => {
    describe("acceptUpdate()", () => {
      it("translates a root update that launches nothing as it would without subagents", () => {
        expect(tracker().acceptUpdate({ sessionId: "root", update: text("DONE") })).toEqual([
          { sessionId: "root", update: TEXT_DONE },
        ]);
      });

      it("names the task with the launching call's description, prompt and agent https://github.com/logancyang/obsidian-copilot/issues/4904", () => {
        const tasks = tracker();
        const call = {
          sessionId: "root",
          update: {
            sessionUpdate: "tool_call_update",
            toolCallId: "launch",
            status: "in_progress",
            title: "subagent",
            rawInput: { agent: "general", description: "Count", prompt: "Count to three" },
          },
        } as const;
        expect(tasks.acceptUpdate(call).map((e) => e.update.sessionUpdate)).toEqual([
          "tool_call_update",
        ]);
        tasks.acceptChildUpdate(status("created"));
        expect(tasks.acceptUpdate(launchResult("launch")).map((e) => e.update)).toEqual([
          {
            sessionUpdate: "task_started",
            taskId: "child-1",
            toolCallId: "launch",
            kind: "subagent",
            description: "Count",
            prompt: "Count to three",
            subagentType: "general",
          },
        ]);
      });

      it("starts no task for a launching call that settles without naming a child, as a replayed launch does https://github.com/logancyang/obsidian-copilot/issues/4904", () => {
        const tasks = tracker();
        const replayed = (status: "pending" | "completed") => ({
          sessionId: "root",
          update: {
            sessionUpdate: status === "pending" ? "tool_call" : "tool_call_update",
            toolCallId: "launch",
            status,
            title: "subagent",
            rawInput: { agent: "general", description: "Count", prompt: "Count to three" },
          },
        });
        const events = [
          ...tasks.acceptUpdate(replayed("pending") as SessionNotification),
          ...tasks.acceptUpdate(replayed("completed") as SessionNotification),
        ];
        expect(events.map((e) => e.update.sessionUpdate)).toEqual([
          "tool_call",
          "tool_call_update",
        ]);
      });

      it("replaces the launch's result naming a created child with the task's start, so the launching card stays running https://github.com/logancyang/obsidian-copilot/issues/4904", () => {
        const tasks = tracker();
        tasks.acceptChildUpdate(status("created"));
        expect(tasks.acceptUpdate(launchResult("launch"))).toEqual([
          {
            sessionId: "root",
            update: {
              sessionUpdate: "task_started",
              taskId: "child-1",
              toolCallId: "launch",
              kind: "subagent",
              description: "Slow count",
            },
          },
        ]);
      });

      it("keeps a tool result that names a session no child was created for", () => {
        const events = tracker().acceptUpdate(launchResult("launch", "unknown"));
        expect(events.map((e) => e.update)).toEqual([
          expect.objectContaining({ sessionUpdate: "tool_call_update", status: "completed" }),
        ]);
      });
    });

    describe("acceptChildUpdate()", () => {
      it("delivers a launched child's messages to its root chat under the launching call https://github.com/logancyang/obsidian-copilot/issues/4904", () => {
        expect(launched().acceptChildUpdate(childUpdate(text("DONE")))).toEqual([
          { sessionId: "root", taskToolCallId: "launch", update: TEXT_DONE },
        ]);
      });

      it("holds a child's messages that arrive before its launch names it and delivers them in order at the launch https://github.com/logancyang/obsidian-copilot/issues/4904", () => {
        const tasks = tracker();
        tasks.acceptChildUpdate(status("created"));
        expect(tasks.acceptChildUpdate(childUpdate(text("DONE")))).toEqual([]);
        expect(tasks.acceptUpdate(launchResult("launch"))).toEqual([
          expect.objectContaining({
            update: expect.objectContaining({ sessionUpdate: "task_started" }),
          }),
          { sessionId: "root", taskToolCallId: "launch", update: TEXT_DONE },
        ]);
      });

      it.each([
        ["completed", "completed"],
        ["failed", "failed"],
        ["interrupted", "stopped"],
      ])(
        "ends the task as %s → %s when the child stops working, marking that OpenCode reports it in an unmarked turn https://github.com/logancyang/obsidian-copilot/issues/4904",
        (childStatus, taskStatus) => {
          expect(launched().acceptChildUpdate(status(childStatus))).toEqual([
            {
              sessionId: "root",
              update: {
                sessionUpdate: "task_ended",
                taskId: "child-1",
                status: taskStatus,
                unmarkedReport: true,
              },
            },
          ]);
        }
      );

      it("reports a child's end once when OpenCode repeats it", () => {
        const tasks = launched();
        tasks.acceptChildUpdate(status("completed"));
        expect(tasks.acceptChildUpdate(status("completed"))).toEqual([]);
      });

      it("keeps the launch's result as an ordinary finished call for a child that ended before the launch named it https://github.com/logancyang/obsidian-copilot/issues/4904", () => {
        const tasks = tracker();
        tasks.acceptChildUpdate(status("created"));
        expect(tasks.acceptChildUpdate(status("failed"))).toEqual([]);
        expect(tasks.acceptUpdate(launchResult("launch")).map((e) => e.update)).toEqual([
          expect.objectContaining({ sessionUpdate: "tool_call_update", status: "completed" }),
        ]);
      });

      it("runs a finished subagent's follow-up as the task again under the call that sent it https://github.com/logancyang/obsidian-copilot/issues/4904", () => {
        const tasks = launched();
        tasks.acceptChildUpdate(status("completed"));
        tasks.acceptChildUpdate(status("running"));
        expect(tasks.acceptChildUpdate(childUpdate(text("DONE")))).toEqual([]);
        expect(tasks.acceptUpdate(launchResult("follow-up"))).toEqual([
          expect.objectContaining({
            update: expect.objectContaining({
              sessionUpdate: "task_started",
              taskId: "child-1",
              toolCallId: "follow-up",
            }),
          }),
          { sessionId: "root", taskToolCallId: "follow-up", update: TEXT_DONE },
        ]);
        expect(tasks.acceptChildUpdate(status("completed")).map((e) => e.update)).toEqual([
          expect.objectContaining({ sessionUpdate: "task_ended", taskId: "child-1" }),
        ]);
      });

      it("ignores messages for a child it never saw created and malformed notifications", () => {
        const tasks = tracker();
        expect(tasks.acceptChildUpdate(childUpdate(text("stray")))).toEqual([]);
        expect(tasks.acceptChildUpdate(status("completed"))).toEqual([]);
        expect(tasks.acceptChildUpdate({ type: "status", status: "created" })).toEqual([]);
        expect(tasks.acceptChildUpdate(null)).toEqual([]);
      });
    });

    describe("stopRunning()", () => {
      it("ends every launched child still running as stopped and forgets all children https://github.com/logancyang/obsidian-copilot/issues/4904", () => {
        const tasks = launched();
        tasks.acceptChildUpdate(status("created", "child-2"));
        tasks.acceptUpdate(launchResult("launch-2", "child-2"));
        tasks.acceptChildUpdate(status("completed", "child-2"));

        expect(tasks.stopRunning()).toEqual([
          {
            sessionId: "root",
            update: {
              sessionUpdate: "task_ended",
              taskId: "child-1",
              status: "stopped",
              unmarkedReport: true,
            },
          },
        ]);
        expect(tasks.acceptChildUpdate(childUpdate(text("late")))).toEqual([]);
      });
    });
  });
});
