import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import { ChatFace, type RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { TOP_LINE_BUTTON } from "@/agentMode/ui/home/CopilotHomeFrame";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ChatViewEventTarget, EventTargetContext } from "@/context";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { ChevronLeft, LoaderCircle, MessageCirclePlus, MessagesSquare } from "lucide-react";
import React, { useContext, useLayoutEffect, useRef, useState } from "react";

// A click on Chats while another pane is active also moves the cursor into Copilot Chat's input, which would close the list.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
export function keepOpenOnFocusMove(event: Event): void {
  event.preventDefault();
}

// Rename and Delete open from a chat in the list as Obsidian dialogs outside it, and must return to that chat when cancelled.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
export function keepOpenUnderDialog(event: Event): void {
  const target = event.target as Element | null;
  if (target?.nodeType === Node.ELEMENT_NODE && target.closest(".modal-container")) {
    event.preventDefault();
  }
}

// With the cursor in the chat's input, the same Escape would also stop the chat's running reply.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
export function closeListOnEscape(event: KeyboardEvent): void {
  keepOpenUnderDialog(event);
  if (!event.defaultPrevented) event.stopPropagation();
}

const LIST_INSET = 8;
const LIST_GAP = 6;

export interface CopilotChatBarProps {
  title: string;
  backendId: string;
  teammate: RecentChatCardTeammate | undefined;
  onBack: () => void;
  onMoveChat?: (direction: 1 | -1, checking: boolean) => boolean;
  onOpenProfile: () => void;
  needYouCount: number;
  othersRunning: boolean;
  chats: (closeList: () => void, room: HTMLElement | null) => React.ReactNode;
}

