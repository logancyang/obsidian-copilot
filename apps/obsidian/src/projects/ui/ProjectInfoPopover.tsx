import { buildChatFileChanges, countChatFileChanges } from "@/agentMode/session/turnFileChanges";
import type { AgentChatMessage, TurnFileChange } from "@/agentMode/session/types";
import { FileChangeCounts } from "@/agentMode/ui/FileChangeSummary";
import {
  closeListOnEscape,
  keepOpenOnFocusMove,
  keepOpenUnderDialog,
} from "@/agentMode/ui/home/CopilotChatBar";
import {
  EmptyRow,
  FileDetailRow,
  ProjectFilesSection,
  ProjectFilesView,
  ProjectListInChatContext,
} from "@/projects/ui/ProjectFilesView";
import { ProjectConfig } from "@/aiParams";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { useApp } from "@/context";
import { logError } from "@/logger";
import { projectRowActions } from "@/projects/ui/AgentProjectRowActions";
import { Folder, Link, Settings } from "lucide-react";
import { openFileInTab, type OpenPane } from "@/utils/openVaultPath";
import { App, TFile } from "obsidian";
import { ProjectMenu } from "@/projects/ui/ProjectMenu";
import React, { memo, useContext, useId, useMemo, useRef, useState } from "react";

const CHAT_PROJECT_ROW_CLASS =
  "clickable-icon tw-flex tw-h-8 tw-w-full tw-items-center tw-justify-start tw-gap-2 tw-rounded-[6px] tw-px-2 tw-py-0 tw-text-ui-small tw-font-normal tw-text-muted tw-opacity-100 tw-shadow-none [corner-shape:round] hover:tw-bg-modifier-hover focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring [&>svg]:tw-size-3.5 [&>svg]:tw-text-muted";

const CHANGE_LABELS: Record<TurnFileChange["status"], string> = {
  created: "new",
  modified: "edited",
  deleted: "deleted",
};

export interface ProjectInfoPanelProps {
  changes: readonly TurnFileChange[];
  onOpenFile: (path: string, pane: OpenPane) => void;
  children: React.ReactNode;
}

export function ProjectInfoPanel({
  changes,
  onOpenFile,
  children,
}: ProjectInfoPanelProps): React.ReactElement {
  const inChat = useContext(ProjectListInChatContext);
  const names = changes.map((change) => change.path.slice(change.path.lastIndexOf("/") + 1));
  return (
    <>
      <div className={inChat ? undefined : "copilot-divider-b"}>
        <ProjectFilesSection title="Changed in this chat">
          {changes.length === 0 ? (
            <EmptyRow>No files changed in this chat yet.</EmptyRow>
          ) : (
            changes.map((change, index) => {
              const name = names[index];
              const folder = change.path.slice(0, change.path.length - name.length);
              // Inside a chat a changed file shows its folder only when another changed file has the same name.
              // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
              const sharesName = names.indexOf(name) !== names.lastIndexOf(name);
              return (
                <FileDetailRow
                  key={change.path}
                  path={change.path}
                  name={name}
                  folder={!inChat || sharesName ? folder : ""}
                  status={CHANGE_LABELS[change.status]}
                  onActivate={(pane) => onOpenFile(change.path, pane)}
                >
                  {inChat ? (
                    <>
                      {change.additions > 0 && <span>+{change.additions}</span>}
                      {change.deletions > 0 && (
                        <span className="tw-text-error">−{change.deletions}</span>
                      )}
                    </>
                  ) : (
                    <FileChangeCounts additions={change.additions} deletions={change.deletions} />
                  )}
                </FileDetailRow>
              );
            })
          )}
        </ProjectFilesSection>
      </div>
      {children}
    </>
  );
}

interface ProjectInfoContentProps {
  app: App;
  projectId: string;
  messages: readonly AgentChatMessage[];
  onClose: () => void;
  canLink?: boolean;
}

