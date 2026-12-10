import { isChatArchived, matchChatTitles } from "@/agentMode/ui/chatSearch";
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
  describe("matchChatTitles()", () => {
    it("keeps the chats whose title contains the query, ignoring case, in the order given", () => {
      const chats = [chat("Launch video plan"), chat("Pricing page"), chat("Relaunch email")];

      expect(matchChatTitles(chats, "LAUNCH").map(({ title }) => title)).toEqual([
        "Launch video plan",
        "Relaunch email",
      ]);
    });

    it("matches an archived chat like any other (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)", () => {
      const archived = chat("Launch risks review", { archivedAt: 1 });

      expect(matchChatTitles([archived], "risks")).toEqual([archived]);
    });

    it("returns no chats when no title contains the query", () => {
      expect(matchChatTitles([chat("Pricing page")], "zebra")).toEqual([]);
    });
  });

  describe("isChatArchived()", () => {
    it("says a chat the user archived is archived and any other chat is not", () => {
      expect(isChatArchived(chat("Old", { archivedAt: 1_700_000_000_000 }))).toBe(true);
      expect(isChatArchived(chat("Current"))).toBe(false);
    });
  });
});
