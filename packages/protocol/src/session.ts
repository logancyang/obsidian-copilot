import type {
  BackendId,
  CopilotMode,
  ModelSelection,
  ModeOption,
} from "@copilot/protocol/backendState";
import type { QueuedPrompt, TranscriptMessage } from "@copilot/protocol/messages";
import type { PermissionPrompt } from "@copilot/protocol/permissions";
import type { CurrentPlan } from "@copilot/protocol/plan";
import type { ReportedModel } from "@copilot/protocol/pickerCatalog";
import type { PlanUsage } from "@copilot/protocol/planUsage";
import type { QuestionPrompt } from "@copilot/protocol/questions";
import type { SessionUsage } from "@copilot/protocol/sessionUsage";
import type { AgentTask } from "@copilot/protocol/tasks";
import { applyTranscriptOp, type TranscriptOp } from "@copilot/protocol/transcript";

export type SessionId = string;

export type LiveChatId = string;

export type AgentSessionStatus =
  | "starting"
  | "idle"
  | "running"
  | "awaiting_permission"
  | "error"
  | "closed";

export type ChatStateRecord = Readonly<Record<string, unknown>>;

export interface ChatStateKey<S> {
  readonly id: string;
  readonly initial: S;
}

export interface ChatModelState {
  current: ModelSelection;
  currentEntry: ReportedModel | null;
}

export interface ChatModeState {
  current: CopilotMode | null;
  options: ModeOption[];
}

export interface SessionState<M extends TranscriptMessage = TranscriptMessage> {
  backendId: BackendId | null;
  usage: SessionUsage | null;
  planUsage: PlanUsage | null;
  transcript: readonly M[];
  pendingToolPermissions: readonly PermissionPrompt[];
  pendingQuestions: readonly QuestionPrompt[];
  currentPlan: CurrentPlan | null;
  tasks: readonly AgentTask[];
  queuedPrompts: readonly QueuedPrompt<M["context"]>[];
  chatStates: ChatStateRecord;
  canStopTasks: boolean;
  canWithdrawMessages: boolean;
  acceptsMidTurnMessages: boolean;
  canSwitchModel: boolean | null;
  canSwitchEffort: boolean | null;
  canSwitchMode: boolean | null;
  canSwitchAgent: boolean;
  model: ChatModelState | null;
  mode: ChatModeState | null;
  isStarting: boolean;
  isTurnInFlight: boolean;
  isReplyRunning: boolean;
  hasPendingPlanPermission: boolean;
}

export const EMPTY_SESSION_STATE: SessionState<never> = Object.freeze({
  backendId: null,
  usage: null,
  planUsage: null,
  transcript: Object.freeze([]),
  pendingToolPermissions: Object.freeze([]),
  pendingQuestions: Object.freeze([]),
  currentPlan: null,
  tasks: Object.freeze([]),
  queuedPrompts: Object.freeze([]),
  chatStates: Object.freeze({}),
  canStopTasks: false,
  canWithdrawMessages: false,
  acceptsMidTurnMessages: false,
  canSwitchModel: null,
  canSwitchEffort: null,
  canSwitchMode: null,
  canSwitchAgent: false,
  model: null,
  mode: null,
  isStarting: false,
  isTurnInFlight: false,
  isReplyRunning: false,
  hasPendingPlanPermission: false,
});

export type SliceOp<S> = {
  [K in keyof S]: { type: "slice"; key: K; value: S[K] };
}[keyof S];

export function applySliceOp<S extends object>(state: S, op: SliceOp<S>): S {
  if (Object.is(state[op.key], op.value)) return state;
  return { ...state, [op.key]: op.value };
}

export type SliceKey = Exclude<keyof SessionState, "transcript">;

export type SessionOp<M extends TranscriptMessage = TranscriptMessage> =
  | SliceOp<Omit<SessionState<M>, "transcript">>
  | { type: "transcript"; op: TranscriptOp<M> };

export function applySessionOp<M extends TranscriptMessage>(
  state: SessionState<M>,
  op: SessionOp<M>
): SessionState<M> {
  if (op.type === "slice") return applySliceOp<SessionState<M>>(state, op);
  const transcript = applyTranscriptOp(state.transcript, op.op);
  return transcript === state.transcript ? state : { ...state, transcript };
}