export function CopilotChatBar({
  title,
  backendId,
  teammate,
  onBack,
  onMoveChat,
  onOpenProfile,
  needYouCount,
  othersRunning,
  chats,
}: CopilotChatBarProps): React.ReactElement {
  const AgentIcon = chatBackendIcon({ backendId });
  const [chatsOpen, setChatsOpen] = useState(false);
  const [barEl, setBarEl] = useState<HTMLDivElement | null>(null);
  const [roomEl, setRoomEl] = useState<HTMLDivElement | null>(null);
  const chatPickedRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const chatEvents = useContext(EventTargetContext);
  useLayoutEffect(() => {
    if (!(chatEvents instanceof ChatViewEventTarget) || !onMoveChat) return;
    // The keyboard needs to start on Chats so Tab enters the list, even when the command came from the input.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1161
    chatEvents.navigateChat = (action, checking) => {
      if (action !== "open") return onMoveChat(action === "next" ? 1 : -1, checking);
      if (!checking) {
        triggerRef.current?.focus();
        setChatsOpen(true);
      }
      return true;
    };
    return () => {
      chatEvents.navigateChat = undefined;
    };
  }, [chatEvents, onMoveChat]);
  const closeList = () => {
    chatPickedRef.current = true;
    setChatsOpen(false);
  };
  return (
    <TooltipProvider>
      <PopoverPrimitive.Root open={chatsOpen} onOpenChange={setChatsOpen}>
        <PopoverPrimitive.Anchor asChild>
          <div
            ref={setBarEl}
            className="tw-flex tw-h-[42px] tw-shrink-0 tw-items-center tw-gap-2 tw-border-0 tw-border-b tw-border-solid tw-border-border tw-px-3 tw-text-ui-small tw-text-normal"
          >
            <Button
              variant="ghost2"
              size="icon"
              aria-label="Back"
              onClick={onBack}
              className="-tw-ml-1.5 tw-mr-0.5 tw-size-[26px] tw-shrink-0 tw-justify-start tw-rounded-[6px] tw-py-0 tw-pl-0.5 tw-pr-1.5 tw-text-muted tw-shadow-none hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring"
            >
              <ChevronLeft className="tw-size-[18px]" />
            </Button>
            {teammate ? (
              <ChatFace
                item={{ backendId }}
                teammate={teammate}
                onOpenProfile={onOpenProfile}
                chatTitle={title}
              />
            ) : (
              <AgentIcon className="tw-size-3.5 tw-shrink-0" />
            )}
            <span className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-sm" title={title}>
              {title}
            </span>
            <PopoverPrimitive.Trigger asChild>
              <Button
                ref={triggerRef}
                variant="ghost2"
                className="tw-h-6 tw-w-auto tw-shrink-0 tw-gap-1.5 tw-rounded-[6px] tw-border tw-border-solid tw-border-border tw-bg-primary tw-px-2 tw-py-0 tw-text-ui-smaller tw-font-semibold tw-text-normal tw-shadow-none hover:tw-bg-modifier-hover focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring data-[state=open]:tw-bg-modifier-hover"
              >
                <MessagesSquare className="tw-size-3.5 tw-text-muted" />
                Chats
                {needYouCount > 0 ? (
                  <span className="tw-flex tw-h-4 tw-min-w-4 tw-items-center tw-justify-center tw-rounded-full tw-bg-[var(--color-blue)] tw-px-1 tw-text-ui-smallest tw-font-semibold tw-text-on-accent">
                    {needYouCount}
                    <span className="tw-sr-only">
                      {needYouCount === 1 ? " needs you" : " need you"}
                    </span>
                  </span>
                ) : (
                  othersRunning && (
                    <span className="tw-flex tw-size-4 tw-items-center tw-justify-center">
                      <LoaderCircle className="tw-size-3.5 tw-animate-spin tw-text-accent" />
                      <span className="tw-sr-only"> responding</span>
                    </span>
                  )
                )}
              </Button>
            </PopoverPrimitive.Trigger>
            <PopoverPrimitive.Content
              ref={setRoomEl}
              side="bottom"
              align="end"
              sideOffset={LIST_GAP}
              alignOffset={LIST_INSET}
              avoidCollisions={false}
              collisionBoundary={barEl?.parentElement}
              collisionPadding={LIST_INSET}
              // Focus stays on Chats, so Tab enters the list as Shift+Tab leaves it and a click shows no card's buttons.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
              onOpenAutoFocus={(event) => event.preventDefault()}
              // The chosen chat puts the cursor in its own input once it opens, which focus returning to Chats could undo.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
              onCloseAutoFocus={(event) => {
                if (chatPickedRef.current) event.preventDefault();
                chatPickedRef.current = false;
              }}
              // Radix loops focus inside the list, so Shift+Tab on its first chat would wrap to its last one instead of going back to Chats.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
              onKeyDown={(event) => {
                const first = event.currentTarget.querySelector("button");
                if (event.key === "Tab" && event.shiftKey && event.target === first) {
                  event.preventDefault();
                  triggerRef.current?.focus();
                }
              }}
              onFocusOutside={keepOpenOnFocusMove}
              onPointerDownOutside={keepOpenUnderDialog}
              onEscapeKeyDown={closeListOnEscape}
              // The list shows only the chats that fit, so it is laid out in a room as tall as the pane allows under the
              // bar, at most about eight chats in rem so the count holds at any font size, and only its card takes
              // clicks. https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
              className="tw-pointer-events-none tw-z-popover tw-h-[min(var(--radix-popover-content-available-height),27.5rem)] tw-w-[min(460px,calc(var(--radix-popover-trigger-width)-16px))] tw-outline-none data-[state=open]:tw-animate-in data-[state=open]:tw-fade-in-0 data-[state=open]:tw-slide-in-from-top-1 motion-reduce:tw-animate-none"
            >
              {/* The room counts its chats again only when what is marked for watching resizes, so the card sits in a
                  full-height box and an empty mark as tall as 1rem plus the UI text size stands in for the font sizes,
                  which re-count without a loop. https://github.com/Brevilabs/obsidian-copilot-private/issues/1136 */}
              <div data-chat-room-watch="" className="tw-h-full">
                <div className="tw-pointer-events-auto tw-rounded-lg tw-border tw-border-solid tw-border-border tw-bg-primary tw-pb-1.5 tw-pt-2.5 tw-text-normal tw-shadow-[0_12px_32px_var(--background-modifier-box-shadow)]">
                  {chats(closeList, roomEl)}
                </div>
              </div>
              <span
                aria-hidden
                data-chat-room-watch=""
                className="tw-invisible tw-absolute tw-left-0 tw-top-0 tw-h-[calc(1rem+var(--font-ui-medium))] tw-w-0"
              />
            </PopoverPrimitive.Content>
            <Button
              variant="ghost2"
              size="icon"
              aria-label="New chat"
              className={TOP_LINE_BUTTON}
              onClick={onBack}
            >
              <MessageCirclePlus className="tw-size-4" />
            </Button>
          </div>
        </PopoverPrimitive.Anchor>
      </PopoverPrimitive.Root>
    </TooltipProvider>
  );
}
