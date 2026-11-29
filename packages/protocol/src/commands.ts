import type { PromptContent, QueuedPrompt } from "@copilot/protocol/messages";
import type { PlanDecisionAction } from "@copilot/protocol/plan";
import type { AgentQuestionAnswers } from "@copilot/protocol/questions";

export type ChatCommand<TContext = unknown> =
  | { name: "send"; text: string; context?: TContext; promptContent?: PromptContent[] }
  | { name: "cancel" }
  | { name: "takeWithdrawnPrompts" }
  | { name: "resolvePermission"; toolCallId: string; optionId: string }
  | { name: "answerQuestion"; requestId: string; answers: AgentQuestionAnswers }
  | {
      name: "resolvePlan";
      proposalId: string;
      decision: PlanDecisionAction;
      feedbackText?: string;
    }
  | { name: "stopTask"; taskId: string }
  | { name: "withdrawMessage"; promptId: string }
  | { name: "sendWaitingNow" }
  | { name: "actOnChatCard"; cardKey: string; action: string; args?: unknown };

export type CommandRefusalCode =
  | "unknown_chat"
  | "not_pending"
  | "unsupported"
  | "invalid"
  | "failed"
  | "disconnected";

export type CommandRefusal = { ok: false; code: CommandRefusalCode; message: string };

export type CommandResult<TContext = unknown> =
  | { ok: true; withdrawnPrompts?: readonly QueuedPrompt<TContext>[] }
  | CommandRefusal;
