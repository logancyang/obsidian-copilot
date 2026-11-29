import type { AgentChatMessage } from "@/agentMode/session/types";
import { useCallback, useSyncExternalStore } from "react";

interface TaskMessageSource {
  subscribe(listener: () => void): () => void;
  getTaskMessages(toolCallId: string): readonly AgentChatMessage[];
}

const NO_TASK_MESSAGES: readonly AgentChatMessage[] = Object.freeze([]);

// A task's own messages are not part of the chat the pane reads from the session client, so an open task's view follows the chat directly. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
export function useTaskMessages(
  backend: TaskMessageSource,
  toolCallId: string | undefined
): readonly AgentChatMessage[] {
  const subscribe = useCallback((onChange: () => void) => backend.subscribe(onChange), [backend]);
  return useSyncExternalStore(subscribe, () =>
    toolCallId === undefined ? NO_TASK_MESSAGES : backend.getTaskMessages(toolCallId)
  );
}
