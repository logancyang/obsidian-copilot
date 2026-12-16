import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import { CopilotHomeFrame, CopilotHomeLayout } from "@/agentMode/ui/home/CopilotHomeFrame";
import { HomeComposerFixture, LandingFixture } from "@/agentMode/ui/testing/homeLine";
import { homeHeader } from "@/agentMode/ui/testing/homeTopRow";
import type { Meta, StoryObj } from "@/lib/story";
import { ProjectPicker } from "@/projects/ui/ProjectPicker";
import { ChevronDown } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";

type Project = NonNullable<AgentChatViewProps["project"]>;

function project(id: string, name: string): Project {
  return { id, name } as Project;
}

const PROJECTS = [
  project("fall-launch", "Fall launch"),
  project("kyoto", "Trip to Kyoto"),
  project("reading", "Reading notes"),
];

const ARCHIVED_PROJECTS = [project("spring", "Spring campaign")];

const LONG_PROJECT = project(
  "long",
  "Quarterly planning for the European expansion and the partner program"
);

interface ProjectPickerStoryProps {
  projects: readonly Project[];
  archivedProjects: readonly Project[];
  projectId: string;
  teammateName: string;
  open: "none" | "menu" | "new-project" | "more-actions";
}

function openState(root: HTMLElement, open: ProjectPickerStoryProps["open"]): boolean {
  const doc = root.ownerDocument;
  const button = root.querySelector<HTMLButtonElement>("[aria-haspopup='menu']");
  if (!button) return false;
  if (button.getAttribute("aria-expanded") !== "true") {
    button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    return false;
  }
  if (open === "menu") return true;
  if (open === "new-project") {
    const item = [...doc.querySelectorAll<HTMLElement>("[role='menuitem']")].find(
      (row) => row.textContent === "New project"
    );
    item?.click();
    return Boolean(item);
  }
  const actions = doc.querySelectorAll<HTMLElement>("[aria-label='More actions']")[1];
  actions?.click();
  return Boolean(actions);
}

function TeammateButtonFixture({ name }: { name: string }) {
  return (
    <button
      type="button"
      className="clickable-icon -tw-ml-1 tw-flex tw-h-7 tw-w-auto tw-shrink-0 tw-items-center tw-gap-1.5 tw-rounded-[6px] tw-px-1.5 tw-py-0 tw-text-ui-small tw-font-normal tw-text-muted tw-opacity-100 tw-shadow-none"
    >
      <span className="tw-size-5 tw-shrink-0 tw-rounded-full tw-bg-interactive-accent" />
      <span className="tw-whitespace-nowrap tw-font-semibold tw-text-normal">{name}</span>
      <ChevronDown className="tw-size-3 tw-shrink-0" />
    </button>
  );
}

function ProjectPickerStory(props: ProjectPickerStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [projectId, setProjectId] = useState(props.projectId);
  useEffect(() => {
    const root = ref.current;
    if (!root || props.open === "none") return;
    if (openState(root, props.open)) return;
    const observer = new MutationObserver(() => {
      if (openState(root, props.open)) observer.disconnect();
    });
    observer.observe(root.ownerDocument.body, { childList: true, subtree: true, attributes: true });
    return () => observer.disconnect();
  }, [props.open]);
  const name = props.projects.find((candidate) => candidate.id === projectId)?.name;
  return (
    <div ref={ref} className="tw-size-full">
      <CopilotHomeFrame header={homeHeader()}>
        <LandingFixture>
          <CopilotHomeLayout
            centered
            who={
              <>
                <TeammateButtonFixture name={props.teammateName} />
                <ProjectPicker
                  projects={props.projects}
                  archivedProjects={props.archivedProjects}
                  projectId={projectId}
                  onPick={(picked) => setProjectId(picked ?? "__global__")}
                  focusInput={() => {}}
                  container={null}
                  onViewArchived={() => {}}
                />
              </>
            }
            input={
              <HomeComposerFixture
                text={`Ask ${props.teammateName} anything${name ? ` in ${name}` : ""} • @ to add context • / for commands`}
              />
            }
            below={null}
          />
        </LandingFixture>
      </CopilotHomeFrame>
    </div>
  );
}

const meta = {
  title: "Projects/Project Picker",
  component: ProjectPickerStory,
  args: {
    projects: PROJECTS,
    archivedProjects: [],
    projectId: "__global__",
    teammateName: "Maya",
    open: "none",
  },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<ProjectPickerStoryProps>;
export default meta;

type Story = StoryObj<ProjectPickerStoryProps>;

export const NoProject: Story = {};

export const ProjectPicked: Story = {
  args: { projectId: "fall-launch" },
};

export const MenuOpen: Story = {
  args: { projectId: "fall-launch", open: "menu" },
};

export const MenuWithViewArchived: Story = {
  args: { archivedProjects: ARCHIVED_PROJECTS, open: "menu" },
};

const MANY_PROJECTS = Array.from({ length: 20 }, (_, index) =>
  project(`project-${index + 1}`, `Project ${index + 1}`)
);

export const ManyProjectsMenu: Story = {
  args: {
    projects: MANY_PROJECTS,
    archivedProjects: ARCHIVED_PROJECTS,
    projectId: "project-1",
    open: "menu",
  },
};

export const NoProjectsYet: Story = {
  args: { projects: [], open: "menu" },
};

export const NewProject: Story = {
  args: { projectId: "fall-launch", open: "new-project" },
};

export const MoreActions: Story = {
  args: { projectId: "fall-launch", open: "more-actions" },
};

export const LongNames: Story = {
  args: {
    projects: [...PROJECTS, LONG_PROJECT],
    projectId: "long",
    teammateName: "Maximiliana Rosencrantz-Featherstonehaugh",
  },
};

export const LongNamesMenu: Story = {
  args: {
    projects: [...PROJECTS, LONG_PROJECT],
    projectId: "long",
    teammateName: "Maximiliana Rosencrantz-Featherstonehaugh",
    open: "menu",
  },
};
