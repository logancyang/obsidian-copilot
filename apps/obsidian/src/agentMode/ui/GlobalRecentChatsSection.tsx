import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import { RecentChatCard, type RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { AgentHomePreviewList } from "@/agentMode/ui/AgentHomeSection";
import { RecentChatProjectBadge, RecentChatTitle } from "@/agentMode/ui/RecentChatTitle";
import {
  isPinned,
  RecentChatMenu,
  RowActionButton,
  SELECTED_CHAT_ROW_CLASS,
  type RecentChatActions,
} from "@/agentMode/ui/RecentChatMenu";
import type { ChatBookmarkState } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { useChatSelection, type ChatSelection } from "@/agentMode/ui/hooks/useChatSelection";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Separator } from "@/components/ui/separator";
import { SearchBar } from "@/components/ui/SearchBar";
import { type ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { ChatIconWithAttention } from "@/components/chat-components/ChatIconWithAttention";
import { cn } from "@/lib/utils";
import { isNativeChatId } from "@/utils/nativeChatId";
import { formatCompactRelativeTime } from "@/utils/formatRelativeTime";
import { sortByStrategy, type SortStrategy } from "@/utils/recentUsageManager";
import { Archive, CheckCheck, FileText, LoaderCircle, Pin, PinOff, Power } from "lucide-react";
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useIncrementalPaging } from "@/hooks/useIncrementalPaging";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";

export type RecentChatsVariant = "global" | "project";
export type RecentChatsView = "all" | "needs-attention";

interface GlobalRecentChatsSectionProps {
  items: ChatHistoryItem[];
  variant?: RecentChatsVariant;
  title?: string;
  onLoadChat: (id: string) => Promise<void>;
  onUpdateTitle: (id: string, newTitle: string) => Promise<void>;
  onDeleteChat: (id: string) => Promise<void>;
  onOpenSourceFile: (id: string) => Promise<void>;
  onCopyChatLink: (id: string) => Promise<void>;
  onSetChatPinned: (id: string, pinned: boolean) => Promise<void>;
  onSetChatArchived: (id: string, archived: boolean) => Promise<void>;
  onDeleteChats: (ids: readonly string[]) => Promise<void>;
  onArchiveChats: (ids: readonly string[]) => Promise<void>;
  onViewArchived?: () => void;
  view?: RecentChatsView;
  onViewChange: (view: RecentChatsView) => void;
  onMarkRead: (id: string) => Promise<void>;
  waitingChatIds?: ReadonlySet<string>;
  getTeammate?: (item: ChatHistoryItem) => RecentChatCardTeammate | undefined;
  resolveImageSrc: (image: string) => string | undefined;
  onOpenFile: (path: string) => void;
  getChatBookmarkState: (id: string) => Promise<ChatBookmarkState>;
  onSetChatBookmarked: (id: string, title: string, bookmarked: boolean) => Promise<void>;
  onLoadHistory?: () => void;
  runningChatIds?: ReadonlySet<string>;
  openChatIds?: ReadonlySet<string>;
  onCloseSession?: (id: string) => Promise<void>;
  attentionChatIds?: ReadonlySet<string>;
  projectNamesById?: Readonly<Record<string, string>>;
  sortStrategy?: SortStrategy;
  getIcon?: (item: ChatHistoryItem) => React.ComponentType<{ className?: string }> | undefined;
  searchPlaceholder?: string;
  emptyState?: React.ReactNode;
  className?: string;
}

// Upstream `getChatHistoryItems()` returns vault-scan order. Apply the saved
// history ordering here so removing the duplicate history surface does not
// silently discard a user's preference.
// https://github.com/logancyang/obsidian-copilot/issues/3040
function sortChats(items: ChatHistoryItem[], strategy: SortStrategy): ChatHistoryItem[] {
  return sortByStrategy(items, strategy, {
    getName: (item) => item.title,
    getCreatedAtMs: (item) => item.createdAt.getTime(),
    getLastUsedAtMs: (item) => item.lastAccessedAt.getTime(),
  });
}

// Pinned chats stay in pin order so a sort change never reshuffles them.
// https://github.com/logancyang/obsidian-copilot/issues/3195
function orderChats(items: ChatHistoryItem[], strategy: SortStrategy): ChatHistoryItem[] {
  const pinned = items.filter(isPinned).sort((a, b) => (b.pinnedAt ?? 0) - (a.pinnedAt ?? 0));
  return [
    ...pinned,
    ...sortChats(
      items.filter((item) => !isPinned(item)),
      strategy
    ),
  ];
}

function newestReplyFirst(items: ChatHistoryItem[]): ChatHistoryItem[] {
  const repliedAt = (item: ChatHistoryItem) => item.lastReplyAt ?? item.lastAccessedAt.getTime();
  return [...items].sort((a, b) => repliedAt(b) - repliedAt(a));
}

