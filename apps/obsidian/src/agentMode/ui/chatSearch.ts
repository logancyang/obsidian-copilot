import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

export function isChatArchived(chat: Pick<ChatHistoryItem, "archivedAt">): boolean {
  return chat.archivedAt !== undefined;
}

export function matchChatTitles(
  chats: readonly ChatHistoryItem[],
  query: string
): ChatHistoryItem[] {
  const wanted = query.toLowerCase();
  return chats.filter((chat) => chat.title.toLowerCase().includes(wanted));
}
