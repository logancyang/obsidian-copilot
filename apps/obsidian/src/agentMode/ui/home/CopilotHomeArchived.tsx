import { HomeChatSteps } from "@/agentMode/ui/home/CopilotHomeChats";
import { CopilotHomeGreeting } from "@/agentMode/ui/home/CopilotHomeFrame";
import { chatLastMessageAt } from "@/agentMode/ui/home/homeChatGroups";
import {
  ChatAvatar,
  ONE_LINE_FACE,
  ONE_LINE_ROW_CLASS as ROW_CLASS,
  useFocusNeighborOnLeave,
  type RecentChatCardTeammate,
} from "@/agentMode/ui/RecentChatCard";
import { HOME_ROW_BUTTON_CLASS, RowActionButton } from "@/agentMode/ui/RecentChatMenu";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { cn } from "@/lib/utils";
import { formatCompactRelativeTime } from "@/utils/formatRelativeTime";
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight } from "lucide-react";
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";

export interface CopilotHomeArchivedProps {
  list: React.ReactElement | false;
  chats: readonly ChatHistoryItem[];
  getTeammate: (item: ChatHistoryItem) => RecentChatCardTeammate | undefined;
  onOpen: (id: string) => void;
  onUnarchive: (id: string) => void;
  oneLine?: boolean;
}

const PLAIN_BUTTON_CLASS =
  "clickable-icon tw-h-auto tw-bg-transparent !tw-shadow-none hover:tw-bg-transparent focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring";
interface ArchivedChatRowProps {
  item: ChatHistoryItem;
  teammate: RecentChatCardTeammate | undefined;
  onOpen: (id: string) => void;
  onUnarchive: (id: string) => void;
  onFocusLost: () => void;
}

function ArchivedChatRow({
  item,
  teammate,
  onOpen,
  onUnarchive,
  onFocusLost,
}: ArchivedChatRowProps): React.ReactElement {
  const rootRef = useFocusNeighborOnLeave(onFocusLost);
  return (
    <div
      ref={rootRef}
      data-recent-chat-card={item.id}
      className="tw-group tw-relative tw-flex tw-shrink-0 tw-items-center tw-rounded-[6px] focus-within:tw-bg-modifier-hover hover:tw-bg-modifier-hover"
    >
      <button
        type="button"
        onClick={() => onOpen(item.id)}
        className={cn(
          PLAIN_BUTTON_CLASS,
          ROW_CLASS,
          "tw-min-w-0 tw-flex-1 tw-text-normal hover:tw-text-normal"
        )}
      >
        <ChatAvatar item={item} teammate={teammate} {...ONE_LINE_FACE} />
        <span className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-left" title={item.title}>
          {item.title}
        </span>
        <span className="tw-shrink-0 tw-text-ui-smaller tw-text-muted group-focus-within:tw-hidden group-hover:tw-hidden">
          {formatCompactRelativeTime(chatLastMessageAt(item))}
        </span>
      </button>
      {/* The row's text gives the button its own width, so it never sits over the title. At rest it leaves the flow
          unseen but stays in the tab order, so Shift+Tab from the next row reaches it.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1134 */}
      <RowActionButton
        label="Unarchive"
        className={cn(
          HOME_ROW_BUTTON_CLASS,
          "tw-pointer-events-none tw-absolute tw-mr-2 tw-shrink-0 tw-opacity-0",
          "group-focus-within:tw-pointer-events-auto group-focus-within:tw-static group-focus-within:tw-opacity-100",
          "group-hover:tw-pointer-events-auto group-hover:tw-static group-hover:tw-opacity-100"
        )}
        onClick={() => onUnarchive(item.id)}
      >
        <ArchiveRestore className="tw-size-3.5" />
      </RowActionButton>
    </div>
  );
}

interface ArchivedListProps extends Omit<CopilotHomeArchivedProps, "list"> {
  onFocusLost: () => void;
}

