import type { ChatChangedFile, ChatReply } from "@/agentMode/session/types";
import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import { RowActionButton } from "@/agentMode/ui/RecentChatMenu";
import { RecentChatProjectBadge } from "@/agentMode/ui/RecentChatTitle";
import { SessionStatusIcon, type SessionStatus } from "@/agentMode/ui/SessionStatusIcon";
import { pluralize } from "@/agentMode/ui/toolSummaries";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { cn } from "@/lib/utils";
import { formatCompactRelativeTime } from "@/utils/formatRelativeTime";
import { Archive, Check, CircleAlert, FileText, Hand } from "lucide-react";
import React, { memo, useId, useLayoutEffect, useRef } from "react";

export interface RecentChatCardTeammate {
  name: string;
  faceSrc: string;
}

export interface RecentChatCardProps {
  item: ChatHistoryItem;
  status: SessionStatus;
  teammate?: RecentChatCardTeammate;
  projectName?: string;
  active?: boolean;
  resolveImageSrc: (image: string) => string | undefined;
  onOpen: (id: string) => void;
  onOpenFile: (path: string) => void;
  onMarkRead?: (id: string) => void;
  onArchive: (id: string) => void;
  onFocusLost?: () => void;
}

const SHOWN_IMAGES = 3;
const SHOWN_FILES = 2;

function siblingCard(
  card: Element,
  direction: "nextElementSibling" | "previousElementSibling"
): Element | null {
  let sibling = card[direction];
  while (sibling && !sibling.hasAttribute("data-recent-chat-card")) sibling = sibling[direction];
  return sibling;
}

function statusLabel(who: string, kind: ChatReply["kind"]): string | undefined {
  switch (kind) {
    case "waiting":
      return "Waiting for your approval:";
    case "failed":
      return `${who} ran into a problem:`;
    case "reply":
      return undefined;
  }
}

interface ReplyLineProps {
  who: string;
  reply: ChatReply;
  dimmed: boolean;
}

