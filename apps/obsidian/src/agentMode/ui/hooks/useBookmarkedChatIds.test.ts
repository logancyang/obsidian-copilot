import { bookmarkedChatIds, useBookmarkedChatIds } from "@/agentMode/ui/hooks/useBookmarkedChatIds";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { buildNativeChatId } from "@/utils/nativeChatId";
import { chatBookmark, makeBookmarksApp } from "@/utils/testing/fakeBookmarks";
import { act, renderHook } from "@testing-library/react";

const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";
const EPOCHS = { "chats/plan.md": 1_000, "chats/budget.md": 2_000 };

function chat(id: string): ChatHistoryItem {
  return { id, title: id, createdAt: new Date(1_000), lastAccessedAt: new Date(1_000) };
}

const ITEMS = [chat("chats/plan.md"), chat("chats/budget.md")];

describe("useBookmarkedChatIds", () => {
  describe("bookmarkedChatIds()", () => {
    it(`returns the chats bookmarked in Obsidian's Bookmarks right now, for a reader that does not follow changes such as Copilot search (https://github.com/Brevilabs/obsidian-copilot-private/issues/1142)`, () => {
      const { app } = makeBookmarksApp([chatBookmark(1_000)], EPOCHS);

      expect(bookmarkedChatIds(app, ITEMS)).toEqual(new Set(["chats/plan.md"]));
    });
  });

  describe("useBookmarkedChatIds()", () => {
    it(`returns the listed chats whose chat link is in Obsidian's Bookmarks, inside a bookmark group too (${ISSUE_1135})`, () => {
      const { app } = makeBookmarksApp(
        [{ type: "group", title: "Kept", items: [chatBookmark(2_000)] }],
        EPOCHS
      );

      const { result } = renderHook(() => useBookmarkedChatIds(app, ITEMS));

      expect(result.current).toEqual(new Set(["chats/budget.md"]));
    });

    it(`follows a bookmark added or removed in Obsidian's Bookmarks pane without the list reloading (${ISSUE_1135})`, () => {
      const { app, bookmarks } = makeBookmarksApp([chatBookmark(1_000)], EPOCHS);
      const { result } = renderHook(() => useBookmarkedChatIds(app, ITEMS));

      act(() => bookmarks.removeItem(bookmarks.items[0]));
      expect(result.current).toEqual(new Set());

      act(() => bookmarks.addItem(chatBookmark(2_000)));
      expect(result.current).toEqual(new Set(["chats/budget.md"]));
    });

    it(`counts no chat as bookmarked while the Bookmarks core plugin is turned off, and counts them again once it is on (${ISSUE_1135})`, () => {
      const { app, setEnabled } = makeBookmarksApp([chatBookmark(1_000)], EPOCHS);
      const { result } = renderHook(() => useBookmarkedChatIds(app, ITEMS));

      act(() => setEnabled(false));
      expect(result.current).toEqual(new Set());

      act(() => setEnabled(true));
      expect(result.current).toEqual(new Set(["chats/plan.md"]));
    });

    it(`counts a chat whose note is bookmarked as a file, as bookmarking it from the file explorer does (${ISSUE_1135})`, () => {
      const { app } = makeBookmarksApp([{ type: "file", path: "chats/plan.md" }], EPOCHS);

      const { result } = renderHook(() => useBookmarkedChatIds(app, ITEMS));

      expect(result.current).toEqual(new Set(["chats/plan.md"]));
    });

    it(`counts a bookmark on the folder of a chat's note, a chat link of another vault, and a chat with no note as not bookmarked (${ISSUE_1135})`, () => {
      const native = chat(buildNativeChatId("claude", "s1"));
      const { app } = makeBookmarksApp(
        [
          { type: "folder", path: "chats" },
          { type: "file", path: "chats" },
          { type: "url", url: "obsidian://copilot-chat?vault=Other&id=epoch%3A2000" },
        ],
        EPOCHS
      );

      const { result } = renderHook(() => useBookmarkedChatIds(app, [...ITEMS, native]));

      expect(result.current).toEqual(new Set());
    });

    it("stops following Obsidian's Bookmarks once the home is gone", () => {
      const { app, bookmarks, internalPlugins } = makeBookmarksApp([], EPOCHS);
      const { unmount } = renderHook(() => useBookmarkedChatIds(app, ITEMS));

      unmount();

      expect(bookmarks.listenerCount() + internalPlugins.listenerCount()).toBe(0);
    });
  });
});
