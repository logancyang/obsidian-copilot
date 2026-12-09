import { AgentChatHeader, type AgentChatHeaderProps } from "@/agentMode/ui/AgentChatHeader";
import type { Meta, StoryObj } from "@/lib/story";

const noop = (): void => {};

const meta = {
  title: "Agent Mode/Chat Header",
  component: AgentChatHeader,
  args: { onOpenSettings: noop, navigatorOpen: false, onToggleNavigator: noop },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<AgentChatHeaderProps>;
export default meta;

export const CopilotChat: StoryObj<AgentChatHeaderProps> = {};

export const CopilotSearchAvailable: StoryObj<AgentChatHeaderProps> = {
  args: { onOpenCopilotSearch: noop },
};

export const NavigatorOpen: StoryObj<AgentChatHeaderProps> = {
  args: { navigatorOpen: true },
};

export const ChatNeedsYou: StoryObj<AgentChatHeaderProps> = {
  args: { navigatorDot: true },
};
