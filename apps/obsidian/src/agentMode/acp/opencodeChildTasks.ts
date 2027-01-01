import type {
  SessionNotification,
  SessionUpdate as AcpSessionUpdate,
} from "@agentclientprotocol/sdk";
import type {
  SessionEvent,
  SessionId,
  SessionUpdate,
  TaskEndStatus,
} from "@/agentMode/session/types";

export const OPENCODE_CHILD_UPDATES_CAPABILITY = "opencode/child-session-updates";
export const OPENCODE_CHILD_UPDATE_METHOD = "opencode/session/child_update";
export const OPENCODE_CHILD_SESSION_META = "opencode/child-session";

const SUBAGENT_TOOL_TITLE = "subagent";

const END_STATUSES: Readonly<Record<string, TaskEndStatus>> = {
  completed: "completed",
  failed: "failed",
  interrupted: "stopped",
};

interface ChildUpdate {
  rootSessionId: string;
  childSessionId: string;
  title?: string;
  type: "update" | "status";
  update?: AcpSessionUpdate;
  status?: string;
}

interface LaunchInput {
  description?: string;
  prompt: string;
  subagentType?: string;
}

interface Child {
  rootSessionId: SessionId;
  title: string;
  launchToolCallId?: string;
  relaunched: boolean;
  end?: TaskEndStatus;
  held: AcpSessionUpdate[];
}

// OpenCode runs every subagent in a child session that outlives the turn launching it, and reports the child only
// through its own notifications; the child's session id is the task's id. https://github.com/logancyang/obsidian-copilot/issues/4904
export class OpencodeChildTasks {
  private readonly children = new Map<string, Child>();
  private readonly launches = new Map<string, LaunchInput>();

  constructor(private readonly translate: (notification: SessionNotification) => SessionEvent[]) {}

  acceptUpdate(notification: SessionNotification): SessionEvent[] {
    return this.route(notification.sessionId, notification.update, undefined);
  }

  acceptChildUpdate(params: unknown): SessionEvent[] {
    const message = readChildUpdate(params);
    if (!message) return [];
    const { rootSessionId: root, childSessionId: id } = message;
    let child = this.children.get(id);
    if (message.type === "update") {
      if (!message.update || !child) return [];
      if (child.launchToolCallId === undefined || child.relaunched) {
        child.held.push(message.update);
        return [];
      }
      return this.route(root, message.update, child.launchToolCallId);
    }
    if (message.status === "created") {
      child = { rootSessionId: root, title: message.title ?? "", relaunched: false, held: [] };
      this.children.set(id, child);
      return [];
    }
    if (!child) return [];
    if (message.status === "running") {
      // A follow-up to a finished subagent runs it again under the call that sent the follow-up. https://github.com/logancyang/obsidian-copilot/issues/4904
      if (child.end) child.relaunched = true;
      child.end = undefined;
      return [];
    }
    const status = message.status ? END_STATUSES[message.status] : undefined;
    if (!status || child.end) return [];
    child.end = status;
    if (child.launchToolCallId === undefined || child.relaunched) return [];
    return [event(root, { sessionUpdate: "task_ended", taskId: id, status, unmarkedReport: true })];
  }

  stopRunning(): SessionEvent[] {
    const events: SessionEvent[] = [];
    for (const [id, child] of this.children) {
      if (child.end || child.launchToolCallId === undefined) continue;
      events.push(
        event(child.rootSessionId, {
          sessionUpdate: "task_ended",
          taskId: id,
          status: "stopped",
          unmarkedReport: true,
        })
      );
    }
    this.children.clear();
    return events;
  }

  private route(
    sessionId: SessionId,
    update: AcpSessionUpdate,
    taskToolCallId: string | undefined
  ): SessionEvent[] {
    const events = this.link(sessionId, update) ?? this.observe(sessionId, update);
    return taskToolCallId === undefined ? events : events.map((e) => ({ ...e, taskToolCallId }));
  }

  // The launch's result only says the subagent started, so the child's end settles the launching card, as for Claude. https://github.com/logancyang/obsidian-copilot/issues/4904
  private link(sessionId: SessionId, update: AcpSessionUpdate): SessionEvent[] | null {
    if (update.sessionUpdate !== "tool_call_update") return null;
    const id = launchedSessionId(update.rawOutput);
    const child = id ? this.children.get(id) : undefined;
    if (!id || !child || child.end) return null;
    if (child.launchToolCallId !== undefined && !child.relaunched) return null;
    const launch = this.launches.get(update.toolCallId);
    this.launches.delete(update.toolCallId);
    child.launchToolCallId = update.toolCallId;
    child.relaunched = false;
    const held = child.held;
    child.held = [];
    return [
      event(sessionId, {
        sessionUpdate: "task_started",
        taskId: id,
        toolCallId: update.toolCallId,
        kind: "subagent",
        ...launch,
        description: launch?.description ?? child.title,
      }),
      ...held.flatMap((u) => this.route(child.rootSessionId, u, update.toolCallId)),
    ];
  }

  // A launch's prompt and agent are only on its call, so they are kept while the call is in flight, never for a replayed one. https://github.com/logancyang/obsidian-copilot/issues/4904
  private observe(sessionId: SessionId, update: AcpSessionUpdate): SessionEvent[] {
    if (update.sessionUpdate === "tool_call" || update.sessionUpdate === "tool_call_update") {
      const launch = launchInput(update);
      if (update.status === "completed" || update.status === "failed") {
        this.launches.delete(update.toolCallId);
      } else if (launch) {
        this.launches.set(update.toolCallId, launch);
      }
    }
    return this.translate({ sessionId, update });
  }
}

function launchInput(
  update: Extract<AcpSessionUpdate, { sessionUpdate: "tool_call" | "tool_call_update" }>
): LaunchInput | undefined {
  const input = asRecord(update.rawInput);
  const prompt = nonEmptyString(input?.prompt);
  if (update.title !== SUBAGENT_TOOL_TITLE || !prompt) return undefined;
  const description = nonEmptyString(input?.description);
  const subagentType = nonEmptyString(input?.agent);
  return {
    ...(description ? { description } : {}),
    prompt,
    ...(subagentType ? { subagentType } : {}),
  };
}

function event(sessionId: SessionId, update: SessionUpdate): SessionEvent {
  return { sessionId, update };
}

function launchedSessionId(rawOutput: unknown): string | undefined {
  return nonEmptyString(asRecord(asRecord(rawOutput)?.metadata)?.sessionID);
}

function readChildUpdate(params: unknown): ChildUpdate | null {
  const message = asRecord(params);
  const root = nonEmptyString(message?.rootSessionId);
  const id = nonEmptyString(message?.childSessionId);
  if (!message || !root || !id) return null;
  if (message.type === "status") {
    return {
      rootSessionId: root,
      childSessionId: id,
      title: nonEmptyString(message.title),
      type: "status",
      status: nonEmptyString(message.status),
    };
  }
  const update = asRecord(message.update);
  if (message.type !== "update" || typeof update?.sessionUpdate !== "string") return null;
  return {
    rootSessionId: root,
    childSessionId: id,
    type: "update",
    update: update as unknown as AcpSessionUpdate,
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}
