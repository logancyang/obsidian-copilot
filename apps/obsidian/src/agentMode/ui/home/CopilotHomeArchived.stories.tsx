import { CopilotHomeArchived, type ArchivedProject } from "@/agentMode/ui/home/CopilotHomeArchived";
import { CopilotHomeChats } from "@/agentMode/ui/home/CopilotHomeChats";
import { CopilotHomeFrame, CopilotHomeGreeting } from "@/agentMode/ui/home/CopilotHomeFrame";
import type { RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useRef } from "react";
import { HOME_TOP_ROW } from "@/agentMode/ui/testing/homeTopRow";
import { ProjectButtonFixture } from "@/agentMode/ui/testing/homeLine";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const NONE: ReadonlySet<string> = new Set();

function face(name: string, skin: string, shirt: string, backdrop: string) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${backdrop}"/>` +
    `<circle cx="32" cy="25" r="12" fill="${skin}"/><path d="M8 64c0-14 11-23 24-23s24 9 24 23z" fill="${shirt}"/></svg>`;
  return { name, faceSrc: `data:image/svg+xml,${encodeURIComponent(svg)}` };
}

const TEAMMATES: Record<string, RecentChatCardTeammate> = {
  maya: face("Maya", "#c99a76", "#b5675a", "#4a3433"),
  coco: face("Coco", "#f0d2b4", "#6aa77a", "#2d4236"),
};

function chat(title: string, ago: number, overrides: Partial<ChatHistoryItem> = {}) {
  const at = Date.now() - ago;
  return {
    id: `Copilot/Chats/${title}.md`,
    title,
    createdAt: new Date(at - 60 * MINUTE),
    lastAccessedAt: new Date(at),
    lastMessageAt: at,
    backendId: "claude",
    ...overrides,
  } satisfies ChatHistoryItem;
}

function archived(title: string, ago: number, agent?: string) {
  return chat(title, ago, { agent, archivedAt: Date.now() - ago });
}

const REGULAR = [
  chat("Summarize last week's user interviews", 30 * MINUTE, {
    agent: "maya",
    reply: { kind: "reply", text: "Five themes came up more than twice.", images: [] },
  }),
  chat("Pricing page copy", 60 * MINUTE, {
    agent: "coco",
    reply: { kind: "reply", text: "Two headlines to pick from.", images: [] },
  }),
  chat("Push back on the Q1 roadmap", 3 * 60 * MINUTE, {
    agent: "maya",
    reply: { kind: "reply", text: "The Q1 list has nine bets. Pick three.", images: [] },
  }),
];

const NEED_YOU = [
  chat("Lisbon itinerary", 4 * MINUTE, {
    agent: "maya",
    unread: true,
    reply: { kind: "waiting", text: "Edit Travel/Lisbon.md", images: [] },
  }),
  chat("Q4 reading list", 12 * MINUTE, {
    unread: true,
    reply: { kind: "reply", text: "I grouped the 14 papers into four themes.", images: [] },
  }),
];

const MANY = Array.from({ length: 14 }, (_, index) =>
  chat(`Weekly notes ${index + 1}`, (index + 4) * 60 * MINUTE, {
    agent: index % 2 ? "coco" : "maya",
    reply: { kind: "reply", text: "The summary is in the note.", images: [] },
  })
);

const ARCHIVED_CHATS = [
  archived("Roadmap pushback notes", 2 * DAY, "maya"),
  archived("Pricing FAQ draft", 3 * DAY, "coco"),
  archived("Review the onboarding flow", 4 * DAY, "maya"),
  archived("Newsletter: October issue", 5 * DAY, "coco"),
  archived("Interview guide for churned users", 7 * DAY, "maya"),
  archived("Draft the Q4 goals", 21 * DAY),
  archived("Tagline options", 30 * DAY, "coco"),
  archived("Q3 retro notes", 32 * DAY, "maya"),
];

const ARCHIVED_PROJECTS: ArchivedProject[] = [
  { id: "spring", name: "Spring campaign", archivedAt: Date.now() - DAY },
  { id: "website", name: "Website redesign", archivedAt: Date.now() - 2 * DAY },
  { id: "trip", name: "Trip notes", archivedAt: Date.now() - 9 * DAY },
];

function ComposerFixture() {
  return (
    <div className="tw-mx-2 tw-mb-2 tw-flex tw-min-h-[78px] tw-flex-col tw-justify-between tw-rounded-md tw-border tw-border-solid tw-border-border tw-bg-primary tw-p-3 tw-text-ui-small">
      <div className="tw-truncate tw-text-muted">
        Ask Maya anything • @ to add context • / for commands
      </div>
      <div className="tw-truncate tw-text-muted">Default (recommended) · high</div>
    </div>
  );
}

function TeammateLineFixture() {
  return (
    <div className="tw-mt-1 tw-flex tw-h-11 tw-shrink-0 tw-items-center tw-gap-1.5 tw-pl-3 tw-pr-2 tw-pt-1 tw-text-ui-small tw-font-semibold">
      <img src={TEAMMATES.maya.faceSrc} alt="" className="tw-size-5 tw-rounded-full" />
      Maya
      <ProjectButtonFixture />
    </div>
  );
}

