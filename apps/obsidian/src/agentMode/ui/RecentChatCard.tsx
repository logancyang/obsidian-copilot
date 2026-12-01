import type { ChatChangedFile, ChatReply } from "@/agentMode/session/types";
import { chatBackendIcon } from "@/agentMode/ui/chatBackendIcon";
import { FileChangeStatusBadge } from "@/agentMode/ui/FileChangeSummary";
import { RowActionButton } from "@/agentMode/ui/RecentChatMenu";
import { RecentChatProjectBadge } from "@/agentMode/ui/RecentChatTitle";
import { pluralize } from "@/agentMode/ui/toolSummaries";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { cn } from "@/lib/utils";
import { formatCompactRelativeTime } from "@/utils/formatRelativeTime";
import { Archive, Check, CircleAlert, FileText, Hand } from "lucide-react";
import React, { memo, useLayoutEffect, useRef } from "react";

export type RecentChatCardVariant = "home" | "activity";

export interface RecentChatCardTeammate {
  name: string;
  faceSrc: string;
}

export interface RecentChatCardProps {
  item: ChatHistoryItem;
  teammate?: RecentChatCardTeammate;
  projectName?: string;
  variant?: RecentChatCardVariant;
  active?: boolean;
  resolveImageSrc: (image: string) => string | undefined;
  onOpen: (id: string) => void;
  onOpenFile: (path: string) => void;
  onMarkRead?: (id: string) => void;
  onArchive: (id: string) => void;
  onFocusLost?: () => void;
}

const SHOWN_IMAGES = 3;
const SHOWN_FILES = 3;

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
    case "was_waiting":
      return "Was waiting for your approval:";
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
        <span
          role="img"
          aria-label={pluralize(more, "more image")}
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
  return (
    <ul
      aria-label="Files changed"
      className="tw-m-0 tw-flex tw-min-w-0 tw-flex-1 tw-list-none tw-flex-col tw-gap-0.5 tw-p-0"
    >
      {files.slice(0, SHOWN_FILES).map((file) => (
        <li key={file.path} className="tw-flex tw-min-w-0 tw-items-center tw-gap-1.5">
          <button
            type="button"
            title={file.path}
            onClick={() => onOpenFile(file.path)}
            className={cn(
              "clickable-icon tw-h-auto tw-min-w-0 tw-justify-start tw-gap-1.5 tw-rounded-sm tw-bg-transparent tw-p-0 tw-shadow-none",
              "tw-text-ui-smaller tw-text-normal hover:tw-bg-transparent hover:tw-text-accent hover:tw-underline"
            )}
          >
            <FileText aria-hidden="true" className="tw-size-3.5 tw-shrink-0 tw-text-muted" />
            <span className="tw-truncate">{file.path.slice(file.path.lastIndexOf("/") + 1)}</span>
          </button>
          <FileChangeStatusBadge status={file.status} />
        </li>
      ))}
      {more > 0 && <li className="tw-text-ui-smaller tw-text-muted">+{more} more</li>}
    </ul>
  );
}

export const RecentChatCard = memo(function RecentChatCard({
  item,
  teammate,
  projectName,
  variant = "home",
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
  // A read Activity card stays listed, so it dims instead of moving, and its name keeps its weight so nothing shifts.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1060
  const dimmed = variant === "activity" && !unread && !active;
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
        "tw-group tw-relative tw-rounded-md focus-within:tw-bg-modifier-hover hover:tw-bg-modifier-hover",
        active && "tw-bg-modifier-active-hover hover:tw-bg-modifier-active-hover"
      )}
    >
      <button
        ref={openRef}
        type="button"
        aria-current={active ? "true" : undefined}
        onClick={() => onOpen(item.id)}
        className={cn(
          "clickable-icon tw-flex tw-h-auto tw-w-full tw-items-start tw-justify-start tw-gap-2.5 tw-whitespace-normal",
          "tw-rounded-md tw-bg-transparent tw-p-2 tw-text-left tw-shadow-none hover:tw-bg-transparent"
        )}
      >
        {variant === "activity" && (
          <span
            aria-hidden="true"
            data-unread-dot=""
            className={cn(
              "-tw-mr-1 tw-mt-3 tw-size-1.5 tw-shrink-0 tw-rounded-full",
              unread && "tw-bg-interactive-accent"
            )}
          />
        )}
        {variant === "activity" && unread && <span className="tw-sr-only">Unread</span>}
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
        <span className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-0.5">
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
            <span
              className="tw-ml-auto tw-shrink-0 tw-whitespace-nowrap tw-text-ui-smaller tw-text-muted group-focus-within:tw-invisible group-hover:tw-invisible"
              title={new Date(repliedAt).toLocaleString()}
            >
              {formatCompactRelativeTime(repliedAt)}
            </span>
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
      {item.changedFiles && (
        // A file opens from its own button, which cannot sit inside the chat's, so empty slots line the list up under the reply.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1064
        <div className="-tw-mt-1 tw-flex tw-gap-2.5 tw-px-2 tw-pb-2">
          {variant === "activity" && <span className="-tw-mr-1 tw-w-1.5 tw-shrink-0" />}
          <span className="tw-w-7 tw-shrink-0" />
          <ChangedFiles files={item.changedFiles} onOpenFile={onOpenFile} />
        </div>
      )}
    </div>
  );
});
