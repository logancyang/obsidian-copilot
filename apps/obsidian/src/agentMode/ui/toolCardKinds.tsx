import React, { createContext } from "react";
import type { ToolCallPart } from "@/agentMode/ui/agentTrail";
import type { ToolCardKind } from "@/agentMode/ui/activityGroups";
import type { AgentTasksContextValue } from "@/agentMode/ui/AgentTasksContext";
import { TaskCard } from "@/agentMode/ui/TaskCard";

function launchedTask(part: ToolCallPart, tasks: AgentTasksContextValue | null) {
  return tasks?.tasks.find((task) => task.toolCallId === part.id);
}

// A task's work is shown in its own view, so its launching call is only a link there, never folded into "Ran N
// commands". https://github.com/Brevilabs/obsidian-copilot-private/issues/749
export const taskLaunchCardKind: ToolCardKind = {
  place: (part, { tasks }) => (launchedTask(part, tasks) ? { joinKey: null } : null),
  render: ([launch], { tasks }) => {
    const task = launchedTask(launch, tasks);
    return task && tasks ? <TaskCard task={task} onOpen={tasks.openTask} /> : null;
  },
};

function isInteractive(part: ToolCallPart): boolean {
  // A submitted response must remain visible after its action card closes.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/551
  if (part.userResponse) return true;
  if (part.mcpServer) return false;
  const name = part.vendorToolName;
  return (
    part.toolKind === "switch_mode" ||
    name === "AskUserQuestion" ||
    name === "ExitPlanMode" ||
    name === "EnterPlanMode"
  );
}

export const interactiveCardKind: ToolCardKind = {
  place: (part) => (isInteractive(part) ? { joinKey: null } : null),
  render: ([part], { renderCall }) => renderCall(part),
};

// A trail without the app's card kinds would show every call as a plain row, so placing a call throws to surface the
// missing provider. https://github.com/Brevilabs/obsidian-copilot-private/issues/995
const UNPROVIDED_TOOL_CARD_KINDS: readonly ToolCardKind[] = Object.freeze([
  Object.freeze({
    place(): never {
      throw new Error(
        "No tool card kinds are provided to place a tool call. Render the trail under ToolCardKindsContext.Provider."
      );
    },
    render: () => null,
  }),
]);

export const ToolCardKindsContext = createContext<readonly ToolCardKind[]>(
  UNPROVIDED_TOOL_CARD_KINDS
);
