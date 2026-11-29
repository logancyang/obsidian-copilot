import type { AgentChatBackend } from "@/agentMode/session/AgentChatBackend";
import type { AskUserQuestionPrompt, PlanDecisionAction } from "@/agentMode/session/types";
import { logError } from "@/logger";
import type { ChatCommand, CommandRefusalCode, CommandResult } from "@copilot/protocol/commands";

export type CommandChat = Pick<
  AgentChatBackend,
  | "getPendingToolPermissions"
  | "resolveToolPermission"
  | "getPendingAskUserQuestions"
  | "resolveAskUserQuestion"
  | "getCurrentPlan"
  | "hasPendingPlanPermission"
  | "resolvePlanProposal"
>;

const OK: CommandResult = Object.freeze({ ok: true });

const PLAN_DECISIONS: readonly PlanDecisionAction[] = Object.freeze([
  "approve",
  "reject",
  "feedback",
]);

function refuse(code: CommandRefusalCode, message: string): CommandResult {
  return { ok: false, code, message };
}

// A command can come from any device, so the host checks it against the chat before it runs anything, and the first answer to a prompt wins. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
export async function runChatCommand(
  chat: CommandChat | null,
  command: ChatCommand
): Promise<CommandResult> {
  if (!chat) return refuse("unknown_chat", "That chat is not open.");
  if (typeof command !== "object" || command === null) {
    return refuse("invalid", "That is not a command.");
  }
  try {
    return await run(chat, command);
  } catch (error) {
    // An exception's text can name local paths, and a result can cross to another device, so the error stays in the host's log. https://github.com/Brevilabs/obsidian-copilot-private/issues/611
    logError(`[AgentMode] ${command.name} failed`, error);
    return refuse("failed", "The host could not run this command.");
  }
}

async function run(chat: CommandChat, command: ChatCommand): Promise<CommandResult> {
  switch (command.name) {
    case "resolvePermission": {
      const request = chat
        .getPendingToolPermissions()
        .find(({ toolCall }) => toolCall.toolCallId === command.toolCallId);
      if (!request) return refuse("not_pending", "That permission request was already answered.");
      if (!request.options.some(({ optionId }) => optionId === command.optionId)) {
        return refuse("invalid", "That permission request does not offer this option.");
      }
      chat.resolveToolPermission(command.toolCallId, command.optionId);
      return OK;
    }
    case "answerQuestion": {
      const request = chat
        .getPendingAskUserQuestions()
        .find(({ requestId }) => requestId === command.requestId);
      if (!request) return refuse("not_pending", "That question was already answered.");
      if (!answersFit(request, command.answers)) {
        return refuse("invalid", "The answers do not match the question.");
      }
      chat.resolveAskUserQuestion(command.requestId, command.answers);
      return OK;
    }
    case "resolvePlan": {
      if (
        !PLAN_DECISIONS.includes(command.decision) ||
        !(command.feedbackText === undefined || typeof command.feedbackText === "string")
      ) {
        return refuse("invalid", "That is not a plan decision.");
      }
      const plan = chat.getCurrentPlan();
      if (
        plan?.id !== command.proposalId ||
        plan.decision !== "pending" ||
        !chat.hasPendingPlanPermission()
      ) {
        return refuse("not_pending", "That plan is no longer waiting for a decision.");
      }
      await chat.resolvePlanProposal(command.proposalId, command.decision, command.feedbackText);
      return OK;
    }
    default:
      return refuse("invalid", "The host does not know this command.");
  }
}

function answersFit(request: AskUserQuestionPrompt, answers: unknown): boolean {
  if (typeof answers !== "object" || answers === null || Array.isArray(answers)) return false;
  const keys = new Set(request.questions.map((q) => q.answerKey ?? q.question));
  return Object.entries(answers).every(
    ([key, value]) => keys.has(key) && typeof value === "string"
  );
}
