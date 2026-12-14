import { CopilotChatBar, type CopilotChatBarProps } from "@/agentMode/ui/home/CopilotChatBar";
import { CopilotHomeChats } from "@/agentMode/ui/home/CopilotHomeChats";
import { groupHomeChats } from "@/agentMode/ui/home/homeChatGroups";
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
});
const WEEKLY = chat("weekly", 60 * 5, {
  title: "Weekly review template",
  reply: {
    kind: "reply",
    text: "I added a section for the next week's three priorities.",
    images: [],
  },
});

interface ChatStoryProps extends Omit<
  CopilotChatBarProps,
  "needYouCount" | "chats" | "inputBoxRef"
> {
  otherChats: readonly ChatHistoryItem[];
  waiting: readonly string[];
  listOpen: boolean;
}

function ChatStory({ otherChats, waiting, listOpen, ...bar }: ChatStoryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inputBoxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (listOpen) ref.current?.querySelector<HTMLElement>("[aria-haspopup=dialog]")?.click();
  }, [listOpen]);
  const live = useMemo(
    () => ({ waiting: new Set(waiting), running: NONE, attention: NONE }),
    [waiting]
  );
  return (
    <div ref={ref} className="tw-relative tw-flex tw-size-full tw-flex-col">
      <CopilotChatBar
        {...bar}
        needYouCount={groupHomeChats(otherChats, live).needYou.length}
        inputBoxRef={inputBoxRef}
        chats={(closeList) =>
          otherChats.length > 0 ? (
            <CopilotHomeChats
              items={otherChats}
              live={live}
              openChatIds={NONE}
              getTeammate={(item) => (item.agent ? TEAMMATES[item.agent] : undefined)}
              projectNamesById={{}}
              actions={inertChatActions()}
              resolveImageSrc={() => undefined}
              onOpen={closeList}
              onOpenFile={() => {}}
              onMarkRead={() => {}}
              onFocusLost={() => {}}
              overChat
            />
          ) : null
        }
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
      <div
        ref={inputBoxRef}
        className="tw-mx-2 tw-mb-2 tw-min-h-[78px] tw-rounded-md tw-border tw-border-solid tw-border-border tw-p-3 tw-text-ui-small tw-text-faint"
      >
        Ask anything
      </div>
    </div>
  );
}

const meta = {
  title: "Agent Mode/Copilot Home/Chat top bar",
  component: ChatStory,
  args: {
    title: "Pricing page copy",
    backendId: "claude",
    teammate: TEAMMATES.coco,
    onBack: () => undefined,
    onOpenProfile: () => undefined,
    otherChats: [LAUNCH, SOURCES, NEWSLETTER, WEEKLY],
    waiting: [LAUNCH.id],
    listOpen: false,
  },
  parameters: { gallery: { host: "leaf", layout: "fullscreen" } },
} satisfies Meta<ChatStoryProps>;
export default meta;

type Story = StoryObj<ChatStoryProps>;

export const CopilotChat: Story = {
  args: { title: "Weekly review template", teammate: undefined, otherChats: [NEWSLETTER] },
};

export const TeammateChat: Story = {};

export const ListOpenTwoNeedYou: Story = {
  args: { listOpen: true },
};

export const ListOpenNoOtherChats: Story = {
  args: { otherChats: [], listOpen: true },
};

export const LongTitle: Story = {
  args: {
    title: "Compare the three pricing page drafts and pick the headline for the annual plan",
  },
};
