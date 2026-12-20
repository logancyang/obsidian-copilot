import type { AgentTask } from "@/agentMode/session/AgentSession";
import type { MessageModelAttribution } from "@/agentMode/session/types";
import React, { createContext, useContext, useMemo } from "react";

export interface AgentTasksContextValue {
  tasks: readonly AgentTask[];
  openTask: (toolCallId: string) => void;
  currentModel?: MessageModelAttribution | null;
}

const AgentTasksContext = createContext<AgentTasksContextValue | null>(null);

interface AgentTasksProviderProps extends AgentTasksContextValue {
  children: React.ReactNode;
}

export const AgentTasksProvider: React.FC<AgentTasksProviderProps> = ({
  tasks,
  openTask,
  currentModel,
  children,
}) => {
  const value = useMemo(() => ({ tasks, openTask, currentModel }), [tasks, openTask, currentModel]);
  return <AgentTasksContext.Provider value={value}>{children}</AgentTasksContext.Provider>;
};

export function useAgentTasks(): AgentTasksContextValue | null {
  return useContext(AgentTasksContext);
}
