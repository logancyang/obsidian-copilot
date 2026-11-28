import type { ChatStateKey, ChatView } from "@/agentMode/session/chatExtension";
import type { CommandChat } from "@/agentMode/session/host/chatCommands";
import { fakeChat, type FakeChat } from "@/agentMode/session/testing/fakeChat";
import type {
  AskUserQuestionPrompt,
  CurrentPlan,
  PermissionPrompt,
  QueuedPrompt,
} from "@/agentMode/session/types";
import type { AgentTask } from "@copilot/protocol/tasks";

export interface FakeCommandChatState {
  permissions: PermissionPrompt[];
  questions: AskUserQuestionPrompt[];
  plan: CurrentPlan | null;
  planPermission: boolean;
  canStopTasks: boolean;
  tasks: AgentTask[];
  canWithdraw: boolean;
  queued: QueuedPrompt[];
}

export function fakeCommandChat(state: Partial<FakeCommandChatState> = {}) {
  const now: FakeCommandChatState = {
    permissions: [],
    questions: [],
    plan: null,
    planPermission: false,
    canStopTasks: true,
    tasks: [],
    canWithdraw: true,
    queued: [],
    ...state,
  };
  const cards: FakeChat = fakeChat();
  const chat = {
    getPendingToolPermissions: () => now.permissions,
    resolveToolPermission: jest.fn(),
    getPendingAskUserQuestions: () => now.questions,
    resolveAskUserQuestion: jest.fn(),
    getCurrentPlan: () => now.plan,
    hasPendingPlanPermission: () => now.planPermission,
    resolvePlanProposal: jest.fn(async (): Promise<void> => undefined),
    canStopTasks: () => now.canStopTasks,
    getTasks: () => now.tasks,
    stopTask: jest.fn(async (): Promise<void> => undefined),
    canWithdrawMessages: () => now.canWithdraw,
    getQueuedPrompts: () => now.queued,
    withdrawMessage: jest.fn(async (): Promise<void> => undefined),
    sendWaitingNow: jest.fn(async (): Promise<void> => undefined),
    readChatState: <S>(key: ChatStateKey<S>) => cards.readChatState(key),
    updateChatState: <S>(key: ChatStateKey<S>, change: (state: S, view: ChatView) => S) =>
      cards.updateChatState(key, change),
  } satisfies CommandChat;
  return { chat, cards };
}