const ChatIconTile = memo(
  ({
    Icon,
    needsAttention,
    isSessionLive,
  }: {
    Icon: React.ComponentType<{ className?: string }>;
    needsAttention?: boolean;
    isSessionLive?: boolean;
  }) => (
    <span className="tw-flex tw-size-6 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-md tw-bg-secondary tw-text-muted">
      <ChatIconWithAttention
        icon={Icon}
        needsAttention={needsAttention}
        isSessionLive={isSessionLive}
        iconClassName="tw-size-4"
      />
    </span>
  )
);
ChatIconTile.displayName = "ChatIconTile";

interface RecentChatRowProps {
  item: ChatHistoryItem;
  projectName?: string;
  Icon: React.ComponentType<{ className?: string }>;
  onOpen: (id: string) => void;
  actions: RecentChatActions;
  selection: ChatSelection<ChatHistoryItem>;
  isNoteBacked: boolean;
  isRunning: boolean;
  isSessionOpen: boolean;
  hasAttention: boolean;
}

const RecentChatRow = memo(function RecentChatRow({
  item,
  projectName,
  Icon,
  onOpen,
  actions,
  selection,
  isNoteBacked,
  isRunning,
  isSessionOpen,
  hasAttention,
}: RecentChatRowProps): React.ReactElement {
  const { onOpenSourceFile, onCloseSession, onSetChatPinned } = actions;
  const [menuOpen, setMenuOpen] = useState(false);
  const pinned = isPinned(item);
  const selected = selection.isSelected(item.id);

  return (
    <div
      role="button"
      tabIndex={0}
      className={cn(
        "tw-group tw-flex tw-min-h-9 tw-cursor-pointer tw-select-none tw-items-center tw-gap-2 tw-rounded-md tw-px-2 tw-py-1.5",
        "tw-text-left tw-transition-colors hover:tw-bg-modifier-hover",
        selected && SELECTED_CHAT_ROW_CLASS
      )}
      onClick={(event) => {
        if (!selection.handleClick(item.id, event)) onOpen(item.id);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        selection.handleContextMenu(item.id);
        setMenuOpen(true);
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(item.id);
        }
      }}
    >
      {/* Session ownership and active response are independent indicators.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/429 */}
      <ChatIconTile Icon={Icon} needsAttention={hasAttention} isSessionLive={isSessionOpen} />
      <RecentChatTitle title={item.title} className={cn(hasAttention && "tw-font-semibold")} />

      <div className="tw-flex tw-shrink-0 tw-items-center tw-gap-1.5">
        {projectName && <RecentChatProjectBadge name={projectName} />}
        {isRunning ? (
          <LoaderCircle
            className={cn(
              "tw-size-3.5 tw-shrink-0 tw-animate-spin tw-text-accent",
              menuOpen ? "tw-hidden" : "group-focus-within:tw-hidden group-hover:tw-hidden"
            )}
            aria-label="Responding"
          />
        ) : (
          <span
            className={cn(
              "tw-shrink-0 tw-whitespace-nowrap tw-text-xs tw-text-muted",
              menuOpen ? "tw-hidden" : "group-focus-within:tw-hidden group-hover:tw-hidden"
            )}
            title={new Date(item.lastAccessedAt).toLocaleString()}
          >
            {formatCompactRelativeTime(item.lastAccessedAt.getTime())}
          </span>
        )}
        {/* The open menu is anchored to More actions, so the strip stays shown after the pointer leaves the row.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/693 */}
        <div
          className={cn(
            "tw-shrink-0 tw-items-center tw-gap-1.5",
            menuOpen ? "tw-flex" : "tw-hidden group-focus-within:tw-flex group-hover:tw-flex"
          )}
        >
          <RowActionButton
            label={pinned ? "Unpin chat" : "Pin chat"}
            onClick={() => safeAsyncHandler(onSetChatPinned)(item.id, !pinned)}
          >
            {pinned ? <PinOff className="tw-size-3.5" /> : <Pin className="tw-size-3.5" />}
          </RowActionButton>
          {isSessionOpen && onCloseSession && (
            <RowActionButton
              label="Shut down"
              onClick={() => safeAsyncHandler(onCloseSession)(item.id)}
            >
              <Power className="tw-size-3" />
            </RowActionButton>
          )}
          {isNoteBacked && (
            <RowActionButton label="Open chat note" onClick={() => onOpenSourceFile(item.id)}>
              <FileText className="tw-size-3.5" />
            </RowActionButton>
          )}
          <RecentChatMenu
            item={item}
            isNoteBacked={isNoteBacked}
            isSessionOpen={isSessionOpen}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            actions={actions}
            selectedItems={selected ? selection.selectedItems : undefined}
          />
        </div>
      </div>
    </div>
  );
});

