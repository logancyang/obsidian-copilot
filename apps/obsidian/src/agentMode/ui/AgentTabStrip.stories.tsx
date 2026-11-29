import type { LiveChatTab } from "@/agentMode/session/types";
import { AgentTabStrip, type AgentIcon } from "@/agentMode/ui/AgentTabStrip";
import { SessionClientContext } from "@/agentMode/ui/hooks/useSessionSlice";
import { fakeSessionClient } from "@/agentMode/ui/testing/fakeSessionClient";
import { COCO, LEO, MAYA, NORA } from "@/agents/ui/testing/rosterFixtures";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import type { PickerAgent } from "@copilot/protocol/pickerCatalog";
import { Asterisk } from "lucide-react";
import React from "react";

type AgentTabStripProps = React.ComponentProps<typeof AgentTabStrip>;

interface StoryProps extends AgentTabStripProps {
  tabs: Array<Partial<LiveChatTab> & { label: string }>;
  activeIndex?: number;
}

const ICONS: Readonly<Record<string, AgentIcon>> = { claude: Asterisk };

const NO_TABS: StoryProps["tabs"] = [];

const FACES = new Map([COCO, LEO, MAYA, NORA].map((agent) => [agent.slug, agent.faceSrc]));

function faceOf(tab: LiveChatTab): string | undefined {
  return tab.agentSlug ? FACES.get(tab.agentSlug) : undefined;
}

function liveTabs(tabs: StoryProps["tabs"]): LiveChatTab[] {
  return tabs.map((tab, index) => ({
    liveChatId: `chat-${index}`,
    backendId: "claude",
    projectId: "__global__",
    status: "idle",
    needsAttention: false,
    agentSlug: null,
    askedAgentWaitsOn: null,
    ...tab,
  }));
}

const TabStripStory: React.FC<Partial<StoryProps>> = ({
  tabs = NO_TABS,
  activeIndex = 0,
  ...props
}) => {
  const client = React.useMemo(
    () =>
      fakeSessionClient(
        {},
        {
          tabs: liveTabs(tabs),
          pickerCatalog: {
            defaultAgent: "claude",
            agents: [{ id: "claude", displayName: "Claude" } as PickerAgent],
          },
        }
      ).client,
    [tabs]
  );
  return (
    <SessionClientContext.Provider value={client}>
      <TooltipProvider>
        <AgentTabStrip
          {...(props as AgentTabStripProps)}
          activeLiveChatId={`chat-${activeIndex}`}
          projectId="__global__"
          agentIcons={ICONS}
          onShow={() => {}}
          onOpenSidebar={() => {}}
        />
      </TooltipProvider>
    </SessionClientContext.Provider>
  );
};

const meta = {
  title: "Agent Mode/Tab Strip",
  component: TabStripStory,
  parameters: { gallery: { host: "leaf", layout: "padded" } },
} satisfies Meta<Partial<StoryProps>>;
export default meta;

export const SingleChat: StoryObj<Partial<StoryProps>> = {
  args: { tabs: [{ label: "Summarize the Q3 interview notes" }] },
};

export const EveryStatus: StoryObj<Partial<StoryProps>> = {
  args: {
    tabs: [
      { label: "Summarize the Q3 interview notes" },
      { label: "Refactor the reading list importer", status: "running" },
      { label: "Draft the release announcement", needsAttention: true },
      { label: "Clean up duplicate project notes", status: "error" },
      { label: "Plan the garden renovation" },
      { label: "Review the weekly template" },
    ],
  },
};

export const AgentAndCopilotChats: StoryObj<Partial<StoryProps>> = {
  args: {
    faceOf,
    tabs: [
      { label: "Launch video plan", agentSlug: "coco" },
      { label: "October books", agentSlug: "leo", status: "running" },
      { label: "What to cut from the launch video", agentSlug: "maya", needsAttention: true },
      { label: "Winter break schedule", agentSlug: "nora" },
      { label: "Release notes 4.0.21" },
    ],
  },
};

export const RunningAgentChat: StoryObj<Partial<StoryProps>> = {
  args: {
    faceOf,
    tabs: [
      { label: "October books", agentSlug: "leo", status: "running" },
      { label: "Release notes 4.0.21", status: "running" },
    ],
  },
};

export const WaitingAndDoneDots: StoryObj<Partial<StoryProps>> = {
  args: {
    faceOf,
    tabs: [
      { label: "Release notes 4.0.21" },
      {
        label: "October books",
        agentSlug: "coco",
        needsAttention: true,
        askedAgentWaitsOn: "question",
      },
      { label: "School pickup", agentSlug: "nora", needsAttention: true },
    ],
  },
};

export const DotOnOverflow: StoryObj<Partial<StoryProps>> = {
  args: {
    faceOf,
    tabs: [
      { label: "Launch video plan", agentSlug: "coco" },
      { label: "Release notes 4.0.21" },
      { label: "Winter break schedule", agentSlug: "nora" },
      {
        label: "October books",
        agentSlug: "coco",
        needsAttention: true,
        askedAgentWaitsOn: "question",
      },
      { label: "What to cut from the launch video", agentSlug: "maya", needsAttention: true },
    ],
  },
};