function ReplyLine({ who, reply, dimmed }: ReplyLineProps): React.ReactElement | null {
  const label = statusLabel(who, reply.kind);
  if (!label && !reply.text) return null;
  const StatusIcon = reply.kind === "failed" ? CircleAlert : Hand;
  return (
    // The icon flows inline so a wrapped status line returns to the text's left edge.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
    <span className="tw-line-clamp-2 tw-break-words tw-text-ui-smaller tw-leading-normal">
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

export function countUnreadChats(items: readonly ChatHistoryItem[]): number {
  return items.filter((item) => item.unread && item.archivedAt === undefined).length;
}

export const RecentChatCard = memo(function RecentChatCard({
  item,
  status,
  teammate,
  projectName,
  active = false,
  resolveImageSrc,
  onOpen,
  onOpenFile,
  onMarkRead,
  onArchive,
  onFocusLost,
}: RecentChatCardProps): React.ReactElement {
  const rootRef = useRef<HTMLDivElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const onFocusLostRef = useRef(onFocusLost);
  onFocusLostRef.current = onFocusLost;
  // A keyboard user who clears or archives a card keeps their place: focus moves to the next card, else the previous,
  // else the list's own fallback, instead of dropping to the page body.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  useLayoutEffect(() => {
    const root = rootRef.current;
    return () => {
      if (!root?.contains(root.ownerDocument.activeElement)) return;
      const neighbor =
        siblingCard(root, "nextElementSibling") ?? siblingCard(root, "previousElementSibling");
      const neighborOpen = neighbor?.querySelector<HTMLElement>(":scope > button");
      if (neighborOpen) neighborOpen.focus();
      else onFocusLostRef.current?.();
    };
  }, []);
  const unread = !!item.unread;
  // A read card stays listed, so it dims instead of moving, and its name keeps its weight so nothing shifts.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  const dimmed = !unread && !active;
  const who = teammate?.name ?? "Copilot";
  const AgentIcon = chatBackendIcon(item);
  const repliedAt = item.lastReplyAt ?? item.lastAccessedAt.getTime();
  // A reply image deleted from the vault since the reply would render as a broken tile, so it is left out of the strip and the +N count.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  const imageSrcs = (item.reply?.images ?? []).flatMap((image) => resolveImageSrc(image) ?? []);

  return (
    <div
      ref={rootRef}
      data-recent-chat-card=""
      className={cn(
        "tw-group tw-relative tw-grid tw-grid-cols-[auto_minmax(0,1fr)] tw-gap-x-2.5 tw-rounded-md focus-within:tw-bg-modifier-hover hover:tw-bg-modifier-hover",
        active && "tw-bg-modifier-active-hover hover:tw-bg-modifier-active-hover"
      )}
    >
      <button
        ref={openRef}
        type="button"
        aria-current={active ? "true" : undefined}
        onClick={() => onOpen(item.id)}
        className={cn(
          "clickable-icon tw-col-span-2 tw-grid tw-h-auto tw-w-full tw-grid-cols-subgrid tw-items-start tw-whitespace-normal",
          "tw-rounded-md tw-bg-transparent tw-p-2 tw-text-left !tw-shadow-none hover:tw-bg-transparent",
          "focus-visible:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-inset focus-visible:tw-ring-ring"
        )}
      >
        {teammate ? (
          <img
            src={teammate.faceSrc}
            alt=""
            draggable={false}
            className="tw-size-7 tw-shrink-0 tw-rounded-full tw-bg-primary tw-object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="tw-flex tw-size-7 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-md tw-bg-modifier-hover"
          >
            <AgentIcon className="tw-size-4" />
          </span>
        )}
        <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5">
          {/* Hovering lays Mark as read and Archive over the header's right end instead of reflowing it.
              https://github.com/Brevilabs/obsidian-copilot-private/issues/1060 */}
          <span className="tw-flex tw-min-w-0 tw-items-center tw-gap-1.5 group-focus-within:[mask-image:linear-gradient(to_left,transparent_3rem,black_4rem)] group-hover:[mask-image:linear-gradient(to_left,transparent_3rem,black_4rem)]">
            <span
              className={cn(
                "tw-min-w-0 tw-truncate tw-text-ui-small tw-font-semibold",
                dimmed ? "tw-text-muted" : "tw-text-normal"
              )}
            >
              {who}
            </span>
            {projectName && <RecentChatProjectBadge name={projectName} />}
            {/* A card shows the same status icon as the chat's row, so a chat reads the same in every Navigator list.
                https://github.com/Brevilabs/obsidian-copilot-private/issues/1122 */}
            {status !== "idle" ? (
              <span className="tw-ml-auto tw-flex tw-shrink-0 group-focus-within:tw-invisible group-hover:tw-invisible">
                <SessionStatusIcon status={status} />
              </span>
            ) : (
              <span className="tw-ml-auto tw-shrink-0 tw-whitespace-nowrap tw-text-ui-smaller tw-text-muted group-focus-within:tw-invisible group-hover:tw-invisible">
                {formatCompactRelativeTime(repliedAt)}
              </span>
            )}
          </span>
          <span
            className={cn(
              "tw-truncate tw-text-ui-small",
              dimmed ? "tw-text-muted" : "tw-text-normal"
            )}
            title={item.title}
          >
            {item.title}
          </span>
          {item.reply && <ReplyLine who={who} reply={item.reply} dimmed={dimmed} />}
          <ReplyImages srcs={imageSrcs} />
        </span>
      </button>
      <div className="tw-absolute tw-right-2 tw-top-2 tw-hidden tw-items-center tw-gap-1.5 group-focus-within:tw-flex group-hover:tw-flex">
        {onMarkRead && (
          <RowActionButton
            label="Mark as read"
            onClick={() => {
              // Mark as read drops its own button even when the card stays listed, so focus moves to the card first.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
              openRef.current?.focus();
              onMarkRead(item.id);
            }}
          >
            <Check className="tw-size-3.5" />
          </RowActionButton>
        )}
        <RowActionButton label="Archive chat" onClick={() => onArchive(item.id)}>
          <Archive className="tw-size-3.5" />
        </RowActionButton>
      </div>
      {item.changedFiles && <ChangedFiles files={item.changedFiles} onOpenFile={onOpenFile} />}
    </div>
  );
});
