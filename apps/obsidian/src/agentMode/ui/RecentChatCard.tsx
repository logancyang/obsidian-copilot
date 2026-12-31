import type { ChatChangedFile, ChatReply } from "@/agentMode/session/types";
import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import { ChatProjectTag } from "@/agentMode/ui/ChatProjectTag";
import type { ChatSelection } from "@/agentMode/ui/hooks/useChatSelection";
import { chatLastMessageAt } from "@/agentMode/ui/home/homeChatGroups";
import {
  HOME_ROW_ACTIONS_AT_REST_CLASS,
  HOME_ROW_BUTTON_CLASS,
  isPinned,
  RecentChatMenu,
  RowActionButton,
  SELECTED_CHAT_ROW_CLASS,
  type RecentChatActions,
} from "@/agentMode/ui/RecentChatMenu";
import { SessionStatusIcon, type SessionStatus } from "@/agentMode/ui/SessionStatusIcon";
import { pluralize } from "@/agentMode/ui/toolSummaries";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { formatCompactRelativeTime } from "@/utils/formatRelativeTime";
import { Archive, Check, CircleAlert, FileText, Hand, Pin } from "lucide-react";
import React, { memo, useId, useLayoutEffect, useRef, useState } from "react";

export interface RecentChatCardTeammate {
  name: string;
  faceSrc: string;
  title?: string;
}

export interface RecentChatCardProps {
  item: ChatHistoryItem;
  status: SessionStatus;
  waitingDetectedByAi?: boolean;
  current?: boolean;
  teammate?: RecentChatCardTeammate;
  projectName?: string;
  resolveImageSrc: (image: string) => string | undefined;
  onOpen: (id: string) => void;
  onOpenFile: (path: string) => void;
  onMarkRead?: (id: string) => void;
  onMarkDone?: (id: string) => void;
  onArchive: (id: string) => void;
  onFocusLost?: () => void;
  actions: RecentChatActions;
  isNoteBacked: boolean;
  isSessionOpen: boolean;
  selection: ChatSelection<ChatHistoryItem>;
  oneLine?: boolean;
  size?: RecentChatCardSize;
}

const SHOWN_IMAGES = 3;
const SHOWN_FILES = 2;
export const ONE_LINE_ROW_PX = 30;
export const ONE_LINE_ROW_CLASS =
  "tw-flex tw-h-[30px] tw-shrink-0 tw-items-center tw-gap-2 tw-rounded-[6px] tw-px-2 tw-text-ui-small";
const ONE_LINE_FACE_CLASS = "tw-size-5";
export const ONE_LINE_FACE = {
  className: ONE_LINE_FACE_CLASS,
  tileClassName: "tw-rounded-[6px]",
  iconClassName: "tw-size-3",
} as const;

export type RecentChatCardSize = "list" | "home" | "home-short";

// The home's rows match its larger type, a step smaller in a short pane; lists keep their compact rows.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
const ROW_SIZE: Record<RecentChatCardSize, { row: string; face: string; title: string }> = {
  list: { row: "", face: ONE_LINE_FACE_CLASS, title: "" },
  home: {
    row: "tw-h-11 tw-gap-2.5 tw-rounded-md tw-px-1.5",
    face: "tw-size-[26px]",
    title: "tw-text-ui-medium tw-font-medium",
  },
  "home-short": {
    row: "tw-h-9 tw-gap-2.5 tw-rounded-md tw-px-1.5",
    face: "tw-size-[22px]",
    title: "tw-text-sm tw-font-medium",
  },
};

// The pin sits on the face so the hover buttons that take the title line's end never stand beside it.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
function PinBadge(): React.ReactElement {
  return (
    <span className="tw-absolute -tw-right-1 -tw-top-1 tw-flex tw-size-[14px] tw-items-center tw-justify-center tw-rounded-full tw-bg-primary tw-text-muted tw-ring-1 tw-ring-[var(--background-modifier-border)]">
      <Pin aria-hidden="true" className="tw-size-[10px]" />
      <span className="tw-sr-only">Pinned</span>
    </span>
  );
}

