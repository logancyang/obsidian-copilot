import type { Meta, StoryObj } from "@/lib/story";
import { Settings } from "lucide-react";
import * as React from "react";
import {
  AgentHomeReleaseUpdatePrompt,
  type AgentHomeReleaseUpdatePromptProps,
} from "./AgentHomeReleaseUpdatePrompt";

type StoryProps = AgentHomeReleaseUpdatePromptProps;

const meta = {
  title: "Release/Agent Home Update Banner",
  component: AgentHomeReleaseUpdatePrompt,
  args: {
    onDismiss: () => undefined,
    onOpen: () => undefined,
    version: "4.0.4",
    video: null,
  },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<StoryProps>;
export default meta;

function HomeFrame(props: Partial<StoryProps>): React.ReactElement {
  return (
    <div className="tw-relative tw-flex tw-h-96 tw-flex-col tw-overflow-hidden tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-2">
      <div className="tw-flex tw-flex-1 tw-flex-col tw-items-center tw-justify-center tw-gap-4">
        <div className="tw-text-ui-larger tw-text-normal">What shall we dig into?</div>
        <div className="tw-h-20 tw-w-full tw-rounded-md tw-border tw-border-solid tw-border-border" />
      </div>
      <div className="tw-h-32 tw-rounded-md tw-border tw-border-solid tw-border-border" />
      <AgentHomeReleaseUpdatePrompt {...(props as StoryProps)} />
    </div>
  );
}

export const LargeBottomBanner: StoryObj<StoryProps> = {
  render: HomeFrame,
};

export const WithDemoVideo: StoryObj<StoryProps> = {
  args: {
    version: "4.0.12",
    video: {
      thumbnailUrl:
        "https://github.com/user-attachments/assets/76f592d9-74ce-43cc-85f9-a8312fe16fc9",
      title: "OpenCode 2 in Your Vault: Obsidian Copilot 4.0.12",
      url: "https://www.youtube.com/shorts/IjjXVFNFO0k",
    },
  },
  render: HomeFrame,
};

function NewHomeFrame(props: Partial<StoryProps>): React.ReactElement {
  return (
    <div className="tw-relative tw-flex tw-size-full tw-flex-col tw-overflow-hidden">
      <div className="tw-mb-1 tw-ml-2 tw-mr-1.5 tw-mt-1.5 tw-flex tw-h-8 tw-items-center tw-justify-end">
        <span className="tw-flex tw-h-8 tw-w-7 tw-items-center tw-justify-center tw-text-muted">
          <Settings className="tw-size-4" />
        </span>
      </div>
      <div className="tw-flex tw-min-h-0 tw-flex-1 tw-items-center tw-justify-center tw-text-base tw-font-semibold tw-text-normal">
        What can I do for you?
      </div>
      <div className="tw-mx-2 tw-mb-2">
        <div className="tw-min-h-28 tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-3 tw-text-ui-small tw-text-muted">
          Ask anything • @ to add context • / for commands
        </div>
      </div>
      <AgentHomeReleaseUpdatePrompt {...(props as StoryProps)} />
    </div>
  );
}

export const OnNewCopilotHome: StoryObj<StoryProps> = {
  render: NewHomeFrame,
};
