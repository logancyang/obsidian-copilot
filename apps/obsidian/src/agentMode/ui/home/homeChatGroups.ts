import { isPinned } from "@/agentMode/ui/RecentChatMenu";
import type { SessionStatus } from "@/agentMode/ui/SessionStatusIcon";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

export interface LiveChatIds {
  waiting: ReadonlySet<string>;
  running: ReadonlySet<string>;
  attention: ReadonlySet<string>;
}

export interface HomeChatGroups {
  needYou: readonly ChatHistoryItem[];
  regular: readonly ChatHistoryItem[];
}

const NO_CHATS: readonly ChatHistoryItem[] = Object.freeze([]);

export function isUnread(item: ChatHistoryItem, live: LiveChatIds): boolean {
  return Boolean(item.unread || item.needsAttention || live.attention.has(item.id));
}

export function isWaitingOnYou(item: ChatHistoryItem, live: LiveChatIds): boolean {
  return item.attention === "waiting" && !live.waiting.has(item.id) && !live.running.has(item.id);
}

export function homeChatStatus(item: ChatHistoryItem, live: LiveChatIds): SessionStatus {
  if (live.waiting.has(item.id)) return "waiting";
  if (live.running.has(item.id)) return "running";
  // Reading a reply that asked the user something does not answer it, so the chat keeps needing them.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1187
  if (item.attention === "waiting") return "waiting";
  return isUnread(item, live) ? "unread" : "idle";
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
