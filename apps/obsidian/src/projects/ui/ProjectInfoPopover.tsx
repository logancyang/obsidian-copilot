import { buildChatFileChanges, countChatFileChanges } from "@/agentMode/session/turnFileChanges";
import type { AgentChatMessage, TurnFileChange } from "@/agentMode/session/types";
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
} from "@/projects/ui/ProjectFilesView";
import { ProjectConfig } from "@/aiParams";
import { Popover, PopoverTrigger } from "@/components/ui/popover";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { useApp } from "@/context";
import { logError } from "@/logger";
import { projectRowActions } from "@/projects/ui/AgentProjectRowActions";
import { Files, Folder, Link, Settings } from "lucide-react";
import { openFileInTab, type OpenPane } from "@/utils/openVaultPath";
import { App, TFile } from "obsidian";
import React, { useId, useMemo, useRef, useState } from "react";

const CHAT_PROJECT_ROW_CLASS =
  "clickable-icon tw-flex tw-h-8 tw-w-full tw-shrink-0 tw-items-center tw-justify-start tw-gap-2 tw-rounded-[6px] tw-px-2 tw-py-0 tw-text-ui-small tw-font-normal tw-text-muted tw-opacity-100 tw-shadow-none [corner-shape:round] hover:tw-bg-modifier-hover focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring [&>svg]:tw-size-3.5 [&>svg]:tw-text-muted";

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
  const names = changes.map((change) => change.path.slice(change.path.lastIndexOf("/") + 1));
  return (
    <>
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
                folder={sharesName ? folder : ""}
                status={CHANGE_LABELS[change.status]}
                onActivate={(pane) => onOpenFile(change.path, pane)}
              >
                {change.additions > 0 && <span>+{change.additions}</span>}
                {change.deletions > 0 && <span className="tw-text-error">−{change.deletions}</span>}
              </FileDetailRow>
            );
          })
        )}
      </ProjectFilesSection>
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

interface PopoverPlacement {
  width: number;
  alignOffset: number;
}

export interface ChatProjectMenuProps {
  projectName: string;
  trigger: React.ReactElement;
  container: HTMLElement | null;
  span?: HTMLElement | null;
  onOpenSettings: () => void;
  onRevealFolder: () => void;
  children: (close: () => void) => React.ReactNode;
}

export function ChatProjectMenu({
  projectName,
  trigger,
  container,
  span,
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
    // On the home the input sits in a narrower column, so the list spans that column's line instead.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1170
    const box = span?.getBoundingClientRect() ?? { left: pane.left + 8, width: pane.width - 16 };
    setPlacement({ width: box.width, alignOffset: box.left - button.left });
  };
  const afterCloseRef = useRef<(() => void) | null>(null);
  const runAfterClose = (run: () => void) => () => {
    afterCloseRef.current = run;
    close();
  };
  return (
    <Popover open={placement !== null} onOpenChange={setOpen}>
      <PopoverTrigger asChild ref={buttonRef}>
        {trigger}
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
        className="tw-z-popover tw-flex tw-max-h-[min(400px,var(--radix-popover-content-available-height))] tw-max-w-[var(--radix-popover-content-available-width)] tw-flex-col tw-overflow-hidden tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-primary tw-py-1 tw-text-normal tw-shadow-[shadow:var(--menu-shadow)] tw-outline-none data-[state=open]:tw-animate-in data-[state=open]:tw-fade-in-0 data-[state=open]:tw-zoom-in-95 data-[state=open]:tw-slide-in-from-bottom-2 motion-reduce:tw-animate-none"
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
        <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto">{children(close)}</div>
        <div className="tw-mx-1.5 tw-my-1 tw-h-px tw-shrink-0 tw-bg-[var(--background-modifier-border)]" />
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

type TriggerProps = React.ButtonHTMLAttributes<HTMLButtonElement>;

export interface ChatProjectTriggerProps extends TriggerProps {
  projectName: string;
  changedFileCount: number;
}

export const ChatProjectTrigger = React.forwardRef<HTMLButtonElement, ChatProjectTriggerProps>(
  ({ projectName, changedFileCount, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      className="clickable-icon tw-flex tw-h-[26px] tw-w-auto tw-min-w-0 tw-items-center tw-gap-1.5 tw-rounded-[6px] tw-py-0 tw-pl-1.5 tw-pr-2 tw-text-ui-smaller tw-font-semibold tw-text-normal tw-opacity-100 tw-shadow-none [corner-shape:round] hover:tw-bg-modifier-hover focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring data-[state=open]:tw-bg-modifier-hover"
      {...props}
    >
      <Folder className="tw-size-3.5 tw-shrink-0 tw-text-muted" />
      <span className="tw-min-w-0 tw-truncate tw-text-normal">{projectName}</span>
      {changedFileCount > 0 && (
        <span className="tw-shrink-0 tw-font-normal tw-text-muted">{changedFileCount} changed</span>
      )}
    </button>
  )
);
ChatProjectTrigger.displayName = "ChatProjectTrigger";

const HOME_PROJECT_ICON_BUTTON_CLASS =
  "clickable-icon tw-flex tw-size-6 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-[6px] tw-p-0 tw-text-muted tw-opacity-100 tw-shadow-none [corner-shape:round] hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring data-[state=open]:tw-bg-modifier-hover data-[state=open]:tw-text-normal";

export const HomeProjectTrigger = React.forwardRef<HTMLButtonElement, TriggerProps>(
  (props, ref) => (
    <button
      ref={ref}
      type="button"
      aria-label="Project files"
      className={HOME_PROJECT_ICON_BUTTON_CLASS}
      {...props}
    >
      <Files className="tw-size-3.5" />
    </button>
  )
);
HomeProjectTrigger.displayName = "HomeProjectTrigger";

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
      trigger={
        <ChatProjectTrigger projectName={project.name} changedFileCount={changedFileCount} />
      }
      container={container}
      onOpenSettings={actions.edit}
      onRevealFolder={actions.reveal}
    >
      {(close) => (
        <ProjectInfoContent app={app} projectId={project.id} messages={messages} onClose={close} />
      )}
    </ChatProjectMenu>
  );
}

export interface HomeProjectButtonProps {
  project: ProjectConfig;
  container: HTMLElement | null;
  span: HTMLElement | null;
}

export function HomeProjectButton({
  project,
  container,
  span,
}: HomeProjectButtonProps): React.ReactElement {
  const app = useApp();
  const actions = projectRowActions({ app, project });
  return (
    <>
      <ChatProjectMenu
        projectName={project.name}
        trigger={<HomeProjectTrigger />}
        container={container}
        span={span}
        onOpenSettings={actions.edit}
        onRevealFolder={actions.reveal}
      >
        {() => <ProjectFilesView projectId={project.id} />}
      </ChatProjectMenu>
      {/* The gear beside the picked project tells the user the project can be set up from the home.
          https://github.com/Brevilabs/obsidian-copilot-private/issues/1183 */}
      <button
        type="button"
        aria-label="Project settings"
        className={HOME_PROJECT_ICON_BUTTON_CLASS}
        onClick={actions.edit}
      >
        <Settings className="tw-size-3.5" />
      </button>
    </>
  );
}
