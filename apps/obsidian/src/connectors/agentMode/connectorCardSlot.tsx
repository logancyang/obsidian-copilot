import { defineChatCardSlot, NO_PLACED_CHAT_CARDS } from "@/agentMode/ui/chatCards";
import { CONNECTOR_CARDS } from "@/connectors/agentMode/connectorCards";
import { ConnectorChatCard, type ConnectorChatCardProps } from "@/connectors/ui/ConnectorChatCard";
import { USER_SENDER } from "@/constants";
import React from "react";

export function connectorCardSlot(manager: ConnectorChatCardProps["manager"] | undefined) {
  return defineChatCardSlot({
    key: CONNECTOR_CARDS,
    place: (cards, messages) => {
      const shown = cards.filter((card) => !card.dismissed);
      if (shown.length === 0) return NO_PLACED_CHAT_CARDS;
      const userMessageIds = messages
        .filter((message) => message.sender === USER_SENDER)
        .map((message) => message.id);
      return shown.map((card) => ({
        id: card.serviceId,
        afterUserMessageId: userMessageIds[card.afterUserTurn - 1] ?? null,
      }));
    },
    render: (_cards, serviceId, { act }) =>
      manager ? (
        <ConnectorChatCard
          serviceId={serviceId}
          manager={manager}
          onDismiss={() => act("dismiss", { serviceId })}
        />
      ) : null,
  });
}
