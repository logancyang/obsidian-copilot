import { AllChatsLink } from "@/agentMode/ui/home/CopilotHomeAllChats";
import { CopilotHomeChats, type CopilotHomeChatsProps } from "@/agentMode/ui/home/CopilotHomeChats";
import { CopilotChatBarChats } from "@/agentMode/ui/home/CopilotChatBarChats";
import {
  ChatsSidebarToggle,
  CopilotHomeFrame,
  CopilotHomeLayout,
  CopilotHomeSidebar,
} from "@/agentMode/ui/home/CopilotHomeFrame";
import type { RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { homeHeader } from "@/agentMode/ui/testing/homeTopRow";
import { useRecentChatPicks } from "@/agentMode/ui/home/useRecentChatPicks";
import { cn } from "@/lib/utils";
import {
  HomeComposerFixture,
  LandingFixture,
  ProjectButtonFixture,
} from "@/agentMode/ui/testing/homeLine";

const MINUTE = 60_000;
const NONE: ReadonlySet<string> = new Set();

function face(name: string, title: string, skin: string, shirt: string, backdrop: string) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${backdrop}"/>` +
    `<circle cx="32" cy="25" r="12" fill="${skin}"/><path d="M8 64c0-14 11-23 24-23s24 9 24 23z" fill="${shirt}"/></svg>`;
  return { name, title, faceSrc: `data:image/svg+xml,${encodeURIComponent(svg)}` };
}

