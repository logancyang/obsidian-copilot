import { AllChatsLink } from "@/agentMode/ui/home/CopilotHomeAllChats";
import { CopilotHomeChats, type CopilotHomeChatsProps } from "@/agentMode/ui/home/CopilotHomeChats";
import type { HomeChatPickInput } from "@/agentMode/ui/home/homeChatPicks";
import { type ChatPreviewSource, useRecentChatPicks } from "@/agentMode/ui/home/useRecentChatPicks";
import React, { useCallback, useMemo, useRef } from "react";

export interface CopilotChatBarChatsProps extends Omit<
  CopilotHomeChatsProps,
  "items" | "picks" | "onFocusLost" | "oneLine"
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
  const withCurrent = useMemo(
    () => ({ ...candidates, currentChatId }),
    [candidates, currentChatId]
  );
  const laidOut = useMemo(() => ({ candidates: withCurrent, oneLine }), [withCurrent, oneLine]);
  const picks = useRecentChatPicks(room, laidOut, withCurrent, previewSource, chats.openChatIds);

  const focusAllChats = useCallback(() => allChatsRef.current?.focus(), []);
  // A short pane can fit All chats alone even with other chats available. https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
  const listed = candidates.items.some(
    (item) => !candidates.leaveOut.has(item.id) && item.archivedAt === undefined
  );
  return (
    <div className="tw-flex tw-flex-col tw-px-3">
      {listed ? (
        <CopilotHomeChats {...chats} picks={picks} oneLine={oneLine} onFocusLost={focusAllChats} />
      ) : (
        <p className="tw-m-0 tw-px-1 tw-py-1.5 tw-text-ui-small tw-text-muted">No other chats</p>
      )}
      <div className={oneLine ? "tw-pb-1.5 tw-pt-0.5" : "tw-pt-2"}>
        <AllChatsLink buttonRef={allChatsRef} onClick={onOpenAllChats} short={oneLine} />
      </div>
    </div>
  );
}
