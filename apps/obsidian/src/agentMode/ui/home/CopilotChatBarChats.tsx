import { AllChatsLink } from "@/agentMode/ui/home/CopilotHomeAllChats";
import { CopilotHomeChats, type CopilotHomeChatsProps } from "@/agentMode/ui/home/CopilotHomeChats";
import { pickHomeChats, type HomeChatPickInput } from "@/agentMode/ui/home/homeChatPicks";
import { useHomeChatRoom } from "@/agentMode/ui/home/useHomeChatRoom";
import type { ChatReply } from "@/agentMode/session/types";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

interface ChatPreviewSource {
  watchChatPreview(id: string, publish: (preview: ChatReply) => void): () => void;
}

export interface CopilotChatBarChatsProps extends Omit<
  CopilotHomeChatsProps,
  "items" | "picks" | "onFocusLost" | "oneLine" | "showRecentPreviews"
> {
  candidates: Omit<HomeChatPickInput, "room" | "currentChatId">;
  previewSource?: ChatPreviewSource;
  room: HTMLElement | null;
  oneLine: boolean;
  onOpenAllChats: () => void;
}

export function CopilotChatBarChats({
  candidates,
  previewSource,
  room,
  oneLine,
  onOpenAllChats,
  ...chats
}: CopilotChatBarChatsProps): React.ReactElement {
  const allChatsRef = useRef<HTMLButtonElement>(null);
  const { currentChatId } = chats;
  const laidOut = useMemo(
    () => ({ candidates, oneLine, currentChatId }),
    [candidates, oneLine, currentChatId]
  );
  const [previews, setPreviews] = useState<ReadonlyMap<ChatHistoryItem, ChatReply>>();
  const fitting = useHomeChatRoom(room, laidOut, previews);
  const picks = useMemo(
    () => pickHomeChats({ ...candidates, room: fitting, currentChatId }),
    [candidates, fitting, currentChatId]
  );
  // The first layout measures every candidate. Only the rows that fit should read notes or follow live messages.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  useEffect(() => {
    if (!previewSource || !Number.isFinite(fitting)) return;
    const latest = new Map<ChatHistoryItem, ChatReply>();
    const stops = picks.recent.map((item) =>
      previewSource.watchChatPreview(item.id, (preview) => {
        latest.set(item, preview);
        setPreviews(new Map(latest));
      })
    );
    return () => stops.forEach((stop) => stop());
  }, [previewSource, fitting, picks.recent, chats.openChatIds]);

  const visible = useMemo(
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
          !chats.live.running.has(item.id) &&
          latest?.text === item.lastMessage?.text
        ) {
          return item;
        }
        const reply = latest ?? (newer ? undefined : item.reply);
        return reply === item.reply ? item : { ...item, reply };
      }),
    }),
    [picks, previews, chats.live.running]
  );

  const focusAllChats = useCallback(() => allChatsRef.current?.focus(), []);
  // A short pane can fit All chats alone even with other chats available. https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
  const listed = candidates.items.some(
    (item) => !candidates.leaveOut.has(item.id) && item.archivedAt === undefined
  );
  return (
    <div className="tw-flex tw-flex-col tw-px-3">
      {listed ? (
        // A title alone gives little context when switching chats, even in a short pane.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
        <CopilotHomeChats
          {...chats}
          picks={visible}
          oneLine={oneLine}
          showRecentPreviews
          onFocusLost={focusAllChats}
        />
      ) : (
        <p className="tw-m-0 tw-px-1 tw-py-1.5 tw-text-ui-small tw-text-muted">No other chats</p>
      )}
      <div className={oneLine ? "tw-pb-1.5 tw-pt-0.5" : "tw-pt-2"}>
        <AllChatsLink buttonRef={allChatsRef} onClick={onOpenAllChats} short={oneLine} />
      </div>
    </div>
  );
}
