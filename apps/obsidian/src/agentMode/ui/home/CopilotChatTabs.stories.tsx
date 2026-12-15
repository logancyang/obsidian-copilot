import {
  CopilotChatTabs,
  type CopilotChatTabItem,
  type CopilotChatTabsProps,
} from "@/agentMode/ui/home/CopilotChatTabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import { cn } from "@/lib/utils";
import React, { useState } from "react";

function face(backdrop: string, shirt: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${backdrop}"/>` +
    `<circle cx="32" cy="25" r="12" fill="#f0d2b4"/><path d="M8 64c0-14 11-23 24-23s24 9 24 23z" fill="${shirt}"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const COCO = { name: "Coco", title: "Writes launch posts", faceSrc: face("#0f766e", "#d97757") };
const MAYA = { name: "Maya", title: "Research partner", faceSrc: face("#4a3433", "#b5675a") };

const PRICING: CopilotChatTabItem = {
  key: "pricing",
  title: "Pricing page copy",
  status: "idle",
  active: true,
  backendId: "claude",
  teammate: COCO,
};
const SOURCES: CopilotChatTabItem = {
  key: "sources",
  title: "Sources for the pricing study",
  status: "running",
  active: false,
  backendId: "claude",
  teammate: MAYA,
};
const LAUNCH: CopilotChatTabItem = {
  key: "launch",
  title: "Launch post for the annual plan",
  status: "waiting",
  active: false,
  backendId: "codex",
};
const REVIEW: CopilotChatTabItem = {
  key: "review",
  title: "Weekly review template",
  status: "unread",
  active: false,
  backendId: "opencode",
};

interface TabStripStoryProps extends Pick<CopilotChatTabsProps, "tabs"> {
  inChat: boolean;
  narrow?: boolean;
}

function TabStrip({ tabs: initial, inChat, narrow }: TabStripStoryProps) {
  const [tabs, setTabs] = useState(initial);
  return (
    <TooltipProvider>
      <div className={cn("tw-flex tw-h-full tw-flex-col", narrow ? "tw-w-[400px]" : "tw-w-full")}>
        <CopilotChatTabs
          tabs={tabs}
          onSelect={(key) => setTabs(tabs.map((tab) => ({ ...tab, active: tab.key === key })))}
          onClose={(key) => setTabs(tabs.filter((tab) => tab.key !== key))}
          onRename={(key, title) =>
            setTabs(tabs.map((tab) => (tab.key === key ? { ...tab, title } : tab)))
          }
          onNewChat={inChat ? () => undefined : undefined}
        />
      </div>
    </TooltipProvider>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home/Chat tabs",
  component: TabStrip,
  args: { tabs: [PRICING, SOURCES, LAUNCH, REVIEW], inChat: true },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<TabStripStoryProps>;
export default meta;

type Story = StoryObj<TabStripStoryProps>;

export const InAChatWithStatus: Story = {};

export const OneTab: Story = {
  args: { tabs: [PRICING] },
};

export const OnTheHome: Story = {
  args: { tabs: [{ ...PRICING, active: false }, SOURCES], inChat: false },
};

export const ManyTabs: Story = {
  args: {
    tabs: [
      PRICING,
      SOURCES,
      LAUNCH,
      REVIEW,
      { ...REVIEW, key: "offsite", title: "Plan the offsite agenda", status: "idle" },
      { ...SOURCES, key: "kyoto", title: "Plan the Kyoto trip", status: "idle" },
    ],
  },
};

export const OverflowWithDot: Story = {
  args: {
    narrow: true,
    tabs: [
      { ...PRICING, active: false },
      { ...SOURCES, status: "idle" },
      LAUNCH,
      REVIEW,
      { ...PRICING, key: "offsite", title: "Plan the offsite agenda" },
    ],
  },
};
