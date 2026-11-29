import type { CommandChat } from "@/agentMode/session/host/chatCommands";
import type {
  AskUserQuestionPrompt,
  CurrentPlan,
  PermissionPrompt,
} from "@/agentMode/session/types";

export interface FakeCommandChatState {
  permissions: PermissionPrompt[];
  questions: AskUserQuestionPrompt[];
  plan: CurrentPlan | null;
  planPermission: boolean;
}

export function fakeCommandChat(state: Partial<FakeCommandChatState> = {}) {
  const now: FakeCommandChatState = {
    permissions: [],
    questions: [],
    plan: null,
    planPermission: false,
    ...state,
  };
  const chat = {
    getPendingToolPermissions: () => now.permissions,
    resolveToolPermission: jest.fn(),
    getPendingAskUserQuestions: () => now.questions,
    resolveAskUserQuestion: jest.fn(),
    getCurrentPlan: () => now.plan,
    hasPendingPlanPermission: () => now.planPermission,
    resolvePlanProposal: jest.fn(async (): Promise<void> => undefined),
  } satisfies CommandChat;
  return { chat };
}
