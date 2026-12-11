import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import {
  chatLastMessageAt,
  groupHomeChats,
  homeChatStatus,
  needsYou,
  splitQuietChats,
  type LiveChatIds,
} from "@/agentMode/ui/home/homeChatGroups";

const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";
const NOW = Date.UTC(2026, 11, 10, 12, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOT_RESPONDING: ReadonlySet<string> = new Set();
const NOT_BOOKMARKED: ReadonlySet<string> = new Set();
const DAY = 24 * HOUR;
const QUIET_48H = 48 * HOUR;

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
  });

  describe("needsYou()", () => {
    it("says a chat waiting on the user or holding an unread reply needs them", () => {
      expect(needsYou(chat("a"), live({ waiting: new Set(["a"]) }))).toBe(true);
      expect(needsYou(chat("a", { unread: true }), live())).toBe(true);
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

  describe("splitQuietChats()", () => {
    it(`lists a chat 47 hours 59 minutes after its last reply and archives it at 48 hours (${ISSUE_1135})`, () => {
      const repliedAt = NOW - 48 * HOUR;
      const items = [chat("a", { lastReplyAt: repliedAt })];

      expect(
        ids(splitQuietChats(items, NOW - MINUTE, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).listed)
      ).toEqual(["a"]);
      expect(
        ids(splitQuietChats(items, NOW, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).aged)
      ).toEqual(["a"]);
      expect(splitQuietChats(items, NOW, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).listed).toEqual(
        []
      );
    });

    it(`archives a chat whose last reply is 48 hours old however recently it was opened, so opening an aged chat leaves it archived (${ISSUE_1135})`, () => {
      const opened = chat("a", { lastReplyAt: NOW - 72 * HOUR, lastAccessedAt: new Date(NOW) });

      expect(
        ids(splitQuietChats([opened], NOW, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).aged)
      ).toEqual(["a"]);
    });

    it(`ages a chat from a message sent after its last reply, so a new message returns an aged chat to the list (${ISSUE_1135})`, () => {
      const answered = chat("a", { lastReplyAt: NOW - 72 * HOUR, lastMessageAt: NOW - MINUTE });

      expect(
        ids(splitQuietChats([answered], NOW, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).listed)
      ).toEqual(["a"]);
    });

    it(`keeps a responding chat listed however old its last reply is, as one answering a message just sent in it (${ISSUE_1135})`, () => {
      const answering = chat("a", { lastReplyAt: NOW - 72 * HOUR });

      expect(
        ids(splitQuietChats([answering], NOW, new Set(["a"]), NOT_BOOKMARKED, QUIET_48H).listed)
      ).toEqual(["a"]);
    });

    it(`archives an unread chat, a failed chat and a chat waiting on an approval once their last reply is 48 hours old (${ISSUE_1135})`, () => {
      const old = NOW - 49 * HOUR;
      const items = [
        chat("unread", { lastReplyAt: old, unread: true }),
        chat("failed", {
          lastReplyAt: old,
          unread: true,
          reply: { kind: "failed", text: "Rate limit reached", images: [] },
        }),
        chat("waiting", {
          lastReplyAt: old,
          unread: true,
          reply: { kind: "waiting", text: "Write Launch/Plan.md", images: [] },
        }),
      ];

      expect(
        ids(splitQuietChats(items, NOW, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).aged)
      ).toEqual(["unread", "failed", "waiting"]);
    });

    it(`keeps a pinned chat listed however old its last reply is (${ISSUE_1135})`, () => {
      const pinned = chat("a", {
        lastReplyAt: NOW - 30 * 24 * HOUR,
        pinnedAt: NOW - 29 * 24 * HOUR,
      });

      expect(
        ids(splitQuietChats([pinned], NOW, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).listed)
      ).toEqual(["a"]);
    });

    it(`keeps a bookmarked chat listed however old its last reply is, and never reports it as the next to age (${ISSUE_1135})`, () => {
      const bookmarked = chat("a", { lastReplyAt: NOW - 7 * 24 * HOUR });

      const split = splitQuietChats([bookmarked], NOW, NOT_RESPONDING, new Set(["a"]), QUIET_48H);

      expect(ids(split.listed)).toEqual(["a"]);
      expect(split.agesNextAt).toBe(Infinity);
    });

    it(`keeps a chat with a week-old reply listed for 48 hours from the time it is kept from, as Unarchive or unpinning sets it, then archives it with its reply time unchanged (${ISSUE_1135})`, () => {
      const weekOld = NOW - 7 * 24 * HOUR;
      const kept = chat("a", { lastReplyAt: weekOld, keptFrom: NOW });

      expect(
        ids(
          splitQuietChats(
            [kept],
            NOW + 48 * HOUR - MINUTE,
            NOT_RESPONDING,
            NOT_BOOKMARKED,
            QUIET_48H
          ).listed
        )
      ).toEqual(["a"]);
      const [aged] = splitQuietChats(
        [kept],
        NOW + 48 * HOUR,
        NOT_RESPONDING,
        NOT_BOOKMARKED,
        QUIET_48H
      ).aged;
      expect(aged?.lastReplyAt).toBe(weekOld);
    });

    it(`ages a chat out after the chosen duration: at 24 hours a day after its last reply, and at 7 days not six days after it (${ISSUE_1135})`, () => {
      const dayOld = chat("day", { lastReplyAt: NOW - DAY });
      const sixDaysOld = chat("six", { lastReplyAt: NOW - 6 * DAY });

      expect(
        ids(splitQuietChats([dayOld], NOW - MINUTE, NOT_RESPONDING, NOT_BOOKMARKED, DAY).listed)
      ).toEqual(["day"]);
      expect(ids(splitQuietChats([dayOld], NOW, NOT_RESPONDING, NOT_BOOKMARKED, DAY).aged)).toEqual(
        ["day"]
      );
      expect(
        ids(splitQuietChats([sixDaysOld], NOW, NOT_RESPONDING, NOT_BOOKMARKED, 7 * DAY).listed)
      ).toEqual(["six"]);
    });

    it(`lists a two-day-old chat again once the duration grows from 24 hours to 7 days (${ISSUE_1135})`, () => {
      const twoDaysOld = [chat("a", { lastReplyAt: NOW - 2 * DAY })];

      expect(
        ids(splitQuietChats(twoDaysOld, NOW, NOT_RESPONDING, NOT_BOOKMARKED, DAY).aged)
      ).toEqual(["a"]);
      expect(
        ids(splitQuietChats(twoDaysOld, NOW, NOT_RESPONDING, NOT_BOOKMARKED, 7 * DAY).listed)
      ).toEqual(["a"]);
    });

    it(`archives no chat for its age with auto-archive off, so a week-old chat stays listed and none is due to age (${ISSUE_1135})`, () => {
      const weekOld = [chat("a", { lastReplyAt: NOW - 7 * DAY })];

      const split = splitQuietChats(weekOld, NOW, NOT_RESPONDING, NOT_BOOKMARKED, Infinity);

      expect(ids(split.listed)).toEqual(["a"]);
      expect(split.agesNextAt).toBe(Infinity);
    });

    it(`ages a chat with no reply time from its creation (${ISSUE_1135})`, () => {
      const created = chat("a", { createdAt: new Date(NOW - 48 * HOUR) });

      expect(
        ids(splitQuietChats([created], NOW, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).aged)
      ).toEqual(["a"]);
    });

    it(`reports when the next listed chat ages out, and never for a home with only pinned or aged chats (${ISSUE_1135})`, () => {
      const items = [
        chat("soon", { lastReplyAt: NOW - 47 * HOUR }),
        chat("later", { lastReplyAt: NOW - HOUR }),
        chat("pinned", { lastReplyAt: NOW - 72 * HOUR, pinnedAt: NOW }),
      ];

      expect(
        splitQuietChats(items, NOW, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).agesNextAt
      ).toBe(NOW + HOUR);
      expect(
        splitQuietChats([items[2]], NOW, NOT_RESPONDING, NOT_BOOKMARKED, QUIET_48H).agesNextAt
      ).toBe(Infinity);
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
