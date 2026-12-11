import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import type { ArchivedProject } from "@/agentMode/ui/home/CopilotHomeArchived";
import { TOP_LINE_BUTTON } from "@/agentMode/ui/home/CopilotHomeFrame";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Check, Folder, Folders, ListFilter, Users } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";

export const NO_PROJECT = Symbol("No project");
export const HOME_CHAT_FILTER_STORAGE_KEY = "copilot:home-chat-filter:v1";

export interface HomeChatFilter {
  teammate: string | null;
  project: string | typeof NO_PROJECT | null;
}

type VaultStorage = Pick<
  AgentChatViewProps["plugin"]["app"],
  "loadLocalStorage" | "saveLocalStorage"
>;

export interface FilterTeammate {
  slug: string;
  name: string;
  faceSrc: string;
}

export interface FilterProject {
  id: string;
  name: string;
}

export interface CopilotHomeFilterProps {
  filter: HomeChatFilter;
  onChange: (filter: HomeChatFilter) => void;
  teammates: readonly FilterTeammate[];
  projects: readonly FilterProject[];
  container: HTMLElement | null;
}

export const NO_FILTER: HomeChatFilter = Object.freeze({ teammate: null, project: null });
const NO_CHATS: readonly ChatHistoryItem[] = Object.freeze([]);
const NO_ARCHIVED_PROJECTS: readonly ArchivedProject[] = Object.freeze([]);

function isFilterOn(filter: HomeChatFilter): boolean {
  return filter.teammate !== null || filter.project !== null;
}

export function filterHomeChats(
  items: readonly ChatHistoryItem[],
  filter: HomeChatFilter,
  projectNamesById: Readonly<Record<string, string>>
): readonly ChatHistoryItem[] {
  if (!isFilterOn(filter)) return items;
  const filtered = items.filter((item) => {
    if (filter.teammate !== null && item.agent !== filter.teammate) return false;
    if (filter.project === null) return true;
    // No project keeps every chat whose card shows no project, a deleted project's chats included.
    // https://github.com/Brevilabs/obsidian-copilot-private/issues/1138
    if (filter.project === NO_PROJECT) return !(item.projectId && projectNamesById[item.projectId]);
    return item.projectId === filter.project;
  });
  return filtered.length === 0 ? NO_CHATS : filtered;
}

