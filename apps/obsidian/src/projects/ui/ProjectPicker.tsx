import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useApp } from "@/context";
import { err2String } from "@/errorFormat";
import { cn } from "@/lib/utils";
import { logError } from "@/logger";
import { createNamedProject } from "@/projects/ui/AgentProjectCreateForm";
import { projectRowActions } from "@/projects/ui/AgentProjectRowActions";
import { HomeProjectButton } from "@/projects/ui/ProjectInfoPopover";
import {
  Archive,
  Check,
  ChevronDown,
  CircleSlash,
  Folder,
  FolderSearch,
  MoreHorizontal,
  Plus,
  Search,
  SquarePen,
  Trash2,
} from "lucide-react";
import React, { useCallback, useId, useRef, useState } from "react";

type PickerProject = NonNullable<AgentChatViewProps["project"]>;

export interface ProjectPickerProps {
  projects: readonly PickerProject[];
  archivedProjects: readonly PickerProject[];
  projectId: string;
  onPick: (projectId: string | null) => void;
  focusInput: () => void;
  container: HTMLElement | null;
  onViewArchived: (onClosed: () => void) => void;
}

const MENU_ROW_CLASS =
  "tw-h-8 tw-gap-2 tw-rounded-[6px] tw-px-2 tw-py-0 tw-text-ui-small tw-text-muted focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring [&>svg]:tw-size-3.5";

const ACTIONS_MENU_ITEM_CLASS =
  "tw-h-8 tw-rounded-[6px] tw-py-0 tw-text-ui-small tw-text-muted focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring [&>svg]:tw-mx-[2.5px] [&>svg]:tw-size-[15px]";

// Obsidian styles every button that is not an icon, so the form's buttons take the icon class and draw the board's fills.
// https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
const FORM_BUTTON_CLASS =
  "clickable-icon tw-h-7 tw-w-auto tw-rounded-[6px] tw-px-3 tw-py-0 tw-text-ui-small tw-opacity-100 tw-shadow-none [corner-shape:round] focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-ring";

