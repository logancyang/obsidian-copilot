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
  isUnread,
  isWaitingOnYou,
  type LiveChatIds,
} from "@/agentMode/ui/home/homeChatGroups";
import type { HomeChatPicks } from "@/agentMode/ui/home/homeChatPicks";
import {
  ONE_LINE_ROW_PX,
  RecentChatCard,
  type RecentChatCardTeammate,
} from "@/agentMode/ui/RecentChatCard";
import type { RecentChatActions } from "@/agentMode/ui/RecentChatMenu";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AGENT_CHAT_MODE } from "@/constants";
import { cn } from "@/lib/utils";
import { logError } from "@/logger";
import { debounce } from "@/utils/debounce";
import { isNativeChatId } from "@/utils/nativeChatId";
import { safeAsyncHandler } from "@/utils/safeAsyncHandler";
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
  items?: readonly ChatHistoryItem[];
  picks?: HomeChatPicks;
  live: LiveChatIds;
  openChatIds: ReadonlySet<string>;
  getTeammate: (item: ChatHistoryItem) => RecentChatCardTeammate | undefined;
  projectNamesById: Readonly<Record<string, string>>;
  actions: RecentChatActions;
  resolveImageSrc: (image: string) => string | undefined;
  onOpen: (id: string) => void;
  onOpenFile: (path: string) => void;
  onMarkRead: (id: string) => void;
  onMarkDone: (id: string) => void;
  onFocusLost: () => void;
  oneLine?: boolean;
  currentChatId?: string;
}

const STEP = 50;
const NO_CHATS: readonly ChatHistoryItem[] = Object.freeze([]);
const CARD_TILE_CLASS = "tw-rounded-[10px] tw-border tw-border-solid tw-border-transparent";
const TINTED_CARD_CLASS =
  "tw-bg-[color-mix(in_srgb,var(--color-blue)_9%,var(--background-secondary))] [--recent-chat-badge:color-mix(in_srgb,var(--text-normal)_9%,transparent)]";
const GROUP_LABEL_CLASS =
  "tw-px-1 tw-pb-1.5 tw-text-ui-small tw-font-medium tw-leading-[1.4] tw-text-faint";
const SHORT_GROUP_LABEL_CLASS = "tw-pb-0.5 tw-pt-3";

function needYouHeading(count: number): string {
  return `${count} ${count === 1 ? "needs" : "need"} you`;
}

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
  rowPx?: number;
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
  rowPx = ONE_LINE_ROW_PX,
}: HomeChatStepProps): React.ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const layoutRef = useRef({ oneLine, rowPx });
  layoutRef.current = { oneLine, rowPx };
  const [rest, setRest] = useState<{ height: number; oneLine: boolean; rowPx: number } | null>(
    null
  );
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
        if (near) setRest(null);
        else if (![step, step.previousElementSibling, step.nextElementSibling].some(holdsUser)) {
          setRest({ height: step.offsetHeight, ...layoutRef.current });
        }
      },
      { root: step.closest("[data-recent-chat-list]"), rootMargin: "100% 0px" }
    );
    observer.observe(step);
    return () => observer.disconnect();
  }, []);
  // A step measured before the pane crossed the short-pane height holds the other layout's height; one-line rows have
  // a fixed height, and a step of cards measures itself again as it nears the view.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
  // Archived rows are one line at either height, 44px in a tall pane. https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
  const restHeight =
    rest === null
      ? null
      : rest.oneLine === oneLine && rest.rowPx === rowPx
        ? rest.height
        : items.length * rowPx;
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

interface ListPlace {
  id: string;
  offset: number;
  focusedId: string | undefined;
}

