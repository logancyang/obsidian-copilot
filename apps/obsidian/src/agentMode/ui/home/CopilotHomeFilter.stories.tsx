import { CopilotHomeArchived } from "@/agentMode/ui/home/CopilotHomeArchived";
import { CopilotHomeChats } from "@/agentMode/ui/home/CopilotHomeChats";
import {
  CopilotHomeFilter,
  filterHomeChats,
  NO_FILTER,
  type HomeChatFilter,
} from "@/agentMode/ui/home/CopilotHomeFilter";
import { CopilotHomeFrame } from "@/agentMode/ui/home/CopilotHomeFrame";
import type { RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useRef, useState } from "react";
import { INERT_SEARCH, pageHeader } from "@/agentMode/ui/testing/homeTopRow";
import { AllChatsSearchRow } from "@/agentMode/ui/home/CopilotHomeAllChats";

const MINUTE = 60_000;
const NONE: ReadonlySet<string> = new Set();

function face(slug: string, name: string, skin: string, shirt: string, backdrop: string) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${backdrop}"/>` +
    `<circle cx="32" cy="25" r="12" fill="${skin}"/><path d="M8 64c0-14 11-23 24-23s24 9 24 23z" fill="${shirt}"/></svg>`;
  return { slug, name, faceSrc: `data:image/svg+xml,${encodeURIComponent(svg)}` };
}

const COCO = face("coco", "Coco", "#e8c4a0", "#0f766e", "#1f3b38");
const MAYA = face("maya", "Maya", "#c99a76", "#b4531c", "#4a3433");
const TEAMMATES = [COCO, MAYA];
const TEAMMATE_BY_SLUG: Record<string, RecentChatCardTeammate> = { coco: COCO, maya: MAYA };
const PROJECT_NAMES = { fall: "Fall launch", kyoto: "Trip to Kyoto", reading: "Reading notes" };
const PROJECTS = Object.entries(PROJECT_NAMES).map(([id, name]) => ({ id, name }));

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

const ANNOUNCEMENT = chat("announcement", 3, {
  title: "Draft the release announcement",
  agent: "coco",
  projectId: "fall",
  reply: { kind: "waiting", text: "Edit Launch/Announcement.md", images: [] },
});
const CUT = chat("cut", 6, {
  title: "What to cut from the launch video",
  agent: "maya",
  unread: true,
  reply: {
    kind: "reply",
    text: "Cut the settings tour and the second demo. That lands at 84 seconds.",
    images: [],
  },
});
const INTERVIEWS = chat("interviews", 20, {
  title: "Summarize last week's user interviews",
  agent: "maya",
});
const PRICING = chat("pricing", 60, {
  title: "Pricing page copy",
  agent: "coco",
  projectId: "fall",
  reply: { kind: "reply", text: "Two headlines to pick from. I'd go with the second.", images: [] },
});
const ROADMAP = chat("roadmap", 180, {
  title: "Push back on the Q1 roadmap",
  agent: "maya",
  reply: { kind: "reply", text: "The Q1 list has nine bets. Pick three.", images: [] },
});
const VIDEO = chat("video", 60 * 24, {
  title: "Launch video plan",
  agent: "coco",
  projectId: "fall",
  reply: { kind: "reply", text: "Script is locked at 88 seconds.", images: [] },
});
const CHATS = [ANNOUNCEMENT, CUT, INTERVIEWS, PRICING, ROADMAP, VIDEO];

interface FilterStoryProps {
  filter: HomeChatFilter;
  withTeammates: boolean;
  projects: typeof PROJECTS;
  open: boolean;
}

function FilterStory({ filter: initialFilter, withTeammates, projects, open }: FilterStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState(initialFilter);
  useEffect(() => {
    if (!open) return;
    ref.current
      ?.querySelector("[aria-label='Filter chats']")
      ?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
  }, [open]);
  const items = withTeammates ? CHATS : CHATS.map((item) => ({ ...item, agent: undefined }));
  const listed = filterHomeChats(items, filter, PROJECT_NAMES);
  const getTeammate = (item: ChatHistoryItem) =>
    item.agent ? TEAMMATE_BY_SLUG[item.agent] : undefined;
  return (
    <TooltipProvider>
      <div ref={ref} className="tw-size-full">
        <CopilotHomeFrame header={pageHeader("All chats")}>
          <AllChatsSearchRow
            search={INERT_SEARCH}
            filter={
              <CopilotHomeFilter
                filter={filter}
                onChange={setFilter}
                teammates={withTeammates ? TEAMMATES : []}
                projects={projects}
                container={null}
              />
            }
          />
          <CopilotHomeArchived
            list={
              listed.length > 0 && (
                <CopilotHomeChats
                  items={listed}
                  live={{ waiting: new Set([ANNOUNCEMENT.id]), running: NONE, attention: NONE }}
                  openChatIds={NONE}
                  getTeammate={getTeammate}
                  projectNamesById={PROJECT_NAMES}
                  actions={inertChatActions()}
                  resolveImageSrc={() => undefined}
                  onOpen={() => {}}
                  onOpenFile={() => {}}
                  onMarkRead={() => {}}
                  onMarkDone={() => {}}
                  onFocusLost={() => {}}
                />
              )
            }
            chats={[]}
            getTeammate={getTeammate}
            onOpen={() => {}}
            onUnarchive={() => {}}
            opened={false}
            onOpenArchive={() => {}}
            onFocusLost={() => {}}
          />
        </CopilotHomeFrame>
      </div>
    </TooltipProvider>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home/Filter",
  component: FilterStory,
  args: { filter: NO_FILTER, withTeammates: true, projects: PROJECTS, open: false },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<FilterStoryProps>;
export default meta;

type Story = StoryObj<FilterStoryProps>;

export const FilterOpen: Story = {
  args: { open: true },
};

export const LongProjectList: Story = {
  args: {
    open: true,
    projects: [
      ...PROJECTS,
      ...Array.from({ length: 12 }, (_, index) => ({
        id: `workshop-${index + 1}`,
        name: `Writing workshop ${index + 1}`,
      })),
    ],
  },
};

export const FilteredToOneTeammateWhileAnotherIsPicked: Story = {
  args: { filter: { teammate: "maya", project: null } },
};

export const FilterClickedAgain: Story = {
  args: { filter: { teammate: "maya", project: null }, open: true },
};

export const FilteredToOneProject: Story = {
  args: { filter: { teammate: null, project: "fall" } },
};

export const FilterLeavesNothingToList: Story = {
  args: { filter: { teammate: "maya", project: "fall" } },
};

export const FilterOpenWithoutTeammates: Story = {
  args: { withTeammates: false, open: true },
};
