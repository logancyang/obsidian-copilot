import type { AgentSessionListener, AgentTask } from "@/agentMode/session/AgentSession";
import { AgentMessageStore } from "@/agentMode/session/AgentMessageStore";
import {
  EMPTY_CHAT_STATES,
  readChatState,
  withChatState,
  type ChatStateKey,
  type ChatStates,
  type ChatView,
} from "@/agentMode/session/chatExtension";
import type { HostChat, HostChats, HostSliceSource } from "@/agentMode/session/host/SessionHost";
import { fakeChatView } from "@/agentMode/session/testing/fakeChat";
import { TEST_TRANSCRIPT_SOURCES } from "@/agentMode/session/testing/transcriptSources";
import type {
  AskUserQuestionPrompt,
  BackendState,
  CurrentPlan,
  PermissionPrompt,
  PromptContent,
  QueuedPrompt,
  StopReason,
} from "@/agentMode/session/types";
import type { MessageContext } from "@/types/message";
import type { PlanUsage } from "@copilot/protocol/planUsage";
import type { AgentSessionStatus } from "@copilot/protocol/session";
import type { SessionUsage } from "@copilot/protocol/sessionUsage";

export interface FakeHostChatState {
  internalId: string;
  backendId: string;
  backendState: BackendState | null;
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
  acceptsMidTurnPrompts: boolean;
  canSwitchModel: boolean | null;
  canSwitchEffort: boolean | null;
  canSwitchMode: boolean | null;
}

const IDLE_CHAT: FakeHostChatState = {
  internalId: "chat-1",
  backendId: "claude",
  backendState: null,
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
  acceptsMidTurnPrompts: false,
  canSwitchModel: null,
  canSwitchEffort: null,
  canSwitchMode: null,
};

export class FakeHostChat implements HostChat {
  readonly listeners = new Set<AgentSessionListener>();
  readonly store = new AgentMessageStore(TEST_TRANSCRIPT_SOURCES);
  readonly sendPrompt = jest.fn(
    (
      _text: string,
      _context?: MessageContext,
      _promptContent?: PromptContent[]
    ): { userMessageId: string; turn: Promise<StopReason> } => ({
      userMessageId: "sent-1",
      turn: Promise.resolve("end_turn"),
    })
  );
  readonly cancel = jest.fn(async (_options?: { keepUnread?: boolean }): Promise<void> => {});
  readonly takeWithdrawnPrompts = jest.fn((): readonly QueuedPrompt[] => []);
  readonly resolveToolPermission = jest.fn();
  readonly resolveAskUserQuestion = jest.fn();
  readonly resolvePlanProposal = jest.fn(async (): Promise<void> => {});
  readonly stopTask = jest.fn(async (): Promise<void> => {});
  readonly withdrawPrompt = jest.fn(async (): Promise<void> => {});
  private state: FakeHostChatState;

  constructor(
    usage: SessionUsage | null = null,
    planUsage: PlanUsage | null = null,
    state: Partial<FakeHostChatState> = {}
  ) {
    this.state = { ...IDLE_CHAT, usage, planUsage, ...state };
  }

  get internalId(): string {
    return this.state.internalId;
  }

  get backendId(): string {
    return this.state.backendId;
  }

  subscribe(listener: AgentSessionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getState(): BackendState | null {
    return this.state.backendState;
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

  acceptsMidTurnPrompts(): boolean {
    return this.state.acceptsMidTurnPrompts;
  }

  canSwitchModel(): boolean | null {
    return this.state.canSwitchModel;
  }

  canSwitchEffort(): boolean | null {
    return this.state.canSwitchEffort;
  }

  canSwitchMode(): boolean | null {
    return this.state.canSwitchMode;
  }

  readChatState<S>(key: ChatStateKey<S>): S {
    return readChatState(this.state.chatStates, key);
  }

  updateChatState<S>(key: ChatStateKey<S>, change: (state: S, view: ChatView) => S): void {
    const next = change(this.readChatState(key), fakeChatView());
    this.change({ chatStates: withChatState(this.state.chatStates, key, next) });
  }

  change(next: Partial<FakeHostChatState>): void {
    this.state = { ...this.state, ...next };
    this.notify();
  }

  changeModel(next: Partial<FakeHostChatState>): void {
    this.state = { ...this.state, ...next };
    for (const listener of this.listeners) listener.onModelChanged?.();
  }

  notify(): void {
    for (const listener of this.listeners) listener.onMessagesChanged();
  }
}

export class FakeHostChats implements HostChats {
  readonly tiedToAgent = new Set<string>();

  constructor(private readonly chats: Record<string, HostChat> = {}) {}

  getSession(id: string): HostChat | null {
    return this.chats[id] ?? null;
  }

  isTiedToAgent(id: string): boolean {
    return this.tiedToAgent.has(id);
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
