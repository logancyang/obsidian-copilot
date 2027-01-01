import {
  RecentChatCard,
  type RecentChatCardProps,
  type RecentChatCardTeammate,
} from "@/agentMode/ui/RecentChatCard";
import { fixedSelection, inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useRef } from "react";

const MINUTE = 60_000;

function picture(top: string, bottom: string, mark: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64"><defs><linearGradient id="g" x2="0" y2="1">` +
    `<stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>` +
    `<rect width="96" height="64" fill="url(#g)"/><path d="M8 52 30 30l14 12 18-20 26 30z" fill="${mark}" opacity=".8"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function face(name: string, skin: string, shirt: string, backdrop: string): RecentChatCardTeammate {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${backdrop}"/>` +
    `<circle cx="32" cy="25" r="12" fill="${skin}"/><path d="M8 64c0-14 11-23 24-23s24 9 24 23z" fill="${shirt}"/></svg>`;
  return { name, faceSrc: `data:image/svg+xml,${encodeURIComponent(svg)}` };
}

const MAYA = { ...face("Maya", "#c99a76", "#b5675a", "#4a3433"), title: "Research partner" };
const LEO = face("Leo", "#f0d2b4", "#6aa77a", "#2d4236");

const IMAGES = [
  picture("#3b4a6b", "#1f2638", "#8fb3ff"),
  picture("#5b3b4a", "#2b1d24", "#ff9fb8"),
  picture("#2f5b48", "#17291f", "#9be3b5"),
  picture("#5b5232", "#29251a", "#ffd97a"),
  picture("#463a63", "#211b30", "#c3a6ff"),
];

function chat(overrides: Partial<ChatHistoryItem>): ChatHistoryItem {
  const at = new Date(Date.now() - 2 * MINUTE);
  return {
    id: "Copilot/Chats/q4-reading-list.md",
    title: "Q4 reading list",
    createdAt: at,
    lastAccessedAt: at,
    lastReplyAt: at.getTime(),
    backendId: "claude",
    unread: true,
    ...overrides,
  };
}

const Q4_READING_LIST = chat({
  reply: {
    kind: "reply",
    text: "I grouped the 14 papers into four themes and flagged three you haven't opened yet. The summary is in Reading/Q4 themes.md, with a chart for each theme.",
    images: IMAGES,
  },
});

const MEETING_NOTES_TIDIED = chat({
  id: "Copilot/Chats/tidy-meeting-notes.md",
  title: "Tidy this week's meeting notes",
  reply: {
    kind: "reply",
    text: "I merged the duplicate action items and started a decisions log for the launch.",
    images: [],
  },
  changedFiles: [
    { path: "Work/Launch decisions.md", status: "created" },
    { path: "Work/Meetings/2026-11-24 Standup.md", status: "modified" },
    { path: "Work/Meetings/2026-11-26 Planning.md", status: "modified" },
    { path: "Work/Meetings/2026-11-27 Retro.md", status: "modified" },
    { path: "Work/Action items.md", status: "modified" },
  ],
});

const LISBON_WAITING = chat({
  id: "Copilot/Chats/lisbon-itinerary.md",
  title: "Lisbon itinerary",
  lastReplyAt: Date.now() - 15 * MINUTE,
  reply: { kind: "waiting", text: "Edit Travel/Lisbon.md", images: [] },
});

const EMBEDS_FAILED = chat({
  id: "Copilot/Chats/fix-broken-embeds.md",
  title: "Fix broken embeds",
  backendId: "codex",
  lastReplyAt: Date.now() - 3 * 60 * MINUTE,
  reply: { kind: "failed", text: "Request timed out after 45 s.", images: [] },
});

const BASE_ARGS = {
  item: Q4_READING_LIST,
  status: "unread",
  resolveImageSrc: (image: string) => image,
  onOpen: () => {},
  onOpenFile: () => {},
  onMarkRead: () => {},
  onArchive: () => {},
  actions: inertChatActions(),
  isNoteBacked: true,
  isSessionOpen: false,
  selection: fixedSelection(),
} satisfies RecentChatCardProps;

function CardStory(props: Partial<RecentChatCardProps>) {
  return (
    <TooltipProvider>
      <RecentChatCard {...BASE_ARGS} {...props} />
    </TooltipProvider>
  );
}

