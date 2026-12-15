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
const CARD_PX = 100;
let cardPx = CARD_PX;
let lastCardExtraPx = 0;
const BELOW_CHATS_PX = 60;

function chat(id: string, hoursAgo: number, overrides: Partial<ChatHistoryItem> = {}) {
  return {
    id: `chats/${id}.md`,
    title: id,
    createdAt: new Date(NOW - hoursAgo * HOUR),
    lastAccessedAt: new Date(NOW),
    ...overrides,
  } satisfies ChatHistoryItem;
}

const observers: FakeResizeObserver[] = [];

class FakeResizeObserver {
  readonly targets = new Set<Element>();
  constructor(readonly callback: () => void) {
    observers.push(this);
  }
  observe(target: Element): void {
    this.targets.add(target);
  }
  disconnect(): void {
    this.targets.clear();
  }
}

function resize(target: Element): void {
  act(() => {
    for (const observer of observers) if (observer.targets.has(target)) observer.callback();
  });
}

function cards(within: ParentNode = document): HTMLElement[] {
  return Array.from(within.querySelectorAll<HTMLElement>("[data-recent-chat-card]"));
}

function cardTitles(within?: ParentNode): string[] {
  return cards(within).map(
    (card) => card.querySelector(":scope > button .tw-truncate")?.textContent ?? ""
  );
}

function roomOfHeight(height: number): HTMLElement {
  const room = document.createElement("div");
  document.body.append(room);
  Object.defineProperty(room, "clientHeight", { get: () => height });
  Object.defineProperty(room, "scrollHeight", {
    get: () => Math.max(height, cards(room).length * cardPx + lastCardExtraPx + BELOW_CHATS_PX),
  });
  return room;
}

