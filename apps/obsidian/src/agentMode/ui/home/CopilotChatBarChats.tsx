import { cn } from "@/lib/utils";
import { AllChatsLink } from "@/agentMode/ui/home/CopilotHomeAllChats";
import { CopilotHomeChats, type CopilotHomeChatsProps } from "@/agentMode/ui/home/CopilotHomeChats";
import type { HomeChatPickInput } from "@/agentMode/ui/home/homeChatPicks";
import { type ChatPreviewSource, useRecentChatPicks } from "@/agentMode/ui/home/useRecentChatPicks";
import React, { useCallback, useMemo, useRef } from "react";

export interface CopilotChatBarChatsProps extends Omit<
  CopilotHomeChatsProps,
  "items" | "picks" | "onFocusLost" | "oneLine"
> {
  candidates: Omit<HomeChatPickInput, "currentChatId">;
  previewSource?: ChatPreviewSource;
  oneLine: boolean;
  onOpenAllChats: () => void;
}

export function CopilotChatBarChats({
  candidates,
  previewSource,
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
  const picks = useRecentChatPicks(withCurrent, previewSource, chats.openChatIds);

  const focusAllChats = useCallback(() => allChatsRef.current?.focus(), []);
  const listed = candidates.items.some(
    (item) => !candidates.leaveOut.has(item.id) && item.archivedAt === undefined
  );
  return (
    <div className="tw-flex tw-min-h-0 tw-flex-col tw-px-3">
      {listed ? (
        <div className="tw-min-h-0 tw-overflow-y-auto">
          <CopilotHomeChats
            {...chats}
            picks={picks}
            oneLine={oneLine}
            onFocusLost={focusAllChats}
          />
        </div>
      ) : (
        <p className="tw-m-0 tw-px-1 tw-py-1.5 tw-text-ui-small tw-text-muted">No other chats</p>
      )}
      <div className={cn("tw-shrink-0", oneLine ? "tw-pb-1.5 tw-pt-0.5" : "tw-pt-2")}>
        <AllChatsLink buttonRef={allChatsRef} onClick={onOpenAllChats} short={oneLine} />
      </div>
    </div>
  );
}
