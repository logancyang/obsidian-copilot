import { AgentChatControls } from "@/agentMode/ui/AgentChatControls";
import { CopilotChatBar } from "@/agentMode/ui/home/CopilotChatBar";
import { CopilotHomeFrame, CopilotHomeLayout } from "@/agentMode/ui/home/CopilotHomeFrame";
import { LandingFixture, ProjectButtonFixture } from "@/agentMode/ui/testing/homeLine";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";
import { homeHeader } from "@/agentMode/ui/testing/homeTopRow";

interface FrameStoryProps {
  draft: string | null;
  chat: boolean;
  project?: { id: string; name: string };
}

function ComposerFixture({ draft, project }: Pick<FrameStoryProps, "draft" | "project">) {
  return (
    <div className="tw-flex tw-min-h-28 tw-flex-col tw-justify-between tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-3 tw-text-ui-small">
      <div className={draft ? "tw-text-normal" : "tw-truncate tw-text-muted"}>
        {draft ??
          `Ask anything${project ? ` in ${project.name}` : ""} • @ to add context • / for commands`}
      </div>
      <div className="tw-truncate tw-text-muted">Default (recommended) · high</div>
    </div>
  );
}

function ChatFixture() {
  return (
    <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-gap-3 tw-overflow-y-auto tw-p-2 tw-text-ui-small">
      <div className="tw-self-end tw-rounded-md tw-bg-secondary-alt tw-px-3 tw-py-2 tw-text-normal">
        Summarize what I wrote about the Q4 roadmap this week.
      </div>
      <div className="tw-text-normal">
        You wrote three notes on the Q4 roadmap. The launch date moved to November 18, the
        onboarding rework is cut, and the pricing page needs a second review.
      </div>
    </div>
  );
}

function FrameStory({ draft, chat, project }: FrameStoryProps) {
  return (
    <TooltipProvider>
      <div className="tw-size-full">
        <CopilotHomeFrame header={!chat && homeHeader()}>
          {chat ? (
            <>
              <CopilotChatBar
                title="Q4 roadmap"
                backendId="claude"
                teammate={undefined}
                onBack={() => undefined}
                onOpenProfile={() => undefined}
                needYouCount={0}
                othersRunning={false}
                chats={() => "No other chats"}
              />
              <ChatFixture />
              <AgentChatControls onRenameChat={() => undefined} onShutDownChat={() => undefined} />
              <div className="tw-mx-2 tw-mb-2">
                <ComposerFixture draft={draft} />
              </div>
            </>
          ) : (
            <LandingFixture>
              <CopilotHomeLayout
                centered
                project={project}
                who={<ProjectButtonFixture name={project?.name} />}
                input={<ComposerFixture draft={draft} project={project} />}
                below={null}
              />
            </LandingFixture>
          )}
        </CopilotHomeFrame>
      </div>
    </TooltipProvider>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home",
  component: FrameStory,
  args: {
    draft: null,
    chat: false,
  },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<FrameStoryProps>;
export default meta;

type Story = StoryObj<FrameStoryProps>;

export const NewUserHome: Story = {};

export const HomeWithDraft: Story = {
  args: { draft: "Plan the launch checklist from my meeting notes" },
};

export const ProjectHome: Story = {
  args: { project: { id: "kitchen", name: "Kitchen renovation" } },
};

export const ChatOnNewHome: Story = {
  args: { chat: true },
};
