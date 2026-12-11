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
import { cn } from "@/lib/utils";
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
  useState,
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
  overChat?: boolean;
}

const STEP = 50;

function holdsUser(step: Element | null): boolean {
  return (
    !!step &&
    (step.contains(step.ownerDocument.activeElement) ||
      !!step.querySelector("[aria-expanded=true]"))
  );
}

interface HomeChatStepProps {
  items: readonly ChatHistoryItem[];
  renderCard: (item: ChatHistoryItem) => React.ReactElement;
  onNearView: (() => void) | undefined;
  oneLine: boolean;
}

// Thousands of loaded cards make each scroll and each new step stall, so a step far out of view keeps only its height
// until it nears the view again. A step stays while it or a step beside it holds the keyboard or an open menu, so Tab
// and Shift+Tab from a card the user scrolled away from still reach the next card. The last step loads the next one
// while it is near the view, which a jump to the end can reach without ever leaving it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
function HomeChatStep({
  items,
  renderCard,
  onNearView,
  oneLine,
}: HomeChatStepProps): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [restHeight, setRestHeight] = useState<number | null>(null);
  const [nearView, setNearView] = useState(false);
  useEffect(() => {
    if (nearView) onNearView?.();
  }, [nearView, onNearView]);
  useEffect(() => {
    const step = ref.current;
    if (!step) return;
    const Observer = step.ownerDocument.defaultView?.IntersectionObserver ?? IntersectionObserver;
    const observer = new Observer(
      (entries) => {
        const near = !!entries.at(-1)?.isIntersecting;
        setNearView(near);
        if (near) setRestHeight(null);
        else if (![step, step.previousElementSibling, step.nextElementSibling].some(holdsUser)) {
          setRestHeight(step.offsetHeight);
        }
      },
      { root: step.closest("[data-recent-chat-list]"), rootMargin: "100% 0px" }
    );
    observer.observe(step);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={cn("tw-flex tw-flex-col tw-gap-0.5", oneLine && "tw-gap-0")}
      style={restHeight === null ? undefined : { height: restHeight }}
    >
      {restHeight === null && items.map(renderCard)}
    </div>
  );
}

type HomeChatStepsProps = Omit<HomeChatStepProps, "onNearView">;

export function HomeChatSteps({
  items,
  renderCard,
  oneLine,
}: HomeChatStepsProps): React.ReactElement {
  const [shownCount, setShownCount] = useState(STEP);
  const showNextStep = useCallback(() => setShownCount((count) => count + STEP), []);
  const shown = items.slice(0, shownCount);
  const stepCount = Math.ceil(shown.length / STEP);
  return (
    <>
      {Array.from({ length: stepCount }, (_, step) => (
        <HomeChatStep
          key={step}
          items={shown.slice(step * STEP, (step + 1) * STEP)}
          renderCard={renderCard}
          onNearView={
            step === stepCount - 1 && shown.length < items.length ? showNextStep : undefined
          }
          oneLine={oneLine}
        />
      ))}
    </>
  );
}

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
  overChat = false,
}: CopilotHomeChatsProps): React.ReactElement | null {
  const headingId = useId();
  const { needYou, regular } = useMemo(() => groupHomeChats(items, live), [items, live]);
  const listed = useMemo(() => [...needYou, ...regular], [needYou, regular]);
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
    const next = listed[Math.min(last.index, listed.length - 1)];
    const card = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>("[data-recent-chat-card]") ?? []
    ).find((card) => card.dataset.recentChatCard === next?.id);
    const open = card?.querySelector<HTMLElement>(":scope > button");
    if (open) open.focus();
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
        className="tw-flex tw-min-h-0 tw-flex-initial tw-flex-col tw-overflow-y-auto"
        onKeyDown={selection.handleKeyDown}
        onFocus={(event) => {
          const card = event.target.closest<HTMLElement>("[data-recent-chat-card]");
          const index = listed.findIndex((item) => item.id === card?.dataset.recentChatCard);
          if (index !== -1) {
            lastFocusRef.current = { id: listed[index].id, index, doc: event.target.ownerDocument };
          }
        }}
      >
        {/* Over a chat the list sits in a narrower overlay, so its groups take the overlay's tighter 6px inset.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1136 */}
        {needYou.length > 0 && (
          <section
            aria-labelledby={headingId}
            className={cn(
              "tw-mx-2 tw-mb-0.5 tw-mt-1 tw-flex tw-shrink-0 tw-flex-col tw-rounded-[10px] tw-bg-modifier-hover tw-py-0.5 [--recent-chat-badge:color-mix(in_srgb,var(--text-normal)_9%,transparent)]",
              overChat && "tw-mx-1.5 tw-mt-1.5"
            )}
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
          <div
            className={cn(
              "tw-flex tw-shrink-0 tw-flex-col tw-gap-0.5 tw-px-2 tw-py-1",
              overChat && "tw-px-1.5"
            )}
          >
            <HomeChatSteps items={regular} renderCard={renderCard} oneLine={false} />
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