function ProjectInfoContent({
  app,
  projectId,
  messages,
  onClose,
  canLink,
}: ProjectInfoContentProps): React.ReactElement {
  const changes = useMemo(() => buildChatFileChanges(messages), [messages]);
  const openChangedFile = (path: string, pane: OpenPane): void => {
    const file = app.vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile)) return;
    onClose();
    openFileInTab(app, file, pane).catch((error: unknown) =>
      logError("[ProjectInfoPopover] failed to open the changed file", error)
    );
  };
  return (
    <ProjectInfoPanel changes={changes} onOpenFile={openChangedFile}>
      <ProjectFilesView projectId={projectId} canLink={canLink} />
    </ProjectInfoPanel>
  );
}

export interface ProjectInfoPopoverProps {
  app: App;
  project: ProjectConfig;
  messages: readonly AgentChatMessage[];
  showInfo: boolean;
  onOpenSettings?: () => void;
  onRevealFolder?: () => void;
  container?: HTMLElement | null;
}

export const ProjectInfoPopover = memo(
  ({
    app,
    project,
    messages,
    showInfo,
    onOpenSettings,
    onRevealFolder,
    container,
  }: ProjectInfoPopoverProps) => {
    const [open, setOpen] = useState(false);
    const optionsButtonRef = useRef<HTMLButtonElement>(null);
    const interactedOutsideRef = useRef(false);
    const titleId = useId();
    const changedFileCount = useMemo(
      () => (showInfo ? countChatFileChanges(messages) : 0),
      [showInfo, messages]
    );
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverAnchor className="tw-flex tw-items-center">
          <ProjectMenu
            projectName={project.name}
            onOpenSettings={onOpenSettings}
            onRevealFolder={onRevealFolder}
            changedFileCount={changedFileCount}
            onOpenInfo={showInfo ? () => setOpen(true) : undefined}
            triggerRef={optionsButtonRef}
          />
        </PopoverAnchor>
        <PopoverContent
          align="start"
          aria-labelledby={titleId}
          container={container}
          collisionBoundary={container}
          collisionPadding={8}
          className="tw-max-h-[var(--radix-popover-content-available-height)] tw-w-80 tw-max-w-[var(--radix-popover-content-available-width)] tw-overflow-y-auto tw-p-0"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={() => {
            interactedOutsideRef.current = true;
          }}
          onCloseAutoFocus={(event) => {
            // An anchored popover has no Radix trigger to refocus, so closing it would drop keyboard focus to the page.
            // https://github.com/Brevilabs/obsidian-copilot-private/issues/1103
            event.preventDefault();
            if (!interactedOutsideRef.current) optionsButtonRef.current?.focus();
            interactedOutsideRef.current = false;
          }}
        >
          <span id={titleId} className="tw-sr-only">
            Project info for {project.name}
          </span>
          <ProjectInfoContent
            app={app}
            projectId={project.id}
            messages={messages}
            onClose={() => setOpen(false)}
          />
        </PopoverContent>
      </Popover>
    );
  }
);

ProjectInfoPopover.displayName = "ProjectInfoPopover";

interface PopoverPlacement {
  width: number;
  alignOffset: number;
}

export interface ChatProjectMenuProps {
  projectName: string;
  changedFileCount: number;
  container: HTMLElement | null;
  onOpenSettings: () => void;
  onRevealFolder: () => void;
  children: (close: () => void) => React.ReactNode;
}

