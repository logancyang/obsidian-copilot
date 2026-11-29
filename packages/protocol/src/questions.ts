import type { SessionId } from "@copilot/protocol/session";

export interface AgentQuestion {
  question: string;
  header?: string;
  options: Array<{ label: string; description?: string }>;
  multiSelect?: boolean;
  answerKey?: string;
  allowOther?: boolean;
}

export type AgentQuestionAnswers = { [answerKey: string]: string };

export interface QuestionPrompt {
  sessionId: SessionId;
  requestId: string;
  questions: AgentQuestion[];
}
