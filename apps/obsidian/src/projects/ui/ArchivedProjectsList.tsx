import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import { Input } from "@/components/ui/input";
import { ProjectFolderIcon } from "@/projects/ui/ProjectFolderIcon";
import { Search } from "lucide-react";
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";

type ArchivedProject = NonNullable<AgentChatViewProps["project"]>;

export interface ArchivedProjectsListProps {
  projects: readonly ArchivedProject[];
  onUnarchive: (project: ArchivedProject) => void;
}

export function ArchivedProjectsList({
  projects,
  onUnarchive,
}: ArchivedProjectsListProps): React.ReactElement {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const leaving = useRef<number | null>(null);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return projects
      .filter((project) => project.name.toLowerCase().includes(needle))
      .sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0));
  }, [projects, query]);
  // An unarchived project's row leaves with the button that had the keyboard, so the keyboard moves to the next row, or
  // back to the search field, and stays in the dialog. https://github.com/Brevilabs/obsidian-copilot-private/issues/1137
  useLayoutEffect(() => {
    const index = leaving.current;
    if (index === null) return;
    leaving.current = null;
    const buttons = listRef.current?.querySelectorAll("button");
    (buttons?.[Math.min(index, buttons.length - 1)] ?? searchRef.current)?.focus();
  }, [shown]);

  return (
    <div className="tw-flex tw-flex-col tw-gap-2">
      <div className="tw-relative">
        <Search className="tw-pointer-events-none tw-absolute tw-left-2.5 tw-top-1/2 tw-size-3.5 -tw-translate-y-1/2 tw-text-faint" />
        <Input
          ref={searchRef}
          type="text"
          autoFocus
          value={query}
          placeholder="Search archived projects..."
          onChange={(event) => setQuery(event.target.value)}
          className="!tw-h-8 !tw-rounded-[6px] !tw-pl-8 !tw-pr-2.5 !tw-text-ui-small tw-shadow-none placeholder:tw-text-ui-small placeholder:tw-text-faint md:!tw-text-ui-small"
        />
      </div>
      {shown.length === 0 ? (
        <div className="tw-p-2 tw-text-ui-small tw-text-muted">
          {projects.length === 0 ? "No archived projects" : "No results."}
        </div>
      ) : (
        <ul ref={listRef} className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0">
          {shown.map((project, index) => (
            <li
              key={project.id}
              className="tw-group tw-flex tw-h-10 tw-items-center tw-gap-2.5 tw-rounded-md tw-px-2 focus-within:tw-bg-modifier-hover hover:tw-bg-modifier-hover"
            >
              <span className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2.5 tw-text-ui-medium tw-text-normal">
                <ProjectFolderIcon />
                <span className="tw-min-w-0 tw-truncate" title={project.name}>
                  {project.name}
                </span>
              </span>
              <span className="tw-sr-only group-focus-within:tw-not-sr-only group-hover:tw-not-sr-only">
                <button
                  type="button"
                  onClick={() => {
                    leaving.current = index;
                    onUnarchive(project);
                  }}
                  className="tw-h-7 tw-cursor-pointer tw-rounded-[5px] tw-border tw-border-solid tw-border-border !tw-bg-primary tw-px-2.5 tw-text-ui-small tw-text-normal tw-shadow-none"
                >
                  Unarchive
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
