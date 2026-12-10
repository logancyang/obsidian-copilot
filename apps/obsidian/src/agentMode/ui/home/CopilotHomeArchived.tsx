import { chatLastMessageAt } from "@/agentMode/ui/home/homeChatGroups";
import {
  ChatAvatar,
  useFocusNeighborOnLeave,
  type RecentChatCardTeammate,
} from "@/agentMode/ui/RecentChatCard";
import { HOME_ROW_BUTTON_CLASS, RowActionButton } from "@/agentMode/ui/RecentChatMenu";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { useIncrementalPaging } from "@/hooks/useIncrementalPaging";
import { cn } from "@/lib/utils";
import { formatCompactRelativeTime } from "@/utils/formatRelativeTime";
import { ArchiveRestore, ChevronRight, Folder } from "lucide-react";
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";

export interface ArchivedProject {
  id: string;
  name: string;
  archivedAt?: number;
}

export interface CopilotHomeArchivedProps {
  list: React.ReactNode;
  chats: readonly ChatHistoryItem[];
  projects: readonly ArchivedProject[];
  getTeammate: (item: ChatHistoryItem) => RecentChatCardTeammate | undefined;
  onOpen: (id: string) => void;
  onUnarchive: (id: string) => void;
  onUnarchiveProject: (id: string) => void;
}

const SHOWN_PROJECTS = 2;
const INERT = Object.freeze({ inert: "" }) as React.HTMLAttributes<HTMLDivElement>;
const NOT_INERT: React.HTMLAttributes<HTMLDivElement> = Object.freeze({});
const PLAIN_BUTTON_CLASS =
  "clickable-icon tw-h-auto tw-bg-transparent !tw-shadow-none hover:tw-bg-transparent focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring";
const ROW_CLASS =
  "tw-flex tw-h-[30px] tw-shrink-0 tw-items-center tw-gap-2 tw-rounded-[6px] tw-px-2 tw-text-ui-small";
const SECTION_CLASS =
  "tw-px-4 tw-pb-1 tw-pt-2 tw-text-ui-smallest tw-uppercase tw-leading-[1.4] tw-tracking-[0.04em] tw-text-faint";

interface ArchivedProjectRowProps {
  project: ArchivedProject;
  onUnarchive: (id: string) => void;
  onFocusLost: () => void;
}

function ArchivedProjectRow({
  project,
  onUnarchive,
  onFocusLost,
}: ArchivedProjectRowProps): React.ReactElement {
  const rootRef = useFocusNeighborOnLeave(onFocusLost);
  return (
    <div ref={rootRef} data-recent-chat-card="" className={cn(ROW_CLASS, "tw-text-normal")}>
      <Folder aria-hidden="true" className="tw-size-3.5 tw-shrink-0" />
      <span className="tw-min-w-0 tw-flex-1 tw-truncate" title={project.name}>
        {project.name}
      </span>
      <button
        type="button"
        onClick={() => onUnarchive(project.id)}
        className={cn(
          PLAIN_BUTTON_CLASS,
          "tw-shrink-0 tw-rounded-sm tw-p-0 tw-text-ui-smaller tw-text-muted hover:tw-text-normal"
        )}
      >
        Unarchive
      </button>
    </div>
  );
}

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
      data-recent-chat-card=""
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
        <ChatAvatar
          item={item}
          teammate={teammate}
          className="tw-size-5"
          tileClassName="tw-rounded-[6px]"
          iconClassName="tw-size-3"
        />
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
  projects,
  getTeammate,
  onOpen,
  onUnarchive,
  onUnarchiveProject,
  onFocusLost,
}: ArchivedListProps): React.ReactElement {
  const [allProjects, setAllProjects] = useState(false);
  const projectsRef = useRef<HTMLDivElement>(null);
  const sortedProjects = useMemo(
    () => [...projects].sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0)),
    [projects]
  );
  const sortedChats = useMemo(
    () => [...chats].sort((a, b) => chatLastMessageAt(b) - chatLastMessageAt(a)),
    [chats]
  );
  const { displayCount, sentinelRef } = useIncrementalPaging(sortedChats.length, "");
  const shownProjects = allProjects ? sortedProjects : sortedProjects.slice(0, SHOWN_PROJECTS);
  const shownChats = sortedChats.slice(0, displayCount);
  useLayoutEffect(() => {
    if (!allProjects) return;
    const revealed = projectsRef.current?.querySelectorAll<HTMLElement>(
      "[data-recent-chat-card] > button"
    );
    revealed?.[SHOWN_PROJECTS]?.focus();
  }, [allProjects]);
  if (projects.length === 0 && chats.length === 0) {
    return <div className="tw-px-4 tw-py-2 tw-text-ui-smaller tw-text-muted">Nothing archived</div>;
  }
  return (
    <>
      {projects.length > 0 && (
        <>
          <div className={SECTION_CLASS}>Projects</div>
          <div ref={projectsRef} className="tw-flex tw-flex-col tw-px-2 tw-pb-1">
            {shownProjects.map((project) => (
              <ArchivedProjectRow
                key={project.id}
                project={project}
                onUnarchive={onUnarchiveProject}
                onFocusLost={onFocusLost}
              />
            ))}
            {shownProjects.length < sortedProjects.length && (
              <button
                type="button"
                onClick={() => setAllProjects(true)}
                className={cn(
                  PLAIN_BUTTON_CLASS,
                  ROW_CLASS,
                  "tw-justify-start tw-text-ui-smaller tw-text-muted hover:tw-bg-modifier-hover"
                )}
              >
                Show more
              </button>
            )}
          </div>
          {chats.length > 0 && <div className={SECTION_CLASS}>Chats</div>}
        </>
      )}
      <div className="tw-flex tw-flex-col tw-px-2 tw-pb-1">
        {shownChats.map((item) => (
          <ArchivedChatRow
            key={item.id}
            item={item}
            teammate={getTeammate(item)}
            onOpen={onOpen}
            onUnarchive={onUnarchive}
            onFocusLost={onFocusLost}
          />
        ))}
        {shownChats.length < sortedChats.length && (
          <div ref={sentinelRef} className="tw-h-1 tw-shrink-0" aria-hidden="true" />
        )}
      </div>
    </>
  );
}

