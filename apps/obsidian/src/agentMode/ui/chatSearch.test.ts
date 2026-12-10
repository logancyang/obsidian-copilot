import { isChatArchived } from "@/agentMode/ui/chatSearch";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

function chat(title: string, extra: Partial<ChatHistoryItem> = {}): ChatHistoryItem {
  return {
    id: `Chats/${title}.md`,
    title,
    createdAt: new Date(0),
    lastAccessedAt: new Date(0),
    ...extra,
  };
}

describe("chatSearch", () => {
  describe("isChatArchived()", () => {
    it("says a chat the user archived is archived and any other chat is not", () => {
      expect(isChatArchived(chat("Old", { archivedAt: 1_700_000_000_000 }))).toBe(true);
      expect(isChatArchived(chat("Current"))).toBe(false);
    });
  });
});
