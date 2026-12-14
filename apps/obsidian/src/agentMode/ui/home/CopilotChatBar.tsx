import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import { ChatFace, type RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { ChevronLeft, MessagesSquare } from "lucide-react";
import React, { useRef, useState } from "react";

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

// The list ends 8px above the chat's input box, so a long list never covers what the user types; a locked teammate's chat has no input box and keeps 8px from the pane's bottom.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1136
function listBottomPadding(bar: HTMLElement | null, inputBox: HTMLElement | null): number {
  const boundary = bar?.parentElement;
  if (!boundary || !inputBox) return LIST_INSET;
  return (
    boundary.getBoundingClientRect().bottom - inputBox.getBoundingClientRect().top + LIST_INSET
  );
}

export interface CopilotChatBarProps {
  title: string;
  backendId: string;
  teammate: RecentChatCardTeammate | undefined;
  onBack: () => void;
  onOpenProfile: () => void;
  needYouCount: number;
  chats: (closeList: () => void) => React.ReactNode;
  inputBoxRef: React.RefObject<HTMLElement>;
}

export function CopilotChatBar({
  title,
  backendId,
  teammate,
  onBack,
  onOpenProfile,
  needYouCount,
  chats,
  inputBoxRef,
}: CopilotChatBarProps): React.ReactElement {
  const AgentIcon = chatBackendIcon({ backendId });
  const [chatsOpen, setChatsOpen] = useState(false);
  const [barEl, setBarEl] = useState<HTMLDivElement | null>(null);
  const [listBottom, setListBottom] = useState(LIST_INSET);
  const chatPickedRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const list = chatsOpen
    ? chats(() => {
        chatPickedRef.current = true;
        setChatsOpen(false);
      })
    : null;
  return (
    <TooltipProvider>
      <PopoverPrimitive.Root
        open={chatsOpen}
        onOpenChange={(open) => {
          if (open) setListBottom(listBottomPadding(barEl, inputBoxRef.current));
          setChatsOpen(open);
        }}
      >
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
                {needYouCount > 0 && (
                  <span className="tw-flex tw-h-4 tw-min-w-4 tw-items-center tw-justify-center tw-rounded-full tw-bg-[var(--color-blue)] tw-px-1 tw-text-ui-smallest tw-font-semibold tw-text-on-accent">
                    {needYouCount}
                    <span className="tw-sr-only">
                      {needYouCount === 1 ? " needs you" : " need you"}
                    </span>
                  </span>
                )}
              </Button>
            </PopoverPrimitive.Trigger>
            <PopoverPrimitive.Content
              side="bottom"
              align="start"
              sideOffset={2}
              alignOffset={8}
              avoidCollisions={false}
              collisionBoundary={barEl?.parentElement}
              collisionPadding={{
                top: LIST_INSET,
                right: LIST_INSET,
                bottom: listBottom,
                left: LIST_INSET,
              }}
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
              className="tw-z-popover tw-flex tw-max-h-[var(--radix-popover-content-available-height)] tw-w-[calc(var(--radix-popover-trigger-width)-16px)] tw-flex-col tw-overflow-hidden tw-rounded-md tw-bg-primary tw-text-normal tw-shadow-[shadow:var(--menu-shadow)] tw-outline-none data-[state=open]:tw-animate-in data-[state=open]:tw-fade-in-0 data-[state=open]:tw-slide-in-from-top-1 motion-reduce:tw-animate-none"
            >
              {list ?? (
                <p className="tw-m-0 tw-px-3 tw-py-2.5 tw-text-ui-small tw-text-muted">
                  No other chats
                </p>
              )}
            </PopoverPrimitive.Content>
          </div>
        </PopoverPrimitive.Anchor>
      </PopoverPrimitive.Root>
    </TooltipProvider>
  );
}
