import type { AgentChatViewProps } from "@/agentMode/ui/AgentChatView";
import type { Meta, StoryObj } from "@/lib/story";
import {
  ArchivedProjectsList,
  type ArchivedProjectsListProps,
} from "@/projects/ui/ArchivedProjectsList";
import React, { useEffect, useRef } from "react";

type Project = NonNullable<AgentChatViewProps["project"]>;

const ARCHIVED = [
  "Spring campaign",
  "Website redesign",
  "Q3 planning",
  "Quarterly planning for the European expansion and the partner program",
].map((name, index) => ({ id: `archived-${index}`, name, archivedAt: 4 - index }) as Project);

interface ArchivedProjectsStoryProps extends ArchivedProjectsListProps {
  focusRow?: number;
  typed?: string;
}

function ArchivedProjectsStory({ focusRow, typed, ...props }: ArchivedProjectsStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (focusRow !== undefined) root.querySelectorAll("button")[focusRow]?.focus();
    const field = root.querySelector("input");
    if (typed && field) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, typed);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }, [focusRow, typed]);
  return (
    <div ref={ref}>
      <ArchivedProjectsList {...props} />
    </div>
  );
}

const meta = {
  title: "Projects/Archived Projects Dialog",
  component: ArchivedProjectsStory,
  args: { projects: ARCHIVED, onUnarchive: () => {} },
  parameters: { gallery: { host: "modal", layout: "padded" } },
} satisfies Meta<ArchivedProjectsStoryProps>;
export default meta;

type Story = StoryObj<ArchivedProjectsStoryProps>;

export const Archived: Story = {};

export const UnarchiveFocused: Story = {
  args: { focusRow: 1 },
};

export const LongNameFocused: Story = {
  args: { focusRow: 3 },
};

export const Narrowed: Story = {
  args: { typed: "plan" },
};

export const NoResults: Story = {
  args: { typed: "offsite" },
};

export const NoneLeft: Story = {
  args: { projects: [] },
};