function placeInList(list: HTMLElement): ListPlace | null {
  const { top, bottom } = list.getBoundingClientRect();
  const cards = Array.from(list.querySelectorAll<HTMLElement>("[data-recent-chat-card]"));
  const focused = cards.find((card) => card.contains(card.ownerDocument.activeElement));
  const focusedRect = focused?.getBoundingClientRect();
  const anchor =
    focusedRect && focusedRect.top < bottom && focusedRect.bottom > top
      ? focused
      : cards.find((card) => card.getBoundingClientRect().top >= top);
  return anchor
    ? {
        id: anchor.dataset.recentChatCard ?? "",
        offset: anchor.getBoundingClientRect().top - top,
        focusedId: focused?.dataset.recentChatCard,
      }
    : null;
}

function findCard(list: HTMLElement, id: string | undefined): HTMLElement | undefined {
  return Array.from(list.querySelectorAll<HTMLElement>("[data-recent-chat-card]")).find(
    (card) => card.dataset.recentChatCard === id
  );
}

// Rows that change height turn off the browser's scroll anchoring, so as the pane crosses the short-pane height the
// list draws the old layout once more to note the chat in view, then puts that chat back in its place. A one-line row
// drops its changed files, so a file that held the keyboard hands it to its chat.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
function useLayoutKeepingPlace(
  listRef: React.RefObject<HTMLDivElement>,
  oneLine: boolean
): boolean {
  const [shown, setShown] = useState(oneLine);
  const placeRef = useRef<ListPlace | null>(null);
  useLayoutEffect(() => {
    if (oneLine === shown) return;
    placeRef.current = listRef.current && placeInList(listRef.current);
    setShown(oneLine);
  }, [listRef, oneLine, shown]);
  useLayoutEffect(() => {
    const list = listRef.current;
    const place = placeRef.current;
    placeRef.current = null;
    if (!list || !place) return;
    const doc = list.ownerDocument;
    if (doc.activeElement === doc.body) {
      findCard(list, place.focusedId)
        ?.querySelector<HTMLElement>(":scope > button")
        ?.focus({ preventScroll: true });
    }
    const card = findCard(list, place.id);
    if (!card) return;
    list.scrollTop +=
      card.getBoundingClientRect().top - list.getBoundingClientRect().top - place.offset;
  }, [listRef, shown]);
  return shown;
}

type HomeChatStepsProps = Omit<HomeChatStepProps, "onNearView">;

export function HomeChatSteps({
  items,
  renderCard,
  oneLine,
  rowPx,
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
          rowPx={rowPx}
        />
      ))}
    </>
  );
}

