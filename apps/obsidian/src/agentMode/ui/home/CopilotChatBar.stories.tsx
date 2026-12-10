import { CopilotChatBar, type CopilotChatBarProps } from "@/agentMode/ui/home/CopilotChatBar";
import type { Meta, StoryObj } from "@/lib/story";
import React from "react";

const COCO_FACE =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#0f766e"/>` +
  `<circle cx="32" cy="25" r="12" fill="#f0d2b4"/><path d="M8 64c0-14 11-23 24-23s24 9 24 23z" fill="#d97757"/></svg>`;
const COCO = {
  name: "Coco",
  title: "Writes launch posts and the newsletter",
  faceSrc: `data:image/svg+xml,${encodeURIComponent(COCO_FACE)}`,
};

function ChatStory(props: CopilotChatBarProps) {
  return (
    <div className="tw-relative tw-flex tw-size-full tw-flex-col">
      <CopilotChatBar {...props} />
      <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-gap-3 tw-p-2 tw-text-ui-small">
        <div className="tw-self-end tw-rounded-md tw-bg-secondary-alt tw-px-3 tw-py-2 tw-text-normal">
          Tighten the pricing page copy
        </div>
        <div className="tw-text-normal">
          Two headlines to pick from. I&apos;d go with the second: lead with the annual plan and
          move the comparison table below the fold.
        </div>
      </div>
    </div>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home/Chat top bar",
  component: ChatStory,
  args: {
    title: "Pricing page copy",
    backendId: "claude",
    teammate: COCO,
    onBack: () => undefined,
    onOpenProfile: () => undefined,
  },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<CopilotChatBarProps>;
export default meta;

type Story = StoryObj<CopilotChatBarProps>;

export const CopilotChat: Story = {
  args: { title: "Weekly review template", teammate: undefined },
};

export const TeammateChat: Story = {};

export const LongTitle: Story = {
  args: {
    title: "Compare the three pricing page drafts and pick the headline for the annual plan",
  },
};