export function ProjectPicker({
  projects,
  archivedProjects,
  projectId,
  onPick,
  focusInput,
  container,
  onViewArchived,
}: ProjectPickerProps): React.ReactElement {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const handled = useRef(false);
  const viewingArchived = useRef(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const picked = projects.find((project) => project.id === projectId);
  const search = query.trim().toLowerCase();
  const shown = projects.filter((project) => project.name.toLowerCase().includes(search));
  const [line, setLine] = useState<HTMLElement | null>(null);
  const spacerRef = useCallback((spacer: HTMLElement | null) => {
    if (spacer) setLine(spacer.parentElement);
  }, []);

  const choose = (id: string | null) => {
    handled.current = true;
    setOpen(false);
    onPick(id);
    focusInput();
  };

  return (
    <>
      <span ref={spacerRef} className="tw-flex-1" />
      {picked && <HomeProjectButton project={picked} container={container} span={line} />}
      <DropdownMenu
        modal={false}
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) return;
          handled.current = false;
          setQuery("");
          setCreating(false);
        }}
      >
        <DropdownMenuTrigger asChild>
          <button
            ref={buttonRef}
            type="button"
            className="clickable-icon tw-flex tw-h-6 tw-w-auto tw-min-w-0 tw-items-center tw-gap-1.5 tw-overflow-hidden tw-rounded-[6px] tw-py-0 tw-pl-1 tw-pr-1.5 tw-text-sm tw-font-normal tw-text-muted tw-opacity-100 tw-shadow-none [corner-shape:round] hover:tw-bg-modifier-hover hover:tw-text-normal focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring data-[state=open]:tw-bg-modifier-hover data-[state=open]:tw-text-normal [&_svg]:tw-opacity-100"
          >
            {picked ? (
              <Folder className="tw-size-3.5 tw-shrink-0" />
            ) : (
              <CircleSlash className="tw-size-3.5 tw-shrink-0" />
            )}
            <span
              className={cn(
                "tw-min-w-0 tw-truncate",
                picked ? "tw-font-semibold tw-text-normal" : "tw-text-faint"
              )}
            >
              {picked?.name ?? "No project"}
            </span>
            <ChevronDown className="tw-size-3 tw-shrink-0" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          ref={contentRef}
          side="top"
          align="end"
          sideOffset={18}
          // A pane split top and bottom leaves little room above the input, so the list stays inside Copilot Chat and scrolls.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1140
          collisionBoundary={container}
          collisionPadding={8}
          // A click that makes Copilot Chat the active pane moves the cursor into its input just after the menu opens, which would close the menu at once.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
          // A click from another pane activates Copilot Chat, which moves the cursor into its input after the menu opens; typing there would send the search as a message.
          // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
          onFocusOutside={(event) => {
            event.preventDefault();
            if (!handled.current) contentRef.current?.querySelector("input")?.focus();
          }}
          onEscapeKeyDown={(event) => {
            if (!creating) return;
            event.preventDefault();
            setCreating(false);
          }}
          onCloseAutoFocus={(event) => {
            if (handled.current) event.preventDefault();
            if (!viewingArchived.current) return;
            // The dialog opens once the menu is gone and the project button has the keyboard, which it gets back when
            // the dialog closes. https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
            viewingArchived.current = false;
            buttonRef.current?.focus();
            onViewArchived(() => buttonRef.current?.focus());
          }}
          onKeyDown={(event) => {
            const first = contentRef.current?.querySelector('[role="menuitem"]');
            if (event.key === "ArrowUp" && event.target === first) {
              event.preventDefault();
              searchRef.current?.focus();
            }
          }}
          className="tw-flex tw-max-h-[min(400px,var(--radix-dropdown-menu-content-available-height))] tw-w-[260px] tw-max-w-[var(--radix-dropdown-menu-content-available-width)] tw-flex-col tw-shadow-[shadow:var(--menu-shadow)]"
        >
          {creating ? (
            <NewProjectForm
              onCancel={() => setCreating(false)}
              onCreate={async (name) => {
                choose(await createNamedProject(app, name));
              }}
            />
          ) : (
            <>
              <div className="tw-relative tw-mx-0.5 tw-mb-1.5 tw-mt-0.5">
                <Search className="tw-pointer-events-none tw-absolute tw-left-2 tw-top-1/2 tw-size-3.5 -tw-translate-y-1/2 tw-text-faint" />
                <Input
                  ref={searchRef}
                  type="text"
                  autoFocus
                  value={query}
                  placeholder="Search projects..."
                  onChange={(event) => setQuery(event.target.value)}
                  // Typing goes to the field rather than the menu's jump-to-row search, and Down moves into the list.
                  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      contentRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
                    } else if (event.key === "Enter") {
                      event.preventDefault();
                      if (shown[0]) choose(shown[0].id);
                    } else if (event.key !== "Escape" && event.key !== "Tab") {
                      event.stopPropagation();
                    }
                  }}
                  className="!tw-h-7 !tw-rounded-[6px] !tw-bg-primary !tw-pl-7 !tw-pr-2 !tw-text-ui-small tw-shadow-none placeholder:tw-text-ui-small placeholder:tw-text-faint md:!tw-text-ui-small"
                />
              </div>
              <DropdownMenuItem
                onSelect={() => choose(null)}
                className={cn(MENU_ROW_CLASS, "tw-shrink-0 focus:tw-bg-modifier-hover")}
              >
                <CircleSlash />
                <span className="tw-min-w-0 tw-flex-1 tw-truncate">No project</span>
                {!picked && <Check data-picked />}
              </DropdownMenuItem>
              <DropdownMenuSeparator className="tw-mx-1.5 tw-shrink-0" />
              <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto">
                {shown.map((project) => (
                  <ProjectRow
                    key={project.id}
                    project={project}
                    picked={project.id === projectId}
                    onChoose={() => choose(project.id)}
                    // A dialog opened from More actions gives the keyboard back to the project button when it closes, as the menu row it opened from is gone.
                    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
                    onAction={() => {
                      handled.current = true;
                      buttonRef.current?.focus();
                    }}
                  />
                ))}
              </div>
              <DropdownMenuSeparator className="tw-mx-1.5 tw-shrink-0" />
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault();
                  setCreating(true);
                }}
                className={cn(MENU_ROW_CLASS, "tw-shrink-0")}
              >
                <Plus />
                New project
              </DropdownMenuItem>
              {archivedProjects.length > 0 && (
                <DropdownMenuItem
                  onSelect={() => {
                    handled.current = true;
                    viewingArchived.current = true;
                  }}
                  className={cn(MENU_ROW_CLASS, "tw-shrink-0")}
                >
                  <Archive />
                  View archived
                </DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

interface ProjectRowProps {
  project: PickerProject;
  picked: boolean;
  onChoose: () => void;
  onAction: () => void;
}

function ProjectRow({ project, picked, onChoose, onAction }: ProjectRowProps) {
  const app = useApp();
  const actions = projectRowActions({ app, project });
  const act = (run: () => void) => () => {
    onAction();
    run();
  };
  return (
    <div className="tw-group tw-flex tw-items-center tw-rounded-[6px] focus-within:tw-bg-modifier-hover hover:tw-bg-modifier-hover">
      <DropdownMenuItem
        textValue={project.name}
        onSelect={onChoose}
        className={cn(MENU_ROW_CLASS, "tw-min-w-0 tw-flex-1 focus:tw-bg-transparent")}
      >
        <Folder />
        <span className="tw-min-w-0 tw-flex-1 tw-truncate">{project.name}</span>
        {picked && <Check data-picked />}
      </DropdownMenuItem>
      <DropdownMenuSub>
        {/* More actions opens on a click or a key, never as the pointer passes over it on the way down the menu.
        https://github.com/Brevilabs/obsidian-copilot-private/issues/1137 */}
        <DropdownMenuSubTrigger
          aria-label="More actions"
          onPointerMove={(event) => event.preventDefault()}
          onPointerLeave={(event) => event.preventDefault()}
          className="tw-mr-2 tw-hidden tw-size-[22px] tw-shrink-0 tw-cursor-default tw-items-center tw-justify-center tw-rounded-[5px] tw-bg-modifier-hover tw-text-normal tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring group-focus-within:tw-flex group-hover:tw-flex data-[state=open]:tw-flex"
        >
          <MoreHorizontal className="tw-size-3.5" />
        </DropdownMenuSubTrigger>
        {/* The design lays the actions over the rows below their button: 7 px past its right edge and 29 px below its top.
        https://github.com/Brevilabs/obsidian-copilot-private/issues/1137 */}
        <DropdownMenuSubContent
          sideOffset={-173}
          alignOffset={29}
          sticky="always"
          className="tw-w-[180px] tw-shadow-[shadow:var(--menu-shadow)]"
        >
          <DropdownMenuItem onSelect={act(actions.reveal)} className={ACTIONS_MENU_ITEM_CLASS}>
            <FolderSearch />
            Reveal in vault
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={act(actions.edit)} className={ACTIONS_MENU_ITEM_CLASS}>
            <SquarePen />
            Edit project
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => void actions.archive()}
            className={ACTIONS_MENU_ITEM_CLASS}
          >
            <Archive />
            Archive
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={act(actions.remove)}
            className={cn(ACTIONS_MENU_ITEM_CLASS, "tw-text-error focus:tw-text-error")}
          >
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </div>
  );
}

interface NewProjectFormProps {
  onCancel: () => void;
  onCreate: (name: string) => Promise<void>;
}

function NewProjectForm({ onCancel, onCreate }: NewProjectFormProps) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const nameId = useId();
  const canCreate = name.trim().length > 0 && !saving;
  const create = async () => {
    if (!canCreate) return;
    setSaving(true);
    try {
      await onCreate(name.trim());
    } catch (failure) {
      logError("[Projects] creating a project from the project picker failed", failure);
      setError(err2String(failure));
      setSaving(false);
    }
  };
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      // The form's keys stay in the form: the menu would otherwise take typed letters as a jump to a row and hold Tab.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
      onKeyDown={(event) => {
        if (event.key !== "Escape") event.stopPropagation();
      }}
      className="tw-flex tw-flex-col tw-gap-2.5 tw-px-2.5 tw-pb-2 tw-pt-2.5"
    >
      <div id={titleId} className="tw-text-sm tw-font-semibold tw-text-normal">
        New project
      </div>
      <div className="tw-flex tw-flex-col tw-gap-1">
        <label htmlFor={nameId} className="tw-text-ui-smaller tw-text-muted">
          Name
        </label>
        <Input
          id={nameId}
          type="text"
          autoFocus
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            void create();
          }}
          className="!tw-h-[30px] !tw-rounded-[6px] !tw-bg-primary !tw-px-2 !tw-text-ui-small md:!tw-text-ui-small"
        />
        {error && <div className="tw-text-ui-smaller tw-text-error">{error}</div>}
      </div>
      <div className="tw-flex tw-justify-end tw-gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className={cn(
            FORM_BUTTON_CLASS,
            "tw-bg-modifier-hover tw-text-normal hover:tw-bg-modifier-active-hover"
          )}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!canCreate}
          onClick={() => void create()}
          className={cn(
            FORM_BUTTON_CLASS,
            "tw-bg-interactive-accent tw-text-on-accent hover:tw-bg-interactive-accent-hover hover:tw-text-on-accent disabled:tw-opacity-50"
          )}
        >
          Create
        </button>
      </div>
    </div>
  );
}
