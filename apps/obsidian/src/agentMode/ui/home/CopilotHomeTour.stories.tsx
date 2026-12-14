import home, {
  TwoNeedYou,
  NothingNeedsYou,
  EveryChatArchived,
} from "@/agentMode/ui/home/CopilotHomeChats.stories";
import type { Meta, StoryObj } from "@/lib/story";
import type React from "react";

type Props = React.ComponentProps<typeof home.component>;

const meta = {
  ...home,
  title: "Agent Mode/Copilot Home/Tour",
} satisfies Meta<Props>;
export default meta;

export const FullHome: StoryObj<Props> = { args: TwoNeedYou.args };
export const RecentOnly: StoryObj<Props> = { args: NothingNeedsYou.args };
export const FirstChat: StoryObj<Props> = { args: { teammates: false } };
export const Loading: StoryObj<Props> = { args: { loading: true, teammates: false } };
export const ArchivedOnly: StoryObj<Props> = { args: EveryChatArchived.args };
export const PlusRequired: StoryObj<Props> = { args: { locked: true, teammates: false } };
