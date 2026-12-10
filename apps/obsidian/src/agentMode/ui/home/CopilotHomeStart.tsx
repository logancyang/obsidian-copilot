import { HOME_GREETING } from "@/agentMode/ui/AgentHomeHeading";
import { useIsShorterThan } from "@/hooks/useIsShorterThan";
import { cn } from "@/lib/utils";
import React, { useLayoutEffect, useRef, useState } from "react";

// The greeting is the first thing to give way, once the home is too short to hold it above the row of faces.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
export const GREETING_ROOM_PX = 160;

export interface CopilotHomeStartProps {
  greeting: boolean;
  list?: React.ReactNode;
  noChatsListed?: boolean;
  children: React.ReactNode;
}

export function CopilotHomeStart({
  greeting,
  list,
  noChatsListed,
  children,
}: CopilotHomeStartProps): React.ReactElement {
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const short = useIsShorterThan(rootEl, GREETING_ROOM_PX);
  const greetingRef = useRef<HTMLDivElement>(null);
  const greetingPxRef = useRef(0);
  const [chatsFit, setChatsFit] = useState(true);
  // The greeting gives way once the chats would scroll under it; judging their full height against the room under a
  // shown greeting keeps it from flipping at the edge. https://github.com/Brevilabs/obsidian-copilot-private/issues/1132
  useLayoutEffect(() => {
    const chatsEl =
      greeting && list && !noChatsListed ? rootEl?.querySelector("[data-recent-chat-list]") : null;
    if (!rootEl || !chatsEl) {
      setChatsFit(true);
      return;
    }
    const measure = () => {
      if (greetingRef.current) greetingPxRef.current = greetingRef.current.offsetHeight;
      const top = chatsEl.getBoundingClientRect().top - chatsEl.scrollTop;
      const chatsPx = (chatsEl.lastElementChild?.getBoundingClientRect().bottom ?? top) - top;
      const room = chatsEl.clientHeight - (greetingRef.current ? 0 : greetingPxRef.current);
      setChatsFit(chatsPx <= room);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rootEl);
    return () => observer.disconnect();
  }, [greeting, list, noChatsListed, rootEl]);
  return (
    <div
      ref={setRootEl}
      className={cn(
        "tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-overflow-y-auto",
        list ? "tw-pb-1" : "tw-pb-2"
      )}
    >
      {/* With every chat archived, the row of faces and the picked teammate's description take the room above Archived,
          and give it up to Archived once it opens. https://github.com/Brevilabs/obsidian-copilot-private/issues/1134 */}
      <div
        className={cn(
          "tw-flex tw-w-full tw-shrink-0 tw-flex-col",
          greeting && !list && "tw-my-auto",
          list && noChatsListed && "tw-my-auto tw-pb-3.5 tw-pt-4"
        )}
      >
        {greeting && !short && chatsFit && (
          <div
            ref={greetingRef}
            className={cn(
              "tw-text-center tw-text-base tw-font-semibold tw-leading-[1.4] tw-text-normal",
              list && !noChatsListed ? "tw-pb-2.5 tw-pt-[18px]" : "tw-pb-3.5"
            )}
          >
            {HOME_GREETING}
          </div>
        )}
        {children}
      </div>
      {list}
    </div>
  );
}
