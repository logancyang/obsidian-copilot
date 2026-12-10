import { CopilotHomeFrame } from "@/agentMode/ui/home/CopilotHomeFrame";
import { CopilotHomeStart } from "@/agentMode/ui/home/CopilotHomeStart";
import { CopilotHomeFaces } from "@/agents/agentMode/ui/CopilotHomeFaces";
import {
  COCO,
  FIVE_AGENTS,
  LEO,
  MAYA,
  THREE_AGENTS,
  TWELVE_AGENTS,
} from "@/agents/ui/testing/rosterFixtures";
import type { AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useRef } from "react";

type Teammate = NonNullable<AgentHomeTeammates["selected"]>;

interface HomeFacesStoryProps {
  agents: readonly Teammate[];
  selected: Teammate | null;
  defaultSlug: string | null;
  needsSetup: readonly string[];
  open: "none" | "face-menu" | "more-menu" | "face-focus";
  large?: boolean;
  chatsListed?: boolean;
}

const CLAUDE_NOT_SET_UP = { kind: "coding_agent", backendId: "claude" } as const;

function homeTeammates({
  agents,
  selected,
  defaultSlug,
  needsSetup,
}: HomeFacesStoryProps): AgentHomeTeammates {
  return {
    agents,
    selected,
    select: () => Promise.resolve(),
    switching: false,
    defaultSlug,
    needsSetup: new Map(needsSetup.map((slug) => [slug, CLAUDE_NOT_SET_UP])),
    gate: "full",
    newAgent: { emphasized: agents.length === 0, onClick: () => {} },
    openCreateDialog: () => {},
    getModels: () => ({ models: [], effortOptionsByModelKey: {}, initial: null }),
  };
}

function ComposerFixture({ name }: { name: string }) {
  return (
    <div className="tw-flex tw-min-h-28 tw-flex-col tw-justify-between tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-3 tw-text-ui-small">
      <div className="tw-truncate tw-text-muted">
        {`Ask ${name} anything • @ to add context • / for commands`}
      </div>
      <div className="tw-truncate tw-text-muted">Default (recommended) · high</div>
    </div>
  );
}

function HomeFacesStory(props: HomeFacesStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || props.open === "none") return;
    const opens = props.open;
    const openMenu = () => {
      const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="group"] button'));
      const target =
        opens === "more-menu"
          ? buttons.find((button) => button.textContent?.startsWith("+"))
          : buttons.find((button) => button.textContent === COCO.name);
      if (!target) return false;
      if (opens === "face-focus") {
        target.focus({ focusVisible: true } as FocusOptions);
        return true;
      }
      const face = (target.querySelector("img") ?? target).getBoundingClientRect();
      target.dispatchEvent(
        opens === "face-menu"
          ? new MouseEvent("contextmenu", {
              bubbles: true,
              button: 2,
              clientX: face.left + face.width / 2,
              clientY: face.top + face.height / 2,
            })
          : new PointerEvent("pointerdown", { bubbles: true, button: 0 })
      );
      return true;
    };
    if (openMenu()) return;
    const observer = new MutationObserver(() => {
      if (openMenu()) observer.disconnect();
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [props.open]);
  return (
    <TooltipProvider>
      <div ref={ref} className="tw-size-full">
        <CopilotHomeFrame showTopLine onOpenCopilotSearch={() => {}} onOpenSettings={() => {}}>
          <CopilotHomeStart
            greeting={props.agents.length === 0}
            list={props.chatsListed && <div className="tw-flex-1" />}
          >
            <CopilotHomeFaces
              teammates={homeTeammates(props)}
              store={undefined}
              openProfile={() => {}}
              locked={undefined}
              large={props.large}
              chatsListed={!!props.chatsListed}
            />
          </CopilotHomeStart>
          <div className="tw-p-2">
            <ComposerFixture name={props.selected?.name ?? "Copilot"} />
          </div>
        </CopilotHomeFrame>
      </div>
    </TooltipProvider>
  );
}

const meta = {
  title: "Copilot Teammates/Copilot Home Faces",
  component: HomeFacesStory,
  args: { agents: [], selected: null, defaultSlug: null, needsSetup: [], open: "none" },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<HomeFacesStoryProps>;
export default meta;

type Story = StoryObj<HomeFacesStoryProps>;

export const NewUserWithoutTeammates: Story = {};

export const NoTeammatesWithChatsListed: Story = {
  args: { chatsListed: true },
};

export const WithTeammates: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA },
};

export const LargeRowWhenEveryChatIsArchived: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA, large: true },
};

export const FiveTeammates: Story = {
  args: { agents: FIVE_AGENTS, selected: MAYA },
};

export const MoreTeammatesThanFit: Story = {
  args: { agents: TWELVE_AGENTS, selected: MAYA },
};

export const MoreMenuOpen: Story = {
  args: { agents: TWELVE_AGENTS, selected: MAYA, open: "more-menu" },
};

export const FaceMenuOnRightClick: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA, defaultSlug: MAYA.slug, open: "face-menu" },
};

export const FaceMenuOnDefaultTeammate: Story = {
  args: { agents: [COCO, MAYA], selected: COCO, defaultSlug: COCO.slug, open: "face-menu" },
};

export const KeyboardFocusOnFace: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA, open: "face-focus" },
};

export const TeammateThatCannotChat: Story = {
  args: { agents: THREE_AGENTS, selected: COCO, needsSetup: [LEO.slug] },
};

export const NoTeammateCanChat: Story = {
  args: {
    agents: THREE_AGENTS,
    selected: null,
    needsSetup: THREE_AGENTS.map((agent) => agent.slug),
  },
};
