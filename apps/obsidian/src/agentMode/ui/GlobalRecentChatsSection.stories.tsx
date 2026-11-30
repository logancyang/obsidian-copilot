import { AgentHomeShelf, type AgentHomeShelfSection } from "@/agentMode/ui/AgentHomeShelf";
import { GlobalRecentChatsSection } from "@/agentMode/ui/GlobalRecentChatsSection";
import type { Meta, StoryObj } from "@/lib/story";
import { MessageSquare } from "lucide-react";
import { useStepsAcrossRenders } from "@/agentMode/ui/testing/useStepsAcrossRenders";
import React, { useEffect, useRef, useState } from "react";

type GlobalRecentChatsSectionProps = React.ComponentProps<typeof GlobalRecentChatsSection>;

const noop = async () => {};
const noopSync = () => {};

const items: GlobalRecentChatsSectionProps["items"] = Array.from({ length: 60 }, (_, index) => ({
  id: `recent-chat-${index + 1}`,
  title:
    index === 3
      ? "Plan the fall product launch and collect the open questions"
      : `Recent chat ${index + 1}`,
  createdAt: new Date("2026-08-28T18:00:00Z"),
  lastAccessedAt: new Date(Date.parse("2026-08-28T22:00:00Z") - index * 60_000),
}));

const defaultArgs: GlobalRecentChatsSectionProps = {
  items,
  onLoadChat: noop,
  onUpdateTitle: noop,
  onDeleteChat: noop,
  onOpenSourceFile: noop,
  onCopyChatLink: noop,
  onSetChatPinned: noop,
  onSetChatArchived: noop,
  onDeleteChats: noop,
  onArchiveChats: noop,
  onViewChange: noopSync,
  onMarkRead: noop,
  resolveImageSrc: (image) => image,
  onOpenFile: () => {},
  getChatBookmarkState: async () => "not-bookmarked",
  onSetChatBookmarked: noop,
  onLoadHistory: noopSync,
};

const pinnedItems: GlobalRecentChatsSectionProps["items"] = items
  .slice(0, 6)
  .map((item, index) =>
    index === 2 || index === 4
      ? { ...item, pinnedAt: Date.parse("2026-08-27T12:00:00Z") + index }
      : item
  );

const meta = {
  title: "Agent Mode/Global Recent Chats Section",
  component: GlobalRecentChatsSection,
  args: defaultArgs,
  parameters: { gallery: { host: "leaf", layout: "padded" } },
} satisfies Meta<GlobalRecentChatsSectionProps>;
export default meta;

function renderShelf(args: Partial<GlobalRecentChatsSectionProps>) {
  const props: GlobalRecentChatsSectionProps = { ...defaultArgs, ...args };
  const sections: AgentHomeShelfSection[] = [
    {
      id: "chats",
      icon: <MessageSquare className="tw-size-4" />,
      title: "Recent Chats",
      renderBody: () => <GlobalRecentChatsSection {...props} />,
    },
  ];

  return <AgentHomeShelf sections={sections} />;
}

export const ShortList: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: items.slice(0, 5) },
  render: renderShelf,
};

export const ScrollableList: StoryObj<GlobalRecentChatsSectionProps> = {
  render: renderShelf,
};

export const OpenSessions: StoryObj<GlobalRecentChatsSectionProps> = {
  args: {
    items: items.slice(0, 3).map((item, index) => ({
      ...item,
      title: ["Running chat", "Agent responding", "Saved chat, shut down"][index],
    })),
    openChatIds: new Set([items[0].id, items[1].id]),
    runningChatIds: new Set([items[1].id]),
    onCloseSession: noop,
  },
  render: renderShelf,
};

function FocusedFirstRowShelf(args: Partial<GlobalRecentChatsSectionProps>) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    containerRef.current?.querySelector<HTMLElement>('[role="button"][tabindex="0"]')?.focus();
  }, []);
  return <div ref={containerRef}>{renderShelf(args)}</div>;
}

