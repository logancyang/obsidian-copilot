import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

export function isChatArchived(
  chat: Pick<ChatHistoryItem, "id" | "archivedAt">,
  aged: ReadonlySet<string>
): boolean {
  return chat.archivedAt !== undefined || aged.has(chat.id);
}
