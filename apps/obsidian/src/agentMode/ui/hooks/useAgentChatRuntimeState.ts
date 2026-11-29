import type { LiveChatMessage, LiveChatState } from "@/agentMode/session/types";
import { useLiveChatState } from "@/agentMode/ui/hooks/useSessionSlice";
import type { LiveChatId } from "@copilot/protocol/session";

export interface AgentChatRuntimeState extends Omit<
  LiveChatState,
  | "usage"
  | "planUsage"
  | "transcript"
  | "backendId"
  | "model"
  | "mode"
  | "canSwitchModel"
  | "canSwitchEffort"
  | "canSwitchMode"
  | "canSwitchAgent"
> {
  messages: readonly LiveChatMessage[];
}

const visibleByTranscript = new WeakMap<LiveChatState["transcript"], readonly LiveChatMessage[]>();

function visibleMessages(transcript: LiveChatState["transcript"]): readonly LiveChatMessage[] {
  let visible = visibleByTranscript.get(transcript);
  if (!visible) {
    visible = transcript.filter((message) => message.isVisible);
    visibleByTranscript.set(transcript, visible);
  }
  return visible;
}

export function useAgentChatRuntimeState(liveChatId: LiveChatId): AgentChatRuntimeState {
  const state = useLiveChatState(liveChatId);
  return {
    messages: visibleMessages(state.transcript),
    pendingToolPermissions: state.pendingToolPermissions,
    pendingQuestions: state.pendingQuestions,
    currentPlan: state.currentPlan,
    tasks: state.tasks,
    queuedPrompts: state.queuedPrompts,
    chatStates: state.chatStates,
    canStopTasks: state.canStopTasks,
    canWithdrawMessages: state.canWithdrawMessages,
    acceptsMidTurnMessages: state.acceptsMidTurnMessages,
    isStarting: state.isStarting,
    isTurnInFlight: state.isTurnInFlight,
    isReplyRunning: state.isReplyRunning,
    hasPendingPlanPermission: state.hasPendingPlanPermission,
  };
}
