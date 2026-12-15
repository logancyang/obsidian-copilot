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
const ROOMY = 99;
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
    room: ROOMY,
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
      expect(picks.needYouCount).toBe(3);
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

    it(`fills the home up to four chats, pinned ones counted, with the most recently active quiet ones as Recent rows, however old, when fewer are in play (${ISSUE_1135})`, () => {
      const items = [
        chat("needs-you", NOW - 10 * DAY, { unread: true }),
        chat("pinned", NOW - 20 * DAY, { pinnedAt: NOW - DAY }),
        chat("today", NOW - HOUR),
        chat("week", NOW - 7 * DAY),
        chat("three-days", NOW - 3 * DAY),
        chat("month", NOW - 30 * DAY),
      ];

      const picks = pick(items);

      expect(ids(picks.needYou)).toEqual(["needs-you"]);
      expect(ids(picks.pinned)).toEqual(["pinned"]);
      expect(ids(picks.recent)).toEqual(["today", "three-days"]);
    });

    it(`shows all four chats of a vault that has exactly four, every one of them quiet for weeks (${ISSUE_1135})`, () => {
      const items = [
        chat("w1", NOW - 7 * DAY),
        chat("w2", NOW - 14 * DAY),
        chat("w3", NOW - 21 * DAY),
        chat("w4", NOW - 28 * DAY),
      ];

      expect(ids(pick(items).recent)).toEqual(["w1", "w2", "w3", "w4"]);
    });

    it(`never lists an archived chat, even one that would be among the latest four (${ISSUE_1135})`, () => {
      const items = [
        chat("archived-latest", NOW - 3 * DAY, { archivedAt: NOW - DAY }),
        chat("archived-unread", NOW - HOUR, { archivedAt: NOW - HOUR, unread: true }),
        chat("w1", NOW - 7 * DAY),
        chat("w2", NOW - 14 * DAY),
      ];

      const picks = pick(items);

      expect(ids(picks.needYou)).toEqual([]);
      expect(picks.needYouCount).toBe(0);
      expect(ids(picks.recent)).toEqual(["w1", "w2"]);
    });

    it(`fills the room in priority order: the chats that need the user, newest first as their group lists them, then the pinned chats, then the recent ones, with the heading still counting every chat that needs the user (${ISSUE_1146})`, () => {
      const needing = [1, 2, 3, 4, 5].map((n) =>
        chat(`need-${n}`, NOW - n * HOUR, { unread: true })
      );
      const pinned = chat("pinned", NOW - 9 * DAY, { pinnedAt: NOW });
      const recent = [1, 2, 3].map((n) => chat(`recent-${n}`, NOW - n * MINUTE));
      const items = [...needing, pinned, ...recent];

      const roomForFour = pick(items, { room: 4 });
      const roomForSeven = pick(items, { room: 7 });
      const noRoom = pick(items, { room: 0 });

      expect(ids(roomForFour.needYou)).toEqual(["need-1", "need-2", "need-3", "need-4"]);
      expect(roomForFour.needYouCount).toBe(5);
      expect(ids(roomForFour.pinned)).toEqual([]);
      expect(ids(roomForFour.recent)).toEqual([]);
      expect(ids(roomForSeven.pinned)).toEqual(["pinned"]);
      expect(ids(roomForSeven.recent)).toEqual(["recent-1"]);
      expect(ids(noRoom.needYou)).toEqual([]);
      expect(noRoom.needYouCount).toBe(5);
    });

    it(`gives the room to the running chats before the idle pinned and recent ones when it is short, so Chats' spinner always has a running chat to show, and keeps each group in its own order (${ISSUE_1136})`, () => {
      const pinned = [1, 2, 3].map((n) =>
        chat(`pinned-${n}`, NOW - n * HOUR, { pinnedAt: NOW - n })
      );
      const items = [
        ...pinned,
        chat("recent", NOW - HOUR),
        chat("busy-for-days", NOW - 5 * DAY),
        chat("busy-pinned", NOW - 2 * DAY, { pinnedAt: NOW - 9 * DAY }),
      ];
      const running = live({ running: new Set(["busy-for-days", "busy-pinned"]) });

      const roomForThree = pick(items, { live: running, room: 3 });
      const roomForAll = pick(items, { live: running });

      expect(ids(roomForThree.pinned)).toEqual(["pinned-1", "busy-pinned"]);
      expect(ids(roomForThree.recent)).toEqual(["busy-for-days"]);
      expect(ids(roomForAll.pinned)).toEqual(["pinned-1", "pinned-2", "pinned-3", "busy-pinned"]);
      expect(ids(roomForAll.recent)).toEqual(["recent", "busy-for-days"]);
    });

    it("keeps a visible current chat in place and uses only the last Recent slot for one below the cutoff (https://github.com/Brevilabs/obsidian-copilot-private/issues/1161)", () => {
      const items = [
        chat("first", NOW),
        chat("second", NOW - HOUR),
        chat("third", NOW - 2 * HOUR),
        chat("old", NOW - 6 * DAY),
        chat("archived", NOW, { archivedAt: NOW }),
      ];
      const visible = (currentChatId: string) =>
        ids(pick(items, { room: 3, currentChatId }).recent);

      expect(visible("second")).toEqual(["first", "second", "third"]);
      expect(visible("old")).toEqual(["first", "second", "old"]);
      expect(visible("archived")).toEqual(["first", "second", "third"]);
      expect(visible("missing")).toEqual(["first", "second", "third"]);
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
          room: 0,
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
      expect(picks.needYouCount).toBe(1);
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