const TEAMMATES: Record<string, RecentChatCardTeammate> = {
  maya: face("Maya", "Research partner", "#c99a76", "#b5675a", "#4a3433"),
  leo: face("Leo", "Writing coach", "#f0d2b4", "#6aa77a", "#2d4236"),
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

const LISBON = chat("lisbon", 4, {
  title: "Lisbon itinerary",
  agent: "maya",
  projectId: "travel",
  unread: true,
  reply: { kind: "waiting", text: "Edit Travel/Lisbon.md", images: [] },
});
const READING = chat("reading", 12, {
  title: "Q4 reading list",
  unread: true,
  reply: {
    kind: "reply",
    text: "I grouped the 14 papers into four themes and flagged three you haven't opened yet.",
    images: [],
  },
  changedFiles: [
    { path: "Reading/Q4 themes.md", status: "created" },
    { path: "Reading/Inbox.md", status: "modified" },
  ],
});
const WEEKLY = chat("weekly", 2, {
  title: "Weekly review draft",
  agent: "leo",
  reply: {
    kind: "reply",
    text: "The draft is ready. I moved the five unfinished tasks to Monday.",
    images: [],
  },
});
const GROCERY = chat("grocery", 40, {
  title: "Grocery planner",
  reply: { kind: "reply", text: "Added oat milk and the pasta ingredients.", images: [] },
  lastMessage: {
    kind: "reply",
    text: "Can you plan three dinners around what's left?",
    images: [],
  },
});
const EMBEDS = chat("embeds", 180, {
  title: "Fix broken embeds in the launch plan and the three meeting notes linked from it",
  projectId: "work",
  reply: { kind: "reply", text: "All eleven embeds point at existing notes now.", images: [] },
});
const ROUTE = chat("route", 60 * 26, {
  title: "Day two walking route",
  agent: "maya",
  projectId: "travel",
  reply: { kind: "reply", text: "Here's the walking route for day two.", images: [] },
});

const MORE_TODAY = [
  ["budget", "Q1 budget review", "The travel line is 12% over; I flagged the two biggest items."],
  ["standup", "Standup notes", "Three blockers, all waiting on the design review."],
  ["essay", "Essay outline", "I reordered the sections so the argument builds to the example."],
  ["hiring", "Hiring rubric", "Added a row for written communication with three levels."],
  ["garden", "Spring garden plan", "Tomatoes go in after the last frost, around April 20."],
].map(([id, title, text], index) =>
  chat(id, 60 * (4 + index * 3), { title, reply: { kind: "reply", text, images: [] } })
);

function TeammateFixture({ teammates }: { teammates: boolean }) {
  return (
    <span className="tw-flex tw-items-center tw-gap-1.5 tw-text-ui-small tw-font-semibold">
      {teammates ? (
        <>
          <img src={TEAMMATES.maya.faceSrc} alt="" className="tw-size-5 tw-rounded-full" />
          Maya
        </>
      ) : (
        <span className="tw-text-muted">Add a teammate</span>
      )}
    </span>
  );
}

interface HomeStoryProps {
  teammates: boolean;
  items: readonly ChatHistoryItem[];
  waiting: readonly string[];
  running: readonly string[];
  selectByClick: readonly string[];
  archived: number;
  oneLine: boolean;
  sidebar: boolean;
  sidebarHidden?: boolean;
  focusTitle?: string;
}

function HomeStory({
  teammates,
  items,
  waiting,
  running,
  selectByClick,
  archived,
  oneLine,
  sidebar: wide,
  sidebarHidden = false,
  focusTitle,
}: HomeStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(sidebarHidden);
  const sidebar = wide && !hidden;
  const toggle = wide && <ChatsSidebarToggle shown={sidebar} onToggle={() => setHidden(sidebar)} />;
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const pending = [...selectByClick];
    const clickNext = () => {
      const title = pending.shift();
      if (title === undefined) return observer.disconnect();
      const cards = Array.from(root.querySelectorAll("[data-recent-chat-card] > button"));
      const card = cards.find((button) => button.textContent?.startsWith(title));
      card?.dispatchEvent(new MouseEvent("click", { bubbles: true, metaKey: true }));
    };
    const observer = new MutationObserver(clickNext);
    observer.observe(root, { subtree: true, attributeFilter: ["class"] });
    clickNext();
    return () => observer.disconnect();
  }, [selectByClick]);
  useEffect(() => {
    const root = ref.current;
    if (!root || !focusTitle) return;
    const focusChat = () => {
      const card = Array.from(
        root.querySelectorAll<HTMLElement>("[data-recent-chat-card] > button")
      ).find((button) => button.textContent?.startsWith(focusTitle));
      if (!card) return;
      card.focus();
      observer.disconnect();
    };
    const observer = new MutationObserver(focusChat);
    observer.observe(root, { childList: true, subtree: true });
    focusChat();
    return () => observer.disconnect();
  }, [focusTitle]);
  const candidates = useMemo(
    () => ({
      items,
      live: { waiting: new Set(waiting), running: new Set(running), attention: NONE },
      nowMs: Date.now(),
      leaveOut: NONE,
      archivedCount: archived,
    }),
    [items, waiting, running, archived]
  );
  const picks = useRecentChatPicks(candidates, undefined, NONE);
  const { live } = candidates;
  const props: CopilotHomeChatsProps = {
    picks,
    live,
    openChatIds: NONE,
    getTeammate: (item) => (item.agent ? TEAMMATES[item.agent] : undefined),
    projectNamesById: { travel: "Travel", work: "Work" },
    actions: inertChatActions(),
    resolveImageSrc: () => undefined,
    onOpen: () => {},
    onOpenFile: () => {},
    onMarkRead: () => {},
    onFocusLost: () => {},
    oneLine,
  };
  return (
    <TooltipProvider>
      <div ref={ref} className="tw-size-full">
        <CopilotHomeFrame
          header={homeHeader(undefined, !sidebar && toggle)}
          sidebar={
            sidebar && (
              <CopilotHomeSidebar toggle={toggle}>
                <CopilotChatBarChats
                  {...props}
                  candidates={candidates}
                  oneLine
                  onOpenAllChats={() => {}}
                />
              </CopilotHomeSidebar>
            )
          }
        >
          <LandingFixture>
            <CopilotHomeLayout
              centered
              compact={oneLine}
              who={
                <>
                  <TeammateFixture teammates={teammates} />
                  <ProjectButtonFixture />
                </>
              }
              input={
                <HomeComposerFixture
                  text={`${teammates ? "Ask Maya anything" : "Ask anything"} • @ to add context • / for commands`}
                />
              }
              below={
                picks.showAllChats &&
                !sidebar && (
                  <div className={cn("tw-flex tw-min-h-0 tw-flex-col", !oneLine && "tw-mt-9")}>
                    {items.length > 0 && (
                      <div className="tw-min-h-0 tw-overflow-y-auto">
                        <CopilotHomeChats {...props} />
                      </div>
                    )}
                    <div className="tw-shrink-0 tw-pt-2">
                      <AllChatsLink buttonRef={null} onClick={() => {}} />
                    </div>
                  </div>
                )
              }
            />
          </LandingFixture>
        </CopilotHomeFrame>
      </div>
    </TooltipProvider>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home/Chat list",
  component: HomeStory,
  args: {
    teammates: true,
    items: [],
    waiting: [],
    running: [],
    selectByClick: [],
    archived: 0,
    oneLine: false,
    sidebar: false,
  },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<HomeStoryProps>;
export default meta;

type Story = StoryObj<HomeStoryProps>;

export const NothingNeedsYou: Story = {
  args: { items: [WEEKLY, GROCERY, EMBEDS, ROUTE], running: [WEEKLY.id] },
};

export const TwoNeedYou: Story = {
  args: { items: [LISBON, READING, WEEKLY, GROCERY, EMBEDS, ROUTE], waiting: [LISBON.id] },
};

export const PinnedChat: Story = {
  args: {
    items: [
      READING,
      { ...WEEKLY, pinnedAt: Date.now() - MINUTE },
      GROCERY,
      { ...EMBEDS, pinnedAt: Date.now() },
      ROUTE,
    ],
  },
};

export const SeveralSelected: Story = {
  args: { items: [WEEKLY, GROCERY, EMBEDS, ROUTE], selectByClick: [GROCERY.title, EMBEDS.title] },
};

export const NeedsYouCardFocused: Story = {
  args: { ...TwoNeedYou.args, focusTitle: READING.title },
};

export const PinnedRowFocused: Story = {
  args: { ...PinnedChat.args, focusTitle: EMBEDS.title },
};

export const RecentRowFocused: Story = {
  args: { ...PinnedChat.args, focusTitle: ROUTE.title },
};

export const NoChats: Story = {};

export const NoChatsNoTeammates: Story = {
  args: { teammates: false },
};

export const ShortPaneTwoNeedYou: Story = {
  args: {
    oneLine: true,
    items: [LISBON, READING, WEEKLY, GROCERY],
    waiting: [LISBON.id],
  },
};

export const ShortPaneRowFocused: Story = {
  args: {
    oneLine: true,
    items: [
      READING,
      { ...WEEKLY, pinnedAt: Date.now() - MINUTE },
      { ...EMBEDS, pinnedAt: Date.now() },
      GROCERY,
    ],
    focusTitle: EMBEDS.title,
  },
};

export const ShortPaneUnreadRowFocused: Story = {
  args: { ...ShortPaneTwoNeedYou.args, focusTitle: READING.title },
};

export const SixNeedYou: Story = {
  args: {
    items: [
      LISBON,
      READING,
      WEEKLY,
      GROCERY,
      EMBEDS,
      ROUTE,
      { ...WEEKLY, id: "weekly-copy", pinnedAt: Date.now() },
    ],
    waiting: [LISBON.id, READING.id, WEEKLY.id, GROCERY.id, EMBEDS.id, ROUTE.id],
  },
};

export const ManyChatsToday: Story = {
  args: {
    items: [LISBON, READING, WEEKLY, GROCERY, EMBEDS, ...MORE_TODAY, ROUTE],
    waiting: [LISBON.id],
  },
};

export const ManyChatsTodayShortPane: Story = {
  args: { ...ManyChatsToday.args, oneLine: true },
};

export const PinnedChatNeedsYou: Story = {
  args: {
    items: [{ ...LISBON, pinnedAt: Date.now() }, READING, WEEKLY, GROCERY, EMBEDS],
    waiting: [LISBON.id],
  },
};

export const PinnedChatNeedsYouFocused: Story = {
  args: { ...PinnedChatNeedsYou.args, focusTitle: LISBON.title },
};

export const EveryChatArchived: Story = {
  args: { archived: 3 },
};

export const WidePaneSidebar: Story = {
  args: { ...TwoNeedYou.args, sidebar: true },
};

export const WidePaneSidebarManyChats: Story = {
  args: { ...ManyChatsToday.args, sidebar: true },
};

export const WidePaneSidebarHidden: Story = {
  args: { ...TwoNeedYou.args, sidebar: true, sidebarHidden: true },
};
