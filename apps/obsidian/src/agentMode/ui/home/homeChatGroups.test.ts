import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import {
  chatLastMessageAt,
  groupHomeChats,
  homeChatStatus,
  isUnread,
  isWaitingOnYou,
  needsYou,
  type LiveChatIds,
} from "@/agentMode/ui/home/homeChatGroups";

const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const ISSUE_1187 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1187";

function chat(id: string, overrides: Partial<ChatHistoryItem> = {}): ChatHistoryItem {
  return {
    id,
    title: id,
    createdAt: new Date(1_000),
    lastAccessedAt: new Date(1_000),
    ...overrides,
  };
}

function live(overrides: Partial<LiveChatIds> = {}): LiveChatIds {
  return { waiting: new Set(), running: new Set(), attention: new Set(), ...overrides };
}

function ids(chats: readonly ChatHistoryItem[]): string[] {
  return chats.map((item) => item.id);
}

describe("homeChatGroups", () => {
  describe("homeChatStatus()", () => {
    it("reads a chat waiting on the user as waiting even while it also has an unread reply", () => {
      const item = chat("a", { unread: true });

      expect(homeChatStatus(item, live({ waiting: new Set(["a"]) }))).toBe("waiting");
    });

    it("reads a running chat as running even when an earlier reply is still unread", () => {
      const item = chat("a", { unread: true });

      expect(homeChatStatus(item, live({ running: new Set(["a"]) }))).toBe("running");
    });

    it("reads a chat as unread when its saved reply is unread, its note asks for attention, or its live session does", () => {
      expect(homeChatStatus(chat("a", { unread: true }), live())).toBe("unread");
      expect(homeChatStatus(chat("a", { needsAttention: true }), live())).toBe("unread");
      expect(homeChatStatus(chat("a"), live({ attention: new Set(["a"]) }))).toBe("unread");
    });

    it("reads a read chat that is neither running nor waiting as idle", () => {
      expect(homeChatStatus(chat("a"), live())).toBe("idle");
    });

    it(`reads a read chat whose last reply waits on the user as waiting, and one marked done as idle (${ISSUE_1187})`, () => {
      expect(homeChatStatus(chat("a", { attention: "waiting" }), live())).toBe("waiting");
      expect(homeChatStatus(chat("a", { attention: "done" }), live())).toBe("idle");
    });

    it(`reads a running chat as running even when its last reply waited on the user (${ISSUE_1187})`, () => {
      const item = chat("a", { attention: "waiting" });

      expect(homeChatStatus(item, live({ running: new Set(["a"]) }))).toBe("running");
    });
  });

  describe("isUnread()", () => {
    it(`says a chat with an unread reply, a flag on its live chat, or an unseen request is unread (${ISSUE_1187})`, () => {
      expect(isUnread(chat("a", { unread: true }), live())).toBe(true);
      expect(isUnread(chat("a", { needsAttention: true }), live())).toBe(true);
      expect(isUnread(chat("a"), live({ attention: new Set(["a"]) }))).toBe(true);
    });

    it(`says a read chat is not unread, even when its last reply waits on the user (${ISSUE_1187})`, () => {
      expect(isUnread(chat("a"), live())).toBe(false);
      expect(isUnread(chat("a", { attention: "waiting" }), live())).toBe(false);
    });
  });

  describe("isWaitingOnYou()", () => {
    it(`says a chat whose last reply waits on the user is waiting on them (${ISSUE_1187})`, () => {
      expect(isWaitingOnYou(chat("a", { attention: "waiting" }), live())).toBe(true);
    });

    it(`says a chat marked done, running again, or held by an open request is not (${ISSUE_1187})`, () => {
      const waiting = chat("a", { attention: "waiting" });

      expect(isWaitingOnYou(chat("a", { attention: "done" }), live())).toBe(false);
      expect(isWaitingOnYou(waiting, live({ running: new Set(["a"]) }))).toBe(false);
      expect(isWaitingOnYou(waiting, live({ waiting: new Set(["a"]) }))).toBe(false);
    });
  });

  describe("needsYou()", () => {
    it("says a chat waiting on the user or holding an unread reply needs them", () => {
      expect(needsYou(chat("a"), live({ waiting: new Set(["a"]) }))).toBe(true);
      expect(needsYou(chat("a", { unread: true }), live())).toBe(true);
    });

    it(`says a read chat whose last reply waits on the user still needs them (${ISSUE_1187})`, () => {
      expect(needsYou(chat("a", { attention: "waiting" }), live())).toBe(true);
    });

    it("says a running chat or a read idle chat does not need the user", () => {
      expect(needsYou(chat("a", { unread: true }), live({ running: new Set(["a"]) }))).toBe(false);
      expect(needsYou(chat("a"), live())).toBe(false);
    });
  });

  describe("chatLastMessageAt()", () => {
    it(`takes the later of the last message and the last reply, ignoring when the chat was last opened (${ISSUE_1134})`, () => {
      const opened = { lastAccessedAt: new Date(99_000) };

      expect(chatLastMessageAt(chat("a", { ...opened, lastMessageAt: 5_000 }))).toBe(5_000);
      expect(
        chatLastMessageAt(chat("a", { ...opened, lastMessageAt: 5_000, lastReplyAt: 7_000 }))
      ).toBe(7_000);
    });

    it(`counts a chat with no recorded message or reply from its creation (${ISSUE_1134})`, () => {
      expect(chatLastMessageAt(chat("a", { lastAccessedAt: new Date(99_000) }))).toBe(1_000);
    });
  });

  describe("groupHomeChats()", () => {
    it("puts chats that wait on the user or have an unread reply, a failed one included, in the needs-you group", () => {
      const failed = chat("failed", {
        unread: true,
        reply: { kind: "failed", text: "Rate limited", images: [] },
      });
      const groups = groupHomeChats(
        [chat("waiting"), chat("unread", { unread: true }), failed, chat("read")],
        live({ waiting: new Set(["waiting"]) })
      );

      expect(ids(groups.needYou).sort()).toEqual(["failed", "unread", "waiting"]);
      expect(ids(groups.regular)).toEqual(["read"]);
    });

    it("keeps a running chat and a read chat in the regular group", () => {
      const groups = groupHomeChats(
        [chat("running", { unread: true }), chat("read")],
        live({ running: new Set(["running"]) })
      );

      expect(groups.needYou).toEqual([]);
      expect(ids(groups.regular).sort()).toEqual(["read", "running"]);
    });

    it("moves a chat to the regular group once it is read or its request is answered, at its place by last message", () => {
      const items = [
        chat("old", { lastMessageAt: 2_000 }),
        chat("handled", { lastMessageAt: 3_000 }),
        chat("new", { lastMessageAt: 4_000 }),
      ];

      expect(ids(groupHomeChats(items, live({ waiting: new Set(["handled"]) })).needYou)).toEqual([
        "handled",
      ]);
      expect(ids(groupHomeChats(items, live()).regular)).toEqual(["new", "handled", "old"]);
    });

    it("leaves archived chats out of both groups", () => {
      const groups = groupHomeChats(
        [chat("archived", { archivedAt: 5_000, unread: true }), chat("kept")],
        live()
      );

      expect(ids(groups.needYou)).toEqual([]);
      expect(ids(groups.regular)).toEqual(["kept"]);
    });

    it(`orders each group by last message, newest first, so a new message or reply moves a chat to the top and opening it does not (${ISSUE_1134})`, () => {
      const items = [
        chat("a", { lastMessageAt: 2_000, lastAccessedAt: new Date(50_000) }),
        chat("b", { lastMessageAt: 3_000 }),
        chat("c", { lastReplyAt: 4_000, unread: true }),
        chat("d", { lastMessageAt: 1_500, unread: true }),
      ];
      const before = groupHomeChats(items, live());

      expect(ids(before.needYou)).toEqual(["c", "d"]);
      expect(ids(before.regular)).toEqual(["b", "a"]);

      const afterNewMessage = groupHomeChats(
        [
          { ...items[0], lastMessageAt: 6_000 },
          items[1],
          items[2],
          { ...items[3], lastReplyAt: 7_000 },
        ],
        live()
      );
      expect(ids(afterNewMessage.needYou)).toEqual(["d", "c"]);
      expect(ids(afterNewMessage.regular)).toEqual(["a", "b"]);
    });

    it(`puts pinned chats first in the regular group, the most recently pinned first, and leaves a pinned chat that needs the user in the needs-you group (${ISSUE_1134})`, () => {
      const groups = groupHomeChats(
        [
          chat("recent", { lastMessageAt: 9_000 }),
          chat("pinned-first", { pinnedAt: 100, lastMessageAt: 1_000 }),
          chat("pinned-last", { pinnedAt: 200, lastMessageAt: 2_000 }),
          chat("pinned-unread", { pinnedAt: 300, unread: true }),
        ],
        live()
      );

      expect(ids(groups.needYou)).toEqual(["pinned-unread"]);
      expect(ids(groups.regular)).toEqual(["pinned-last", "pinned-first", "recent"]);
    });

    it("returns the same empty lists every time a group is empty", () => {
      const first = groupHomeChats([], live());
      const second = groupHomeChats([chat("archived", { archivedAt: 1 })], live());

      expect(first.needYou).toBe(second.needYou);
      expect(first.regular).toBe(second.regular);
    });
  });
});