export function CopilotHomeChats({
  items = NO_CHATS,
  picks,
  live,
  openChatIds,
  getTeammate,
  projectNamesById,
  actions,
  resolveImageSrc,
  onOpen,
  onOpenFile,
  onMarkRead,
  onMarkDone,
  onFocusLost,
  oneLine: paneIsShort = false,
  currentChatId,
}: CopilotHomeChatsProps): React.ReactElement | null {
  const headingId = useId();
  const pinnedHeadingId = useId();
  const recentHeadingId = useId();
  const { needYou, regular } = useMemo(
    () =>
      picks
        ? { needYou: picks.needYou, regular: [...picks.pinned, ...picks.recent] }
        : groupHomeChats(items, live),
    [picks, items, live]
  );
  const listed = useMemo(() => [...needYou, ...regular], [needYou, regular]);
  const selection = useChatSelection(listed);
  const listRef = useRef<HTMLDivElement>(null);
  const keptPlaceOneLine = useLayoutKeepingPlace(listRef, paneIsShort);
  // Keeping a chat in place serves All chats' own scrolling list; the home's rows change height at once.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
  const oneLine = picks ? paneIsShort : keptPlaceOneLine;
  const { onSetChatArchived } = actions;
  const archive = useCallback(
    (id: string) => safeAsyncHandler(onSetChatArchived)(id, true),
    [onSetChatArchived]
  );
  const lastFocusRef = useRef<{
    id: string;
    index: number;
    doc: Document;
    control: HTMLElement;
  } | null>(null);
  // A confirm dialog takes the keyboard from the card and hands it to the page body when it closes, before the chats it
  // removed leave. https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  useLayoutEffect(() => {
    const last = lastFocusRef.current;
    if (!last || last.doc.activeElement !== last.doc.body) return;
    const stays = listed.some((item) => item.id === last.id);
    // A chat that changes groups on the home is drawn anew in its new group, which drops the control that held the
    // keyboard. https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
    if (stays && last.control.isConnected) return;
    const next = stays ? last : listed[Math.min(last.index, listed.length - 1)];
    const card = listRef.current && findCard(listRef.current, next?.id);
    const label = stays && last.control.getAttribute("aria-label");
    const control =
      (label &&
        Array.from(card?.querySelectorAll<HTMLElement>("button") ?? []).find(
          (button) => button.getAttribute("aria-label") === label
        )) ||
      card?.querySelector<HTMLElement>(":scope > button");
    if (control) control.focus();
    else onFocusLost();
  }, [listed, onFocusLost]);
  const onFocusLostRef = useRef(onFocusLost);
  onFocusLostRef.current = onFocusLost;
  const homeList = !!picks;
  // The home drops the whole list once a confirm dialog removed its last chats, so the effect above never sees it empty.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  useLayoutEffect(() => {
    const list = listRef.current;
    return () => {
      const last = lastFocusRef.current;
      if (!last) return;
      const active = last.doc.activeElement;
      // The home drops its list as its last chat is archived from the chat's own menu, with the keyboard still on it.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
      if (active === last.doc.body || (homeList && list?.contains(active))) {
        onFocusLostRef.current();
      }
    };
  }, [homeList]);
  if (listed.length === 0) return null;
  const renderCard = (item: ChatHistoryItem, row = oneLine) => (
    <RecentChatCard
      key={item.id}
      item={item}
      status={homeChatStatus(item, live)}
      waitingDetectedByAi={isWaitingOnYou(item, live)}
      current={item.id === currentChatId}
      teammate={getTeammate(item)}
      projectName={item.projectId ? projectNamesById[item.projectId] : undefined}
      resolveImageSrc={resolveImageSrc}
      onOpen={onOpen}
      onOpenFile={onOpenFile}
      // Mark as read cannot dismiss a chat whose agent waits on the user; only an answer can.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1063
      onMarkRead={item.unread && !live.waiting.has(item.id) ? onMarkRead : undefined}
      // Copilot can misjudge a reply as waiting on the user, and only the user can say the chat is done.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1187
      onMarkDone={isWaitingOnYou(item, live) ? onMarkDone : undefined}
      onArchive={archive}
      onFocusLost={onFocusLost}
      actions={actions}
      isNoteBacked={!isNativeChatId(item.id)}
      isSessionOpen={openChatIds.has(item.id)}
      selection={selection}
      oneLine={row}
      size={picks ? (oneLine ? "home-short" : "home") : "list"}
    />
  );
  const trackFocus = (event: React.FocusEvent) => {
    const card = event.target.closest<HTMLElement>("[data-recent-chat-card]");
    const index = listed.findIndex((item) => item.id === card?.dataset.recentChatCard);
    if (index !== -1) {
      lastFocusRef.current = {
        id: listed[index].id,
        index,
        doc: event.target.ownerDocument,
        control: event.target as HTMLElement,
      };
    }
  };
  const tinted = (item: ChatHistoryItem) => (
    <div
      key={item.id}
      data-chat-tile=""
      // Only an unread chat is tinted, so a read chat still waiting on the user stands apart from new replies.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1187
      className={cn(CARD_TILE_CLASS, isUnread(item, live) && TINTED_CARD_CLASS)}
    >
      {renderCard(item)}
    </div>
  );
  if (picks) {
    const rowGroup = (
      id: string,
      label: string,
      chats: readonly ChatHistoryItem[],
      row = oneLine
    ) =>
      chats.length > 0 && (
        <section aria-labelledby={id} className="tw-flex tw-flex-col">
          <div id={id} className={cn(GROUP_LABEL_CLASS, oneLine && SHORT_GROUP_LABEL_CLASS)}>
            {label}
          </div>
          {chats.map((item) => renderCard(item, row))}
        </section>
      );
    return (
      // The chats that need the user are cards with their replies and the pinned ones one-line rows; a short pane draws
      // every group as one-line rows. https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
      <TooltipProvider>
        <div
          ref={listRef}
          data-recent-chat-list=""
          className="tw-flex tw-flex-col"
          onKeyDown={selection.handleKeyDown}
          onFocus={trackFocus}
        >
          {picks.needYou.length > 0 && (
            <section aria-labelledby={headingId} className="tw-flex tw-flex-col">
              <div
                id={headingId}
                className={cn(
                  "tw-px-1 tw-pb-1.5 tw-text-sm tw-font-semibold tw-text-[var(--color-blue)]",
                  oneLine && cn("tw-text-ui-small", SHORT_GROUP_LABEL_CLASS)
                )}
              >
                {needYouHeading(picks.needYou.length)}
              </div>
              <div className={cn("tw-flex tw-flex-col tw-gap-2", oneLine && "tw-gap-0")}>
                {needYou.map((item) => (oneLine ? renderCard(item) : tinted(item)))}
              </div>
            </section>
          )}
          {rowGroup(pinnedHeadingId, "Pinned", picks.pinned, true)}
          {/* Recent rows show their latest message, except in a short pane, where every row is its title alone.
              https://github.com/Brevilabs/obsidian-copilot-private/issues/1060 */}
          {rowGroup(recentHeadingId, "Recent", picks.recent)}
        </div>
      </TooltipProvider>
    );
  }
  return (
    <TooltipProvider>
      <div
        ref={listRef}
        data-recent-chat-list=""
        className="tw-flex tw-min-h-0 tw-flex-initial tw-flex-col tw-overflow-y-auto"
        onKeyDown={selection.handleKeyDown}
        onFocus={trackFocus}
      >
        {needYou.length > 0 && (
          <section
            aria-labelledby={headingId}
            className={cn(
              "tw-mx-2 tw-my-1 tw-flex tw-shrink-0 tw-flex-col",
              oneLine &&
                "tw-mb-0 tw-rounded-[10px] tw-bg-modifier-hover tw-py-0 [--recent-chat-badge:color-mix(in_srgb,var(--text-normal)_9%,transparent)]"
            )}
          >
            <div
              id={headingId}
              className="tw-flex tw-h-7 tw-items-center tw-px-2 tw-text-ui-smaller tw-font-semibold tw-text-[var(--color-blue)]"
            >
              {needYouHeading(needYou.length)}
            </div>
            {/* All chats tints each unread card that needs the user as the home does; its one-line rows keep them in one shaded
                group. https://github.com/Brevilabs/obsidian-copilot-private/issues/1146 */}
            <div className={cn("tw-flex tw-flex-col tw-gap-2", oneLine && "tw-gap-0 tw-pb-0.5")}>
              {needYou.map((item) => (oneLine ? renderCard(item) : tinted(item)))}
            </div>
          </section>
        )}
        {regular.length > 0 && (
          <div
            className={cn(
              "tw-flex tw-shrink-0 tw-flex-col tw-gap-0.5 tw-px-2 tw-py-1",
              oneLine && "tw-gap-0 tw-pb-0.5 tw-pt-0"
            )}
          >
            <HomeChatSteps
              items={regular}
              renderCard={(item) => renderCard(item)}
              oneLine={oneLine}
            />
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}

export type HomeChatData = Pick<
  CopilotHomeChatsProps,
  | "live"
  | "openChatIds"
  | "actions"
  | "resolveImageSrc"
  | "onOpenFile"
  | "onMarkRead"
  | "onMarkDone"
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
  const onMarkDone = useCallback(
    (id: string) => {
      manager
        .markDone(id)
        .catch((error) => logError("[AgentMode] mark chat as done failed", error));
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
    onMarkDone,
  };
}