export const RowActions: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: items.slice(0, 3) },
  render: FocusedFirstRowShelf,
};

export const OpenSessionRowActions: StoryObj<GlobalRecentChatsSectionProps> = {
  args: {
    items: items.slice(0, 3),
    openChatIds: new Set([items[0].id]),
    onCloseSession: noop,
  },
  render: FocusedFirstRowShelf,
};

function OpenMenuFirstRowShelf(args: Partial<GlobalRecentChatsSectionProps>) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    containerRef.current
      ?.querySelector<HTMLElement>('[role="button"][tabindex="0"]')
      ?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  }, []);
  return <div ref={containerRef}>{renderShelf(args)}</div>;
}

export const MoreActionsMenu: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: items.slice(0, 3) },
  render: OpenMenuFirstRowShelf,
};

export const OpenSessionMoreActionsMenu: StoryObj<GlobalRecentChatsSectionProps> = {
  args: {
    items: items.slice(0, 3),
    openChatIds: new Set([items[0].id]),
    onCloseSession: noop,
  },
  render: OpenMenuFirstRowShelf,
};

export const BookmarksOffMenu: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: items.slice(0, 3), getChatBookmarkState: async () => "off" },
  render: OpenMenuFirstRowShelf,
};

export const BookmarkedChatMenu: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: items.slice(0, 3), getChatBookmarkState: async () => "bookmarked" },
  render: OpenMenuFirstRowShelf,
};

export const UnsavedChatMenu: StoryObj<GlobalRecentChatsSectionProps> = {
  args: {
    items: [
      { ...items[0], id: "copilot-agent-session://opencode/session-1", title: "Chat with no note" },
      ...items.slice(1, 3),
    ],
  },
  render: OpenMenuFirstRowShelf,
};

export const PinnedChats: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: pinnedItems },
  render: renderShelf,
};

export const PinnedRowActions: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: pinnedItems },
  render: FocusedFirstRowShelf,
};

export const OnlyPinnedChats: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: pinnedItems.filter((item) => item.pinnedAt !== undefined) },
  render: renderShelf,
};

export const ViewArchivedEntry: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: items.slice(0, 5), onViewArchived: noopSync },
  render: renderShelf,
};

export const EveryChatArchived: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: [], onViewArchived: noopSync },
  render: renderShelf,
};

function SelectedRowsShelf(args: Partial<GlobalRecentChatsSectionProps> & { openMenu?: boolean }) {
  const { openMenu, ...sectionArgs } = args;
  const containerRef = useRef<HTMLDivElement>(null);
  const [steps] = useState(() => {
    const row = (index: number) =>
      containerRef.current?.querySelectorAll('[role="button"][tabindex="0"]')[index];
    const click = (index: number, init: MouseEventInit) => () =>
      row(index)?.dispatchEvent(new MouseEvent("click", { bubbles: true, ...init }));
    const rightClick = () =>
      row(2)?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    return [
      click(1, { metaKey: true }),
      click(3, { shiftKey: true }),
      ...(openMenu ? [rightClick] : []),
    ];
  });
  useStepsAcrossRenders(steps);
  return <div ref={containerRef}>{renderShelf(sectionArgs)}</div>;
}

export const SelectedChats: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: items.slice(0, 6) },
  render: SelectedRowsShelf,
};

export const SelectedChatsMenu: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { items: items.slice(0, 6), openMenu: true } as Partial<GlobalRecentChatsSectionProps>,
  render: SelectedRowsShelf as React.ComponentType<Partial<GlobalRecentChatsSectionProps>>,
};

const MINUTE = 60_000;
const NOW = Date.now();