// The home lists its cards in two groups, so the next card can sit in the other group.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
function neighborCard(card: Element): { card: Element; moved: boolean } | undefined {
  const list = card.closest("[data-recent-chat-list]") ?? card.parentElement;
  const cards = Array.from(list?.querySelectorAll("[data-recent-chat-card]") ?? []);
  const id = card.getAttribute("data-recent-chat-card");
  // A chat whose card moves to another step or group is drawn there before this card leaves, and keeps the keyboard
  // without scrolling the list. https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const moved = id
    ? cards.find((other) => other !== card && other.getAttribute("data-recent-chat-card") === id)
    : undefined;
  if (moved) return { card: moved, moved: true };
  const index = cards.indexOf(card);
  const next = cards[index + 1] ?? cards[index - 1];
  return next && { card: next, moved: false };
}

// A keyboard user who clears or archives a card keeps their place: focus moves to the next card, else the previous,
// else the list's own fallback, instead of dropping to the page body.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
export function useFocusNeighborOnLeave(
  onFocusLost: (() => void) | undefined,
  enabled = true
): React.RefObject<HTMLDivElement> {
  const rootRef = useRef<HTMLDivElement>(null);
  const onFocusLostRef = useRef(onFocusLost);
  onFocusLostRef.current = onFocusLost;
  useLayoutEffect(() => {
    const root = rootRef.current;
    return () => {
      if (!enabled || !root?.contains(root.ownerDocument.activeElement)) return;
      const neighbor = neighborCard(root);
      const neighborOpen = neighbor?.card.querySelector<HTMLElement>(":scope > button");
      if (neighborOpen) neighborOpen.focus({ preventScroll: neighbor?.moved });
      else onFocusLostRef.current?.();
    };
  }, [enabled]);
  return rootRef;
}

function statusLabel(kind: ChatReply["kind"]): string | undefined {
  switch (kind) {
    case "waiting":
      return "Waiting for your approval:";
    case "failed":
      return "Ran into a problem:";
    case "reply":
      return undefined;
  }
}

interface ReplyLineProps {
  reply: ChatReply;
  dimmed: boolean;
}

function ReplyLine({ reply, dimmed }: ReplyLineProps): React.ReactElement | null {
  const label = statusLabel(reply.kind);
  if (!label && !reply.text) return null;
  const StatusIcon = reply.kind === "failed" ? CircleAlert : Hand;
  return (
    // The icon flows inline so a wrapped status line returns to the text's left edge.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
    <span className="tw-line-clamp-2 tw-break-words tw-text-sm tw-leading-[1.45]">
      {label && (
        <span className={reply.kind === "failed" ? "tw-text-error" : "tw-text-warning"}>
          <StatusIcon
            aria-hidden="true"
            className="tw-mr-1 tw-inline-block tw-size-3.5 tw-align-text-bottom"
          />
          {label}{" "}
        </span>
      )}
      <span className={dimmed ? "tw-text-faint" : "tw-text-muted"}>{reply.text}</span>
    </span>
  );
}

function ReplyImages({ srcs }: { srcs: readonly string[] }): React.ReactElement | null {
  const moreLabelId = useId();
  if (srcs.length === 0) return null;
  const more = srcs.length - SHOWN_IMAGES;
  const tileClass =
    "tw-aspect-[3/2] tw-w-24 tw-min-w-0 tw-shrink tw-rounded-md tw-border tw-border-solid tw-border-border";
  return (
    <span className="tw-mt-1 tw-flex tw-gap-1.5">
      {srcs.slice(0, SHOWN_IMAGES).map((src) => (
        <img
          key={src}
          src={src}
          alt="Image from the reply"
          draggable={false}
          className={cn(tileClass, "tw-object-cover")}
        />
      ))}
      {more > 0 && (
        <span id={moreLabelId} className="tw-sr-only">
          {pluralize(more, "more image")}
        </span>
      )}
      {more > 0 && (
        <span
          role="img"
          aria-labelledby={moreLabelId}
          className={cn(
            tileClass,
            "tw-flex tw-items-center tw-justify-center tw-bg-secondary tw-text-ui-small tw-font-semibold tw-text-normal"
          )}
        >
          +{more}
        </span>
      )}
    </span>
  );
}