function renderChats(props: Partial<CopilotChatBarChatsProps> & { room?: HTMLElement }) {
  const room = props.room ?? roomOfHeight(2000);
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
        room={room}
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
        onOpenAllChats={onOpenAllChats}
        {...props}
        {...next}
      />
    </AppContext.Provider>
  );
  const view = render(element({}), { container: room });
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
    (window as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    const realRect = Element.prototype.getBoundingClientRect;
    jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element
    ) {
      const rows = cards();
      const index = rows.indexOf(this as HTMLElement);
      const extra = index === rows.length - 1 ? lastCardExtraPx : 0;
      return index === -1
        ? realRect.call(this)
        : ({ top: cardPx * index, bottom: cardPx * (index + 1) + extra } as DOMRect);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    observers.length = 0;
    cardPx = CARD_PX;
    lastCardExtraPx = 0;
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

    it(`watches only visible Recent rows and refits the far-down current card as its answer grows (${ACTIVITY_CARD}, ${ISSUE_1161})`, () => {
      const items = [chat("first", 1), chat("second", 2), chat("third", 3), chat("current", 120)];
      const current = items[3];
      const stop = jest.fn();
      const watchChatPreview = jest.fn(
        (_id: string, _publish: (value: NonNullable<ChatHistoryItem["lastMessage"]>) => void) =>
          stop
      );
      const room = roomOfHeight(2 * CARD_PX + BELOW_CHATS_PX);
      const { unmount } = renderChats({
        room,
        oneLine: true,
        currentChatId: current.id,
        previewSource: { watchChatPreview },
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
      });
      expect(watchChatPreview.mock.calls.map(([id]) => id)).toEqual([items[0].id, current.id]);
      const publish = watchChatPreview.mock.calls[1][1];
      act(() => publish({ kind: "reply", text: "New question", images: [] }));
      expect(screen.getByText("New question")).toBeTruthy();
      lastCardExtraPx = 30;
      act(() => publish({ kind: "reply", text: "Partial answer", images: [] }));
      expect(cardTitles()).toEqual(["current"]);
      expect(
        within(screen.getByRole("button", { current: true })).getByText("Partial answer")
      ).toBeTruthy();
      expect(screen.queryByText("New question")).toBeNull();
      expect(room.scrollHeight).toBeLessThanOrEqual(room.clientHeight);
      unmount();
      expect(stop).toHaveBeenCalledTimes(watchChatPreview.mock.calls.length);
    });

    it.each([false, true])(
      `shows the pending user question on a running current card in either pane size (${ACTIVITY_CARD}, short=%s)`,
      (oneLine) => {
        const old = { kind: "reply" as const, text: "Old answer", images: [] };
        const history = { reply: old, lastMessage: { ...old, text: "New question" } };
        const item = chat("June", 1, history);
        const live = { ...NO_LIVE, running: new Set([item.id]) };
        const { onOpen } = renderChats({
          oneLine,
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
      }
    );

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

    it(`fits the list into the room under the top bar without scrolling: every chat that needs the user counts in the heading, and the pinned and recent chats take the room that is left, in that order (${ISSUE})`, () => {
      const items = [
        chat("first", 1, { unread: true }),
        chat("second", 2, { unread: true }),
        chat("pinned", 3, { pinnedAt: NOW }),
        chat("recent", 4),
        chat("older", 5),
      ];
      renderChats({
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
        room: roomOfHeight(3 * CARD_PX + BELOW_CHATS_PX),
      });

      expect(screen.getByRole("region", { name: "2 need you" })).toBeTruthy();
      expect(cardTitles()).toEqual(["first", "second", "pinned"]);
      expect(screen.getByRole("button", { name: "All chats" })).toBeTruthy();
    });

    it(`keeps a running chat in a list too short for every chat, ahead of idle pinned and newer recent chats, drawn with its spinner (${ISSUE})`, () => {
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
        room: roomOfHeight(2 * CARD_PX + BELOW_CHATS_PX),
      });

      expect(cardTitles()).toEqual(["pinned", "busy-for-days"]);
      const busy = cards().find((card) => card.textContent?.includes("busy-for-days"))!;
      expect(within(busy).getByText("Responding")).toBeTruthy();
      expect(within(busy).getByText("Three notes left.")).toBeTruthy();
    });

    it(`keeps All chats in reach when a taller responding card takes a compact pinned row's place (${ISSUE})`, () => {
      const items = [
        chat("first", 1, { pinnedAt: NOW }),
        chat("second", 2, { pinnedAt: NOW - HOUR }),
        chat("busy", 3, {
          reply: { kind: "reply", text: "Three notes left.", images: [] },
        }),
      ];
      const live = { ...NO_LIVE, running: new Set(["chats/busy.md"]) };
      lastCardExtraPx = 50;
      const room = roomOfHeight(2 * CARD_PX + BELOW_CHATS_PX);
      renderChats({
        candidates: { items, live, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
        live,
        room,
      });

      expect(cardTitles()).toEqual(["busy"]);
      expect(screen.getByText("Responding")).toBeTruthy();
      expect(room.scrollHeight).toBeLessThanOrEqual(room.clientHeight);
    });

    it(`counts again when its chats grow in a room of the same height, as after a larger font, and settles on the chats that fit (${ISSUE})`, () => {
      const items = [
        chat("first", 1, { unread: true }),
        chat("second", 2, { unread: true }),
        chat("pinned", 3, { pinnedAt: NOW }),
        chat("recent", 4),
      ];
      const room = roomOfHeight(3 * CARD_PX + BELOW_CHATS_PX);
      renderChats({
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
        room,
      });
      expect(cardTitles()).toEqual(["first", "second", "pinned"]);

      cardPx = 150;
      resize(room);

      expect(cardTitles()).toEqual(["first", "second"]);
      expect(screen.getByRole("region", { name: "2 need you" })).toBeTruthy();
    });

    it(`keeps the Recent preview in a pane shorter than 600px while chats needing the user stay compact (${ACTIVITY_CARD})`, () => {
      const items = [
        chat("launch", 2, {
          unread: true,
          reply: { kind: "reply", text: "Two headlines.", images: [] },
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
      expect(screen.queryByText("Two headlines.")).toBeNull();
      expect(cardTitles(screen.getByRole("region", { name: "Recent" }))).toEqual(["roadmap"]);
      expect(screen.getByText("Move search to Q2.")).toBeTruthy();
    });

    it.each([6, 120])(
      `replaces only the last visible Recent card with the current chat from %i hours ago above All chats (${ISSUE_1161})`,
      (hours) => {
        const current = chat("current", hours, {
          reply: { kind: "reply", text: "Here are the dates.", images: [] },
        });
        const items = [
          chat("unread", 1, { unread: true }),
          chat("pinned", 2, { pinnedAt: NOW }),
          chat("newest", 3),
          chat("next", 4),
          chat("older", 5),
          current,
        ];
        const props = {
          currentChatId: current.id,
          candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
          room: roomOfHeight(4 * CARD_PX + BELOW_CHATS_PX),
          oneLine: true,
        };
        renderChats(props);

        expect(cardTitles()).toEqual(["unread", "pinned", "newest", "current"]);
        const recent = screen.getByRole("region", { name: "Recent" });
        expect(within(recent).getByRole("button", { current: true }).textContent).toContain(
          "Here are the dates."
        );
        expect(screen.getAllByRole("button").at(-1)).toBe(
          screen.getByRole("button", { name: "All chats" })
        );
        expect(props.room.scrollHeight).toBeLessThanOrEqual(props.room.clientHeight);
      }
    );

    it(`leaves attention and pinned rows intact when there is no Recent slot for the current chat (${ISSUE_1161})`, () => {
      const current = chat("current", 3);
      const items = [
        chat("unread", 1, { unread: true }),
        chat("pinned", 2, { pinnedAt: NOW }),
        current,
      ];
      const props = {
        currentChatId: current.id,
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
        room: roomOfHeight(2 * CARD_PX + BELOW_CHATS_PX),
      };
      renderChats(props);

      expect(cardTitles()).toEqual(["unread", "pinned"]);
      expect(screen.queryByRole("button", { current: true })).toBeNull();
    });

    it(`says No other chats for an empty history and still offers All chats (${ISSUE})`, () => {
      renderChats({});

      expect(screen.getByText("No other chats")).toBeTruthy();
      expect(cards()).toHaveLength(0);
      expect(screen.getByRole("button", { name: "All chats" })).toBeTruthy();
    });

    it(`shows only All chats when a short pane cannot fit the other recent chat (${ISSUE})`, () => {
      renderChats({
        room: roomOfHeight(BELOW_CHATS_PX),
        oneLine: true,
        candidates: {
          items: [chat("roadmap", 1)],
          live: NO_LIVE,
          nowMs: NOW,
          leaveOut: NONE,
          archivedCount: 0,
        },
      });

      expect(cards()).toHaveLength(0);
      expect(screen.queryByText("No other chats")).toBeNull();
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
