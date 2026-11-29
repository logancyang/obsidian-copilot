import type { LiveChatMessage } from "@/agentMode/session/types";
import { USER_SENDER } from "@/constants";
import type { ChatStateKey, ChatStateRecord } from "@copilot/protocol/session";
import React, { createContext } from "react";

export interface ChatCardContext {
  act: (action: string, args?: unknown) => void;
}

export type ActOnChatCard = (cardKey: string, action: string, args?: unknown) => void;

export interface PlacedChatCard {
  id: string;
  afterUserMessageId: string | null;
}

export interface ChatCardSlot<S> {
  key: ChatStateKey<S>;
  place(state: S, messages: ReadonlyArray<LiveChatMessage>): readonly PlacedChatCard[];
  render(state: S, cardId: string, ctx: ChatCardContext): React.ReactNode;
}

export const NO_PLACED_CHAT_CARDS: readonly PlacedChatCard[] = Object.freeze([]);

export function defineChatCardSlot<S>(slot: ChatCardSlot<S>): ChatCardSlot<unknown> {
  return Object.freeze(slot);
}

// A pane without the app's card slots would silently drop every card a chat raises, so placing cards throws to
// surface the missing provider. https://github.com/Brevilabs/obsidian-copilot-private/issues/995
const UNPROVIDED_CHAT_CARD_SLOTS: readonly ChatCardSlot<unknown>[] = Object.freeze([
  defineChatCardSlot({
    key: Object.freeze({ id: "unprovided-chat-card-slots", initial: null }),
    place(): never {
      throw new Error(
        "No chat card slots are provided to place a chat's cards. Render the pane under ChatCardSlotsContext.Provider."
      );
    },
    render: () => null,
  }),
]);

export const ChatCardSlotsContext = createContext<readonly ChatCardSlot<unknown>[]>(
  UNPROVIDED_CHAT_CARD_SLOTS
);

export function findTrailingCardIndex(
  messages: ReadonlyArray<LiveChatMessage>,
  afterUserMessageId: string | null
): number {
  const start = messages.findIndex((message) => message.id === afterUserMessageId);
  if (start === -1) return messages.length - 1;
  const nextUser = messages.findIndex(
    (message, index) => index > start && message.sender === USER_SENDER
  );
  return nextUser === -1 ? messages.length - 1 : nextUser - 1;
}

export function placeChatCards(
  visible: ReadonlyArray<LiveChatMessage>,
  messages: ReadonlyArray<LiveChatMessage>,
  states: ChatStateRecord,
  actOnCard: ActOnChatCard,
  slots: readonly ChatCardSlot<unknown>[]
): ReadonlyMap<number, readonly React.ReactNode[]> {
  const byIndex = new Map<number, React.ReactNode[]>();
  for (const slot of slots) {
    const state = Object.prototype.hasOwnProperty.call(states, slot.key.id)
      ? states[slot.key.id]
      : slot.key.initial;
    const ctx: ChatCardContext = {
      act: (action, args) => actOnCard(slot.key.id, action, args),
    };
    for (const card of slot.place(state, messages)) {
      const index = findTrailingCardIndex(visible, card.afterUserMessageId);
      if (index === -1) continue;
      byIndex.set(index, [
        ...(byIndex.get(index) ?? []),
        <React.Fragment key={`${slot.key.id}:${card.id}`}>
          {slot.render(state, card.id, ctx)}
        </React.Fragment>,
      ]);
    }
  }
  return byIndex;
}
