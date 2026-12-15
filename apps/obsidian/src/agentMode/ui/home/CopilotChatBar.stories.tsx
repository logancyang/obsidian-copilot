import { CopilotChatBar, type CopilotChatBarProps } from "@/agentMode/ui/home/CopilotChatBar";
import { CopilotChatBarChats } from "@/agentMode/ui/home/CopilotChatBarChats";
import { pickHomeChats } from "@/agentMode/ui/home/homeChatPicks";
import type { RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useMemo, useRef } from "react";

const MINUTE = 60_000;
const NONE: ReadonlySet<string> = new Set();

function face(name: string, title: string, backdrop: string, shirt: string) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${backdrop}"/>` +
    `<circle cx="32" cy="25" r="12" fill="#f0d2b4"/><path d="M8 64c0-14 11-23 24-23s24 9 24 23z" fill="${shirt}"/></svg>`;
  return { name, title, faceSrc: `data:image/svg+xml,${encodeURIComponent(svg)}` };
}

const TEAMMATES: Record<string, RecentChatCardTeammate> = {
  coco: face("Coco", "Writes launch posts and the newsletter", "#0f766e", "#d97757"),
  maya: face("Maya", "Research partner", "#4a3433", "#b5675a"),
};

function chat(id: string, minutesAgo: number, overrides: Partial<ChatHistoryItem>) {
  const at = Date.now() - minutesAgo * MINUTE;
  return {
    id: `Copilot/Chats/${id}.md`,
    title: id,
    createdAt: new Date(at - 60 * MINUTE),
    lastAccessedAt: new Date(at),
    lastMessageAt: at,
    backendId: "claude",
    ...overrides,
  } satisfies ChatHistoryItem;
}

const PRICING = chat("pricing", 90, {
  title: "Pricing page copy",
  agent: "coco",
  reply: {
    kind: "reply",
    text: "Lead with the annual plan and move the comparison table below the fold.",
    images: [],
  },
});
const LAUNCH = chat("launch", 3, {
  title: "Launch post for the annual plan",
  agent: "coco",
  unread: true,
  reply: { kind: "waiting", text: "Edit Blog/Annual plan launch.md", images: [] },
});
const SOURCES = chat("sources", 9, {
  title: "Sources for the pricing study",
  agent: "maya",
  unread: true,
  reply: {
    kind: "reply",
    text: "I found four studies on annual discounts; two cite the same survey.",
    images: [],
  },
});
const NEWSLETTER = chat("newsletter", 45, {
  title: "December newsletter",
  agent: "coco",
  reply: { kind: "reply", text: "The draft is in Newsletter/December.md.", images: [] },
  lastMessage: { kind: "reply", text: "Can you add a link to the annual plan?", images: [] },
});
const INTERVIEW = chat("interview", 60 * 24 * 5, {
  title: "Interview guide for churned users",
  agent: "maya",
  pinnedAt: Date.now(),
});
const CHECKLIST = chat("checklist", 60 * 24 * 14, {
  title: "Launch checklist",
  agent: "coco",
  projectId: "fall",
  pinnedAt: Date.now() - MINUTE,
});
const ROADMAP = chat("roadmap", 60 * 3, {
  title: "Push back on the Q1 roadmap",
  agent: "maya",
  reply: {
    kind: "reply",
    text: "Move search to Q2 so the team can finish onboarding first. I added the revised dates and the trade-offs to the planning note.",
    images: [],
  },
});
const OFFSITE = chat("offsite", 60 * 8, {
  title: "Plan the offsite agenda",
  agent: "maya",
  projectId: "fall",
});
const WEEKLY = chat("weekly", 60 * 5, {
  title: "Weekly review template",
  reply: {
    kind: "reply",
    text: "I added a section for the next week's three priorities.",
    images: [],
  },
});

const TRIP = chat("trip", 60 * 24 * 6, { title: "Plan the Kyoto trip", agent: "maya" });

const MORE_RECENT = [
  "Draft the onboarding email",
  "Summarize the user interviews",
  "Outline the conference talk",
  "Fix the broken links in Docs",
  "Compare note-taking apps",
  "Weekly metrics recap",
  "Rewrite the FAQ intro",
  "Translate the release notes",
  "Plan the reading list",
  "Name the new templates",
  "Tidy the Inbox folder",
  "Questions for the design review",
].map((title, index) =>
  chat(`more-${index}`, 60 * (10 + index), { title, agent: index % 2 ? "maya" : "coco" })
);

interface ChatStoryProps extends Omit<
  CopilotChatBarProps,
  "needYouCount" | "othersRunning" | "chats"
> {
  otherChats: readonly ChatHistoryItem[];
  currentChat: ChatHistoryItem;
  waiting: readonly string[];
  running: readonly string[];
  listOpen: boolean;
  oneLine: boolean;
}

