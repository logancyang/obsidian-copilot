import {
  chatLastMessageAt,
  groupHomeChats,
  type LiveChatIds,
} from "@/agentMode/ui/home/homeChatGroups";
import { isPinned } from "@/agentMode/ui/RecentChatMenu";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";

export const RECENT_CHAT_MS = 48 * 60 * 60_000;
const HOME_CHAT_MINIMUM = 4;
const NO_CHATS: readonly ChatHistoryItem[] = Object.freeze([]);

export interface HomeChatPickInput {
  items: readonly ChatHistoryItem[];
  live: LiveChatIds;
  nowMs: number;
  leaveOut: ReadonlySet<string>;
  archivedCount: number;
}

export interface HomeChatPicks {
  needYou: readonly ChatHistoryItem[];
  pinned: readonly ChatHistoryItem[];
  recent: readonly ChatHistoryItem[];
  showAllChats: boolean;
}

function orEmpty(chats: readonly ChatHistoryItem[]): readonly ChatHistoryItem[] {
  return chats.length === 0 ? NO_CHATS : chats;
}

// The home lists the chats in play in priority order (every one that needs the user, then the pinned ones, then the
// answering and recently talked-to ones, filled from the latest others up to four). Everything else is in All chats.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
export function pickHomeChats({
  items,
  live,
  nowMs,
  leaveOut,
  archivedCount,
}: HomeChatPickInput): HomeChatPicks {
  const { needYou, regular } = groupHomeChats(
    items.filter((item) => !leaveOut.has(item.id)),
    live
  );
  const pinned = regular.filter(isPinned);
  const unpinned = regular.filter((item) => !isPinned(item));
  const inPlay = unpinned.filter(
    (item) => live.running.has(item.id) || nowMs - chatLastMessageAt(item) < RECENT_CHAT_MS
  );
  const fill = Math.max(0, HOME_CHAT_MINIMUM - needYou.length - pinned.length - inPlay.length);
  const recent =
    fill === 0
      ? inPlay
      : [...inPlay, ...unpinned.filter((item) => !inPlay.includes(item)).slice(0, fill)];
  return {
    needYou,
    pinned: orEmpty(pinned),
    recent: orEmpty(recent),
    showAllChats: items.length > 0 || archivedCount > 0,
  };
}