export function CopilotHomeArchived({ list, ...archived }: CopilotHomeArchivedProps) {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const toggle = (next: boolean) => {
    setOpen(next);
    if (next) setEverOpened(true);
  };
  return (
    <div
      className={cn(
        "tw-relative tw-flex tw-flex-col tw-overflow-hidden",
        list
          ? "tw-min-h-[120px] tw-flex-1"
          : "tw-shrink-0 tw-basis-8 tw-transition-[flex] tw-duration-300 tw-ease-out motion-reduce:tw-transition-none",
        !list && (open ? "tw-grow" : "tw-grow-0")
      )}
    >
      {list && (
        <div
          className="tw-mb-8 tw-flex tw-min-h-0 tw-flex-1 tw-flex-col"
          {...(open ? INERT : NOT_INERT)}
        >
          {list}
        </div>
      )}
      {/* Folded, the view rests below the list with only its Archived row in sight, so opening and folding move it by
          transform alone, over a list that keeps its scroll. A sidebar's surface is Obsidian's secondary background.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1134 */}
      <div
        className={cn(
          "tw-absolute tw-inset-0 tw-flex tw-flex-col tw-bg-primary tw-transition-transform tw-duration-300 tw-ease-out motion-reduce:tw-transition-none [.mod-sidedock_&]:tw-bg-secondary",
          open || !list ? "tw-translate-y-0" : "tw-translate-y-[calc(100%-2rem)]"
        )}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !open) return;
          event.preventDefault();
          event.stopPropagation();
          toggle(false);
          toggleRef.current?.focus();
        }}
      >
        <button
          ref={toggleRef}
          type="button"
          aria-expanded={open}
          onClick={() => toggle(!open)}
          className={cn(
            PLAIN_BUTTON_CLASS,
            "tw-flex tw-h-8 tw-w-full tw-shrink-0 tw-items-center tw-justify-start tw-gap-1.5 tw-rounded-none tw-border-0 tw-border-t tw-border-solid tw-border-t-[color:color-mix(in_srgb,var(--background-modifier-border)_80%,transparent)] tw-px-4 tw-py-0 tw-text-ui-smaller tw-font-semibold tw-text-muted hover:tw-text-normal"
          )}
        >
          <ChevronRight
            aria-hidden="true"
            className={cn(
              "tw-size-3.5 tw-shrink-0 tw-transition-transform tw-duration-300 tw-ease-out motion-reduce:tw-transition-none",
              open && "tw-rotate-90"
            )}
          />
          Archived
        </button>
        <div
          data-recent-chat-list=""
          className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-overflow-y-auto"
          {...(open ? NOT_INERT : INERT)}
        >
          {everOpened && (
            <ArchivedList {...archived} onFocusLost={() => toggleRef.current?.focus()} />
          )}
        </div>
      </div>
    </div>
  );
}