function ChatStory({
  currentChat,
  otherChats,
  waiting,
  running,
  listOpen,
  oneLine,
  ...bar
}: ChatStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (listOpen) ref.current?.querySelector<HTMLElement>("[aria-haspopup=dialog]")?.click();
  }, [listOpen]);
  const candidates = useMemo(
    () => ({
      items: [currentChat, ...otherChats],
      live: { waiting: new Set(waiting), running: new Set(running), attention: NONE },
      nowMs: Date.now(),
      leaveOut: NONE,
      archivedCount: 0,
    }),
    [currentChat, otherChats, waiting, running]
  );
  const { needYouCount, anyRunning } = pickHomeChats({
    ...candidates,
    leaveOut: new Set([currentChat.id]),
    room: 0,
  });
  return (
    <div ref={ref} className="tw-relative tw-flex tw-size-full tw-flex-col">
      <CopilotChatBar
        {...bar}
        needYouCount={needYouCount}
        othersRunning={anyRunning}
        chats={(closeList, room) => (
          <CopilotChatBarChats
            candidates={candidates}
            currentChatId={currentChat.id}
            room={room}
            oneLine={oneLine}
            live={candidates.live}
            openChatIds={NONE}
            getTeammate={(item) => (item.agent ? TEAMMATES[item.agent] : undefined)}
            projectNamesById={{ fall: "Fall launch" }}
            actions={inertChatActions()}
            resolveImageSrc={() => undefined}
            onOpen={closeList}
            onOpenFile={() => {}}
            onMarkRead={() => {}}
            onOpenAllChats={closeList}
          />
        )}
      />
      <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-gap-3 tw-px-2 tw-pb-2 tw-pt-4 tw-text-ui-small">
        <div className="tw-self-end tw-rounded-md tw-bg-secondary-alt tw-px-3 tw-py-2 tw-text-normal">
          Tighten the pricing page copy
        </div>
        <div className="tw-text-normal">
          Two headlines to pick from. I&apos;d go with the second: lead with the annual plan and
          move the comparison table below the fold.
        </div>
      </div>
      <div className="tw-mx-2 tw-mb-2 tw-min-h-[78px] tw-rounded-md tw-border tw-border-solid tw-border-border tw-p-3 tw-text-ui-small tw-text-faint">
        Ask anything
      </div>
    </div>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home/Chat top bar",
  component: ChatStory,
  args: {
    title: PRICING.title,
    currentChat: PRICING,
    backendId: "claude",
    teammate: TEAMMATES.coco,
    onBack: () => undefined,
    onOpenProfile: () => undefined,
    otherChats: [LAUNCH, SOURCES, INTERVIEW, CHECKLIST, NEWSLETTER, ROADMAP, WEEKLY, OFFSITE],
    waiting: [LAUNCH.id],
    running: [NEWSLETTER.id],
    listOpen: false,
    oneLine: false,
  },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<ChatStoryProps>;
export default meta;

type Story = StoryObj<ChatStoryProps>;

export const CopilotChat: Story = {
  args: {
    title: WEEKLY.title,
    currentChat: WEEKLY,
    teammate: undefined,
    otherChats: [NEWSLETTER],
    running: [],
  },
};

export const TeammateChat: Story = {};

export const OtherChatsRunning: Story = {
  args: { otherChats: [INTERVIEW, NEWSLETTER, ROADMAP, WEEKLY], waiting: [] },
};

export const ListOpenRunningChat: Story = {
  args: {
    otherChats: [INTERVIEW, CHECKLIST, ...MORE_RECENT, TRIP],
    waiting: [],
    running: [TRIP.id],
    listOpen: true,
  },
};

export const ListOpenTwoNeedYou: Story = {
  args: { listOpen: true },
};

export const ListOpenTallPane: Story = {
  args: {
    otherChats: [INTERVIEW, CHECKLIST, NEWSLETTER, ROADMAP, WEEKLY, OFFSITE, ...MORE_RECENT],
    waiting: [],
    listOpen: true,
  },
};

export const ListOpenShortPane: Story = {
  args: { otherChats: [NEWSLETTER, ROADMAP, WEEKLY], waiting: [], listOpen: true, oneLine: true },
};

export const CurrentChatFarDown: Story = {
  args: {
    currentChat: chat("pricing", 24 * 60, {
      title: PRICING.title,
      agent: PRICING.agent,
      reply: PRICING.reply,
    }),
    otherChats: [INTERVIEW, NEWSLETTER, ROADMAP, WEEKLY, ...MORE_RECENT],
    waiting: [],
    listOpen: true,
  },
};

export const ShortPaneWithRecentChat: Story = {
  args: { otherChats: [NEWSLETTER], waiting: [], running: [], listOpen: true, oneLine: true },
};

export const ListOpenNothingNeedsYou: Story = {
  args: {
    otherChats: [INTERVIEW, CHECKLIST, NEWSLETTER, ROADMAP, WEEKLY, OFFSITE],
    listOpen: true,
  },
};

export const ListOpenNoOtherChats: Story = {
  args: { otherChats: [], listOpen: true },
};

export const LongTitle: Story = {
  args: {
    waiting: [LAUNCH.id, INTERVIEW.id],
    title: "Compare the three pricing page drafts and pick the headline for the annual plan",
  },
};
