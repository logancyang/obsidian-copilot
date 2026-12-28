import type { TurnFileChange } from "@/agentMode/session/types";
import type { Meta, StoryObj } from "@/lib/story";
import { cn } from "@/lib/utils";
import {
  LinkedSection,
  ProjectFolderSection,
  type LinkedProjectRow,
  type ProjectTreeNode,
} from "@/projects/ui/ProjectFilesView";
import {
  ChatProjectMenu,
  ChatProjectTrigger,
  HomeProjectTrigger,
  ProjectInfoPanel,
} from "@/projects/ui/ProjectInfoPopover";
import React, { useEffect, useRef, useState } from "react";

const ROOT = "copilot/projects/Fall launch";

function file(path: string): ProjectTreeNode {
  return { kind: "file", path: `${ROOT}/${path}`, name: path.split("/").pop() ?? path };
}

function folder(path: string): ProjectTreeNode {
  return { kind: "folder", path: `${ROOT}/${path}`, name: path, children: null };
}

function change(
  path: string,
  status: TurnFileChange["status"],
  additions: number,
  deletions: number
): TurnFileChange {
  return { path, status, before: null, after: null, additions, deletions };
}

const CHANGES: TurnFileChange[] = [
  change(`${ROOT}/Pricing page.md`, "modified", 12, 8),
  change(`${ROOT}/Announcement.md`, "modified", 4, 1),
  change(`${ROOT}/Tagline options.md`, "created", 18, 0),
];

const TREE: ProjectTreeNode[] = [
  folder("sources"),
  folder("video"),
  file("AGENTS.md"),
  file("Announcement.md"),
  file("Pricing page.md"),
];

const MANY_FILES: ProjectTreeNode[] = [
  ...TREE,
  ...Array.from({ length: 40 }, (_, i) => file(`Weekly update ${i + 1}.md`)),
];

const LINKED: LinkedProjectRow[] = [
  {
    pattern: "Interviews",
    node: { kind: "folder", path: "Interviews", name: "Interviews", children: null },
    parent: "",
    missing: false,
  },
];

const noop = (): void => {};

interface ChatProjectMenuStoryProps {
  projectName: string;
  changes: TurnFileChange[];
  nodes: ProjectTreeNode[];
  open: "none" | "list" | "link-context";
  place: "chat" | "home";
}

function openState(root: HTMLElement, open: ChatProjectMenuStoryProps["open"]): boolean {
  const doc = root.ownerDocument;
  const button = root.querySelector<HTMLButtonElement>("[aria-haspopup='dialog']");
  if (!button) return false;
  if (button.getAttribute("aria-expanded") !== "true") {
    button.click();
    return false;
  }
  if (open === "list") return true;
  const link = [...doc.querySelectorAll<HTMLButtonElement>("[role='dialog'] button")].find(
    (candidate) => candidate.textContent === "Link context"
  );
  link?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
  return Boolean(link);
}

function ChatProjectMenuStory({
  projectName,
  changes,
  nodes,
  open,
  place,
}: ChatProjectMenuStoryProps) {
  const [pane, setPane] = useState<HTMLDivElement | null>(null);
  const [line, setLine] = useState<HTMLDivElement | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || !pane || open === "none") return;
    if (openState(root, open)) return;
    const observer = new MutationObserver(() => {
      if (openState(root, open)) observer.disconnect();
    });
    observer.observe(root.ownerDocument.body, { childList: true, subtree: true, attributes: true });
    return () => observer.disconnect();
  }, [open, pane]);
  const handlers = { onOpenFile: noop, onShowFileMenu: noop, onDragFile: noop };
  const sections = (
    <>
      <ProjectFolderSection nodes={nodes} onToggleFolder={noop} {...handlers} />
      <LinkedSection
        onLink={noop}
        rows={LINKED}
        matches={[]}
        urls={[]}
        onUnlink={noop}
        onOpenUrl={noop}
        onUnlinkUrl={noop}
        onToggleFolder={noop}
        {...handlers}
      />
    </>
  );
  return (
    <div ref={setPane} className="tw-flex tw-size-full tw-flex-col tw-justify-end tw-bg-primary">
      <div ref={ref} className="tw-flex tw-items-center tw-p-1">
        <div
          ref={setLine}
          className={cn(
            "tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-1",
            place === "home" ? "tw-mx-1 tw-justify-end" : "tw-ml-1"
          )}
        >
          <ChatProjectMenu
            projectName={projectName}
            trigger={
              place === "home" ? (
                <HomeProjectTrigger />
              ) : (
                <ChatProjectTrigger projectName={projectName} changedFileCount={changes.length} />
              )
            }
            container={pane}
            span={place === "home" ? line : undefined}
            onOpenSettings={noop}
            onRevealFolder={noop}
          >
            {() =>
              place === "home" ? (
                sections
              ) : (
                <ProjectInfoPanel changes={changes} onOpenFile={noop}>
                  {sections}
                </ProjectInfoPanel>
              )
            }
          </ChatProjectMenu>
        </div>
      </div>
      <div className="tw-mx-2 tw-mb-2 tw-flex tw-min-h-[78px] tw-flex-col tw-justify-between tw-rounded-md tw-border tw-border-solid tw-border-border tw-p-3 tw-text-ui-small tw-text-muted">
        <div className="tw-truncate">Ask Coco anything • @ to add context • / for commands</div>
        <div className="tw-truncate">Default (recommended) · high</div>
      </div>
    </div>
  );
}

const meta = {
  title: "Projects/Chat Project List",
  component: ChatProjectMenuStory,
  args: { projectName: "Fall launch", changes: CHANGES, nodes: TREE, open: "none", place: "chat" },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<ChatProjectMenuStoryProps>;
export default meta;

type Story = StoryObj<ChatProjectMenuStoryProps>;

export const Closed: Story = {};

export const NothingChanged: Story = {
  args: { changes: [], open: "list" },
};

export const SameNamedChanges: Story = {
  args: {
    changes: [...CHANGES, change(`${ROOT}/video/Announcement.md`, "created", 6, 0)],
    open: "list",
  },
};

export const ListOpen: Story = {
  args: { open: "list" },
};

export const ManyFiles: Story = {
  args: { nodes: MANY_FILES, open: "list" },
};

export const LinkContextOpen: Story = {
  args: { open: "link-context" },
};

export const LongProjectName: Story = {
  args: {
    projectName: "Quarterly planning for the European expansion and the partner program",
    open: "list",
  },
};

export const HomeClosed: Story = {
  args: { place: "home" },
};

export const HomeListOpen: Story = {
  args: { place: "home", open: "list" },
};

export const HomeManyFiles: Story = {
  args: { place: "home", nodes: MANY_FILES, open: "list" },
};

export const HomeLinkContextOpen: Story = {
  args: { place: "home", open: "link-context" },
};