interface ChangedFilesProps {
  files: readonly ChatChangedFile[];
  onOpenFile: (path: string) => void;
}

function ChangedFiles({ files, onOpenFile }: ChangedFilesProps): React.ReactElement {
  const more = files.length - SHOWN_FILES;
  const chipClass =
    "tw-flex tw-h-6 tw-max-w-full tw-items-center tw-gap-1 tw-rounded-md tw-border tw-border-solid tw-border-border tw-px-1.5 tw-py-0 tw-text-xs";
  const labelId = useId();
  const moreLabelId = useId();
  return (
    // A file opens from its own button, which cannot sit inside the chat's, so the row sits in the card grid's text column.
    // Obsidian shows the nearest aria-label as a hover tooltip, so each chip carries its path and the list takes its
    // name from a hidden element. https://github.com/Brevilabs/obsidian-copilot-private/issues/1064
    <>
      <span id={labelId} hidden>
        Files changed
      </span>
      {more > 0 && (
        <span id={moreLabelId} className="tw-sr-only">
          {pluralize(more, "more file")}
        </span>
      )}
      <ul
        aria-labelledby={labelId}
        className="tw-col-start-2 tw-m-0 -tw-mt-1 tw-flex tw-list-none tw-flex-wrap tw-gap-1 tw-p-0 tw-pb-2 tw-pr-2"
      >
        {files.slice(0, SHOWN_FILES).map((file) => (
          <li key={file.path} className="tw-min-w-0 tw-max-w-full">
            <button
              type="button"
              aria-label={file.status === "created" ? `${file.path}, new` : file.path}
              onClick={() => onOpenFile(file.path)}
              className={cn(
                "clickable-icon tw-bg-primary-alt tw-text-normal hover:tw-border-border-hover hover:tw-bg-interactive-hover hover:tw-text-normal",
                "focus-visible:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-ring",
                chipClass
              )}
            >
              <FileText aria-hidden="true" className="tw-size-3 tw-shrink-0 tw-text-muted" />
              <span className="tw-min-w-0 tw-max-w-40 tw-truncate">
                {file.path.slice(file.path.lastIndexOf("/") + 1).replace(/\.md$/, "")}
              </span>
              {file.status === "created" && <span className="tw-text-muted">new</span>}
            </button>
          </li>
        ))}
        {more > 0 && (
          <li>
            <span
              role="img"
              aria-labelledby={moreLabelId}
              className={cn(chipClass, "tw-text-muted")}
            >
              +{more}
            </span>
          </li>
        )}
      </ul>
    </>
  );
}

interface ChatFaceProps {
  item: Pick<ChatHistoryItem, "backendId">;
  teammate: RecentChatCardTeammate | undefined;
}

interface ChatAvatarProps extends ChatFaceProps {
  className: string;
  tileClassName: string;
  iconClassName: string;
}

export function ChatAvatar({
  item,
  teammate,
  className,
  tileClassName,
  iconClassName,
}: ChatAvatarProps): React.ReactElement {
  const AgentIcon = chatBackendIcon(item);
  return teammate ? (
    <img
      src={teammate.faceSrc}
      alt=""
      draggable={false}
      className={cn("tw-shrink-0 tw-rounded-full tw-bg-primary tw-object-cover", className)}
    />
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        "tw-flex tw-shrink-0 tw-items-center tw-justify-center tw-bg-modifier-hover",
        className,
        tileClassName
      )}
    >
      <AgentIcon className={iconClassName} />
    </span>
  );
}

