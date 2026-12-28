import type { ChatCardSlot } from "@/agentMode/ui/chatCards";
import { feedbackCardSlot } from "@/agentMode/ui/FeedbackCard";
import { signInCardSlot } from "@/agentMode/ui/AgentModeStatus";
import { agentDraftCardSlot } from "@/agents/agentMode/ui/AgentDraftCard";
import { connectorCardSlot } from "@/connectors/agentMode/connectorCardSlot";

export const CHAT_CARD_SLOTS: readonly ChatCardSlot<unknown>[] = [
  signInCardSlot,
  feedbackCardSlot,
  connectorCardSlot,
  agentDraftCardSlot,
];
