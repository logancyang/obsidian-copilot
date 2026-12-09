import { AgentChatHeader } from "@/agentMode/ui/AgentChatHeader";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import { AgentProjectHeader } from "@/projects/ui/AgentProjectHeader";
import type { ProjectInfoPopoverProps } from "@/projects/ui/ProjectInfoPopover";
import { useApp } from "@/context";
import React from "react";

type AgentProjectHeaderProps = React.ComponentProps<typeof AgentProjectHeader>;

const noop = (): void => {};

const meta = {
  title: "Agent Mode/Project Header",
  component: AgentProjectHeader,
  args: { projectName: "Product research", onOpenHome: noop },
  parameters: { gallery: { host: "leaf", layout: "padded" } },
} satisfies Meta<AgentProjectHeaderProps>;
export default meta;

const ProjectHeaderInChatHeader: React.FC<Partial<AgentProjectHeaderProps>> = (args) => {
  const app = useApp();
  const projectName = args.projectName ?? "Product research";
  const project: ProjectInfoPopoverProps["project"] = {
    id: "product-research",
    name: projectName,
    systemPrompt: "",
    contextSource: {},
    created: 0,
    UsageTimestamps: 0,
  };
  return (
    <TooltipProvider>
      <AgentChatHeader
        breadcrumb={
          <AgentProjectHeader
            projectName={projectName}
            onOpenHome={noop}
            isProjectHome={args.isProjectHome}
            orphaned={args.orphaned}
            menu={{
              app,
              project,
              messages: [],
              showInfo: !args.isProjectHome,
              onOpenSettings: noop,
              onRevealFolder: noop,
            }}
          />
        }
        onLeaveBreadcrumb={noop}
        onOpenCopilotSearch={noop}
        onOpenSettings={noop}
        navigatorOpen={false}
        onToggleNavigator={noop}
      />
    </TooltipProvider>
  );
};

const renderInHeader: StoryObj<AgentProjectHeaderProps>["render"] = (args) => (
  <ProjectHeaderInChatHeader {...args} />
);

export const ProjectHome: StoryObj<AgentProjectHeaderProps> = {
  args: { isProjectHome: true },
  render: renderInHeader,
};

export const InChat: StoryObj<AgentProjectHeaderProps> = {
  render: renderInHeader,
};

export const LongNameInChat: StoryObj<AgentProjectHeaderProps> = {
  args: { projectName: "Comparative analysis of retrieval strategies across vault sizes" },
  render: renderInHeader,
};

export const Orphaned: StoryObj<AgentProjectHeaderProps> = {
  args: { orphaned: true },
  render: renderInHeader,
};
