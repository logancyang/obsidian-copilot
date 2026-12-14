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
const NONE: ReadonlySet<string> = new Set();
const NO_LIVE = { waiting: NONE, running: NONE, attention: NONE };
const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-10T12:00:00Z");
const CARD_PX = 100;
let cardPx = CARD_PX;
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
    get: () => Math.max(height, cards(room).length * cardPx + BELOW_CHATS_PX),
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
      const index = cards().indexOf(this as HTMLElement);
      return index === -1
        ? realRect.call(this)
        : ({ top: cardPx * index, bottom: cardPx * (index + 1) } as DOMRect);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    observers.length = 0;
    cardPx = CARD_PX;
    document.body.innerHTML = "";
  });

  describe("CopilotChatBarChats()", () => {
    it(`lists the other chats by the home's rule: those that need the user as tinted cards under "N need you", then Pinned and Recent as one-line rows, then the All chats link, leaving out the open chat (${ISSUE})`, () => {
      const items = [
        chat("open", 1, { unread: true }),
        chat("launch", 2, {
          unread: true,
          reply: { kind: "reply", text: "Two headlines.", images: [] },
        }),
        chat("interview", 120, { pinnedAt: NOW }),
        chat("roadmap", 3),
        chat("offsite", 5),
      ];
      renderChats({
        candidates: {
          items,
          live: NO_LIVE,
          nowMs: NOW,
          leaveOut: new Set(["chats/open.md"]),
          archivedCount: 0,
        },
      });

      const needYou = screen.getByRole("region", { name: "1 needs you" });
      expect(cardTitles(needYou)).toEqual(["launch"]);
      expect(within(needYou).getByText("Two headlines.")).toBeTruthy();
      expect(needYou.querySelector("[data-chat-tile]")).not.toBeNull();
      expect(cardTitles(screen.getByRole("region", { name: "Pinned" }))).toEqual(["interview"]);
      expect(cardTitles(screen.getByRole("region", { name: "Recent" }))).toEqual([
        "roadmap",
        "offsite",
      ]);
      expect(cardTitles()).not.toContain("open");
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
        chat("busy-for-days", 120),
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

    it(`draws every chat as a one-line row, those that need the user included, in a pane shorter than 600px (${ISSUE})`, () => {
      const items = [
        chat("launch", 2, {
          unread: true,
          reply: { kind: "reply", text: "Two headlines.", images: [] },
        }),
      ];
      renderChats({
        candidates: { items, live: NO_LIVE, nowMs: NOW, leaveOut: NONE, archivedCount: 0 },
        oneLine: true,
      });

      expect(cardTitles(screen.getByRole("region", { name: "1 needs you" }))).toEqual(["launch"]);
      expect(screen.queryByText("Two headlines.")).toBeNull();
    });

    it(`says No other chats when the open chat is the only one, and still offers All chats (${ISSUE})`, () => {
      renderChats({
        candidates: {
          items: [chat("open", 1)],
          live: NO_LIVE,
          nowMs: NOW,
          leaveOut: new Set(["chats/open.md"]),
          archivedCount: 0,
        },
      });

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

    it(`opens a chat it lists and opens All chats from its link (${ISSUE})`, () => {
      const { onOpen, onOpenAllChats } = renderChats({
        candidates: {
          items: [chat("roadmap", 3)],
          live: NO_LIVE,
          nowMs: NOW,
          leaveOut: NONE,
          archivedCount: 0,
        },
      });

      fireEvent.click(screen.getByRole("button", { name: /roadmap/ }));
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