interface ArchivedStoryProps {
  regular: readonly ChatHistoryItem[];
  waiting: readonly string[];
  chats: readonly ChatHistoryItem[];
  projects: readonly ArchivedProject[];
  clicks: readonly string[];
  focusTitle?: string;
  halfHeight?: boolean;
}

function ArchivedStory({
  regular,
  waiting,
  chats,
  projects,
  clicks,
  focusTitle,
  halfHeight = false,
}: ArchivedStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let next = 0;
    const findButton = (selector: string, matches: (text: string) => boolean) =>
      Array.from(root.querySelectorAll<HTMLElement>(selector)).find((button) =>
        matches(button.textContent ?? "")
      );
    const advance = () => {
      while (next < clicks.length) {
        const button = findButton("button", (text) => text === clicks[next]);
        if (!button) return;
        next += 1;
        button.click();
      }
      const target =
        focusTitle &&
        findButton("[data-recent-chat-card] > button", (text) => text.startsWith(focusTitle));
      if (target) target.focus();
      if (target || !focusTitle) observer.disconnect();
    };
    const observer = new MutationObserver(advance);
    observer.observe(root, { childList: true, subtree: true });
    advance();
    return () => observer.disconnect();
  }, [clicks, focusTitle]);
  const getTeammate = (item: ChatHistoryItem) => (item.agent ? TEAMMATES[item.agent] : undefined);
  return (
    <TooltipProvider>
      <div ref={ref} className={cn("tw-w-full", halfHeight ? "tw-h-[315px]" : "tw-h-full")}>
        <CopilotHomeFrame showTopLine onOpenSettings={() => {}} {...HOME_TOP_ROW}>
          {regular.length === 0 && chats.length === 0 ? (
            <CopilotHomeGreeting />
          ) : (
            <CopilotHomeArchived
              list={
                regular.length > 0 && (
                  <CopilotHomeChats
                    items={regular}
                    live={{ waiting: new Set(waiting), running: NONE, attention: NONE }}
                    openChatIds={NONE}
                    getTeammate={getTeammate}
                    projectNamesById={{}}
                    actions={inertChatActions()}
                    resolveImageSrc={() => undefined}
                    onOpen={() => {}}
                    onOpenFile={() => {}}
                    onMarkRead={() => {}}
                    onFocusLost={() => {}}
                    oneLine={halfHeight}
                  />
                )
              }
              chats={chats}
              projects={projects}
              getTeammate={getTeammate}
              onOpen={() => {}}
              onUnarchive={() => {}}
              onUnarchiveProject={() => {}}
              oneLine={halfHeight}
            />
          )}
          <TeammateLineFixture />
          <ComposerFixture />
        </CopilotHomeFrame>
      </div>
    </TooltipProvider>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home/History",
  component: ArchivedStory,
  args: { regular: REGULAR, waiting: [], chats: ARCHIVED_CHATS, projects: [], clicks: [] },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<ArchivedStoryProps>;
export default meta;

type Story = StoryObj<ArchivedStoryProps>;

export const NothingNeedsYou: Story = {};

export const TwoNeedYou: Story = {
  args: { regular: [...NEED_YOU, ...REGULAR], waiting: [NEED_YOU[0].id] },
};

export const MoreChatsThanFit: Story = {
  args: { regular: [...NEED_YOU, ...REGULAR, ...MANY], waiting: [NEED_YOU[0].id] },
};

export const OpenedWithThreeArchivedProjects: Story = {
  args: { projects: ARCHIVED_PROJECTS, clicks: ["History"] },
};

export const OpenedWithEveryProjectShown: Story = {
  args: { projects: ARCHIVED_PROJECTS, clicks: ["History", "Show more"] },
};

export const OpenedWithoutArchivedProjects: Story = {
  args: { clicks: ["History"] },
};

export const ChatRowWithItsButtonShown: Story = {
  args: { clicks: ["History"], focusTitle: "Interview guide for churned users" },
};

export const EveryChatArchived: Story = {
  args: { regular: [] },
};

export const EveryChatArchivedOpened: Story = {
  args: { regular: [], clicks: ["History"] },
};

export const HalfHeightTwoNeedYou: Story = {
  args: {
    regular: [...NEED_YOU, ...REGULAR, ...MANY],
    waiting: [NEED_YOU[0].id],
    halfHeight: true,
  },
};

export const HalfHeightNothingNeedsYou: Story = {
  args: { regular: [...REGULAR, ...MANY], halfHeight: true },
};

export const HalfHeightNoChats: Story = {
  args: { regular: [], chats: [], halfHeight: true },
};

export const HalfHeightHistoryOpened: Story = {
  args: { regular: [...NEED_YOU, ...REGULAR], clicks: ["History"], halfHeight: true },
};
