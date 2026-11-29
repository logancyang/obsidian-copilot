import type { PlanDecisionAction } from "@copilot/protocol/plan";
import type { AgentQuestionAnswers } from "@copilot/protocol/questions";
import type { LiveChatId } from "@copilot/protocol/session";

export type ChatCommand =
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

export type HostCommand =
  | { name: "createChat" }
  | { name: "closeTab"; liveChatId: LiveChatId }
  | { name: "renameChat"; liveChatId: LiveChatId; label: string }
  | { name: "setTabStripShown"; shown: boolean };

export type CommandRefusalCode =
  | "unknown_chat"
  | "not_pending"
  | "unsupported"
  | "invalid"
  | "busy"
  | "failed"
  | "disconnected";

export type CommandResult = { ok: true } | { ok: false; code: CommandRefusalCode; message: string };
