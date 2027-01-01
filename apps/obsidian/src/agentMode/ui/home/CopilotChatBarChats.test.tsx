import {
  CopilotChatBarChats,
  type CopilotChatBarChatsProps,
} from "@/agentMode/ui/home/CopilotChatBarChats";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import { inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { AppContext } from "@/context";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { App } from "obsidian";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1136";
const ACTIVITY_CARD = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1060";
const ISSUE_1161 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1161";
const NONE: ReadonlySet<string> = new Set();
const NO_LIVE = { waiting: NONE, running: NONE, attention: NONE };
const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-10T12:00:00Z");

function chat(id: string, hoursAgo: number, overrides: Partial<ChatHistoryItem> = {}) {
  return {
    id: `chats/${id}.md`,
    title: id,
    createdAt: new Date(NOW - hoursAgo * HOUR),
    lastAccessedAt: new Date(NOW),
    ...overrides,
  } satisfies ChatHistoryItem;
}

function cards(within: ParentNode = document): HTMLElement[] {
  return Array.from(within.querySelectorAll<HTMLElement>("[data-recent-chat-card]"));
}

function cardTitles(within?: ParentNode): string[] {
  return cards(within).map(
    (card) => card.querySelector(":scope > button .tw-truncate")?.textContent ?? ""
  );
}

function renderChats(props: Partial<CopilotChatBarChatsProps>) {
  const onOpenAllChats = jest.fn();
  const onOpen = jest.fn();
  const element = (next: Partial<CopilotChatBarChatsProps>) => (
    <AppContext.Provider value={new App()}>
      <CopilotChatBarChats
        candidates={{
          items: [],
          live: NO_LIVE,
          nowMs: NOW,
          leaveOut: NONE,
          archivedCount: 0,
        }}
        oneLine={false}
        live={NO_LIVE}
        openChatIds={NONE}
        getTeammate={() => undefined}
        projectNamesById={{}}
        actions={inertChatActions()}
        resolveImageSrc={() => undefined}
        onOpen={onOpen}
        onOpenFile={jest.fn()}
        onMarkRead={jest.fn()}
        onMarkDone={jest.fn()}
        onOpenAllChats={onOpenAllChats}
        {...props}
        {...next}
      />
    </AppContext.Provider>
  );
  const view = render(element({}));
  return {
    ...view,
    onOpen,
    onOpenAllChats,
    rerender: (next: Partial<CopilotChatBarChatsProps>) => view.rerender(element(next)),
  };
}

describe("CopilotChatBarChats", () => {
  beforeEach(() => {
    installRadixMenuPolyfills();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    document.body.innerHTML = "";
  });

  describe("CopilotChatBarChats()", () => {
    it(`a newer question synced into a saved note takes precedence over a locally indexed failure (${ACTIVITY_CARD})`, () => {
      const item = chat("synced", 1, {
        lastReplyAt: NOW,
        reply: { kind: "failed", text: "Connection lost", images: [] },
        lastMessage: { kind: "reply", text: "Error: Connection lost", images: [] },
      });
      renderChats({
        candidates: { items: [item], live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
        previewSource: {
          watchChatPreview(_id, publish) {
            publish({ kind: "reply", text: "Synced question", images: [] });
            return () => {};
          },
        },
      });
      expect(screen.getByText("Synced question")).toBeTruthy();
      expect(screen.queryByText(/Ran into a problem/)).toBeNull();
    });

    it(`keeps the failure label on a failed turn and drops it when a new question starts (${ACTIVITY_CARD})`, () => {
      const item = chat("billing", 1, {
        lastReplyAt: NOW,
        reply: { kind: "failed", text: "Connection lost", images: [] },
        lastMessage: { kind: "reply", text: "Error: Connection lost", images: [] },
      });
      const candidates = {
        items: [item],
        live: NO_LIVE,
        nowMs: NOW,
        leaveOut: NONE,
        archivedCount: 0,
      };
      const { rerender } = renderChats({ candidates });
      expect(screen.getByText(/Ran into a problem/)).toBeTruthy();
      const live = { ...NO_LIVE, running: new Set([item.id]) };
      const retry = { ...item, lastMessage: { ...item.lastMessage!, text: "Try again" } };
      rerender({ live, candidates: { ...candidates, items: [retry], live } });
      expect(screen.getByText("Try again")).toBeTruthy();
      expect(screen.queryByText(/Ran into a problem/)).toBeNull();
    });

    it(`follows every Recent row's latest message, the current chat's live answer included, and stops when the list closes (${ACTIVITY_CARD}, ${ISSUE_1161})`, () => {
      const items = [chat("first", 1), chat("second", 2), chat("third", 3), chat("current", 120)];
      const current = items[3];
      const stop = jest.fn();
      const watchChatPreview = jest.fn(
        (_id: string, _publish: (value: NonNullable<ChatHistoryItem["lastMessage"]>) => void) =>
          stop
      );
      const { unmount } = renderChats({
        currentChatId: current.id,
        previewSource: { watchChatPreview },
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
      });
      expect(watchChatPreview.mock.calls.map(([id]) => id)).toEqual(items.map((item) => item.id));
      const publish = watchChatPreview.mock.calls[3][1];
      act(() => publish({ kind: "reply", text: "New question", images: [] }));
      act(() => publish({ kind: "reply", text: "Partial answer", images: [] }));
      expect(
        within(screen.getByRole("button", { current: true })).getByText("Partial answer")
      ).toBeTruthy();
      expect(screen.queryByText("New question")).toBeNull();
      unmount();
      expect(stop).toHaveBeenCalledTimes(watchChatPreview.mock.calls.length);
    });

    it(`shows the pending user question on a running current card (${ACTIVITY_CARD})`, () => {
      const old = { kind: "reply" as const, text: "Old answer", images: [] };
      const history = { reply: old, lastMessage: { ...old, text: "New question" } };
      const item = chat("June", 1, history);
      const live = { ...NO_LIVE, running: new Set([item.id]) };
      const { onOpen } = renderChats({
        currentChatId: item.id,
        live,
        candidates: { items: [item], live, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
      });
      const card = screen.getByRole("button", { current: true });
      expect(within(card).getByText("New question")).toBeTruthy();
      expect(within(card).getByText("Responding")).toBeTruthy();
      expect(screen.queryByText("Old answer")).toBeNull();
      fireEvent.click(card);
      expect(onOpen).toHaveBeenCalledWith(item.id);
    });

    it(`omits a legacy reply when a newer message is known but the text is unavailable (${ACTIVITY_CARD})`, () => {
      const reply = { kind: "reply" as const, text: "Previous answer", images: [] };
      const items = [
        chat("newer", 1, { lastMessageAt: NOW, lastReplyAt: NOW - HOUR, reply }),
        chat("older", 2, { reply }),
      ];
      renderChats({
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
      });
      expect(within(cards()[0]).queryByText(reply.text)).toBeNull();
      expect(within(cards()[1]).getByText(reply.text)).toBeTruthy();
    });

    it(`shows each Recent preview and keeps the current pinned chat in its compact row (${ACTIVITY_CARD}, ${ISSUE_1161})`, () => {
      const items = [
        chat("launch", 2, {
          unread: true,
          reply: { kind: "reply", text: "Two headlines.", images: [] },
        }),
        chat("interview", 120, {
          pinnedAt: NOW,
          reply: { kind: "reply", text: "The guide is ready.", images: [] },
        }),
        chat("roadmap", 3, {
          reply: { kind: "reply", text: "Move search to Q2.", images: [] },
        }),
        chat("offsite", 5, {
          reply: { kind: "reply", text: "We have ten seats.", images: [] },
        }),
      ];
      renderChats({
        currentChatId: "chats/interview.md",
        candidates: {
          items,
          live: NO_LIVE,
          nowMs: NOW,
          leaveOut: NONE,
          archivedCount: 0,
        },
      });

      const needYou = screen.getByRole("region", { name: "1 needs you" });
      expect(cardTitles(needYou)).toEqual(["launch"]);
      expect(within(needYou).getByText("Two headlines.")).toBeTruthy();
      expect(needYou.querySelector("[data-chat-tile]")).not.toBeNull();
      expect(cardTitles(screen.getByRole("region", { name: "Pinned" }))).toEqual(["interview"]);
      expect(screen.queryByText("The guide is ready.")).toBeNull();
      const recent = screen.getByRole("region", { name: "Recent" });
      expect(cardTitles(recent)).toEqual(["roadmap", "offsite"]);
      expect(
        within(recent).getByRole("button", { name: /roadmap.*Move search to Q2/ })
      ).toBeTruthy();
      expect(
        within(recent).getByRole("button", { name: /offsite.*We have ten seats/ })
      ).toBeTruthy();
      expect(screen.getByRole("button", { current: true })).toBe(
        screen.getByText("interview").closest("button")
      );
      const buttons = screen.getAllByRole("button");
      expect(buttons.at(-1)).toBe(screen.getByRole("button", { name: "All chats" }));
    });

    it(`lists every chat in play in a scrolling area, the heading counting the chats that need the user, with All chats fixed under it (${ISSUE})`, () => {
      const items = [
        chat("first", 1, { unread: true }),
        chat("second", 2, { unread: true }),
        chat("pinned", 3, { pinnedAt: NOW }),
        ...[4, 5, 6, 7, 8, 9].map((hours) => chat(`recent-${hours}`, hours)),
      ];
      renderChats({
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
      });

      expect(screen.getByRole("region", { name: "2 need you" })).toBeTruthy();
      expect(cards()).toHaveLength(9);
      const scroller = cards()[0].closest(".tw-overflow-y-auto")!;
      const allChats = screen.getByRole("button", { name: "All chats" });
      expect(scroller.className.split(" ")).toContain("tw-min-h-0");
      expect(scroller.contains(allChats)).toBe(false);
      expect(allChats.closest(".tw-shrink-0")).not.toBeNull();
    });

    it(`lists a running chat among Recent however old its last reply, drawn with its spinner and preview (${ISSUE})`, () => {
      const items = [
        chat("pinned", 1, { pinnedAt: NOW }),
        chat("newer", 2),
        chat("busy-for-days", 120, {
          reply: { kind: "reply", text: "Three notes left.", images: [] },
        }),
      ];
      const live = { ...NO_LIVE, running: new Set(["chats/busy-for-days.md"]) };
      renderChats({
        candidates: { items, live, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
        live,
      });

      expect(cardTitles()).toEqual(["pinned", "newer", "busy-for-days"]);
      const busy = cards().find((card) => card.textContent?.includes("busy-for-days"))!;
      expect(within(busy).getByText("Responding")).toBeTruthy();
      expect(within(busy).getByText("Three notes left.")).toBeTruthy();
    });

    it(`draws every group as title-only rows in a pane shorter than 600px: chats that need the user, pinned and recent (${ACTIVITY_CARD})`, () => {
      const items = [
        chat("launch", 2, {
          unread: true,
          reply: { kind: "reply", text: "Two headlines.", images: [] },
        }),
        chat("interview", 4, {
          pinnedAt: NOW,
          reply: { kind: "reply", text: "The guide is ready.", images: [] },
        }),
        chat("roadmap", 3, {
          reply: { kind: "reply", text: "Move search to Q2.", images: [] },
        }),
      ];
      renderChats({
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
        oneLine: true,
      });

      expect(cardTitles(screen.getByRole("region", { name: "1 needs you" }))).toEqual(["launch"]);
      expect(cardTitles(screen.getByRole("region", { name: "Pinned" }))).toEqual(["interview"]);
      expect(cardTitles(screen.getByRole("region", { name: "Recent" }))).toEqual(["roadmap"]);
      expect(screen.queryByText("Two headlines.")).toBeNull();
      expect(screen.queryByText("The guide is ready.")).toBeNull();
      expect(screen.queryByText("Move search to Q2.")).toBeNull();
    });

    it(`adds the current chat from five days ago at the end of Recent, above All chats, marked as current (${ISSUE_1161})`, () => {
      const current = chat("current", 120, {
        reply: { kind: "reply", text: "Here are the dates.", images: [] },
      });
      const items = [
        chat("unread", 1, { unread: true }),
        chat("pinned", 2, { pinnedAt: NOW }),
        chat("newest", 3),
        chat("next", 4),
        current,
      ];
      renderChats({
        currentChatId: current.id,
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
      });

      expect(cardTitles()).toEqual(["unread", "pinned", "newest", "next", "current"]);
      const recent = screen.getByRole("region", { name: "Recent" });
      expect(within(recent).getByRole("button", { current: true }).textContent).toContain(
        "Here are the dates."
      );
      expect(screen.getAllByRole("button").at(-1)).toBe(
        screen.getByRole("button", { name: "All chats" })
      );
    });

    it(`says No other chats for an empty history and still offers All chats (${ISSUE})`, () => {
      renderChats({});

      expect(screen.getByText("No other chats")).toBeTruthy();
      expect(cards()).toHaveLength(0);
      expect(screen.getByRole("button", { name: "All chats" })).toBeTruthy();
    });

    it(`opens a chat from its message preview and All chats from its link (${ISSUE})`, () => {
      const { onOpen, onOpenAllChats } = renderChats({
        candidates: {
          items: [
            chat("roadmap", 3, {
              reply: { kind: "reply", text: "The milestones are ready.", images: [] },
            }),
          ],
          live: NO_LIVE,
          nowMs: NOW,
          leaveOut: NONE,
          archivedCount: 0,
        },
      });

      fireEvent.click(screen.getByText("The milestones are ready."));
      expect(onOpen).toHaveBeenCalledWith("chats/roadmap.md");

      fireEvent.click(screen.getByRole("button", { name: "All chats" }));
      expect(onOpenAllChats).toHaveBeenCalledTimes(1);
    });

    it(`puts the keyboard on the chat that takes an archived chat's place, and on All chats once no other chat is left (${ISSUE})`, () => {
      const roadmap = chat("roadmap", 3);
      const offsite = chat("offsite", 5);
      const candidates = (items: ChatHistoryItem[]) => ({
        items,
        live: NO_LIVE,
        nowMs: NOW,
        leaveOut: NONE,
        archivedCount: 0,
      });
      const { rerender } = renderChats({ candidates: candidates([roadmap, offsite]) });
      screen.getByRole("button", { name: /roadmap/ }).focus();

      (document.activeElement as HTMLElement).blur();
      rerender({ candidates: candidates([offsite]) });
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /offsite/ }));

      (document.activeElement as HTMLElement).blur();
      rerender({ candidates: candidates([]) });
      expect(document.activeElement).toBe(screen.getByRole("button", { name: "All chats" }));
    });
  });
});
