import { CopilotHomeFrame, CopilotHomeGreeting } from "@/agentMode/ui/home/CopilotHomeFrame";
import { ProjectButtonFixture } from "@/agentMode/ui/testing/homeLine";
import { TeammatePicker } from "@/agents/agentMode/ui/TeammatePicker";
import {
  COCO,
  FIVE_AGENTS,
  LEO,
  LONG_NAMED_AGENT,
  MAYA,
  THREE_AGENTS,
  TWELVE_AGENTS,
} from "@/agents/ui/testing/rosterFixtures";
import type { AgentHomeTeammates } from "@/agents/ui/useAgentHomeSelection";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useRef } from "react";
import { HOME_TOP_ROW } from "@/agentMode/ui/testing/homeTopRow";

type Teammate = NonNullable<AgentHomeTeammates["selected"]>;

interface TeammatePickerStoryProps {
  agents: readonly Teammate[];
  selected: Teammate | null;
  needsSetup: readonly string[];
  licenseLocked: boolean;
  open: "none" | "menu" | "more-actions" | "default-more-actions" | "button-focus" | "row-focus";
}

const CLAUDE_NOT_SET_UP = { kind: "coding_agent", backendId: "claude" } as const;

function homeTeammates({
  agents,
  selected,
  needsSetup,
}: TeammatePickerStoryProps): AgentHomeTeammates {
  return {
    agents,
    selected,
    select: () => Promise.resolve(),
    switching: false,
    defaultSlug: selected?.slug ?? null,
    loaded: true,
    needsSetup: new Map(needsSetup.map((slug) => [slug, CLAUDE_NOT_SET_UP])),
    gate: "full",
    newAgent: { onClick: () => {} },
    openCreateDialog: () => {},
    getModels: () => ({ models: [], effortOptionsByModelKey: {}, initial: null }),
  };
}

function ComposerFixture({ name }: { name: string }) {
  return (
    <div className="tw-flex tw-min-h-[78px] tw-flex-col tw-justify-between tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-3 tw-text-ui-small">
      <div className="tw-truncate tw-text-muted">{`Ask ${name} anything • @ to add context`}</div>
      <div className="tw-truncate tw-text-muted">Default (recommended) · high</div>
    </div>
  );
}

function openState(root: HTMLElement, open: TeammatePickerStoryProps["open"]): boolean {
  const doc = root.ownerDocument;
  const button = root.querySelector<HTMLButtonElement>("[aria-haspopup='menu']");
  if (!button) return false;
  if (open === "button-focus") {
    button.focus({ focusVisible: true } as FocusOptions);
    return true;
  }
  if (button.getAttribute("aria-expanded") !== "true") {
    if (open === "row-focus") {
      button.focus();
      button.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    } else {
      button.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    }
    return false;
  }
  if (open !== "more-actions" && open !== "default-more-actions") return true;
  const actions = doc.querySelectorAll<HTMLElement>("[aria-label='More actions']")[
    open === "default-more-actions" ? 1 : 0
  ];
  if (!actions) return false;
  actions.click();
  return true;
}

function TeammatePickerStory(props: TeammatePickerStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || props.open === "none") return;
    if (openState(root, props.open)) return;
    const observer = new MutationObserver(() => {
      if (openState(root, props.open)) observer.disconnect();
    });
    observer.observe(root.ownerDocument.body, { childList: true, subtree: true, attributes: true });
    return () => observer.disconnect();
  }, [props.open]);
  const teammates = homeTeammates(props);
  const named = props.licenseLocked ? null : props.selected;
  return (
    <>
      <div ref={ref} className="tw-size-full">
        <CopilotHomeFrame showTopLine onOpenSettings={() => {}} {...HOME_TOP_ROW}>
          <CopilotHomeGreeting />
          <div className="tw-mt-1 tw-flex tw-h-11 tw-shrink-0 tw-items-center tw-gap-1.5 tw-pl-3 tw-pr-2 tw-pt-1">
            <TeammatePicker
              teammates={teammates}
              store={undefined}
              openProfile={() => {}}
              locked={props.licenseLocked ? { onOpen: () => {} } : undefined}
              teammateTitle={(teammate) => teammate.title}
              focusInput={() => {}}
              container={null}
            />
            <ProjectButtonFixture />
          </div>
          <div className="tw-mx-2 tw-mb-2">
            <ComposerFixture name={named?.name ?? "Copilot"} />
          </div>
        </CopilotHomeFrame>
      </div>
    </>
  );
}

const meta = {
  title: "Copilot Teammates/Teammate Picker",
  component: TeammatePickerStory,
  args: { agents: [], selected: null, needsSetup: [], licenseLocked: false, open: "none" },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<TeammatePickerStoryProps>;
export default meta;

type Story = StoryObj<TeammatePickerStoryProps>;

export const NoTeammates: Story = {};

export const WithTeammates: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA },
};

export const MenuOpen: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA, open: "menu" },
};

export const MenuWithFiveTeammates: Story = {
  args: { agents: FIVE_AGENTS, selected: MAYA, open: "menu" },
};

export const MenuScrollsWhenTeammatesDoNotFit: Story = {
  args: { agents: TWELVE_AGENTS, selected: MAYA, open: "menu" },
};

export const MoreActions: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA, open: "more-actions" },
};

export const MoreActionsOnDefaultTeammate: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA, open: "default-more-actions" },
};

export const TeammateThatCannotChat: Story = {
  args: { agents: THREE_AGENTS, selected: COCO, needsSetup: [LEO.slug], open: "menu" },
};

export const LicenseNoLongerIncludesTeammates: Story = {
  args: { agents: THREE_AGENTS, selected: COCO, licenseLocked: true, open: "menu" },
};

export const LongNames: Story = {
  args: { agents: [LONG_NAMED_AGENT, MAYA], selected: LONG_NAMED_AGENT },
};

export const LongNamesMenu: Story = {
  args: { agents: [LONG_NAMED_AGENT, MAYA], selected: LONG_NAMED_AGENT, open: "menu" },
};

export const KeyboardFocusOnButton: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA, open: "button-focus" },
};

export const KeyboardFocusOnMenuRow: Story = {
  args: { agents: [COCO, MAYA], selected: MAYA, open: "row-focus" },
};
