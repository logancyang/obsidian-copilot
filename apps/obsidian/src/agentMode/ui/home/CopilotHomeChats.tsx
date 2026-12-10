import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import type { AgentHistoryControls } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { useAttentionChatIds } from "@/agentMode/ui/hooks/useAttentionChatIds";
import { useChatSelection } from "@/agentMode/ui/hooks/useChatSelection";
import { useManagerSetSnapshot } from "@/agentMode/ui/hooks/useManagerSetSnapshot";
import { useRunningChatIds } from "@/agentMode/ui/hooks/useRunningChatIds";
import { openChangedNote } from "@/agentMode/ui/openChangedNote";
import {
  groupHomeChats,
  homeChatStatus,
  type LiveChatIds,
} from "@/agentMode/ui/home/homeChatGroups";
import { RecentChatCard, type RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import type { RecentChatActions } from "@/agentMode/ui/RecentChatMenu";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AGENT_CHAT_MODE } from "@/constants";
import { useIncrementalPaging } from "@/hooks/useIncrementalPaging";
import { logError } from "@/logger";
import { debounce } from "@/utils/debounce";
import { isNativeChatId } from "@/utils/nativeChatId";
import { resolveImageSrc } from "@/utils/vaultPath";
import React, {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";

export interface CopilotHomeChatsProps {
  items: readonly ChatHistoryItem[];
  live: LiveChatIds;
  openChatIds: ReadonlySet<string>;
  getTeammate: (item: ChatHistoryItem) => RecentChatCardTeammate | undefined;
  projectNamesById: Readonly<Record<string, string>>;
  actions: RecentChatActions;
  resolveImageSrc: (image: string) => string | undefined;
  onOpen: (id: string) => void;
  onOpenFile: (path: string) => void;
  onMarkRead: (id: string) => void;
  onFocusLost: () => void;
}

const STEP = 50;

export function CopilotHomeChats({
  items,
  live,
  openChatIds,
  getTeammate,
  projectNamesById,
  actions,
  resolveImageSrc,
  onOpen,
  onOpenFile,
  onMarkRead,
  onFocusLost,
}: CopilotHomeChatsProps): React.ReactElement | null {
  const headingId = useId();
  const { needYou, regular } = useMemo(() => groupHomeChats(items, live), [items, live]);
  const listed = useMemo(() => [...needYou, ...regular], [needYou, regular]);
  const { displayCount, sentinelRef } = useIncrementalPaging(regular.length, "", STEP);
  const selection = useChatSelection(listed);
  const listRef = useRef<HTMLDivElement>(null);
  const { onSetChatArchived } = actions;
  const archive = useCallback(
    (id: string) => void onSetChatArchived(id, true),
    [onSetChatArchived]
  );
  const lastFocusRef = useRef<{ id: string; index: number; doc: Document } | null>(null);
  // A confirm dialog takes the keyboard from the card and hands it to the page body when it closes, before the chats it
  // removed leave. https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  useLayoutEffect(() => {
    const last = lastFocusRef.current;
    if (!last || last.doc.activeElement !== last.doc.body) return;
    if (listed.some((item) => item.id === last.id)) return;
    const cards = listRef.current?.querySelectorAll<HTMLElement>(
      "[data-recent-chat-card] > button"
    );
    const card = cards?.[Math.min(last.index, cards.length - 1)];
    if (card) card.focus();
    else onFocusLost();
  }, [listed, onFocusLost]);
  const onFocusLostRef = useRef(onFocusLost);
  onFocusLostRef.current = onFocusLost;
  // The home drops the whole list once a confirm dialog removed its last chats, so the effect above never sees it empty.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  useLayoutEffect(
    () => () => {
      const last = lastFocusRef.current;
      if (last && last.doc.activeElement === last.doc.body) onFocusLostRef.current();
    },
    []
  );
  if (listed.length === 0) return null;
  const shownRegular = regular.slice(0, displayCount);
  const renderCard = (item: ChatHistoryItem) => (
    <RecentChatCard
      key={item.id}
      item={item}
      status={homeChatStatus(item, live)}
      teammate={getTeammate(item)}
      projectName={item.projectId ? projectNamesById[item.projectId] : undefined}
      resolveImageSrc={resolveImageSrc}
      onOpen={onOpen}
      onOpenFile={onOpenFile}
      // Mark as read cannot dismiss a chat whose agent waits on the user; only an answer can.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1063
      onMarkRead={item.unread && !live.waiting.has(item.id) ? onMarkRead : undefined}
      onArchive={archive}
      onFocusLost={onFocusLost}
      actions={actions}
      isNoteBacked={!isNativeChatId(item.id)}
      isSessionOpen={openChatIds.has(item.id)}
      selection={selection}
    />
  );
  return (
    <TooltipProvider>
      <div
        ref={listRef}
        data-recent-chat-list=""
        className="tw-flex tw-min-h-[120px] tw-flex-1 tw-flex-col tw-overflow-y-auto"
        onKeyDown={selection.handleKeyDown}
        onFocus={(event) => {
          const card = event.target.closest("[data-recent-chat-card]");
          if (!card) return;
          const index = Array.from(
            event.currentTarget.querySelectorAll("[data-recent-chat-card]")
          ).indexOf(card);
          const item = listed[index];
          if (item) {
            lastFocusRef.current = { id: item.id, index, doc: event.target.ownerDocument };
          }
        }}
      >
        {needYou.length > 0 && (
          <section
            aria-labelledby={headingId}
            className="tw-mx-2 tw-mb-0.5 tw-mt-1 tw-flex tw-shrink-0 tw-flex-col tw-rounded-[10px] tw-bg-modifier-hover tw-py-0.5 [--recent-chat-badge:color-mix(in_srgb,var(--text-normal)_9%,transparent)]"
          >
            <div
              id={headingId}
              className="tw-flex tw-h-7 tw-items-center tw-px-2 tw-text-ui-smaller tw-font-semibold tw-text-[var(--color-blue)]"
            >
              {needYou.length} {needYou.length === 1 ? "needs" : "need"} you
            </div>
            <div className="tw-flex tw-flex-col tw-gap-0.5">{needYou.map(renderCard)}</div>
          </section>
        )}
        {regular.length > 0 && (
          <div className="tw-flex tw-shrink-0 tw-flex-col tw-gap-0.5 tw-px-2 tw-py-1">
            {/* Every loaded card would be laid out again on each scroll and each step, which stalls a list thousands of chats
                long, so each step's cards sit in a block the browser skips while it is out of view.
                https://github.com/Brevilabs/obsidian-copilot-private/issues/1134 */}
            {Array.from({ length: Math.ceil(shownRegular.length / STEP) }, (_, step) => (
              <div
                key={step}
                className="tw-flex tw-flex-col tw-gap-0.5 [contain-intrinsic-size:auto_2300px] [content-visibility:auto]"
              >
                {shownRegular.slice(step * STEP, (step + 1) * STEP).map(renderCard)}
              </div>
            ))}
            {shownRegular.length < regular.length && (
              <div ref={sentinelRef} className="tw-h-1" aria-hidden="true" />
            )}
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}

export type HomeChatData = Pick<
  CopilotHomeChatsProps,
  "live" | "openChatIds" | "actions" | "resolveImageSrc" | "onOpenFile" | "onMarkRead"
>;

export function useHomeChatData(
  manager: AgentChatViewProps["manager"],
  plugin: AgentChatViewProps["plugin"],
  history: AgentHistoryControls
): HomeChatData {
  const { app } = plugin;
  const { loadChatHistory } = history;
  const openChatIds = useManagerSetSnapshot(manager, (m) => m.getOpenChatIds());
  const running = useRunningChatIds(manager);
  const waiting = useManagerSetSnapshot(manager, (m) => m.getWaitingChatIds());
  const attention = useAttentionChatIds(manager);
  const subscribe = useCallback((listener: () => void) => manager.subscribe(listener), [manager]);
  const historyRevision = useSyncExternalStore(subscribe, () => manager.getHistoryRevision());

  // The list changes when a chat starts, finishes, is saved, read, renamed or deleted, so it reloads on each.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  useEffect(() => {
    void loadChatHistory();
  }, [loadChatHistory, openChatIds, running, waiting, historyRevision]);

  // Pins, archives and renames land in the chat note's frontmatter, and a burst of notes (a Sync download) reloads once.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  useEffect(() => {
    const reload = debounce(() => void loadChatHistory(), 500, { leading: true });
    const ref = plugin.app.metadataCache.on("changed", (_file, _data, cache) => {
      if (cache.frontmatter?.mode === AGENT_CHAT_MODE) reload();
    });
    return () => {
      plugin.app.metadataCache.offref(ref);
      reload.cancel();
    };
  }, [plugin, loadChatHistory]);

  const live = useMemo(() => ({ waiting, running, attention }), [waiting, running, attention]);
  const onMarkRead = useCallback(
    (id: string) => {
      manager
        .markRead(id)
        .catch((error) => logError("[AgentMode] mark chat as read failed", error));
    },
    [manager]
  );
  const resolveReplyImage = useCallback((image: string) => resolveImageSrc(app, image), [app]);
  const onOpenFile = useCallback((path: string) => openChangedNote(app, path, false), [app]);
  const {
    updateChatTitle,
    copyChatLink,
    getChatBookmarkState,
    setChatBookmarked,
    deleteChat,
    openSourceFile,
    closeSession,
    setChatPinned,
    setChatArchived,
    deleteChats,
    archiveChats,
  } = history;
  const actions = useMemo<RecentChatActions>(
    () => ({
      onUpdateTitle: updateChatTitle,
      onCopyChatLink: copyChatLink,
      getChatBookmarkState,
      onSetChatBookmarked: setChatBookmarked,
      onDeleteChat: deleteChat,
      onOpenSourceFile: (id) => void openSourceFile(id),
      onCloseSession: closeSession,
      onSetChatPinned: setChatPinned,
      onSetChatArchived: setChatArchived,
      onDeleteChats: deleteChats,
      onArchiveChats: archiveChats,
    }),
    [
      updateChatTitle,
      copyChatLink,
      getChatBookmarkState,
      setChatBookmarked,
      deleteChat,
      openSourceFile,
      closeSession,
      setChatPinned,
      setChatArchived,
      deleteChats,
      archiveChats,
    ]
  );
  return {
    live,
    openChatIds,
    actions,
    resolveImageSrc: resolveReplyImage,
    onOpenFile,
    onMarkRead,
  };
}