// The card names no one in its text, so pointing at the face shows who the chat is with.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
export function ChatFace({
  item,
  teammate,
  onOpenProfile,
  chatTitle,
  oneLine = false,
  rowFaceClassName = ONE_LINE_FACE_CLASS,
  pinned,
}: ChatFaceProps & {
  onOpenProfile?: () => void;
  chatTitle?: string;
  oneLine?: boolean;
  rowFaceClassName?: string;
  pinned?: boolean;
}): React.ReactElement {
  const face = (className: string) => (
    <ChatAvatar
      item={item}
      teammate={teammate}
      className={className}
      tileClassName="tw-rounded-md"
      iconClassName="tw-size-4"
    />
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* In a chat's top bar the face opens the teammate's profile, and its card drops under the bar and names the chat.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1136 */}
        {onOpenProfile ? (
          <Button
            variant="ghost2"
            size="icon"
            onClick={onOpenProfile}
            className="-tw-ml-[5px] -tw-mr-0.5 tw-shrink-0 tw-rounded-full tw-p-0 tw-shadow-none hover:tw-bg-modifier-hover focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring"
          >
            {face("tw-size-[22px]")}
            <span className="tw-sr-only">{teammate?.name ?? "Copilot"}</span>
          </Button>
        ) : (
          <span className="tw-relative tw-flex">
            {oneLine ? (
              <ChatAvatar
                item={item}
                teammate={teammate}
                {...ONE_LINE_FACE}
                className={rowFaceClassName}
              />
            ) : (
              face("tw-size-7")
            )}
            {pinned && <PinBadge />}
          </span>
        )}
      </TooltipTrigger>
      <ChatIdentityCard
        item={item}
        teammate={teammate}
        chatTitle={chatTitle}
        sideOffset={onOpenProfile ? 7.5 : -1}
        alignOffset={onOpenProfile ? -29 : 28}
      />
    </Tooltip>
  );
}

export function ChatIdentityCard({
  item,
  teammate,
  chatTitle,
  sideOffset,
  alignOffset,
}: ChatFaceProps & {
  chatTitle?: string;
  sideOffset?: number;
  alignOffset?: number;
}): React.ReactElement {
  return (
    <TooltipContent
      side="bottom"
      align="start"
      sideOffset={sideOffset}
      alignOffset={alignOffset}
      className="tw-flex tw-max-w-[300px] tw-items-center tw-gap-2.5 tw-rounded-md tw-bg-primary tw-px-3 tw-py-2.5 tw-shadow-[shadow:var(--menu-shadow)]"
    >
      <ChatAvatar
        item={item}
        teammate={teammate}
        className="tw-size-7"
        tileClassName="tw-rounded-md"
        iconClassName="tw-size-4"
      />
      <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5">
        <span className="tw-text-sm tw-font-semibold tw-text-normal">
          {teammate?.name ?? "Copilot"}
        </span>
        {teammate?.title && (
          <span className="tw-text-ui-smaller tw-text-muted">{teammate.title}</span>
        )}
        {chatTitle && (
          <span className="tw-text-ui-smaller tw-text-faint">Working with you in {chatTitle}</span>
        )}
      </span>
    </TooltipContent>
  );
}

const ROOM_FOR_ACTIONS: Record<2 | 3, { open: string; atRest: string }> = {
  2: {
    open: "tw-pr-[54px]",
    atRest: "group-focus-within:tw-pr-[54px] group-hover:tw-pr-[54px]",
  },
  3: { open: "tw-pr-20", atRest: "group-focus-within:tw-pr-20 group-hover:tw-pr-20" },
};

