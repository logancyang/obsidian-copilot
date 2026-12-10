import { CopilotHomeArchived, type ArchivedProject } from "@/agentMode/ui/home/CopilotHomeArchived";
import { CopilotHomeChats } from "@/agentMode/ui/home/CopilotHomeChats";
import { CopilotHomeFrame } from "@/agentMode/ui/home/CopilotHomeFrame";
import { CopilotHomeStart } from "@/agentMode/ui/home/CopilotHomeStart";
import type { RecentChatCardTeammate } from "@/agentMode/ui/RecentChatCard";
import { inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Meta, StoryObj } from "@/lib/story";
import React, { useEffect, useRef } from "react";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const NONE: ReadonlySet<string> = new Set();
const NO_LIVE = { waiting: NONE, running: NONE, attention: NONE };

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
      <div className="tw-truncate tw-text-muted">Ask Maya anything • @ to add context</div>
      <div className="tw-truncate tw-text-muted">Default (recommended) · high</div>
    </div>
  );
}

function FacesFixture() {
  return (
    <div className="tw-flex tw-justify-center tw-gap-2 tw-px-1.5 tw-pb-1.5">
      {["Coco", "Maya", "New"].map((name) => (
        <span key={name} className="tw-size-10 tw-rounded-full tw-bg-modifier-hover" />
      ))}
    </div>
  );
}

interface ArchivedStoryProps {
  regular: readonly ChatHistoryItem[];
  chats: readonly ChatHistoryItem[];
  projects: readonly ArchivedProject[];
  clicks: readonly string[];
  focusTitle?: string;
}

function ArchivedStory({ regular, chats, projects, clicks, focusTitle }: ArchivedStoryProps) {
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
      <div ref={ref} className="tw-size-full">
        <CopilotHomeFrame showTopLine onOpenCopilotSearch={() => {}} onOpenSettings={() => {}}>
          <CopilotHomeStart
            greeting={false}
            noChatsListed={regular.length === 0}
            list={
              <CopilotHomeArchived
                list={
                  regular.length > 0 && (
                    <CopilotHomeChats
                      items={regular}
                      live={NO_LIVE}
                      openChatIds={NONE}
                      getTeammate={getTeammate}
                      projectNamesById={{}}
                      actions={inertChatActions()}
                      resolveImageSrc={() => undefined}
                      onOpen={() => {}}
                      onOpenFile={() => {}}
                      onMarkRead={() => {}}
                      onFocusLost={() => {}}
                    />
                  )
                }
                chats={chats}
                projects={projects}
                getTeammate={getTeammate}
                onOpen={() => {}}
                onUnarchive={() => {}}
                onUnarchiveProject={() => {}}
              />
            }
          >
            <FacesFixture />
          </CopilotHomeStart>
          <ComposerFixture />
        </CopilotHomeFrame>
      </div>
    </TooltipProvider>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home/Archived",
  component: ArchivedStory,
  args: { regular: REGULAR, chats: ARCHIVED_CHATS, projects: [], clicks: [] },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<ArchivedStoryProps>;
export default meta;

type Story = StoryObj<ArchivedStoryProps>;

export const FoldedUnderTheList: Story = {};

export const OpenedWithThreeArchivedProjects: Story = {
  args: { projects: ARCHIVED_PROJECTS, clicks: ["Archived"] },
};

export const OpenedWithEveryProjectShown: Story = {
  args: { projects: ARCHIVED_PROJECTS, clicks: ["Archived", "Show more"] },
};

export const ChatRowWithItsButtonShown: Story = {
  args: { clicks: ["Archived"], focusTitle: "Interview guide for churned users" },
};

export const EveryChatArchived: Story = {
  args: { regular: [] },
};

export const EveryChatArchivedOpened: Story = {
  args: { regular: [], clicks: ["Archived"] },
};

export const OpenedWithoutArchivedProjects: Story = {
  args: { clicks: ["Archived"] },
};
