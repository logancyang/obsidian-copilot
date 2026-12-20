import {
  chatLastMessageAt,
  groupHomeChats,
  type LiveChatIds,
} from "@/agentMode/ui/home/homeChatGroups";
import { isPinned } from "@/agentMode/ui/RecentChatMenu";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

export const RECENT_CHAT_MS = 48 * 60 * 60_000;
const NO_CHATS: readonly ChatHistoryItem[] = Object.freeze([]);

export interface HomeChatPickInput {
  items: readonly ChatHistoryItem[];
  live: LiveChatIds;
  nowMs: number;
  leaveOut: ReadonlySet<string>;
  archivedCount: number;
  currentChatId?: string;
}

export interface HomeChatPicks {
  needYou: readonly ChatHistoryItem[];
  pinned: readonly ChatHistoryItem[];
  recent: readonly ChatHistoryItem[];
  anyRunning: boolean;
  showAllChats: boolean;
}

function orEmpty(chats: readonly ChatHistoryItem[]): readonly ChatHistoryItem[] {
  return chats.length === 0 ? NO_CHATS : chats;
}

// The home lists every chat that needs the user, every pinned one, and the answering and recently talked-to ones; the
// list scrolls, and everything older is in All chats. https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
export function pickHomeChats({
  items,
  live,
  nowMs,
  leaveOut,
  archivedCount,
  currentChatId,
}: HomeChatPickInput): HomeChatPicks {
  const { needYou, regular } = groupHomeChats(
    items.filter((item) => !leaveOut.has(item.id)),
    live
  );
  const pinned = regular.filter(isPinned);
  const recent = regular.filter(
    (item) =>
      !isPinned(item) &&
      (live.running.has(item.id) ||
        nowMs - chatLastMessageAt(item) < RECENT_CHAT_MS ||
        // A chat opened far down in All chats needs a visible marker.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1161
        item.id === currentChatId)
  );
  return {
    needYou: orEmpty(needYou),
    pinned: orEmpty(pinned),
    recent: orEmpty(recent),
    anyRunning: regular.some((item) => live.running.has(item.id)),
    showAllChats: items.length > 0 || archivedCount > 0,
  };
}
