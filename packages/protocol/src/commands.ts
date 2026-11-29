import type { PlanDecisionAction } from "@copilot/protocol/plan";
import type { AgentQuestionAnswers } from "@copilot/protocol/questions";

export type ChatCommand =
  | { name: "resolvePermission"; toolCallId: string; optionId: string }
  | { name: "answerQuestion"; requestId: string; answers: AgentQuestionAnswers }
  | {
      name: "resolvePlan";
      proposalId: string;
      decision: PlanDecisionAction;
      feedbackText?: string;
    };

export type CommandRefusalCode =
  | "unknown_chat"
  | "not_pending"
  | "invalid"
  | "failed"
  | "disconnected";

export type CommandResult = { ok: true } | { ok: false; code: CommandRefusalCode; message: string };
