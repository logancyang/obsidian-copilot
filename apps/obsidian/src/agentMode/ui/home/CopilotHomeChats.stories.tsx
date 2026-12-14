import { CopilotHomeTour } from "@/agentMode/ui/home/CopilotHomeTour";
import { AllChatsLink } from "@/agentMode/ui/home/CopilotHomeAllChats";
import { CopilotHomeChats, type CopilotHomeChatsProps } from "@/agentMode/ui/home/CopilotHomeChats";
import { CopilotHomeFrame, CopilotHomeLayout } from "@/agentMode/ui/home/CopilotHomeFrame";
import type { RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { homeHeader } from "@/agentMode/ui/testing/homeTopRow";
import { pickHomeChats } from "@/agentMode/ui/home/homeChatPicks";
import { useHomeChatRoom } from "@/agentMode/ui/home/useHomeChatRoom";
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

function TeammateFixture({ teammates }: { teammates: boolean }) {
  return (
    <span
      data-tour="teammate"
      className="tw-flex tw-items-center tw-gap-1.5 tw-text-ui-small tw-font-semibold"
    >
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
  focusTitle?: string;
  loading?: boolean;
  locked?: boolean;
}

function HomeStory({
  teammates,
  items,
  waiting,
  running,
  selectByClick,
  archived,
  oneLine,
  focusTitle,
  loading,
  locked,
}: HomeStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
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
  const [layout, setLayout] = useState<HTMLDivElement | null>(null);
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
  const room = useHomeChatRoom(layout, candidates);
  const picks = pickHomeChats({ ...candidates, room });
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
          header={homeHeader(
            undefined,
            <CopilotHomeTour
              historyLoaded={!loading}
              teammatesLoaded={!loading}
              projectsLoaded={!loading}
              hasTeammates={teammates}
              locked={!!locked}
            />
          )}
        >
          <LandingFixture>
            <CopilotHomeLayout
              rootRef={setLayout}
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
                picks.showAllChats && (
                  <div className={cn("tw-flex tw-flex-col", !oneLine && "tw-mt-9")}>
                    {items.length > 0 && <CopilotHomeChats {...props} />}
                    <div data-tour="all" className="tw-pt-2">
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
