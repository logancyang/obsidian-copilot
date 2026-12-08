import { AgentIdentityCard, type AgentIdentityCardProps } from "@/agents/ui/AgentIdentityCard";
import { COCO, LONG_NAMED_AGENT, MAYA } from "@/agents/ui/testing/rosterFixtures";
import type { Meta, StoryObj } from "@/lib/story";

const meta = {
  title: "Copilot Teammates/Identity Card",
  component: AgentIdentityCard,
  args: { agent: COCO, chatLabel: "Launch post" },
  parameters: { gallery: { host: "popover", layout: "padded" } },
} satisfies Meta<AgentIdentityCardProps>;
export default meta;

export const AgentChat: StoryObj<AgentIdentityCardProps> = {};

export const LongNameAndTitle: StoryObj<AgentIdentityCardProps> = {
  args: {
    agent: {
      ...LONG_NAMED_AGENT,
      name: "Nora · Family & School Logistics Coordinator for the Whole Household",
    },
    chatLabel: "Spring break pickups and the permission slips still missing",
  },
};

export const NoTitle: StoryObj<AgentIdentityCardProps> = {
  args: {
    agent: {
      ...MAYA,
      title: "",
      instruction:
        "Pressure-test product plans before they ship. Ask what would make the plan fail.",
    },
  },
};
