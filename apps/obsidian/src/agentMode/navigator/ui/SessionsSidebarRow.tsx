import {
  RecentChatMenu,
  RowActionButton,
  SELECTED_CHAT_ROW_CLASS,
  isPinned,
  type RecentChatActions,
} from "@/agentMode/ui/RecentChatMenu";
import { RecentChatProjectBadge, RecentChatTitle } from "@/agentMode/ui/RecentChatTitle";
import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import type { ChatSelection } from "@/agentMode/ui/hooks/useChatSelection";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { cn } from "@/lib/utils";
import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import { isNativeChatId } from "@/utils/nativeChatId";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";
import { Archive, Bell, CircleHelp, LoaderCircle, Pin, PinOff, Power } from "lucide-react";
import React, { useState } from "react";

export type SessionStatus = "idle" | "running" | "waiting" | "unread";

interface SessionStatusFlags {
  waiting: boolean;
  unread: boolean;
  running: boolean;
}

export function resolveSessionStatus({
  waiting,
  unread,
  running,
}: SessionStatusFlags): SessionStatus {
  if (waiting) return "waiting";
  if (running) return "running";
  return unread ? "unread" : "idle";
}

const STATUS_URGENCY: readonly SessionStatus[] = ["idle", "running", "unread", "waiting"];

export function mostUrgentStatus(statuses: Iterable<SessionStatus>): SessionStatus {
  let urgent: SessionStatus = "idle";
  for (const status of statuses) {
    if (STATUS_URGENCY.indexOf(status) > STATUS_URGENCY.indexOf(urgent)) urgent = status;
  }
  return urgent;
}

export interface SortHandle {
  ref: (element: HTMLElement | null) => void;
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners;
}

type ChatIcon = React.ComponentType<{ className?: string }>;

interface SessionsSidebarRowProps {
  item: ChatHistoryItem;
  getIcon?: (item: ChatHistoryItem) => ChatIcon | undefined;
  status: SessionStatus;
  active: boolean;
  isSessionOpen: boolean;
  projectName?: string;
  actions: RecentChatActions;
  onSelect: () => void;
  sortHandle?: SortHandle;
  selection?: ChatSelection<ChatHistoryItem>;
}

export const SessionStatusIcon: React.FC<{ status: SessionStatus }> = ({ status }) => {
  switch (status) {
    case "running":
      return (
        <span className="tw-flex tw-shrink-0">
          <LoaderCircle className="tw-size-3.5 tw-animate-spin tw-text-accent" />
          <span className="tw-sr-only">Responding</span>
        </span>
      );
    case "waiting":
      return (
        <span className="tw-flex tw-shrink-0">
          <CircleHelp className="tw-size-3.5 tw-text-error" />
          <span className="tw-sr-only">Waiting for permission</span>
        </span>
      );
    case "unread":
      return (
        <span className="tw-flex tw-shrink-0">
          <Bell className="tw-size-3.5 tw-text-accent" />
          <span className="tw-sr-only">Unread result</span>
        </span>
      );
    case "idle":
      return null;
  }
};