export const RecentChatCard = memo(function RecentChatCard({
  item,
  status,
  waitingDetectedByAi,
  current,
  teammate,
  projectName,
  resolveImageSrc,
  onOpen,
  onOpenFile,
  onMarkRead,
  onMarkDone,
  onArchive,
  onFocusLost,
  actions,
  isNoteBacked,
  isSessionOpen,
  selection,
  oneLine = false,
  size = "list",
}: RecentChatCardProps): React.ReactElement {
  // On the home the next chat by the rule takes a leaving chat's place, which the list knows and a neighbor does not.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
  const onHome = size !== "list";
  const rowSize = ROW_SIZE[size];
  const rootRef = useFocusNeighborOnLeave(onFocusLost, !onHome);
  const openRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuFromCardKeyRef = useRef(false);
  const unread = !!item.unread;
  // A read card stays listed, so it dims instead of moving, and its title keeps its weight so nothing shifts.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  const dimmed = !unread && status === "idle";
  const selected = selection.isSelected(item.id);
  // A saved request outlives the agent that asked it, as after a reload, and could no longer be approved.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const reply = item.reply?.kind === "waiting" && status !== "waiting" ? undefined : item.reply;
  // A reply image deleted from the vault since the reply would render as a broken tile, so it is left out of the strip and the +N count.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  const imageSrcs = (item.reply?.images ?? []).flatMap((image) => resolveImageSrc(image) ?? []);
  const teammateNameId = useId();
  const openMenu = () => {
    selection.handleContextMenu(item.id);
    setMenuOpen(true);
  };
  // The header line gives the hover buttons their own width, so they never sit over its text.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  const mark = onMarkDone
    ? { label: "Mark as done", run: onMarkDone }
    : onMarkRead && { label: "Mark as read", run: onMarkRead };
  const roomForActions = ROOM_FOR_ACTIONS[mark ? 3 : 2][menuOpen ? "open" : "atRest"];
  const hiddenWithActions = menuOpen
    ? "tw-hidden"
    : "group-focus-within:tw-hidden group-hover:tw-hidden";

  return (
    <div
      ref={rootRef}
      data-recent-chat-card={item.id}
      className={cn(
        "tw-group tw-relative tw-grid tw-grid-cols-[auto_minmax(0,1fr)] tw-gap-x-2.5 tw-rounded-md focus-within:tw-bg-modifier-hover hover:tw-bg-modifier-hover",
        oneLine && !onHome && "tw-rounded-[6px]",
        current && "tw-bg-modifier-hover",
        menuOpen && "tw-bg-modifier-hover",
        selected && SELECTED_CHAT_ROW_CLASS
      )}
      onContextMenu={(event) => {
        event.preventDefault();
        openMenu();
      }}
    >
      {/* Color marks chats that need the user or are running, so the current chat is told apart by shape in the text color.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1161 */}
      {current && (
        <span
          aria-hidden="true"
          data-current-chat-bar=""
          className="tw-pointer-events-none tw-absolute tw-inset-y-2 tw-left-0 tw-w-[3px] tw-rounded-r-sm tw-bg-[var(--text-normal)]"
        />
      )}
      <button
        ref={openRef}
        aria-current={current || undefined}
        type="button"
        aria-describedby={teammateNameId}
        onClick={(event) => {
          if (!selection.handleClick(item.id, event)) onOpen(item.id);
        }}
        onKeyDown={(event) => {
          // macOS sends no context-menu event for a key, so the card opens its menu on Shift+F10 and the context-menu key.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
          if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) return;
          event.preventDefault();
          menuFromCardKeyRef.current = true;
          openMenu();
        }}
        className={cn(
          // Layout containment, which some themes set on every button, turns the subgrid into one narrow centered column.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1169
          "clickable-icon tw-col-span-2 tw-grid tw-h-auto tw-w-full tw-grid-cols-subgrid tw-items-start tw-whitespace-normal ![contain:none]",
          "tw-rounded-md tw-bg-transparent tw-p-2 tw-text-left !tw-shadow-none hover:tw-bg-transparent",
          "focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring",
          // A short pane lists each chat on one line, spaced like an archived row in the full pane.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
          oneLine && cn(ONE_LINE_ROW_CLASS, "tw-py-0", rowSize.row)
        )}
      >
        <ChatFace
          item={item}
          teammate={teammate}
          oneLine={oneLine}
          rowFaceClassName={rowSize.face}
          pinned={isPinned(item)}
        />
        <span className={cn("tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5", oneLine && "tw-flex-1")}>
          <span
            className={cn(
              "tw-flex tw-min-w-0 tw-items-center tw-gap-1.5",
              !waitingDetectedByAi && roomForActions
            )}
          >
            {/* A project badge with no room beside the title wraps onto the clipped second line, so the title keeps the room.
                https://github.com/Brevilabs/obsidian-copilot-private/issues/1134 */}
            <span
              className={cn(
                "tw-flex tw-h-5 tw-min-w-0 tw-flex-1 tw-flex-wrap tw-items-center tw-gap-x-1.5 tw-gap-y-3 tw-overflow-hidden",
                waitingDetectedByAi && roomForActions
              )}
            >
              <span
                className={cn(
                  "tw-min-w-0 tw-max-w-full tw-flex-none tw-truncate tw-text-ui-medium tw-font-semibold tw-leading-5",
                  oneLine && cn("tw-text-ui-small tw-font-normal", rowSize.title),
                  dimmed && !current ? "tw-text-muted" : "tw-text-normal"
                )}
                title={item.title}
              >
                {item.title}
              </span>
              {/* The home's rows keep each chat's project, where a short pane's list drops it for room.
                  https://github.com/Brevilabs/obsidian-copilot-private/issues/1146 */}
              {projectName && (!oneLine || onHome) && <ChatProjectTag name={projectName} />}
            </span>
            <span
              className={cn(
                "tw-ml-auto tw-flex tw-shrink-0 tw-whitespace-nowrap tw-text-ui-smaller tw-leading-[1.4] tw-text-muted",
                // Pointing at this icon is how the user asks why Copilot flagged the chat, so the buttons open to its left and it never moves from under the pointer.
                // https://github.com/Brevilabs/obsidian-copilot-private/issues/1187
                !waitingDetectedByAi && hiddenWithActions
              )}
            >
              {status !== "idle" ? (
                <SessionStatusIcon status={status} detectedByAi={waitingDetectedByAi} />
              ) : (
                formatCompactRelativeTime(chatLastMessageAt(item))
              )}
            </span>
          </span>
          {!oneLine && reply && <ReplyLine reply={reply} dimmed={dimmed} />}
          {!oneLine && <ReplyImages srcs={imageSrcs} />}
        </span>
      </button>
      <div
        className={cn(
          "tw-absolute tw-top-2 tw-flex tw-items-center tw-gap-1.5",
          waitingDetectedByAi ? "tw-right-7" : "tw-right-2",
          oneLine && "tw-inset-y-0",
          !menuOpen && HOME_ROW_ACTIONS_AT_REST_CLASS
        )}
      >
        {mark && (
          <RowActionButton
            label={mark.label}
            className={HOME_ROW_BUTTON_CLASS}
            onClick={() => {
              // Mark as read drops its own button even when the card stays listed, so focus moves to the card first.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
              openRef.current?.focus();
              mark.run(item.id);
            }}
          >
            <Check className="tw-size-3.5" />
          </RowActionButton>
        )}
        <RowActionButton
          label="Archive chat"
          className={HOME_ROW_BUTTON_CLASS}
          onClick={(event) => {
            // The next chat can move under the pointer between clicks. https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
            if (event.detail <= 1) onArchive(item.id);
          }}
        >
          <Archive className="tw-size-3.5" />
        </RowActionButton>
        <RecentChatMenu
          item={item}
          isNoteBacked={isNoteBacked}
          isSessionOpen={isSessionOpen}
          open={menuOpen}
          onOpenChange={(open) => {
            if (open) selection.handleContextMenu(item.id);
            setMenuOpen(open);
          }}
          actions={actions}
          selectedItems={selected ? selection.selectedItems : undefined}
          onCloseAutoFocus={(event) => {
            // A menu opened from the card's own key returns the keyboard to the card, not to More actions, unless the
            // user put it somewhere else. https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
            if (!menuFromCardKeyRef.current) return;
            menuFromCardKeyRef.current = false;
            event.preventDefault();
            const doc = openRef.current?.ownerDocument;
            if (doc?.activeElement === doc?.body) openRef.current?.focus();
          }}
          // Obsidian's dialogs hand the keyboard to the page body when they close.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
          onDialogClose={() => openRef.current?.focus()}
        />
      </div>
      {/* The face is the card's only sign of who the chat is with, and it cannot take the keyboard inside the chat's button.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1134 */}
      <span id={teammateNameId} hidden>
        {teammate?.name ?? "Copilot"}
      </span>
      {item.changedFiles && !oneLine && (
        <ChangedFiles files={item.changedFiles} onOpenFile={onOpenFile} />
      )}
    </div>
  );
});