function isPick(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function filterOf(teammate: string | null, project: HomeChatFilter["project"]): HomeChatFilter {
  return teammate === null && project === null ? NO_FILTER : { teammate, project };
}

function loadFilter(storage: VaultStorage): HomeChatFilter {
  const saved: unknown = storage.loadLocalStorage(HOME_CHAT_FILTER_STORAGE_KEY);
  if (typeof saved !== "object" || saved === null) return NO_FILTER;
  const { teammate, project } = saved as Record<string, unknown>;
  if (!isPick(teammate) || !(isPick(project) || project === false)) return NO_FILTER;
  return filterOf(teammate, project === false ? NO_PROJECT : project);
}

function keepOffered(
  filter: HomeChatFilter,
  teammates: readonly FilterTeammate[] | null,
  projects: readonly FilterProject[] | null
): HomeChatFilter {
  const teammate =
    teammates === null || teammates.some((offered) => offered.slug === filter.teammate)
      ? filter.teammate
      : null;
  const project =
    projects === null ||
    typeof filter.project !== "string" ||
    projects.some((offered) => offered.id === filter.project)
      ? filter.project
      : null;
  if (teammate === filter.teammate && project === filter.project) return filter;
  return filterOf(teammate, project);
}

export function useHomeChatFilter(
  storage: VaultStorage,
  teammates: readonly FilterTeammate[] | null,
  projects: readonly FilterProject[] | null
): [HomeChatFilter, (filter: HomeChatFilter) => void] {
  const [filter, setFilter] = useState(() => loadFilter(storage));
  // The filter stays on for this vault on this device until the user changes it, and holds only what its list offers once
  // that list has loaded, so a teammate deleted or a project archived while filtered to never leaves an unseen pick behind.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1138
  const kept = keepOffered(filter, teammates, projects);
  if (kept !== filter) setFilter(kept);
  useEffect(() => {
    const project = kept.project === NO_PROJECT ? false : kept.project;
    storage.saveLocalStorage(HOME_CHAT_FILTER_STORAGE_KEY, { teammate: kept.teammate, project });
  }, [storage, kept]);
  return [kept, setFilter];
}

export function useFilteredHome(
  filter: HomeChatFilter,
  projectNamesById: Readonly<Record<string, string>>,
  listed: readonly ChatHistoryItem[],
  archived: readonly ChatHistoryItem[],
  projects: readonly ArchivedProject[]
) {
  return useMemo(
    () => ({
      listed: filterHomeChats(listed, filter, projectNamesById),
      archived: filterHomeChats(archived, filter, projectNamesById),
      // An archived project has no teammate and is never in the Project list, so no filter keeps it.
      // https://github.com/Brevilabs/obsidian-copilot-private/issues/1138
      projects: isFilterOn(filter) ? NO_ARCHIVED_PROJECTS : projects,
    }),
    [filter, projectNamesById, listed, archived, projects]
  );
}

const HEADING_CLASS =
  "tw-px-2 tw-pb-1 tw-pt-2 tw-text-ui-smallest tw-uppercase tw-leading-[1.4] tw-tracking-[0.04em] tw-text-faint";

interface FilterRowProps {
  icon: React.ReactNode;
  label: string;
  picked: boolean;
  onSelect: () => void;
}

function FilterRow({ icon, label, picked, onSelect }: FilterRowProps): React.ReactElement {
  return (
    <DropdownMenuItem
      role="menuitemradio"
      aria-checked={picked}
      onSelect={onSelect}
      className="tw-h-8 tw-gap-2 tw-rounded-[6px] tw-px-2 tw-py-0 tw-text-ui-small tw-text-muted focus:tw-text-muted focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-ring [&>svg]:tw-size-3.5"
    >
      <span className="tw-flex tw-size-5 tw-shrink-0 tw-items-center tw-justify-center [&>svg]:tw-size-[15px]">
        {icon}
      </span>
      <span className="tw-min-w-0 tw-flex-1 tw-truncate">{label}</span>
      {picked && <Check />}
    </DropdownMenuItem>
  );
}

export function CopilotHomeFilter({
  filter,
  onChange,
  teammates,
  projects,
  container,
}: CopilotHomeFilterProps): React.ReactElement {
  const pickTeammate = (teammate: string | null) => onChange({ ...filter, teammate });
  const pickProject = (project: HomeChatFilter["project"]) => onChange({ ...filter, project });
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost2"
          size="icon"
          aria-label="Filter chats"
          className={cn(
            TOP_LINE_BUTTON,
            isFilterOn(filter) &&
              "tw-bg-modifier-hover tw-text-[color:var(--color-blue)] hover:tw-text-[color:var(--color-blue)] focus-visible:tw-text-[color:var(--color-blue)]"
          )}
        >
          <ListFilter className="tw-size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={0}
        alignOffset={-4}
        collisionBoundary={container}
        collisionPadding={8}
        // A click that makes Copilot Chat the active pane moves the cursor into its input just after the list opens, which would close it at once.
        // https://github.com/Brevilabs/obsidian-copilot-private/issues/1138
        onFocusOutside={(event) => event.preventDefault()}
        className="tw-max-h-[var(--radix-dropdown-menu-content-available-height)] tw-w-[230px] tw-max-w-[var(--radix-dropdown-menu-content-available-width)] tw-overflow-y-auto tw-rounded-[8px] tw-shadow-[shadow:var(--menu-shadow)]"
      >
        {/* With no teammates every chat is Copilot's, so there is no one to filter by.
            https://github.com/Brevilabs/obsidian-copilot-private/issues/1138 */}
        {teammates.length > 0 && (
          <>
            <div className={HEADING_CLASS}>Teammate</div>
            <FilterRow
              icon={<Users />}
              label="Everyone"
              picked={filter.teammate === null}
              onSelect={() => pickTeammate(null)}
            />
            {teammates.map((teammate) => (
              <FilterRow
                key={teammate.slug}
                icon={
                  <img
                    src={teammate.faceSrc}
                    alt=""
                    draggable={false}
                    className="tw-size-5 tw-rounded-full tw-object-cover"
                  />
                }
                label={teammate.name}
                picked={filter.teammate === teammate.slug}
                onSelect={() => pickTeammate(teammate.slug)}
              />
            ))}
          </>
        )}
        <div className={HEADING_CLASS}>Project</div>
        <FilterRow
          icon={<Folders />}
          label="All projects"
          picked={filter.project === null}
          onSelect={() => pickProject(null)}
        />
        <FilterRow
          icon={<Folder />}
          label="No project"
          picked={filter.project === NO_PROJECT}
          onSelect={() => pickProject(NO_PROJECT)}
        />
        {projects.map((project) => (
          <FilterRow
            key={project.id}
            icon={<Folder />}
            label={project.name}
            picked={filter.project === project.id}
            onSelect={() => pickProject(project.id)}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
