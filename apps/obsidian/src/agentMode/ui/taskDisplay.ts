import type { AgentTask } from "@/agentMode/session/AgentSession";
import type {
  AgentToolStatus,
  MessageModelAttribution,
  PermissionPrompt,
} from "@/agentMode/session/types";

export type TaskDisplayStatus = AgentTask["status"] | "needs_approval";

const STATUS_LABELS: Record<TaskDisplayStatus, string> = {
  running: "Running",
  needs_approval: "Needs approval",
  completed: "Completed",
  failed: "Failed",
  stopped: "Stopped",
};

const BADGE_STATUS: Record<TaskDisplayStatus, AgentToolStatus> = {
  running: "in_progress",
  needs_approval: "pending",
  completed: "completed",
  failed: "failed",
  stopped: "cancelled",
};

export function taskTitle(task: AgentTask): string {
  return task.description || task.subagentType || task.command || "Task";
}

// A subagent is listed from its launch, before its description has streamed in. https://github.com/Brevilabs/obsidian-copilot-private/issues/749
export function taskLabel(task: AgentTask): string {
  if (task.kind === "command") return taskTitle(task);
  return [taskKindLabel(task), task.description].filter(Boolean).join(" · ");
}

export function taskKindLabel(task: AgentTask): string {
  if (task.kind === "command") return "Command";
  return task.subagentType ?? "Subagent";
}

// The chat's current model, plus the id its backend names in its own frames when the selection is a selectable alias.
// https://github.com/logancyang/obsidian-copilot/issues/5049
export interface ChatModelAttribution extends MessageModelAttribution {
  resolvedModelId?: string;
}

// A task reports its own model once its first assistant frame arrives, by the resolved id while a Claude
// selection is held as its alias. The chat's name and effort may only be shown for a task naming that same
// model, and the task's own effort wins wherever both exist.
// https://github.com/logancyang/obsidian-copilot/issues/5049
export function taskModelAttribution(
  task: AgentTask,
  current?: ChatModelAttribution | null
): MessageModelAttribution | null {
  if (task.kind === "command" || !task.model) return null;
  const sameModel = current?.baseModelId === task.model || current?.resolvedModelId === task.model;
  const displayName = sameModel && current ? current.displayName : task.model;
  return {
    baseModelId: task.model,
    displayName,
    effort: task.modelEffort ?? (sameModel ? current?.effort : null),
  };
}

export function taskStatusLabel(status: TaskDisplayStatus): string {
  return STATUS_LABELS[status];
}

export function taskBadgeStatus(status: TaskDisplayStatus): AgentToolStatus {
  return BADGE_STATUS[status];
}

export function runningTasks(tasks: readonly AgentTask[]): AgentTask[] {
  return tasks.filter((task) => task.status === "running");
}

export function taskDisplayStatus(
  task: AgentTask,
  permissions: readonly PermissionPrompt[]
): TaskDisplayStatus {
  if (task.status !== "running") return task.status;
  const asking = permissions.some(
    (p) =>
      typeof p.requester === "object" &&
      "taskId" in p.requester &&
      p.requester.taskId === task.taskId
  );
  return asking ? "needs_approval" : "running";
}

export function permissionRequesterName(
  request: PermissionPrompt,
  tasks: readonly AgentTask[]
): string | undefined {
  const requester = request.requester;
  if (typeof requester !== "object" || !("taskId" in requester)) return undefined;
  const task = tasks.find((t) => t.taskId === requester.taskId);
  return task ? `${taskKindLabel(task)} "${taskTitle(task)}"` : undefined;
}
