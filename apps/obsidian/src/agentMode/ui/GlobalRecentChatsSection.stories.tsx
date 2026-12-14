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

export const ChatsNeedingYou: StoryObj<GlobalRecentChatsSectionProps> = {
  args: {
    items: items.slice(0, 3).map((item, index) => ({
      ...item,
      title: ["Waiting for your approval", "Replied while you were away", "Read chat"][index],
    })),
    attentionChatIds: new Set([items[0].id, items[1].id]),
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
