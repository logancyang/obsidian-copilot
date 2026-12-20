import { AgentMarkdownText } from "@/agentMode/ui/AgentMarkdownText";
import { AgentMessageActions } from "@/agentMode/ui/AgentMessageActions";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useApp } from "@/context";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";

type AgentMessageActionsProps = React.ComponentProps<typeof AgentMessageActions>;

const REPLY =
  "The trip note lists three hotels. The one near the station has the lowest price and free cancellation.";

const meta = {
  title: "Agent Mode/Agent Message Actions",
  component: AgentMessageActions,
  parameters: { gallery: { host: "leaf", layout: "padded" } },
} satisfies Meta<AgentMessageActionsProps>;
export default meta;

const ReplyDemo: React.FC<{
  canContinue: boolean;
  modelAttribution?: React.ComponentProps<typeof AgentMessageActions>["modelAttribution"];
}> = ({ canContinue, modelAttribution }) => {
  const app = useApp();
  return (
    <TooltipProvider>
      <div className="tw-group tw-flex tw-flex-col tw-gap-1">
        <AgentMarkdownText text={REPLY} app={app} />
        <AgentMessageActions
          text={REPLY}
          app={app}
          durationMs={12_000}
          timestampMs={new Date(2026, 10, 11, 10, 2, 11).getTime()}
          modelAttribution={modelAttribution}
          onContinue={canContinue ? () => {} : undefined}
        />
      </div>
    </TooltipProvider>
  );
};

export const IdleChat: StoryObj<AgentMessageActionsProps> = {
  render: () => <ReplyDemo canContinue />,
};

export const WithModelAttribution: StoryObj<AgentMessageActionsProps> = {
  render: () => (
    <ReplyDemo
      canContinue
      modelAttribution={{
        baseModelId: "sonnet",
        displayName: "Sonnet 4.5",
        effort: "high",
      }}
    />
  ),
};

export const ChatGenerating: StoryObj<AgentMessageActionsProps> = {
  render: () => <ReplyDemo canContinue={false} />,
};
