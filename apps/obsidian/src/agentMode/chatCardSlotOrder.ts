import type { ChatCardSlot } from "@/agentMode/ui/chatCards";
import { feedbackCardSlot, type FeedbackCardServices } from "@/agentMode/ui/FeedbackCard";
import {
  agentDraftCardSlot,
  type AgentDraftCardServices,
} from "@/agents/agentMode/ui/AgentDraftCard";
import { connectorCardSlot } from "@/connectors/agentMode/connectorCardSlot";
import type { ConnectorChatCardProps } from "@/connectors/ui/ConnectorChatCard";

export interface ChatCardServices extends FeedbackCardServices, AgentDraftCardServices {
  connections: ConnectorChatCardProps["manager"] | undefined;
}

export function chatCardSlots(services: ChatCardServices): readonly ChatCardSlot<unknown>[] {
  return Object.freeze([
    feedbackCardSlot(services),
    connectorCardSlot(services.connections),
    agentDraftCardSlot(services),
  ]);
}
