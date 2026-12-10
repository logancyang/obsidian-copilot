import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

export function isChatArchived(chat: Pick<ChatHistoryItem, "archivedAt">): boolean {
  return chat.archivedAt !== undefined;
}
