import type { ChatReply } from "@/agentMode/session/types";
import {
  pickHomeChats,
  type HomeChatPickInput,
  type HomeChatPicks,
} from "@/agentMode/ui/home/homeChatPicks";
import { useHomeChatRoom } from "@/agentMode/ui/home/useHomeChatRoom";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { useEffect, useMemo, useState } from "react";

export interface ChatPreviewSource {
  watchChatPreview(id: string, publish: (preview: ChatReply) => void): () => void;
}

export function useRecentChatPicks(
  layout: HTMLElement | null,
  laidOut: unknown,
  candidates: Omit<HomeChatPickInput, "room">,
  previewSource: ChatPreviewSource | undefined,
  openChatIds: ReadonlySet<string>
): HomeChatPicks {
  const [previews, setPreviews] = useState<ReadonlyMap<ChatHistoryItem, ChatReply>>();
  const room = useHomeChatRoom(layout, laidOut, previews);
  const picks = useMemo(() => pickHomeChats({ ...candidates, room }), [candidates, room]);
  // The first layout measures every candidate. Only the rows that fit should read notes or follow live messages.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  useEffect(() => {
    if (!previewSource || !Number.isFinite(room)) return;
    const latest = new Map<ChatHistoryItem, ChatReply>();
    const stops = picks.recent.map((item) =>
      previewSource.watchChatPreview(item.id, (preview) => {
        latest.set(item, preview);
        setPreviews(new Map(latest));
      })
    );
    return () => stops.forEach((stop) => stop());
  }, [previewSource, room, picks.recent, openChatIds]);

  const { running } = candidates.live;
  return useMemo(
    () => ({
      ...picks,
      recent: picks.recent.map((item) => {
        // Older indexes may know a message came after the saved reply without having its text.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
        const newer =
          item.lastReplyAt !== undefined && (item.lastMessageAt ?? 0) > item.lastReplyAt;
        const latest = previews?.get(item) ?? item.lastMessage;
        if (
          item.reply?.kind === "failed" &&
          !newer &&
          !running.has(item.id) &&
          latest?.text === item.lastMessage?.text
        ) {
          return item;
        }
        const reply = latest ?? (newer ? undefined : item.reply);
        return reply === item.reply ? item : { ...item, reply };
      }),
    }),
    [picks, previews, running]
  );
}