export const SessionsSidebarRow: React.FC<SessionsSidebarRowProps> = ({
  item,
  getIcon,
  status,
  active,
  isSessionOpen,
  projectName,
  actions,
  onSelect,
  sortHandle,
  selection,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const pinned = isPinned(item);
  const selected = selection?.isSelected(item.id) ?? false;
  const needsAttention = status === "waiting" || status === "unread";
  const ChatIcon = getIcon?.(item) ?? chatBackendIcon(item);
  const { onCloseSession } = actions;
  const canShutDown = isSessionOpen && !!onCloseSession;
  return (
    <div
      className={cn(
        "tw-group tw-relative tw-flex tw-min-w-0 tw-items-center tw-rounded-md",
        "focus-within:tw-bg-modifier-hover hover:tw-bg-modifier-hover",
        active && "tw-bg-modifier-active-hover hover:tw-bg-modifier-active-hover",
        selected && SELECTED_CHAT_ROW_CLASS
      )}
      {...sortHandle?.listeners}
      onContextMenu={(event) => {
        event.preventDefault();
        selection?.handleContextMenu(item.id);
        setMenuOpen(true);
      }}
    >
      <button
        ref={sortHandle?.ref}
        {...sortHandle?.attributes}
        type="button"
        aria-current={active ? "true" : undefined}
        onClick={(event) => {
          if (!selection?.handleClick(item.id, event)) onSelect();
        }}
        className={cn(
          "clickable-icon tw-flex tw-h-auto tw-min-w-0 tw-flex-1 tw-select-none tw-items-center tw-gap-2",
          "tw-rounded-md tw-bg-transparent tw-p-2 tw-text-left tw-shadow-none hover:tw-bg-transparent"
        )}
      >
        {/* Hovering lays the row actions over the row's right end instead of reflowing it, so the title
            fades out under them while its ellipsis, badge and the status's space stay put.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/802 */}
        <span
          className={cn(
            "tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2",
            active || needsAttention ? "tw-text-normal" : "tw-text-muted",
            canShutDown
              ? menuOpen
                ? "[mask-image:linear-gradient(to_left,transparent_4.75rem,black_5.75rem)]"
                : "group-focus-within:[mask-image:linear-gradient(to_left,transparent_4.75rem,black_5.75rem)] group-hover:[mask-image:linear-gradient(to_left,transparent_4.75rem,black_5.75rem)]"
              : menuOpen
                ? "[mask-image:linear-gradient(to_left,transparent_3rem,black_4rem)]"
                : "group-focus-within:[mask-image:linear-gradient(to_left,transparent_3rem,black_4rem)] group-hover:[mask-image:linear-gradient(to_left,transparent_3rem,black_4rem)]"
          )}
        >
          <span aria-hidden="true" className="tw-flex tw-shrink-0">
            <ChatIcon className="tw-size-3.5" />
          </span>
          {/* A chat that needs the user reads like unread mail, a bright bold title, while every other chat but the
              current one dims. https://github.com/Brevilabs/obsidian-copilot-private/issues/890 */}
          <RecentChatTitle
            title={item.title}
            className={cn("tw-text-inherit", needsAttention && "tw-font-semibold")}
          />
          {projectName && <RecentChatProjectBadge name={projectName} />}
        </span>
        {/* Titles start flush with the panel and the status sits at the right end; a long title ellipsizes before it.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/801 */}
        <span
          className={cn(
            "tw-flex tw-size-4 tw-shrink-0 tw-items-center tw-justify-center",
            menuOpen ? "tw-invisible" : "group-focus-within:tw-invisible group-hover:tw-invisible"
          )}
        >
          <SessionStatusIcon status={status} />
        </span>
      </button>
      {/* The open menu is anchored to More actions, so the trigger stays shown after the pointer leaves the row.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/693 */}
      <div
        className={cn(
          "tw-absolute tw-right-1 tw-items-center tw-gap-1.5",
          menuOpen ? "tw-flex" : "tw-hidden group-focus-within:tw-flex group-hover:tw-flex"
        )}
      >
        <RowActionButton
          label={pinned ? "Unpin chat" : "Pin chat"}
          onClick={() => safeAsyncHandler(actions.onSetChatPinned)(item.id, !pinned)}
        >
          {pinned ? <PinOff className="tw-size-4" /> : <Pin className="tw-size-4" />}
        </RowActionButton>
        {canShutDown && (
          <RowActionButton
            label="Shut down"
            onClick={() => safeAsyncHandler(onCloseSession)(item.id)}
          >
            <Power className="tw-size-3.5" />
          </RowActionButton>
        )}
        <RowActionButton
          label="Archive chat"
          onClick={() => safeAsyncHandler(actions.onSetChatArchived)(item.id, true)}
        >
          <Archive className="tw-size-4" />
        </RowActionButton>
        <RecentChatMenu
          item={item}
          isNoteBacked={!isNativeChatId(item.id)}
          isSessionOpen={isSessionOpen}
          open={menuOpen}
          onOpenChange={setMenuOpen}
          actions={actions}
          selectedItems={selected ? selection?.selectedItems : undefined}
        />
      </div>
    </div>
  );
};