function MenuOpenStory(props: Partial<RecentChatCardProps>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current
      ?.querySelector("[data-recent-chat-card]")
      ?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  }, []);
  return (
    <div ref={ref} className="tw-pb-80">
      <CardStory {...props} />
    </div>
  );
}

function FaceCardStory(props: Partial<RecentChatCardProps>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current
      ?.querySelector("[data-recent-chat-card] img")
      ?.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  }, []);
  return (
    <div ref={ref} className="tw-pb-24">
      <CardStory {...props} />
    </div>
  );
}

const meta = {
  title: "Agent Mode/Recent Chat Card",
  component: CardStory,
  args: BASE_ARGS,
  parameters: { gallery: { host: "leaf", layout: "padded" } },
} satisfies Meta<RecentChatCardProps>;
export default meta;

export const TeammateReplyWithImages: StoryObj<RecentChatCardProps> = {
  args: { teammate: MAYA },
};

export const CopilotReplyInProject: StoryObj<RecentChatCardProps> = {
  args: {
    projectName: "Travel",
    item: chat({
      title: "Day two walking route",
      lastReplyAt: Date.now() - 5 * 60 * MINUTE,
      reply: {
        kind: "reply",
        text: "Here's the walking route for day two, with a stop at each of the three viewpoints you saved. I kept the tram ride for the hill to the castle.",
        images: IMAGES.slice(2, 3),
      },
    }),
  },
};

export const ChangedFewFiles: StoryObj<RecentChatCardProps> = {
  args: {
    projectName: "Work",
    item: { ...MEETING_NOTES_TIDIED, changedFiles: MEETING_NOTES_TIDIED.changedFiles?.slice(0, 2) },
  },
};

export const ChangedMoreThanTwoFiles: StoryObj<RecentChatCardProps> = {
  args: { projectName: "Work", item: MEETING_NOTES_TIDIED },
};

export const ChangedFileWithLongName: StoryObj<RecentChatCardProps> = {
  args: {
    teammate: LEO,
    item: {
      ...MEETING_NOTES_TIDIED,
      changedFiles: [
        {
          path: "Work/Meetings/Quarterly planning with the design and research teams.md",
          status: "created",
        },
        { path: "Work/Action items.md", status: "modified" },
      ],
    },
  },
};

export const WaitingForApproval: StoryObj<RecentChatCardProps> = {
  args: { projectName: "Travel", onMarkRead: undefined, item: LISBON_WAITING, status: "waiting" },
};

export const WaitingOnYouAfterReading: StoryObj<RecentChatCardProps> = {
  args: {
    projectName: "Work",
    onMarkRead: undefined,
    onMarkDone: () => {},
    status: "waiting",
    waitingDetectedByAi: true,
    item: chat({
      title: "Launch budget",
      attention: "waiting",
      lastReplyAt: Date.now() - 40 * MINUTE,
      reply: {
        kind: "reply",
        text: "The budget is $8k, with the video under two minutes. Should I email Priya the new numbers?",
        images: [],
      },
    }),
  },
};

export const FailedReply: StoryObj<RecentChatCardProps> = {
  args: { item: EMBEDS_FAILED },
};

export const LongStatusWraps: StoryObj<RecentChatCardProps> = {
  args: {
    status: "waiting",
    item: chat({
      title: "Archive the 2025 meeting notes",
      reply: {
        kind: "waiting",
        text: "Run mv Work/Meetings/2025 Archive/Work/Meetings/2025 && rm -r Work/Meetings/2025/.trash",
        images: [],
      },
    }),
  },
};

export const LongNamesTruncate: StoryObj<RecentChatCardProps> = {
  args: {
    teammate: { ...LEO, name: "Research assistant for the thesis" },
    projectName: "Thesis writing group",
    item: chat({
      title: "Literature review for chapter three: methods, sampling and the open questions",
      lastReplyAt: Date.now() - 60 * MINUTE,
      reply: {
        kind: "reply",
        text: "I compared the sampling methods in the eleven studies you linked and drafted the comparison table at the end of Chapter 3.md.",
        images: [],
      },
    }),
  },
};

