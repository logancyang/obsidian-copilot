import type { AgentSessionListener, AgentTask } from "@/agentMode/session/AgentSession";
import { AgentMessageStore } from "@/agentMode/session/AgentMessageStore";
import { EMPTY_CHAT_STATES, type ChatStates } from "@/agentMode/session/chatExtension";
import type { CommandChat } from "@/agentMode/session/host/chatCommands";
import type { HostChat, HostChats, HostSliceSource } from "@/agentMode/session/host/SessionHost";
import { TEST_TRANSCRIPT_SOURCES } from "@/agentMode/session/testing/transcriptSources";
import type {
  AskUserQuestionPrompt,
  CurrentPlan,
  PermissionPrompt,
  QueuedPrompt,
} from "@/agentMode/session/types";
import type { PlanUsage } from "@copilot/protocol/planUsage";
import type { AgentSessionStatus } from "@copilot/protocol/session";
import type { SessionUsage } from "@copilot/protocol/sessionUsage";

export interface FakeHostChatState {
  usage: SessionUsage | null;
  planUsage: PlanUsage | null;
  status: AgentSessionStatus;
  replyRunning: boolean;
  pendingPlanPermission: boolean;
  currentPlan: CurrentPlan | null;
  toolPermissions: readonly PermissionPrompt[];
  questions: readonly AskUserQuestionPrompt[];
  tasks: readonly AgentTask[];
  queuedPrompts: readonly QueuedPrompt[];
  chatStates: ChatStates;
  canStopTasks: boolean;
  canWithdrawPrompts: boolean;
}

const IDLE_CHAT: FakeHostChatState = {
  usage: null,
  planUsage: null,
  status: "idle",
  replyRunning: false,
  pendingPlanPermission: false,
  currentPlan: null,
  toolPermissions: [],
  questions: [],
  tasks: [],
  queuedPrompts: [],
  chatStates: EMPTY_CHAT_STATES,
  canStopTasks: false,
  canWithdrawPrompts: false,
};

export class FakeHostChat implements HostChat {
  readonly listeners = new Set<AgentSessionListener>();
  readonly store = new AgentMessageStore(TEST_TRANSCRIPT_SOURCES);
  private state: FakeHostChatState;

  constructor(
    usage: SessionUsage | null = null,
    planUsage: PlanUsage | null = null,
    state: Partial<FakeHostChatState> = {}
  ) {
    this.state = { ...IDLE_CHAT, usage, planUsage, ...state };
  }

  subscribe(listener: AgentSessionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSessionUsage(): SessionUsage | null {
    return this.state.usage;
  }

  getPlanUsage(): PlanUsage | null {
    return this.state.planUsage;
  }

  getStatus(): AgentSessionStatus {
    return this.state.status;
  }

  isReplyRunning(): boolean {
    return this.state.replyRunning;
  }

  hasPendingPlanPermission(): boolean {
    return this.state.pendingPlanPermission;
  }

  getCurrentPlan(): CurrentPlan | null {
    return this.state.currentPlan;
  }

  getPendingToolPermissions(): PermissionPrompt[] {
    return [...this.state.toolPermissions];
  }

  getPendingAskUserQuestions(): AskUserQuestionPrompt[] {
    return [...this.state.questions];
  }

  getTasks(): readonly AgentTask[] {
    return this.state.tasks;
  }

  getQueuedPrompts(): readonly QueuedPrompt[] {
    return this.state.queuedPrompts;
  }

  getChatStates(): ChatStates {
    return this.state.chatStates;
  }

  canStopTasks(): boolean {
    return this.state.canStopTasks;
  }

  canWithdrawPrompts(): boolean {
    return this.state.canWithdrawPrompts;
  }

  change(next: Partial<FakeHostChatState>): void {
    this.state = { ...this.state, ...next };
    this.notify();
  }

  notify(): void {
    for (const listener of this.listeners) listener.onMessagesChanged();
  }
}

export class FakeHostChats implements HostChats {
  constructor(
    private readonly chats: Record<string, HostChat> = {},
    private readonly commandChats: Record<string, CommandChat> = {}
  ) {}

  getSession(id: string): HostChat | null {
    return this.chats[id] ?? null;
  }

  getChatUIState(id: string): CommandChat | null {
    return this.commandChats[id] ?? null;
  }
}

export class FakeHostSlice<T> implements HostSliceSource<T> {
  readonly listeners = new Set<() => void>();

  constructor(private value: T) {}

  read(): T {
    return this.value;
  }

  subscribe(onChange: () => void): () => void {
    this.listeners.add(onChange);
    return () => this.listeners.delete(onChange);
  }

  change(next: T): void {
    this.value = next;
    for (const listener of this.listeners) listener();
  }
}
