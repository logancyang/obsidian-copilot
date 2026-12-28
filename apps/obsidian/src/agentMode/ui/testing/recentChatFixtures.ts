import type { ChatSelection } from "@/agentMode/ui/hooks/useChatSelection";
import type { RecentChatActions } from "@/agentMode/ui/RecentChatMenu";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

const done = async (): Promise<void> => {};

export function inertChatActions(overrides: Partial<RecentChatActions> = {}): RecentChatActions {
  return {
    onUpdateTitle: done,
    onCopyChatLink: done,
    getChatBookmarkState: async () => "not-bookmarked",
    onSetChatBookmarked: done,
    onDeleteChat: done,
    onOpenSourceFile: () => {},
    onCloseSession: done,
    onSetChatPinned: done,
    onSetChatArchived: done,
    onDeleteChats: done,
    onArchiveChats: done,
    ...overrides,
  };
}

export function fixedSelection(
  selectedItems: readonly ChatHistoryItem[] = []
): ChatSelection<ChatHistoryItem> {
  const ids = new Set(selectedItems.map((item) => item.id));
  return {
    selectedItems,
    isSelected: (id) => ids.has(id),
    handleClick: () => false,
    handleContextMenu: () => {},
    handleKeyDown: () => {},
    clear: () => {},
  };
}
