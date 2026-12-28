import { AgentChatHeader, type AgentChatHeaderProps } from "@/agentMode/ui/AgentChatHeader";
import type { Meta, StoryObj } from "@/lib/story";

const noop = (): void => {};

const meta = {
  title: "Agent Mode/Chat Header",
  component: AgentChatHeader,
  args: {
    onOpenCopilotSearch: noop,
    onOpenSettings: noop,
  },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<AgentChatHeaderProps>;
export default meta;

export const CopilotChat: StoryObj<AgentChatHeaderProps> = {};
