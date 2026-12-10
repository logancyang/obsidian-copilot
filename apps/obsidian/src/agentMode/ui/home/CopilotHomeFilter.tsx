import type { ArchivedProject } from "@/agentMode/ui/home/CopilotHomeArchived";
import { TOP_LINE_BUTTON } from "@/agentMode/ui/home/CopilotHomeFrame";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Check, Folder, Folders, ListFilter, Users } from "lucide-react";
import React, { useMemo, useState } from "react";

export const NO_PROJECT = Symbol("No project");

export interface HomeChatFilter {
  teammate: string | null;
  project: string | typeof NO_PROJECT | null;
}

export interface FilterTeammate {
  slug: string;
  name: string;
  faceSrc: string;
}

export interface CopilotHomeFilterProps {
  filter: HomeChatFilter;
  onChange: (filter: HomeChatFilter) => void;
  teammates: readonly FilterTeammate[];
  projectNamesById: Readonly<Record<string, string>>;
  archivedProjects: readonly Pick<ArchivedProject, "id">[];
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

export function useHomeChatFilter(
  onHome: boolean
): [HomeChatFilter, (filter: HomeChatFilter) => void] {
  const [filter, setFilter] = useState(NO_FILTER);
  // The filter belongs to the home alone, so a chat opened from it never carries one back.
  // https://github.com/Brevilabs/obsidian-copilot-private/issues/1138
  if (!onHome && filter !== NO_FILTER) setFilter(NO_FILTER);
  return [filter, setFilter];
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
  "tw-px-2 tw-pb-1 tw-pt-2 tw-text-ui-smallest tw-font-normal tw-uppercase tw-leading-[1.4] tw-tracking-[0.04em] tw-text-faint";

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
  projectNamesById,
  archivedProjects,
}: CopilotHomeFilterProps): React.ReactElement {
  const projects = useMemo(() => {
    const archived = new Set(archivedProjects.map((project) => project.id));
    return Object.entries(projectNamesById).filter(([id]) => !archived.has(id));
  }, [projectNamesById, archivedProjects]);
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
              "tw-bg-modifier-hover tw-text-[color:var(--color-blue)] hover:tw-text-[color:var(--color-blue)]"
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
            <DropdownMenuLabel className={HEADING_CLASS}>Teammate</DropdownMenuLabel>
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
        <DropdownMenuLabel className={HEADING_CLASS}>Project</DropdownMenuLabel>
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
        {projects.map(([id, name]) => (
          <FilterRow
            key={id}
            icon={<Folder />}
            label={name}
            picked={filter.project === id}
            onSelect={() => pickProject(id)}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
