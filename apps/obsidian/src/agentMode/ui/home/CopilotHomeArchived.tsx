import { HomeChatSteps } from "@/agentMode/ui/home/CopilotHomeChats";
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
import { ArchiveRestore, ChevronRight, Folder, History } from "lucide-react";
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";

export interface ArchivedProject {
  id: string;
  name: string;
  archivedAt?: number;
}

export interface CopilotHomeArchivedProps {
  list: React.ReactElement | false;
  chats: readonly ChatHistoryItem[];
  projects: readonly ArchivedProject[];
  getTeammate: (item: ChatHistoryItem) => RecentChatCardTeammate | undefined;
  onOpen: (id: string) => void;
  onUnarchive: (id: string) => void;
  onUnarchiveProject: (id: string) => void;
  opened: boolean;
  onOpenArchive: () => void;
  onFocusLost: () => void;
  oneLine?: boolean;
}

const SHOWN_PROJECTS = 2;
// The archive's rows match the home's larger type in a tall pane. https://github.com/Brevilabs/obsidian-copilot-private/issues/1146
const TALL_ROW_CLASS = "tw-h-11 tw-text-ui-medium";
const PLAIN_BUTTON_CLASS =
  "clickable-icon tw-h-auto tw-bg-transparent !tw-shadow-none hover:tw-bg-transparent focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring";
const SECTION_CLASS =
  "tw-px-3 tw-pb-1 tw-pt-2 tw-text-ui-smallest tw-uppercase tw-leading-[1.4] tw-tracking-[0.04em] tw-text-faint";

interface ArchivedProjectRowProps {
  tall: boolean;
  project: ArchivedProject;
  onUnarchive: (id: string) => void;
  onFocusLost: () => void;
}

function ArchivedProjectRow({
  tall,
  project,
  onUnarchive,
  onFocusLost,
}: ArchivedProjectRowProps): React.ReactElement {
  const rootRef = useFocusNeighborOnLeave(onFocusLost);
  return (
    <div
      ref={rootRef}
      data-recent-chat-card=""
      className={cn(ROW_CLASS, tall && TALL_ROW_CLASS, "tw-text-normal")}
    >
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
  tall: boolean;
  item: ChatHistoryItem;
  teammate: RecentChatCardTeammate | undefined;
  onOpen: (id: string) => void;
  onUnarchive: (id: string) => void;
  onFocusLost: () => void;
}

function ArchivedChatRow({
  tall,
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
          tall && TALL_ROW_CLASS,
          "tw-min-w-0 tw-flex-1 tw-text-normal hover:tw-text-normal"
        )}
      >
        <ChatAvatar
          item={item}
          teammate={teammate}
          {...ONE_LINE_FACE}
          className={cn(ONE_LINE_FACE.className, tall && "tw-size-6")}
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

type ArchivedListProps = Omit<CopilotHomeArchivedProps, "list" | "opened" | "onOpenArchive">;

function ArchivedList({
  chats,
  projects,
  getTeammate,
  onOpen,
  onUnarchive,
  onUnarchiveProject,
  onFocusLost,
  oneLine,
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
  const shownProjects = allProjects ? sortedProjects : sortedProjects.slice(0, SHOWN_PROJECTS);
  // A short pane keeps the archived rows' faces on the list's left edge. https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
  const rowsClass = cn("tw-flex tw-flex-col tw-px-1 tw-pb-1", oneLine && "tw-px-2 tw-pb-0.5");
  useLayoutEffect(() => {
    if (!allProjects) return;
    const revealed = projectsRef.current?.querySelectorAll<HTMLElement>(
      "[data-recent-chat-card] > button"
    );
    revealed?.[SHOWN_PROJECTS]?.focus();
  }, [allProjects]);
  if (projects.length === 0 && chats.length === 0) {
    return <div className="tw-px-3 tw-py-2 tw-text-ui-smaller tw-text-muted">Nothing archived</div>;
  }
  return (
    <>
      {projects.length > 0 && (
        <>
          <div className={SECTION_CLASS}>Projects</div>
          <div ref={projectsRef} className={rowsClass}>
            {shownProjects.map((project) => (
              <ArchivedProjectRow
                key={project.id}
                tall={!oneLine}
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
                  !oneLine && TALL_ROW_CLASS,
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
      <div className={rowsClass}>
        <HomeChatSteps
          items={sortedChats}
          renderCard={(item) => (
            <ArchivedChatRow
              key={item.id}
              tall={!oneLine}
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
    </>
  );
}

interface HistoryRowProps {
  buttonRef: React.Ref<HTMLButtonElement>;
  onClick: () => void;
  oneLine: boolean;
}

function HistoryRow({ buttonRef, onClick, oneLine }: HistoryRowProps): React.ReactElement {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      className={cn(
        PLAIN_BUTTON_CLASS,
        "tw-mx-2 tw-mb-1 tw-flex tw-w-auto tw-shrink-0 tw-items-center tw-justify-start tw-gap-2.5 tw-rounded-[8px] tw-p-2 tw-text-ui-small tw-font-semibold tw-text-muted hover:tw-bg-modifier-hover hover:tw-text-normal",
        // A short pane draws History as one more 30px row. https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
        oneLine && "tw-mb-0 tw-h-[30px] tw-py-0"
      )}
    >
      <span
        className={cn(
          "tw-flex tw-size-7 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-[6px] tw-bg-modifier-hover",
          oneLine && "tw-size-5 tw-bg-transparent"
        )}
      >
        <History aria-hidden="true" className="tw-size-3.5" />
      </span>
      <span className="tw-flex-1 tw-text-left">History</span>
      <ChevronRight aria-hidden="true" className="tw-size-3.5 tw-shrink-0" />
    </button>
  );
}

export function CopilotHomeArchived({
  list,
  opened,
  onOpenArchive,
  oneLine = false,
  ...archived
}: CopilotHomeArchivedProps) {
  const historyRef = useRef<HTMLButtonElement>(null);
  const wasOpened = useRef(opened);
  // Coming back from the archive puts the keyboard on the row that opened it.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1134
  useLayoutEffect(() => {
    if (wasOpened.current && !opened) historyRef.current?.focus();
    wasOpened.current = opened;
  }, [opened]);
  return (
    // The board's 120px least height holds the top row too, so a short pane keeps 78px here and the input stays whole.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
    <div
      className={cn(
        "tw-relative tw-flex tw-min-h-[120px] tw-flex-1 tw-flex-col",
        oneLine && "tw-min-h-[78px]"
      )}
    >
      {/* The list stays laid out, unseen, under the archive, so going back finds it scrolled and loaded as the user left
          it. https://github.com/Brevilabs/obsidian-copilot-private/issues/1134 */}
      <div className={cn("tw-flex tw-min-h-0 tw-flex-1 tw-flex-col", opened && "tw-invisible")}>
        {list}
        <HistoryRow buttonRef={historyRef} onClick={onOpenArchive} oneLine={oneLine} />
      </div>
      {opened && (
        <div
          data-recent-chat-list=""
          className="tw-absolute tw-inset-0 tw-flex tw-flex-col tw-overflow-y-auto"
        >
          <ArchivedList {...archived} oneLine={oneLine} />
        </div>
      )}
    </div>
  );
}