function svgData(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function picture(top: string, bottom: string, mark: string): string {
  return svgData(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 64"><defs><linearGradient id="g" x2="0" y2="1">` +
      `<stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>` +
      `<rect width="96" height="64" fill="url(#g)"/><path d="M8 52 30 30l14 12 18-20 26 30z" fill="${mark}" opacity=".8"/></svg>`
  );
}

const MAYA = {
  name: "Maya",
  faceSrc: svgData(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#4a3433"/>` +
      `<circle cx="32" cy="25" r="12" fill="#c99a76"/><path d="M8 64c0-14 11-23 24-23s24 9 24 23z" fill="#b5675a"/></svg>`
  ),
};

function attentionChat(
  id: string,
  title: string,
  minutesAgo: number,
  overrides: Partial<GlobalRecentChatsSectionProps["items"][number]> = {}
): GlobalRecentChatsSectionProps["items"][number] {
  const at = new Date(NOW - minutesAgo * MINUTE);
  return {
    id,
    title,
    createdAt: at,
    lastAccessedAt: at,
    lastReplyAt: at.getTime(),
    backendId: "claude",
    ...overrides,
  };
}

const attentionItems: GlobalRecentChatsSectionProps["items"] = [
  attentionChat("chats/q4-reading-list.md", "Q4 reading list", 2, {
    agent: "maya",
    unread: true,
    reply: {
      kind: "reply",
      text: "I grouped the 14 papers into four themes and flagged three you haven't opened yet. The summary is in Reading/Q4 themes.md.",
      images: [picture("#3b4a6b", "#1f2638", "#8fb3ff"), picture("#5b3b4a", "#2b1d24", "#ff9fb8")],
    },
  }),
  attentionChat("chats/lisbon-itinerary.md", "Lisbon itinerary", 15, {
    projectId: "travel",
    unread: true,
    reply: { kind: "waiting", text: "Edit Travel/Lisbon.md", images: [] },
  }),
  attentionChat("chats/daily-journal.md", "Daily journal prompts", 30, {
    pinnedAt: NOW - 3 * 24 * 60 * MINUTE,
  }),
  attentionChat("chats/fix-embeds.md", "Fix broken embeds", 180, {
    backendId: "codex",
    unread: true,
    reply: { kind: "failed", text: "Request timed out after 45 s.", images: [] },
  }),
  attentionChat("chats/grocery-planner.md", "Grocery planner", 240),
  attentionChat("chats/walking-route.md", "Day two walking route", 300, {
    projectId: "travel",
    unread: true,
    reply: {
      kind: "reply",
      text: "Here's the walking route for day two, with a stop at each of the three viewpoints you saved.",
      images: [picture("#2f5b48", "#17291f", "#9be3b5")],
    },
  }),
  attentionChat("chats/meeting-notes.md", "Meeting notes cleanup", 4 * 24 * 60, {
    projectId: "work",
    backendId: "codex",
  }),
];

const attentionArgs: Partial<GlobalRecentChatsSectionProps> = {
  items: attentionItems,
  projectNamesById: { travel: "Travel", work: "Work" },
  waitingChatIds: new Set(["chats/lisbon-itinerary.md"]),
  getTeammate: (item) => (item.agent === "maya" ? MAYA : undefined),
  onViewArchived: noopSync,
};

function SwitchableShelf(args: Partial<GlobalRecentChatsSectionProps>) {
  const [view, setView] = useState(args.view ?? "all");
  return renderShelf({ ...args, view, onViewChange: setView });
}

export const NeedsAttention: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { ...attentionArgs, view: "needs-attention" },
  render: SwitchableShelf,
};

export const NeedsAttentionInProject: StoryObj<GlobalRecentChatsSectionProps> = {
  args: {
    ...attentionArgs,
    variant: "project",
    items: attentionItems.filter((item) => item.projectId === "travel"),
    view: "needs-attention",
  },
  render: SwitchableShelf,
};

export const NothingNeedsAttention: StoryObj<GlobalRecentChatsSectionProps> = {
  args: {
    ...attentionArgs,
    items: attentionItems.map(({ unread: _unread, ...item }) => item),
    view: "needs-attention",
  },
  render: SwitchableShelf,
};

export const UnreadChatsInAll: StoryObj<GlobalRecentChatsSectionProps> = {
  args: { ...attentionArgs, view: "all" },
  render: SwitchableShelf,
};