export function ChatProjectMenu({
  projectName,
  changedFileCount,
  container,
  onOpenSettings,
  onRevealFolder,
  children,
}: ChatProjectMenuProps): React.ReactElement {
  const [placement, setPlacement] = useState<PopoverPlacement | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const close = () => setPlacement(null);
  const setOpen = (open: boolean) => {
    const button = buttonRef.current?.getBoundingClientRect();
    const pane = container?.getBoundingClientRect();
    if (!open || !button || !pane) return close();
    // The list spans the pane 8 px in from each side, as wide as the input, whatever the button's width.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
    setPlacement({ width: pane.width - 16, alignOffset: pane.left + 8 - button.left });
  };
  const afterCloseRef = useRef<(() => void) | null>(null);
  const runAfterClose = (run: () => void) => () => {
    afterCloseRef.current = run;
    close();
  };
  return (
    <Popover open={placement !== null} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={buttonRef}
          type="button"
          className="clickable-icon -tw-ml-1.5 tw-flex tw-h-[26px] tw-w-auto tw-min-w-0 tw-items-center tw-gap-1.5 tw-rounded-[6px] tw-py-0 tw-pl-1.5 tw-pr-2 tw-text-ui-smaller tw-font-semibold tw-text-normal tw-opacity-100 tw-shadow-none [corner-shape:round] hover:tw-bg-modifier-hover focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring data-[state=open]:tw-bg-modifier-hover"
        >
          <Folder className="tw-size-3.5 tw-shrink-0 tw-text-muted" />
          <span className="tw-min-w-0 tw-truncate tw-text-normal">{projectName}</span>
          {changedFileCount > 0 && (
            <span className="tw-shrink-0 tw-font-normal tw-text-muted">
              {changedFileCount} changed
            </span>
          )}
        </button>
      </PopoverTrigger>
      {/* Rendered in place rather than at the end of the pane, so Tab from the button goes into the list, not past it to the input.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1137 */}
      <PopoverPrimitive.Content
        side="top"
        align="start"
        sideOffset={4}
        alignOffset={placement?.alignOffset}
        aria-labelledby={titleId}
        collisionBoundary={container}
        collisionPadding={8}
        style={placement ? { width: placement.width } : undefined}
        className="tw-z-popover tw-max-h-[var(--radix-popover-content-available-height)] tw-max-w-[var(--radix-popover-content-available-width)] tw-overflow-y-auto tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-primary tw-py-1 tw-text-normal tw-shadow-[shadow:var(--menu-shadow)] tw-outline-none data-[state=open]:tw-animate-in data-[state=open]:tw-fade-in-0 data-[state=open]:tw-zoom-in-95 data-[state=open]:tw-slide-in-from-bottom-2 motion-reduce:tw-animate-none"
        onOpenAutoFocus={(event) => event.preventDefault()}
        // Radix loops focus inside the list, so Shift+Tab on its first row would wrap to its last one instead of going back to the button.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
        onKeyDown={(event) => {
          const first = event.currentTarget.querySelector("button, [tabindex='0']");
          if (event.key === "Tab" && event.shiftKey && event.target === first) {
            event.preventDefault();
            buttonRef.current?.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          const run = afterCloseRef.current;
          if (!run) return;
          afterCloseRef.current = null;
          // Obsidian's dialogs return the keyboard to what held it when they opened, so a dialog opened from the closing list would leave it on the page body.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
          event.preventDefault();
          buttonRef.current?.focus();
          run();
        }}
        onFocusOutside={keepOpenOnFocusMove}
        onPointerDownOutside={keepOpenUnderDialog}
        onEscapeKeyDown={closeListOnEscape}
      >
        <span id={titleId} className="tw-sr-only">
          Project info for {projectName}
        </span>
        <ProjectListInChatContext.Provider value>
          {children(close)}
        </ProjectListInChatContext.Provider>
        <div className="tw-mx-1.5 tw-my-1 tw-h-px tw-bg-[var(--background-modifier-border)]" />
        <button
          type="button"
          className={CHAT_PROJECT_ROW_CLASS}
          onClick={runAfterClose(onOpenSettings)}
        >
          <Settings />
          Project settings
        </button>
        <button
          type="button"
          className={CHAT_PROJECT_ROW_CLASS}
          onClick={runAfterClose(onRevealFolder)}
        >
          <Link />
          Reveal in vault
        </button>
      </PopoverPrimitive.Content>
    </Popover>
  );
}

export interface ChatProjectButtonProps {
  project: ProjectConfig;
  messages: readonly AgentChatMessage[];
  container: HTMLElement | null;
}

export function ChatProjectButton({
  project,
  messages,
  container,
}: ChatProjectButtonProps): React.ReactElement {
  const app = useApp();
  const changedFileCount = useMemo(() => countChatFileChanges(messages), [messages]);
  const actions = projectRowActions({ app, project });
  return (
    <ChatProjectMenu
      projectName={project.name}
      changedFileCount={changedFileCount}
      container={container}
      onOpenSettings={actions.edit}
      onRevealFolder={actions.reveal}
    >
      {(close) => (
        <ProjectInfoContent
          app={app}
          projectId={project.id}
          messages={messages}
          onClose={close}
          canLink
        />
      )}
    </ChatProjectMenu>
  );
}