function ArchivedList({
  chats,
  getTeammate,
  onOpen,
  onUnarchive,
  onFocusLost,
  oneLine,
}: ArchivedListProps): React.ReactElement {
  const sortedChats = useMemo(
    () => [...chats].sort((a, b) => chatLastMessageAt(b) - chatLastMessageAt(a)),
    [chats]
  );
  if (chats.length === 0) {
    return <div className="tw-px-3 tw-py-2 tw-text-ui-smaller tw-text-muted">Nothing archived</div>;
  }
  return (
    // A short pane keeps the archived rows' faces on the list's left edge. https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
    <div className={cn("tw-flex tw-flex-col tw-px-1 tw-pb-1", oneLine && "tw-px-2 tw-pb-0.5")}>
      <HomeChatSteps
        items={sortedChats}
        renderCard={(item) => (
          <ArchivedChatRow
            key={item.id}
            item={item}
            teammate={getTeammate(item)}
            onOpen={onOpen}
            onUnarchive={onUnarchive}
            onFocusLost={onFocusLost}
          />
        )}
        oneLine
      />
    </div>
  );
}

interface ArchiveRowProps {
  buttonRef: React.Ref<HTMLButtonElement>;
  onClick: () => void;
  oneLine: boolean;
}

function ArchiveRow({ buttonRef, onClick, oneLine }: ArchiveRowProps): React.ReactElement {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      className={cn(
        PLAIN_BUTTON_CLASS,
        "tw-mx-2 tw-mb-1 tw-flex tw-w-auto tw-shrink-0 tw-items-center tw-justify-start tw-gap-2.5 tw-rounded-[8px] tw-p-2 tw-text-ui-small tw-font-semibold tw-text-muted hover:tw-bg-modifier-hover hover:tw-text-normal",
        // A short pane draws Archive as one more 30px row. https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
        oneLine && "tw-mb-0 tw-h-[30px] tw-py-0"
      )}
    >
      <span
        className={cn(
          "tw-flex tw-size-7 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-[6px] tw-bg-modifier-hover",
          oneLine && "tw-size-5 tw-bg-transparent"
        )}
      >
        <Archive aria-hidden="true" className="tw-size-3.5" />
      </span>
      <span className="tw-flex-1 tw-text-left">Archive</span>
      <ChevronRight aria-hidden="true" className="tw-size-3.5 tw-shrink-0" />
    </button>
  );
}

export function CopilotHomeArchived({
  list,
  oneLine = false,
  ...archived
}: CopilotHomeArchivedProps) {
  const [view, setView] = useState<"list" | "archive" | "back">("list");
  const archiveRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  // Coming back from Archive puts the keyboard on the row that opened it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  useLayoutEffect(() => {
    if (view === "back") archiveRef.current?.focus();
  }, [view]);
  return (
    // The board's 120px least height holds the top row too, so a short pane keeps 78px here and the input stays whole.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
    <div
      className={cn(
        "tw-relative tw-flex tw-min-h-[120px] tw-flex-1 tw-flex-col",
        oneLine && "tw-min-h-[78px]"
      )}
    >
      {/* The list stays laid out, unseen, under Archive, so going back finds it scrolled and loaded as the user left it.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1134 */}
      <div
        className={cn(
          "tw-flex tw-min-h-0 tw-flex-1 tw-flex-col",
          view === "archive" && "tw-invisible"
        )}
      >
        {list}
        <ArchiveRow buttonRef={archiveRef} onClick={() => setView("archive")} oneLine={oneLine} />
        {/* The greeting keeps no place to come back to, so Archive drops it instead of hiding it, and nothing in it
            can show through the archived rows. https://github.com/Brevilabs/obsidian-copilot-private/issues/1134 */}
        {!list && view !== "archive" && <CopilotHomeGreeting />}
      </div>
      {view === "archive" && (
        <div
          className="tw-absolute tw-inset-0 tw-flex tw-flex-col"
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            event.stopPropagation();
            setView("back");
          }}
        >
          <button
            ref={backRef}
            type="button"
            autoFocus
            onClick={() => setView("back")}
            className={cn(
              PLAIN_BUTTON_CLASS,
              "tw-mx-0.5 tw-flex tw-h-8 tw-w-auto tw-shrink-0 tw-items-center tw-justify-start tw-gap-1 tw-rounded-[6px] tw-px-2.5 tw-py-0 tw-text-ui-small tw-font-bold tw-text-normal hover:tw-bg-modifier-hover"
            )}
          >
            <ChevronLeft aria-hidden="true" className="tw-size-4 tw-shrink-0 tw-text-muted" />
            Archive
          </button>
          <div
            data-recent-chat-list=""
            className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-overflow-y-auto"
          >
            <ArchivedList
              {...archived}
              oneLine={oneLine}
              onFocusLost={() => backRef.current?.focus()}
            />
          </div>
        </div>
      )}
    </div>
  );
}