export const ActivityRead: StoryObj<RecentChatCardProps> = {
  args: {
    teammate: MAYA,
    onMarkRead: undefined,
    status: "idle",
    item: { ...Q4_READING_LIST, unread: undefined },
  },
};

export const CurrentChat: StoryObj<RecentChatCardProps> = {
  args: { ...ActivityRead.args, current: true },
};

export const PinnedInProject: StoryObj<RecentChatCardProps> = {
  args: {
    ...ActivityRead.args,
    projectName: "Reading",
    item: { ...Q4_READING_LIST, unread: undefined, pinnedAt: Date.now() },
  },
};

const PINNED_ROW = {
  ...ActivityRead.args,
  projectName: "Reading",
  item: {
    ...Q4_READING_LIST,
    title: "Q4 reading list with the four themes and the three papers left to open",
    unread: undefined,
    pinnedAt: Date.now(),
  },
};

export const PinnedCopilotChat: StoryObj<RecentChatCardProps> = {
  args: { ...PINNED_ROW, teammate: undefined },
};

export const PinnedRows: StoryObj<RecentChatCardProps> = {
  render: () => (
    <div className="tw-flex tw-flex-col tw-gap-1">
      {(["home", "home-short", "list"] as const).flatMap((size) => [
        <CardStory key={`${size}-teammate`} {...PINNED_ROW} oneLine size={size} />,
        <CardStory
          key={`${size}-copilot`}
          {...PINNED_ROW}
          teammate={undefined}
          oneLine
          size={size}
        />,
      ])}
    </div>
  ),
};

export const PinnedRowMenuOpen: StoryObj<RecentChatCardProps> = {
  args: { ...PINNED_ROW, oneLine: true, size: "home" },
  render: MenuOpenStory,
};

export const PinnedShortRowMenuOpen: StoryObj<RecentChatCardProps> = {
  args: { ...PINNED_ROW, teammate: undefined, oneLine: true, size: "home-short" },
  render: MenuOpenStory,
};

export const MenuOpenWithLongTitle: StoryObj<RecentChatCardProps> = {
  args: LongNamesTruncate.args,
  render: MenuOpenStory,
};

export const MenuOpenWithoutProject: StoryObj<RecentChatCardProps> = {
  args: { ...LongNamesTruncate.args, projectName: undefined },
  render: MenuOpenStory,
};

export const SeveralSelectedMenu: StoryObj<RecentChatCardProps> = {
  args: {
    ...ActivityRead.args,
    selection: fixedSelection([Q4_READING_LIST, MEETING_NOTES_TIDIED]),
  },
  render: MenuOpenStory,
};

export const FaceCard: StoryObj<RecentChatCardProps> = {
  args: { ...ActivityRead.args, teammate: MAYA },
  render: FaceCardStory,
};

export const ActivityFeed: StoryObj<RecentChatCardProps> = {
  render: () => (
    <div className="tw-flex tw-flex-col tw-divide-y tw-divide-border tw-bg-secondary tw-p-2">
      <CardStory teammate={MAYA} />
      <CardStory item={MEETING_NOTES_TIDIED} projectName="Work" />
      <CardStory
        item={LISBON_WAITING}
        status="waiting"
        projectName="Travel"
        onMarkRead={undefined}
      />
      <CardStory
        onMarkRead={undefined}
        status="idle"
        item={chat({
          id: "Copilot/Chats/grocery-planner.md",
          title: "Grocery planner",
          unread: undefined,
          lastReplyAt: Date.now() - 40 * MINUTE,
          reply: {
            kind: "reply",
            text: "Added oat milk and the pasta ingredients. The list has 18 items now.",
            images: [],
          },
        })}
      />
      <CardStory item={EMBEDS_FAILED} />
      <CardStory
        teammate={LEO}
        onMarkRead={undefined}
        status="running"
        item={chat({
          id: "Copilot/Chats/weekly-review-draft.md",
          title: "Weekly review draft",
          unread: undefined,
          lastReplyAt: Date.now() - 2 * 60 * MINUTE,
          reply: {
            kind: "reply",
            text: "The draft is ready. I moved the five unfinished tasks to Monday and left two questions for you at the top.",
            images: [],
          },
        })}
      />
    </div>
  ),
};