export const GlobalRecentChatsSection = memo(function GlobalRecentChatsSection({
  items,
  variant = "global",
  title,
  onLoadChat,
  onUpdateTitle,
  onDeleteChat,
  onOpenSourceFile,
  onCopyChatLink,
  onSetChatPinned,
  onSetChatArchived,
  onDeleteChats,
  onArchiveChats,
  onViewArchived,
  view = "all",
  onViewChange,
  onMarkRead,
  waitingChatIds,
  getTeammate,
  resolveImageSrc,
  onOpenFile,
  getChatBookmarkState,
  onSetChatBookmarked,
  onLoadHistory,
  runningChatIds,
  openChatIds,
  onCloseSession,
  attentionChatIds,
  projectNamesById,
  sortStrategy = "recent",
  getIcon,
  searchPlaceholder = "Search chats...",
  emptyState,
  className,
}: GlobalRecentChatsSectionProps): React.ReactElement {
  const [query, setQuery] = useState("");

  useEffect(() => {
    onLoadHistory?.();
  }, [onLoadHistory]);

  // A finished turn flags its live chat before its saved reply lands, so either one makes the chat unread.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1061
  const isUnread = useCallback(
    (item: ChatHistoryItem) =>
      !!item.unread || !!item.needsAttention || (attentionChatIds?.has(item.id) ?? false),
    [attentionChatIds]
  );
  const unreadItems = useMemo(() => newestReplyFirst(items.filter(isUnread)), [items, isUnread]);
  // With no chats the switch is hidden, so the list falls back to All and View archived stays reachable.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1061
  const showNeedsAttention = view === "needs-attention" && items.length > 0;
  const sortedItems = useMemo(() => orderChats(items, sortStrategy), [items, sortStrategy]);
  const filteredItems = useMemo(() => {
    const listed = showNeedsAttention ? unreadItems : sortedItems;
    const q = query.trim().toLowerCase();
    if (!q) return listed;
    return listed.filter((item) => item.title.toLowerCase().includes(q));
  }, [showNeedsAttention, unreadItems, sortedItems, query]);
  const { displayCount, sentinelRef } = useIncrementalPaging(filteredItems.length, query);
  const visibleItems = useMemo(
    () => filteredItems.slice(0, displayCount),
    [displayCount, filteredItems]
  );
  const visiblePinnedCount = useMemo(() => visibleItems.filter(isPinned).length, [visibleItems]);
  const selection = useChatSelection(visibleItems);
  const { clear: clearSelection } = selection;
  const handleQueryChange = useCallback(
    (next: string) => {
      setQuery(next);
      clearSelection();
    },
    [clearSelection]
  );
  const handleViewChange = useCallback(
    (next: RecentChatsView) => {
      clearSelection();
      onViewChange(next);
    },
    [clearSelection, onViewChange]
  );

  const handleOpenSourceFile = useCallback(
    (id: string) => {
      void onOpenSourceFile(id);
    },
    [onOpenSourceFile]
  );

  const handleOpen = safeAsyncHandler(onLoadChat);
  const handleMarkRead = safeAsyncHandler(onMarkRead);
  const handleArchive = useCallback(
    (id: string) => safeAsyncHandler(onSetChatArchived)(id, true),
    [onSetChatArchived]
  );
  const filterRowRef = useRef<HTMLDivElement>(null);
  // A keyboard user whose card or Mark all as read button disappears lands on the switch instead of the page body.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1061
  const focusSwitch = useCallback(() => {
    filterRowRef.current
      ?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
      ?.focus();
  }, []);
  const markableIds = useMemo(
    () =>
      showNeedsAttention
        ? filteredItems.filter((item) => !waitingChatIds?.has(item.id)).map((item) => item.id)
        : [],
    [showNeedsAttention, filteredItems, waitingChatIds]
  );
  const bottomAction = showNeedsAttention
    ? markableIds.length > 0 && {
        Icon: CheckCheck,
        label: "Mark all as read",
        onClick: () => {
          focusSwitch();
          markableIds.forEach(handleMarkRead);
        },
      }
    : onViewArchived && { Icon: Archive, label: "View archived", onClick: onViewArchived };

  const actions = useMemo(
    () => ({
      onUpdateTitle,
      onCopyChatLink,
      getChatBookmarkState,
      onSetChatBookmarked,
      onDeleteChat,
      onOpenSourceFile: handleOpenSourceFile,
      onCloseSession,
      onSetChatPinned,
      onSetChatArchived,
      onDeleteChats,
      onArchiveChats,
    }),
    [
      onArchiveChats,
      onDeleteChats,
      getChatBookmarkState,
      handleOpenSourceFile,
      onCloseSession,
      onCopyChatLink,
      onDeleteChat,
      onSetChatBookmarked,
      onSetChatPinned,
      onSetChatArchived,
      onUpdateTitle,
    ]
  );
  const getProjectName = useCallback(
    (item: ChatHistoryItem): string | undefined =>
      variant === "global" && item.projectId ? projectNamesById?.[item.projectId] : undefined,
    [projectNamesById, variant]
  );
  const renderRow = (item: ChatHistoryItem) => (
    <RecentChatRow
      key={item.id}
      item={item}
      projectName={getProjectName(item)}
      Icon={getIcon?.(item) ?? chatBackendIcon(item)}
      onOpen={handleOpen}
      actions={actions}
      selection={selection}
      isNoteBacked={!isNativeChatId(item.id)}
      isRunning={runningChatIds?.has(item.id) ?? false}
      isSessionOpen={openChatIds?.has(item.id) ?? false}
      hasAttention={isUnread(item)}
    />
  );
  const renderCard = (item: ChatHistoryItem) => (
    <RecentChatCard
      key={item.id}
      item={item}
      teammate={getTeammate?.(item)}
      projectName={getProjectName(item)}
      resolveImageSrc={resolveImageSrc}
      onOpen={handleOpen}
      onOpenFile={onOpenFile}
      // A chat whose agent waits on the user clears only when the request is answered.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1063
      onMarkRead={waitingChatIds?.has(item.id) ? undefined : handleMarkRead}
      onArchive={handleArchive}
      onFocusLost={focusSwitch}
    />
  );
  return (
    <div
      role={title ? "group" : undefined}
      aria-label={title}
      className={cn("tw-flex tw-h-full tw-min-h-0 tw-flex-col tw-gap-2", className)}
      onKeyDown={selection.handleKeyDown}
    >
      {items.length > 0 && (
        <div ref={filterRowRef} className="tw-flex tw-flex-wrap tw-items-center tw-gap-1.5 tw-p-1">
          <div className="tw-min-w-32 tw-flex-1">
            <SearchBar
              value={query}
              onChange={handleQueryChange}
              placeholder={searchPlaceholder}
              inputClassName="!tw-h-7"
            />
          </div>
          <SegmentedControl
            aria-label="Filter chats"
            className="tw-shrink-0"
            value={showNeedsAttention ? "needs-attention" : "all"}
            onChange={handleViewChange}
            options={[
              { value: "all", label: "All" },
              {
                value: "needs-attention",
                label: (
                  <span className="tw-flex tw-items-center tw-gap-1">
                    {unreadItems.length > 0 && (
                      <span
                        aria-hidden="true"
                        data-unread-dot=""
                        className={cn(
                          "tw-size-1.5 tw-rounded-full",
                          showNeedsAttention ? "tw-bg-current" : "tw-bg-interactive-accent"
                        )}
                      />
                    )}
                    Needs attention{unreadItems.length > 0 && " "}
                    {unreadItems.length > 0 && <span>{unreadItems.length}</span>}
                  </span>
                ),
              },
            ]}
          />
        </div>
      )}
      {filteredItems.length === 0 ? (
        <div className="tw-flex tw-flex-1 tw-items-center tw-justify-center tw-px-2 tw-py-1.5 tw-text-xs tw-text-muted">
          {showNeedsAttention && !query.trim()
            ? "Nothing needs you right now"
            : items.length > 0
              ? "No matching chats"
              : (emptyState ??
                (variant === "project" ? "No chats in this project yet" : "No recent chats"))}
        </div>
      ) : showNeedsAttention ? (
        <AgentHomePreviewList>{filteredItems.map(renderCard)}</AgentHomePreviewList>
      ) : (
        <AgentHomePreviewList>
          {visiblePinnedCount > 0 && (
            <div className="tw-flex tw-flex-col tw-divide-y tw-divide-border">
              {visibleItems.slice(0, visiblePinnedCount).map(renderRow)}
            </div>
          )}
          {visiblePinnedCount > 0 && visiblePinnedCount < visibleItems.length && (
            <Separator decorative={false} className="tw-my-1.5" />
          )}
          <div className="tw-flex tw-flex-col tw-divide-y tw-divide-border">
            {visibleItems.slice(visiblePinnedCount).map(renderRow)}
            {displayCount < filteredItems.length && (
              <div ref={sentinelRef} className="tw-h-1" aria-hidden="true" />
            )}
          </div>
        </AgentHomePreviewList>
      )}
      {bottomAction && (
        <Button
          type="button"
          variant="ghost2"
          size="sm"
          className="tw-mt-1 tw-w-full tw-shrink-0 tw-text-muted"
          onClick={bottomAction.onClick}
        >
          <bottomAction.Icon className="tw-size-3" aria-hidden="true" />
          {bottomAction.label}
        </Button>
      )}
    </div>
  );
});

GlobalRecentChatsSection.displayName = "GlobalRecentChatsSection";
