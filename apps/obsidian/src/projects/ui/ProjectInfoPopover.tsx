import { buildChatFileChanges, countChatFileChanges } from "@/agentMode/session/turnFileChanges";
import type { AgentChatMessage, TurnFileChange } from "@/agentMode/session/types";
import { FileChangeCounts } from "@/agentMode/ui/FileChangeSummary";
import {
  FileDetailRow,
  ProjectFilesSection,
  ProjectFilesView,
} from "@/projects/ui/ProjectFilesView";
import { ProjectConfig } from "@/aiParams";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { logError } from "@/logger";
import { openFileInTab, type OpenPane } from "@/utils/openVaultPath";
import { App, TFile } from "obsidian";
import { ProjectMenu } from "@/projects/ui/ProjectMenu";
import React, { memo, useId, useMemo, useRef, useState } from "react";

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
  return (
    <>
      <div className="copilot-divider-b">
        <ProjectFilesSection title="Changed in this chat">
          {changes.length === 0 ? (
            <div className="tw-px-1.5 tw-py-1 tw-text-ui-small tw-text-faint">
              No files changed in this chat yet.
            </div>
          ) : (
            changes.map((change) => {
              const folderEnd = change.path.lastIndexOf("/") + 1;
              return (
                <FileDetailRow
                  key={change.path}
                  path={change.path}
                  name={change.path.slice(folderEnd)}
                  folder={change.path.slice(0, folderEnd)}
                  status={CHANGE_LABELS[change.status]}
                  onActivate={(pane) => onOpenFile(change.path, pane)}
                >
                  <FileChangeCounts additions={change.additions} deletions={change.deletions} />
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
}

function ProjectInfoContent({
  app,
  projectId,
  messages,
  onClose,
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
      <ProjectFilesView projectId={projectId} />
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
