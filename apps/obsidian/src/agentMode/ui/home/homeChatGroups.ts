import { isPinned } from "@/agentMode/ui/RecentChatMenu";
import type { SessionStatus } from "@/agentMode/ui/SessionStatusIcon";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

export interface LiveChatIds {
  waiting: ReadonlySet<string>;
  running: ReadonlySet<string>;
  attention: ReadonlySet<string>;
}

export interface QuietChatSplit {
  listed: readonly ChatHistoryItem[];
  aged: readonly ChatHistoryItem[];
  agesNextAt: number;
}

export interface HomeChatGroups {
  needYou: readonly ChatHistoryItem[];
  regular: readonly ChatHistoryItem[];
}

const NO_CHATS: readonly ChatHistoryItem[] = Object.freeze([]);

export function homeChatStatus(item: ChatHistoryItem, live: LiveChatIds): SessionStatus {
  if (live.waiting.has(item.id)) return "waiting";
  if (live.running.has(item.id)) return "running";
  return item.unread || item.needsAttention || live.attention.has(item.id) ? "unread" : "idle";
}

export function needsYou(item: ChatHistoryItem, live: LiveChatIds): boolean {
  const status = homeChatStatus(item, live);
  return status === "waiting" || status === "unread";
}

// Opening a chat touches its last-access time, so the list orders by the last message from either side and a chat
// with no recorded message time counts from its last reply, else its creation.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
export function chatLastMessageAt(item: ChatHistoryItem): number {
  return Math.max(item.lastMessageAt ?? 0, item.lastReplyAt ?? 0, item.createdAt.getTime());
}

// A chat quiet for the auto-archive duration since its last message, or since Unarchive, unpinning or removing its
// bookmark kept it, is listed under Archived; only a pinned or bookmarked chat stays, and a responding one, whose new
// message time is saved only after the user may have left it. With auto-archive off the duration is Infinity.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1135
export function splitQuietChats(
  items: readonly ChatHistoryItem[],
  nowMs: number,
  responding: ReadonlySet<string>,
  bookmarked: ReadonlySet<string>,
  quietMs: number
): QuietChatSplit {
  const listed: ChatHistoryItem[] = [];
  const aged: ChatHistoryItem[] = [];
  let agesNextAt = Infinity;
  for (const item of items) {
    const agesAt =
      isPinned(item) || responding.has(item.id) || bookmarked.has(item.id)
        ? Infinity
        : Math.max(chatLastMessageAt(item), item.keptFrom ?? 0) + quietMs;
    if (agesAt <= nowMs) {
      aged.push(item);
    } else {
      listed.push(item);
      agesNextAt = Math.min(agesNextAt, agesAt);
    }
  }
  return {
    listed: listed.length === 0 ? NO_CHATS : listed,
    aged: aged.length === 0 ? NO_CHATS : aged,
    agesNextAt,
  };
}

function newestFirst(items: ChatHistoryItem[]): ChatHistoryItem[] {
  return items.sort((a, b) => chatLastMessageAt(b) - chatLastMessageAt(a));
}

export function groupHomeChats(
  items: readonly ChatHistoryItem[],
  live: LiveChatIds
): HomeChatGroups {
  const needYou: ChatHistoryItem[] = [];
  const pinned: ChatHistoryItem[] = [];
  const rest: ChatHistoryItem[] = [];
  for (const item of items) {
    if (item.archivedAt !== undefined) continue;
    if (needsYou(item, live)) needYou.push(item);
    else if (isPinned(item)) pinned.push(item);
    else rest.push(item);
  }
  pinned.sort((a, b) => (b.pinnedAt ?? 0) - (a.pinnedAt ?? 0));
  const regular = [...pinned, ...newestFirst(rest)];
  return {
    needYou: needYou.length === 0 ? NO_CHATS : newestFirst(needYou),
    regular: regular.length === 0 ? NO_CHATS : regular,
  };
}
