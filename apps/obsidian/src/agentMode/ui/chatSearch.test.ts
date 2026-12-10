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

const NONE: ReadonlySet<string> = new Set();

describe("chatSearch", () => {
  describe("isChatArchived()", () => {
    it("says a chat the user archived is archived and any other chat is not", () => {
      expect(isChatArchived(chat("Old", { archivedAt: 1_700_000_000_000 }), NONE)).toBe(true);
      expect(isChatArchived(chat("Current"), NONE)).toBe(false);
    });

    it("says a chat the new home archived for its age is archived, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1142", () => {
      expect(isChatArchived(chat("Quiet"), new Set(["Chats/Quiet.md"]))).toBe(true);
    });
  });
});
