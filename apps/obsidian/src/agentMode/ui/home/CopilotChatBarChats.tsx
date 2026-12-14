import { AllChatsLink } from "@/agentMode/ui/home/CopilotHomeAllChats";
import { CopilotHomeChats, type CopilotHomeChatsProps } from "@/agentMode/ui/home/CopilotHomeChats";
import { pickHomeChats, type HomeChatPickInput } from "@/agentMode/ui/home/homeChatPicks";
import { useHomeChatRoom } from "@/agentMode/ui/home/useHomeChatRoom";
import React, { useCallback, useMemo, useRef } from "react";

export interface CopilotChatBarChatsProps extends Omit<
  CopilotHomeChatsProps,
  "items" | "picks" | "onFocusLost" | "oneLine"
> {
  candidates: Omit<HomeChatPickInput, "room">;
  room: HTMLElement | null;
  oneLine: boolean;
  onOpenAllChats: () => void;
}

// The Chats list in a chat is the home's list by the home's rule, with the open chat left out and the room under the
// chat's top bar as its room. https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
export function CopilotChatBarChats({
  candidates,
  room,
  oneLine,
  onOpenAllChats,
  ...chats
}: CopilotChatBarChatsProps): React.ReactElement {
  const allChatsRef = useRef<HTMLButtonElement>(null);
  const laidOut = useMemo(() => ({ candidates, oneLine }), [candidates, oneLine]);
  const fitting = useHomeChatRoom(room, laidOut);
  const picks = useMemo(
    () => pickHomeChats({ ...candidates, room: fitting }),
    [candidates, fitting]
  );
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
