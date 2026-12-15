import type { LiveChatIds } from "@/agentMode/ui/home/homeChatGroups";
import {
  pickHomeChats,
  RECENT_CHAT_MS,
  type HomeChatPickInput,
  type HomeChatPicks,
} from "@/agentMode/ui/home/homeChatPicks";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

const ISSUE_1135 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1135";
const ISSUE_1146 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";
const ISSUE_1136 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1136";
const NOW = Date.UTC(2026, 11, 11, 12, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const NO_IDS: ReadonlySet<string> = new Set();

function chat(id: string, lastReplyAt: number, overrides: Partial<ChatHistoryItem> = {}) {
  return {
    id,
    title: id,
    createdAt: new Date(lastReplyAt - HOUR),
    lastAccessedAt: new Date(lastReplyAt),
    lastReplyAt,
    ...overrides,
  } satisfies ChatHistoryItem;
}

function live(overrides: Partial<LiveChatIds> = {}): LiveChatIds {
  return { waiting: new Set(), running: new Set(), attention: new Set(), ...overrides };
}

function pick(
  items: readonly ChatHistoryItem[],
  overrides: Partial<Omit<HomeChatPickInput, "items">> = {}
): HomeChatPicks {
  return pickHomeChats({
    items,
    live: live(),
    nowMs: NOW,
    leaveOut: NO_IDS,
    archivedCount: 0,
    ...overrides,
  });
}

function ids(chats: readonly ChatHistoryItem[]): string[] {
  return chats.map((item) => item.id);
}

describe("homeChatPicks", () => {
  describe("pickHomeChats()", () => {
    it(`lists the chats that need the user newest first, then the pinned chats latest pin first, then the chats talked to in the last 48 hours newest first (${ISSUE_1146})`, () => {
      const items = [
        chat("quiet-hour", NOW - HOUR),
        chat("unread", NOW - 3 * HOUR, { unread: true }),
        chat("yesterday", NOW - DAY),
        chat("waiting", NOW - 2 * HOUR),
        chat("problem", NOW - 4 * HOUR, { needsAttention: true }),
        chat("pinned-early", NOW - 2 * DAY, { pinnedAt: NOW - 9 * DAY }),
        chat("pinned-late", NOW - 9 * DAY, { pinnedAt: NOW - DAY }),
      ];

      const picks = pick(items, { live: live({ waiting: new Set(["waiting"]) }) });

      expect(ids(picks.needYou)).toEqual(["waiting", "unread", "problem"]);
      expect(ids(picks.pinned)).toEqual(["pinned-late", "pinned-early"]);
      expect(ids(picks.recent)).toEqual(["quiet-hour", "yesterday"]);
    });

    it(`keeps a chat that needs the user on the home whatever its age, as a week-old unanswered approval (${ISSUE_1135})`, () => {
      const picks = pick([chat("old-approval", NOW - 7 * DAY)], {
        live: live({ waiting: new Set(["old-approval"]) }),
      });

      expect(ids(picks.needYou)).toEqual(["old-approval"]);
    });

    it(`lists a pinned chat that needs the user only among the chats that need the user (${ISSUE_1146})`, () => {
      const picks = pick([chat("pinned-unread", NOW - HOUR, { pinnedAt: NOW, unread: true })]);

      expect(ids(picks.needYou)).toEqual(["pinned-unread"]);
      expect(ids(picks.pinned)).toEqual([]);
      expect(ids(picks.recent)).toEqual([]);
    });

    it(`counts a chat as recent until 48 hours after the later of its last message and its last reply, to the minute (${ISSUE_1135})`, () => {
      const fresh = (id: string, ageMs: number) => chat(id, NOW - ageMs);
      const items = [
        fresh("a", 1 * HOUR),
        fresh("b", 2 * HOUR),
        fresh("c", 3 * HOUR),
        fresh("d", 4 * HOUR),
        fresh("47h59m", RECENT_CHAT_MS - MINUTE),
        fresh("48h", RECENT_CHAT_MS),
        chat("message-after-reply", NOW - 3 * DAY, { lastMessageAt: NOW - 10 * HOUR }),
      ];

      expect(ids(pick(items).recent)).toEqual([
        "a",
        "b",
        "c",
        "d",
        "message-after-reply",
        "47h59m",
      ]);
    });

    it(`lists a chat whose agent is answering among Recent, however old its last reply (${ISSUE_1135})`, () => {
      const items = [
        chat("a", NOW - HOUR),
        chat("b", NOW - 2 * HOUR),
        chat("c", NOW - 3 * HOUR),
        chat("d", NOW - 4 * HOUR),
        chat("answering", NOW - 5 * DAY),
        chat("quiet", NOW - 4 * DAY),
      ];

      const picks = pick(items, { live: live({ running: new Set(["answering"]) }) });

      expect(ids(picks.recent)).toEqual(["a", "b", "c", "d", "answering"]);
    });

    it(`moves a chat through its life: a sent message puts it at the top of Recent at once, however old its last reply; the finished unread reply moves it to the chats that need the user; opening it puts it back in Recent where its last message time places it (${ISSUE_1146})`, () => {
      const others = [chat("hour-ago", NOW - HOUR), chat("two-hours-ago", NOW - 2 * HOUR)];
      const sent = chat("trip", NOW - 5 * DAY, { lastMessageAt: NOW - MINUTE });

      const answering = pick([...others, sent], { live: live({ running: new Set(["trip"]) }) });
      expect(ids(answering.recent)).toEqual(["trip", "hour-ago", "two-hours-ago"]);

      const replied: ChatHistoryItem = { ...sent, lastReplyAt: NOW, unread: true };
      const unread = pick([...others, replied]);
      expect(ids(unread.needYou)).toEqual(["trip"]);
      expect(ids(unread.recent)).toEqual(["hour-ago", "two-hours-ago"]);

      const opened = pick([...others, { ...replied, unread: undefined }], {
        nowMs: NOW + 3 * HOUR,
      });
      expect(ids(opened.needYou)).toEqual([]);
      expect(ids(opened.recent)).toEqual(["trip", "hour-ago", "two-hours-ago"]);
    });

    it(`keeps a pinned chat on the home whatever its age (${ISSUE_1146})`, () => {
      const items = [
        ...["a", "b", "c", "d"].map((id) => chat(id, NOW - HOUR)),
        chat("pinned-month", NOW - 30 * DAY, { pinnedAt: NOW - 20 * DAY }),
        chat("quiet", NOW - 5 * DAY),
      ];

      const picks = pick(items);

      expect(ids(picks.pinned)).toEqual(["pinned-month"]);
      expect(ids(picks.recent)).toEqual(["a", "b", "c", "d"]);
    });

    it(`leaves every quiet chat older than 48 hours to All chats, even when that leaves the home with no Recent chats (${ISSUE_1146})`, () => {
      const items = [
        chat("needs-you", NOW - 10 * DAY, { unread: true }),
        chat("pinned", NOW - 20 * DAY, { pinnedAt: NOW - DAY }),
        chat("today", NOW - HOUR),
        chat("three-days", NOW - 3 * DAY),
        chat("month", NOW - 30 * DAY),
      ];

      expect(ids(pick(items).recent)).toEqual(["today"]);
      expect(ids(pick(items.slice(3)).recent)).toEqual([]);
    });

    it(`never lists an archived chat, even one with a message in the last 48 hours (${ISSUE_1135})`, () => {
      const items = [
        chat("archived-latest", NOW - 3 * HOUR, { archivedAt: NOW - HOUR }),
        chat("archived-unread", NOW - HOUR, { archivedAt: NOW - HOUR, unread: true }),
        chat("w1", NOW - 2 * HOUR),
        chat("w2", NOW - 4 * HOUR),
      ];

      const picks = pick(items);

      expect(ids(picks.needYou)).toEqual([]);
      expect(ids(picks.recent)).toEqual(["w1", "w2"]);
    });

    it(`lists every chat in play however many there are, so the home and Chats scroll instead of dropping any (${ISSUE_1146})`, () => {
      const needing = [1, 2, 3, 4, 5].map((n) =>
        chat(`need-${n}`, NOW - n * HOUR, { unread: true })
      );
      const pinned = [1, 2, 3].map((n) =>
        chat(`pinned-${n}`, NOW - 9 * DAY, { pinnedAt: NOW - n })
      );
      const recent = Array.from({ length: 12 }, (_, n) => chat(`recent-${n}`, NOW - n * MINUTE));

      const picks = pick([...needing, ...pinned, ...recent]);

      expect(picks.needYou).toHaveLength(5);
      expect(picks.pinned).toHaveLength(3);
      expect(picks.recent).toHaveLength(12);
    });

    it("adds the current chat at the end of Recent when it is older than 48 hours, so its marker shows, and leaves a listed or archived current chat where it is (https://github.com/Brevilabs/obsidian-copilot-private/issues/1161)", () => {
      const items = [
        chat("first", NOW),
        chat("second", NOW - HOUR),
        chat("old", NOW - 6 * DAY),
        chat("older", NOW - 9 * DAY),
        chat("pinned-old", NOW - 9 * DAY, { pinnedAt: NOW }),
        chat("archived", NOW, { archivedAt: NOW }),
      ];
      const recent = (currentChatId: string) => ids(pick(items, { currentChatId }).recent);

      expect(recent("second")).toEqual(["first", "second"]);
      expect(recent("old")).toEqual(["first", "second", "old"]);
      expect(recent("pinned-old")).toEqual(["first", "second"]);
      expect(recent("archived")).toEqual(["first", "second"]);
      expect(recent("missing")).toEqual(["first", "second"]);
    });

    it(`tells whether a chat it lists is running, which a chat left out, an archived chat and a chat waiting on the user never are (${ISSUE_1136})`, () => {
      const items = [
        chat("open", NOW - HOUR),
        chat("archived", NOW - HOUR, { archivedAt: NOW }),
        chat("asking", NOW - HOUR),
        chat("quiet", NOW - HOUR),
      ];
      const busy = (...running: string[]) =>
        pick(items, {
          live: live({ running: new Set(running), waiting: new Set(["asking"]) }),
          leaveOut: new Set(["open"]),
        }).anyRunning;

      expect(busy()).toBe(false);
      expect(busy("open", "archived", "asking")).toBe(false);
      expect(busy("quiet")).toBe(true);
    });

    it(`leaves out the chats it is told to, as the chat open behind the list, from every group and from the count (${ISSUE_1146})`, () => {
      const items = [
        chat("open-unread", NOW - HOUR, { unread: true }),
        chat("other-unread", NOW - 2 * HOUR, { unread: true }),
        chat("open-pinned", NOW - HOUR, { pinnedAt: NOW }),
      ];

      const picks = pick(items, { leaveOut: new Set(["open-unread", "open-pinned"]) });

      expect(ids(picks.needYou)).toEqual(["other-unread"]);
      expect(ids(picks.pinned)).toEqual([]);
    });

    it(`shows the All chats link whenever the vault has a chat, an archived one or one left out included, and not in a vault with none (${ISSUE_1146})`, () => {
      expect(pick([chat("a", NOW)]).showAllChats).toBe(true);
      expect(pick([chat("a", NOW)], { leaveOut: new Set(["a"]) }).showAllChats).toBe(true);
      expect(pick([], { archivedCount: 3 }).showAllChats).toBe(true);
      expect(pick([]).showAllChats).toBe(false);
    });
  });
});
