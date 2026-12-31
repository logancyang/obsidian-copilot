import type { AgentSessionManager } from "@/agentMode/session/AgentSessionManager";
import {
  CopilotHomeChats,
  HomeChatSteps,
  useHomeChatData,
  type CopilotHomeChatsProps,
} from "@/agentMode/ui/home/CopilotHomeChats";
import type { AgentHistoryControls } from "@/agentMode/ui/hooks/useAgentHistoryControls";
import { installRadixMenuPolyfills } from "@/agentMode/ui/testing/radixMenuPolyfills";
import { inertChatActions } from "@/agentMode/ui/testing/recentChatFixtures";
import type { HomeChatPicks } from "@/agentMode/ui/home/homeChatPicks";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { AppContext } from "@/context";
import type CopilotPlugin from "@/main";
import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { App } from "obsidian";
import React from "react";

const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const ISSUE_1140 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1140";
const ISSUE_1146 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";
const NONE: ReadonlySet<string> = new Set();
const NO_LIVE = { waiting: NONE, running: NONE, attention: NONE };
const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-10T12:00:00Z");

function chat(id: string, overrides: Partial<ChatHistoryItem> = {}): ChatHistoryItem {
  return {
    id: `chats/${id}.md`,
    title: id,
    createdAt: new Date(NOW - 24 * HOUR),
    lastAccessedAt: new Date(NOW),
    ...overrides,
  };
}

function renderList(props: Partial<CopilotHomeChatsProps> = {}) {
  const onOpen = jest.fn();
  const onMarkRead = jest.fn();
  const list = (next: Partial<CopilotHomeChatsProps>) => (
    <AppContext.Provider value={new App()}>
      <CopilotHomeChats
        items={[]}
        live={NO_LIVE}
        openChatIds={NONE}
        getTeammate={() => undefined}
        projectNamesById={{}}
        actions={inertChatActions()}
        resolveImageSrc={() => undefined}
        onOpen={onOpen}
        onOpenFile={jest.fn()}
        onMarkRead={onMarkRead}
        onMarkDone={jest.fn()}
        onFocusLost={jest.fn()}
        {...next}
      />
    </AppContext.Provider>
  );
  const view = render(list(props));
  return {
    ...view,
    onOpen,
    onMarkRead,
    relayout: (oneLine: boolean) => view.rerender(list({ ...props, oneLine })),
    update: (next: Partial<CopilotHomeChatsProps>) => view.rerender(list({ ...props, ...next })),
  };
}

function picks(overrides: Partial<HomeChatPicks>): HomeChatPicks {
  return {
    needYou: [],
    pinned: [],
    recent: [],
    anyRunning: false,
    showAllChats: true,
    ...overrides,
  };
}

function cardTitles(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll("[data-recent-chat-card] > button")).map(
    (button) => button.querySelector(".tw-truncate")?.textContent ?? ""
  );
}

function fakeManager() {
  const listeners = new Set<() => void>();
  let revision = 0;
  const manager = {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getHistoryRevision: () => revision,
    getOpenChatIds: () => NONE,
    getRunningChatIds: () => NONE,
    getWaitingChatIds: () => NONE,
    getAttentionChatIds: () => NONE,
    markRead: jest.fn(async (_id: string) => {}),
    markDone: jest.fn(async (_id: string) => {}),
  };
  return {
    manager: manager as unknown as AgentSessionManager,
    markRead: manager.markRead,
    markDone: manager.markDone,
    changeHistory: () =>
      act(() => {
        revision += 1;
        listeners.forEach((listener) => listener());
      }),
  };
}

function fakePlugin() {
  let onChanged: ((file: unknown, data: string, cache: unknown) => void) | undefined;
  const plugin = {
    app: {
      metadataCache: {
        on: (_name: string, callback: typeof onChanged) => {
          onChanged = callback;
          return {};
        },
        offref: jest.fn(),
      },
      vault: { getAbstractFileByPath: () => null },
    },
  };
  return {
    plugin: plugin as unknown as CopilotPlugin,
    changeNote: (frontmatter: Record<string, unknown>) =>
      act(() => onChanged?.({}, "", { frontmatter })),
  };
}

function fakeHistory(): AgentHistoryControls {
  const done = jest.fn(async () => {});
  return {
    loadChatHistory: jest.fn(async () => {}),
    updateChatTitle: done,
    copyChatLink: done,
    getChatBookmarkState: jest.fn(async () => "not-bookmarked"),
    setChatBookmarked: done,
    deleteChat: done,
    openSourceFile: jest.fn(async () => {}),
    closeSession: done,
    setChatPinned: done,
    setChatArchived: done,
    deleteChats: done,
    archiveChats: done,
  } as unknown as AgentHistoryControls;
}

const RealIntersectionObserver = window.IntersectionObserver;
let observed: { target: Element; callback: IntersectionObserverCallback }[] = [];
let listEndStaysInView = false;

function fakeIntersectionObserver(callback: IntersectionObserverCallback) {
  return {
    observe: (target: Element) => {
      observed.push({ target, callback });
      if (listEndStaysInView) {
        callback(
          [
            { isIntersecting: false } as IntersectionObserverEntry,
            { isIntersecting: true } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver
        );
      }
    },
    disconnect: () => {
      observed = observed.filter((entry) => entry.callback !== callback);
    },
  };
}

function setInView(target: Element, isIntersecting: boolean) {
  for (const entry of observed.filter((entry) => entry.target === target)) {
    entry.callback(
      [{ isIntersecting } as IntersectionObserverEntry],
      {} as unknown as IntersectionObserver
    );
  }
}

function regularSteps(): HTMLElement[] {
  const card = document.querySelector("[data-recent-chat-list] > div [data-recent-chat-card]");
  return Array.from(card?.parentElement?.parentElement?.children ?? []) as HTMLElement[];
}

function reachListEnd() {
  const last = regularSteps().at(-1);
  if (last) setInView(last, true);
}

function jumpToListEnd() {
  listEndStaysInView = true;
  reachListEnd();
}

describe("CopilotHomeChats", () => {
  beforeEach(() => {
    installRadixMenuPolyfills();
    observed = [];
    listEndStaysInView = false;
    window.IntersectionObserver = jest.fn(
      fakeIntersectionObserver
    ) as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    window.IntersectionObserver = RealIntersectionObserver;
  });

  describe("CopilotHomeChats()", () => {
    it(`lists the chats that need the user first under a "2 need you" heading, then every other chat, each group newest first (${ISSUE_1134})`, () => {
      const { container } = renderList({
        items: [
          chat("read old", { lastMessageAt: NOW - 3 * HOUR }),
          chat("unread", { unread: true, lastMessageAt: NOW - 2 * HOUR }),
          chat("read new", { lastMessageAt: NOW - HOUR }),
          chat("waiting", { lastMessageAt: NOW - 4 * HOUR }),
        ],
        live: { ...NO_LIVE, waiting: new Set(["chats/waiting.md"]) },
      });

      const group = screen.getByRole("region", { name: "2 need you" });
      expect(cardTitles(group)).toEqual(["unread", "waiting"]);
      expect(cardTitles(container)).toEqual(["unread", "waiting", "read new", "read old"]);
    });

    it(`heads a group of one chat "1 needs you" (${ISSUE_1134})`, () => {
      renderList({ items: [chat("unread", { unread: true })] });

      expect(screen.getByRole("region", { name: "1 needs you" })).toBeTruthy();
    });

    it(`shows no needs-you group when nothing needs the user, and lists a running chat with the rest (${ISSUE_1134})`, () => {
      const { container } = renderList({
        items: [chat("running", { unread: true }), chat("read")],
        live: { ...NO_LIVE, running: new Set(["chats/running.md"]) },
      });

      expect(screen.queryByRole("region")).toBeNull();
      expect(cardTitles(container)).toEqual(["running", "read"]);
    });

    it(`lists every chat that needs the user and pages the other chats 50 at a time as the list reaches its end, however many chats need the user (${ISSUE_1134})`, () => {
      const items = [
        ...Array.from({ length: 120 }, (_, i) => chat(`unread ${i}`, { unread: true })),
        ...Array.from({ length: 60 }, (_, i) => chat(`read ${i}`)),
      ];
      const regularShown = () =>
        cardTitles(container).filter((title) => title.startsWith("read")).length;

      const { container } = renderList({ items });
      expect(cardTitles(screen.getByRole("region", { name: "120 need you" }))).toHaveLength(120);
      expect(regularShown()).toBe(50);

      act(() => reachListEnd());
      expect(regularShown()).toBe(60);
    });

    it(`loads every next step of regular chats while the end of the list stays in view, as after the user jumps to the end (${ISSUE_1134})`, () => {
      const items = Array.from({ length: 133 }, (_, i) => chat(`read ${i}`));
      const { container } = renderList({ items });

      act(() => jumpToListEnd());

      expect(cardTitles(container)).toHaveLength(133);
    });

    it(`keeps only the height of a step of 50 regular chats that is far out of view, unless it holds the keyboard, and lists its chats again as it nears the view, so thousands of loaded chats scroll without a stall (${ISSUE_1134})`, () => {
      const items = Array.from({ length: 120 }, (_, i) => chat(`read ${i}`));
      renderList({ items });
      act(() => reachListEnd());
      expect(regularSteps().map((step) => cardTitles(step).length)).toEqual([50, 50]);
      const first = regularSteps()[0];

      act(() => setInView(first, false));
      expect(cardTitles(first)).toEqual([]);
      expect(first.style.height).toBe("0px");
      expect(cardTitles(regularSteps()[1])).toHaveLength(50);

      act(() => setInView(first, true));
      expect(cardTitles(first)[0]).toBe("read 0");

      (first.querySelector("[data-recent-chat-card] > button") as HTMLElement).focus();
      act(() => setInView(first, false));
      expect(cardTitles(first)).toHaveLength(50);
    });

    it(`keeps a step far out of view listed while the step beside it holds the keyboard or one of its cards has its menu open, so Tab, Shift+Tab and the menu still reach it after the user scrolls away (${ISSUE_1134})`, () => {
      const items = Array.from({ length: 150 }, (_, i) => chat(`read ${i}`));
      renderList({ items });
      act(() => reachListEnd());
      act(() => reachListEnd());
      const [first, second, third] = regularSteps();

      (second.querySelector("[data-recent-chat-card] > button") as HTMLElement).focus();
      act(() => setInView(first, false));
      act(() => setInView(third, false));
      expect(cardTitles(first)).toHaveLength(50);
      expect(cardTitles(third)).toHaveLength(50);

      act(() => (document.activeElement as HTMLElement).blur());
      fireEvent.contextMenu(screen.getByRole("button", { name: /^read 0/ }));
      act(() => setInView(first, false));
      act(() => setInView(third, false));
      expect(screen.getByRole("menu")).toBeTruthy();
      expect(cardTitles(first)).toHaveLength(50);
      expect(cardTitles(third)).toEqual([]);
    });

    it(`puts the keyboard on the next chat when the focused chat leaves from the end of a step and the next chat moves up into that step (${ISSUE_1134})`, () => {
      const items = Array.from({ length: 60 }, (_, i) =>
        chat(`read ${i}`, { lastMessageAt: NOW - i * HOUR })
      );
      const { rerender } = renderList({ items });
      act(() => reachListEnd());
      screen.getByRole("button", { name: /^read 49/ }).focus();

      rerender(
        <AppContext.Provider value={new App()}>
          <CopilotHomeChats
            items={items.filter((item) => item.title !== "read 49")}
            live={NO_LIVE}
            openChatIds={NONE}
            getTeammate={() => undefined}
            projectNamesById={{}}
            actions={inertChatActions()}
            resolveImageSrc={() => undefined}
            onOpen={jest.fn()}
            onOpenFile={jest.fn()}
            onMarkRead={jest.fn()}
            onMarkDone={jest.fn()}
            onFocusLost={jest.fn()}
          />
        </AppContext.Provider>
      );

      expect(document.activeElement).toBe(screen.getByRole("button", { name: /^read 50/ }));
    });

    it(`lists one-line rows in a short pane, the needs-you group still first and set apart, with no gap between rows and no space under the group (${ISSUE_1140})`, () => {
      const { container } = renderList({
        items: [chat("unread", { unread: true }), chat("read")],
        oneLine: true,
      });
      const group = screen.getByRole("region", { name: "1 needs you" });
      const regular = container.querySelector("[data-recent-chat-list] > div")!;

      expect(cardTitles(container)).toEqual(["unread", "read"]);
      expect(group.className.split(" ")).toEqual(
        expect.arrayContaining(["tw-bg-modifier-hover", "tw-mb-0", "tw-py-0"])
      );
      expect(group.lastElementChild!.className).toContain("tw-gap-0 tw-pb-0.5");
      expect(regular.className).toContain("tw-gap-0 tw-pb-0.5 tw-pt-0");
      expect(regular.firstElementChild!.className).toContain("tw-gap-0");
      expect(
        Array.from(container.querySelectorAll("[data-recent-chat-card] > button")).map((row) =>
          row.className.includes("tw-h-[30px]")
        )
      ).toEqual([true, true]);
    });

    it(`gives a step far out of view the height of its 30px rows once the pane turns short, and its measured card height again once the pane is tall, so the list keeps its length as the layout switches (${ISSUE_1140})`, () => {
      const items = Array.from({ length: 120 }, (_, i) => chat(`read ${i}`));
      const { container, relayout } = renderList({ items });
      act(() => reachListEnd());
      const first = container.querySelector("[data-recent-chat-card]")!
        .parentElement as HTMLElement;
      Object.defineProperty(first, "offsetHeight", { value: 3700, configurable: true });
      act(() => setInView(first, false));
      expect(first.style.height).toBe("3700px");

      relayout(true);
      expect(first.style.height).toBe("1500px");

      relayout(false);
      expect(first.style.height).toBe("3700px");
    });

    it(`keeps the one-line steps beside the chat holding the keyboard listed while they are far out of view, before and after the pane crosses the short-pane height (${ISSUE_1140})`, () => {
      const items = Array.from({ length: 150 }, (_, i) => chat(`read ${i}`));
      const { relayout } = renderList({ items, oneLine: true });
      act(() => reachListEnd());
      act(() => reachListEnd());
      const [first, second, third] = regularSteps();

      (second.querySelector("[data-recent-chat-card] > button") as HTMLElement).focus();
      act(() => setInView(first, false));
      act(() => setInView(third, false));
      expect(cardTitles(first)).toHaveLength(50);
      expect(cardTitles(third)).toHaveLength(50);
      expect(first.querySelector("[data-recent-chat-card] > button")!.className).toContain(
        "tw-h-[30px]"
      );

      relayout(false);
      act(() => setInView(first, false));
      expect(cardTitles(first)).toHaveLength(50);
      expect(document.activeElement!.closest("[data-recent-chat-card]")!.parentElement).toBe(
        second
      );
    });

    it(`keeps the chat at the top of the view, or the chat holding the keyboard, at the same place as the pane crosses the short-pane height either way, since the browser does not hold a list whose rows change height in place (${ISSUE_1140})`, () => {
      const items = Array.from({ length: 10 }, (_, i) => chat(`read ${i}`));
      const { container, relayout } = renderList({ items });
      const list = container.querySelector<HTMLElement>("[data-recent-chat-list]")!;
      const row = (title: string) =>
        screen.getByRole("button", { name: new RegExp(`^${title}`) }).parentElement!;
      const place = (element: Element, top: () => number) =>
        jest
          .spyOn(element, "getBoundingClientRect")
          .mockImplementation(() => ({ top: top(), bottom: top() + 30 }) as DOMRect);
      const short = () => row("read 4").firstElementChild!.className.includes("tw-h-[30px]");
      jest
        .spyOn(list, "getBoundingClientRect")
        .mockReturnValue({ top: 100, bottom: 400 } as DOMRect);
      let scrollTop = 0;
      Object.defineProperty(list, "scrollTop", {
        get: () => scrollTop,
        set: (value: number) => (scrollTop = value),
      });
      place(row("read 3"), () => 60);
      place(row("read 4"), () => (short() ? 250 : 120));
      place(row("read 6"), () => (short() ? 160 : 300));
      list.scrollTop = 500;

      relayout(true);
      expect(list.scrollTop).toBe(630);

      row("read 6").querySelector("button")!.focus();
      relayout(false);
      expect(list.scrollTop).toBe(630 + 140);
    });

    it(`hands the keyboard to the chat itself when the pane turns short while one of its changed files holds it, so the keyboard never drops to the page (${ISSUE_1140})`, () => {
      const { relayout } = renderList({
        items: [chat("edited", { changedFiles: [{ path: "Plan.md", status: "modified" }] })],
      });
      screen.getByRole("button", { name: "Plan.md" }).focus();

      relayout(true);

      expect(screen.queryByRole("button", { name: "Plan.md" })).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /^edited/ }));
    });

    it(`on the home, draws the chats it picked in three groups: those that need the user as tinted cards with their replies under the blue heading counting them, then Pinned as one-line rows and Recent as cards with their latest message, both with their projects, leaving the scrolling to the home around it (${ISSUE_1146}, https://github.com/Brevilabs/obsidian-copilot-private/issues/1060)`, () => {
      const { container } = renderList({
        picks: picks({
          needYou: [
            chat("unread", {
              unread: true,
              reply: { kind: "reply", text: "Two headlines.", images: [] },
            }),
          ],
          pinned: [chat("pinned", { pinnedAt: NOW })],
          recent: [
            chat("read", {
              projectId: "fall",
              reply: { kind: "reply", text: "Pick three.", images: [] },
            }),
          ],
        }),
        projectNamesById: { fall: "Fall launch" },
      });
      const group = screen.getByRole("region", { name: "1 needs you" });
      const recent = screen.getByRole("region", { name: "Recent" });

      expect(cardTitles(group)).toEqual(["unread"]);
      expect(within(group).getByText("Two headlines.")).toBeTruthy();
      expect(group.querySelector("[data-recent-chat-card]")!.parentElement!.className).toContain(
        "--color-blue"
      );
      expect(cardTitles(screen.getByRole("region", { name: "Pinned" }))).toEqual(["pinned"]);
      expect(cardTitles(recent)).toEqual(["read"]);
      expect(within(recent).getByText("Pick three.")).toBeTruthy();
      expect(within(recent).getByLabelText("Project: Fall launch")).toBeTruthy();
      expect(container.querySelector("[data-recent-chat-list]")!.className).not.toContain(
        "tw-overflow-y-auto"
      );
    });

    it(`on the home, keeps the keyboard on the same control of a chat that moves to another group, as Mark as read, Pin chat and Unpin chat move it, and on the chat itself when that control is gone (${ISSUE_1146})`, () => {
      const unread = chat("unread", { unread: true });
      const read = chat("unread");
      const pinned = chat("unread", { pinnedAt: NOW });
      const { update } = renderList({ picks: picks({ needYou: [unread] }) });
      const card = () => document.querySelector<HTMLElement>("[data-recent-chat-card]")!;
      const moreActions = () => within(card()).getByRole("button", { name: "More actions" });

      fireEvent.click(within(card()).getByRole("button", { name: "Mark as read" }));
      update({ picks: picks({ recent: [read] }) });
      expect(document.activeElement).toBe(card().querySelector(":scope > button"));

      moreActions().focus();
      update({ picks: picks({ pinned: [pinned] }) });
      expect(document.activeElement).toBe(moreActions());

      update({ picks: picks({ recent: [read] }) });
      expect(document.activeElement).toBe(moreActions());
    });

    it(`on the home, offers Archive chat on every card and row, tall or short, archiving the chat as its menu's Archive chat does, and puts the keyboard on the chat that takes its place (${ISSUE_1134})`, () => {
      const onSetChatArchived = jest.fn(async () => {});
      const needsYou = chat("needs you", { unread: true });
      const pinned = chat("pinned", { pinnedAt: NOW });
      const recent = chat("recent");
      const next = chat("next");
      const shown = picks({
        needYou: [needsYou],
        pinned: [pinned],
        recent: [recent],
      });
      const { update } = renderList({
        picks: shown,
        actions: inertChatActions({ onSetChatArchived }),
      });
      const archiveButtons = () => screen.getAllByRole("button", { name: "Archive chat" });

      for (const oneLine of [false, true]) {
        update({ oneLine });
        expect(archiveButtons()).toHaveLength(3);
        archiveButtons().forEach((button) => fireEvent.click(button));
        expect(onSetChatArchived.mock.calls).toEqual([
          [needsYou.id, true],
          [pinned.id, true],
          [recent.id, true],
        ]);
        onSetChatArchived.mockClear();
      }

      const recentArchive = archiveButtons()[2];
      recentArchive.focus();
      act(() => recentArchive.blur());
      update({ oneLine: true, picks: { ...shown, recent: [next] } });
      expect(document.activeElement).toBe(screen.getByRole("button", { name: /^next/ }));
    });

    it(`on the home, draws no heading for a group with no chat (${ISSUE_1146})`, () => {
      renderList({ picks: picks({ recent: [chat("read")] }) });

      expect(screen.queryByRole("region", { name: /need/ })).toBeNull();
      expect(screen.queryByRole("region", { name: "Pinned" })).toBeNull();
      expect(cardTitles(screen.getByRole("region", { name: "Recent" }))).toEqual(["read"]);
    });

    it(`on the home in a short pane, draws every chat as a one-line row, the ones that need the user included (${ISSUE_1146})`, () => {
      renderList({
        picks: picks({
          needYou: [
            chat("unread", {
              unread: true,
              reply: { kind: "reply", text: "Two headlines.", images: [] },
            }),
          ],
        }),
        oneLine: true,
      });

      expect(cardTitles(screen.getByRole("region", { name: "1 needs you" }))).toEqual(["unread"]);
      expect(screen.queryByText("Two headlines.")).toBeNull();
    });

    it(`in All chats, tints each chat that needs the user as the home does (${ISSUE_1146})`, () => {
      renderList({ items: [chat("unread", { unread: true })] });

      expect(
        screen
          .getByRole("region", { name: "1 needs you" })
          .querySelector("[data-recent-chat-card]")!.parentElement!.className
      ).toContain("--color-blue");
    });

    it("tints only the unread chats among those that need the user, on the home and in All chats, so a read chat still waiting on the user stands apart (https://github.com/Brevilabs/obsidian-copilot-private/issues/1187)", () => {
      const unread = chat("unread", { unread: true });
      const asks = chat("asks", { attention: "waiting" });
      const tileOf = (title: string) =>
        screen
          .getAllByRole("button", { name: new RegExp(`^${title}`) })[0]
          .closest("[data-chat-tile]")!.className;

      const { unmount } = renderList({ picks: picks({ needYou: [unread, asks] }) });
      expect(tileOf("unread")).toContain("--color-blue");
      expect(tileOf("asks")).not.toContain("--color-blue");
      unmount();

      renderList({ items: [unread, asks] });
      expect(tileOf("unread")).toContain("--color-blue");
      expect(tileOf("asks")).not.toContain("--color-blue");
    });

    it(`renders nothing when there are no chats to list, archived ones aside (${ISSUE_1134})`, () => {
      const { container } = renderList({ items: [chat("gone", { archivedAt: NOW })] });

      expect(container.innerHTML).toBe("");
    });

    it(`offers Mark as read on an unread chat but not on one waiting for the user's answer (https://github.com/Brevilabs/obsidian-copilot-private/issues/1063)`, () => {
      const { onMarkRead } = renderList({
        items: [
          chat("unread", { unread: true, lastMessageAt: NOW }),
          chat("waiting", { unread: true }),
        ],
        live: { ...NO_LIVE, waiting: new Set(["chats/waiting.md"]) },
      });

      expect(screen.getAllByRole("button", { name: "Mark as read" })).toHaveLength(1);
      fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
      expect(onMarkRead).toHaveBeenCalledWith("chats/unread.md");
    });

    it("keeps a read chat whose agent waits on the user among the chats that need the user, offering Mark as done instead of Mark as read and saying Copilot's AI flagged it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1187)", () => {
      const onMarkDone = jest.fn();
      renderList({
        items: [
          chat("answered", { lastMessageAt: NOW }),
          chat("asks", { attention: "waiting", unread: true, lastMessageAt: NOW - HOUR }),
        ],
        onMarkDone,
      });

      expect(screen.queryByRole("button", { name: "Mark as read" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Mark as done" }));
      expect(onMarkDone).toHaveBeenCalledWith("chats/asks.md");
      expect(
        screen.getByRole("img", { name: "Copilot's AI decided this chat needs you" })
      ).toBeTruthy();
    });

    it("gives a chat waiting on a request its plain waiting status, not Copilot's AI flag, even with an earlier verdict saved (https://github.com/Brevilabs/obsidian-copilot-private/issues/1187)", () => {
      renderList({
        items: [chat("asks", { attention: "waiting" })],
        live: { ...NO_LIVE, waiting: new Set(["chats/asks.md"]) },
      });

      expect(screen.getByText("Waiting for you")).toBeTruthy();
      expect(
        screen.queryByRole("img", { name: "Copilot's AI decided this chat needs you" })
      ).toBeNull();
    });

    it(`names each card's project and opens the chat on click (${ISSUE_1134})`, () => {
      const { onOpen } = renderList({
        items: [chat("launch", { projectId: "fall" })],
        projectNamesById: { fall: "Fall launch" },
      });

      expect(screen.getByLabelText("Project: Fall launch")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /launch/ }));
      expect(onOpen).toHaveBeenCalledWith("chats/launch.md");
    });

    it(`selects several chats with Cmd-click and Shift-click and offers Archive N chats and Delete N chats for them, and Escape clears the selection (${ISSUE_1134})`, () => {
      const { container, onOpen } = renderList({
        items: ["a", "b", "c"].map((id, index) => chat(id, { lastMessageAt: NOW - index * HOUR })),
      });
      const card = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}`) });

      fireEvent.click(card("a"), { metaKey: true });
      fireEvent.click(card("c"), { shiftKey: true });
      fireEvent.contextMenu(card("b"));

      expect(onOpen).not.toHaveBeenCalled();
      expect(
        within(screen.getByRole("menu"))
          .getAllByRole("menuitem")
          .map((item) => item.textContent)
      ).toEqual(["Archive 3 chats", "Delete 3 chats"]);
      fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
      fireEvent.keyDown(container.querySelector("[data-recent-chat-list]")!, { key: "Escape" });
      expect(container.querySelectorAll(".tw-ring-1")).toHaveLength(0);
    });

    it(`puts the keyboard on the card now in the focused card's place when a confirm dialog's chats leave, or on the input once no chat is left, and leaves the focus alone while that chat is listed (${ISSUE_1134})`, () => {
      const items = ["a", "b", "c", "d"].map((id, index) =>
        chat(id, { lastMessageAt: NOW - index * HOUR })
      );
      const onFocusLost = jest.fn();
      const { rerender } = renderList({ items, onFocusLost });
      const card = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title}`) });
      const relist = (listed: ChatHistoryItem[]) =>
        rerender(
          <AppContext.Provider value={new App()}>
            <CopilotHomeChats
              items={listed}
              live={NO_LIVE}
              openChatIds={NONE}
              getTeammate={() => undefined}
              projectNamesById={{}}
              actions={inertChatActions()}
              resolveImageSrc={() => undefined}
              onOpen={jest.fn()}
              onOpenFile={jest.fn()}
              onMarkRead={jest.fn()}
              onMarkDone={jest.fn()}
              onFocusLost={onFocusLost}
            />
          </AppContext.Provider>
        );

      card("a").focus();
      act(() => (document.activeElement as HTMLElement).blur());
      relist([{ ...items[0], title: "a renamed" }, ...items.slice(1)]);
      expect(document.activeElement).toBe(document.body);

      card("b").focus();
      act(() => (document.activeElement as HTMLElement).blur());
      relist([items[0], items[3]]);
      expect(document.activeElement).toBe(card("d"));

      act(() => (document.activeElement as HTMLElement).blur());
      relist([]);
      expect(onFocusLost).toHaveBeenCalledTimes(1);
    });

    it(`puts the keyboard on the input when the home drops the list because a confirm dialog removed its last chats (${ISSUE_1134})`, () => {
      const onFocusLost = jest.fn();
      const { unmount } = renderList({ items: [chat("a")], onFocusLost });
      screen.getByRole("button", { name: /^a/ }).focus();
      act(() => (document.activeElement as HTMLElement).blur());
      unmount();
      expect(onFocusLost).toHaveBeenCalledTimes(1);
    });
  });

  describe("HomeChatSteps()", () => {
    it(`draws the first 50 items in a step with the gap between cards, or none between one-line rows, and draws the next step once the last nears the view (${ISSUE_1134})`, () => {
      const items = Array.from({ length: 70 }, (_, i) => chat(`row ${i}`));
      const renderRow = (item: ChatHistoryItem) => (
        <div key={item.id} data-row="">
          {item.title}
        </div>
      );
      const { container, rerender } = render(
        <div data-recent-chat-list="">
          <HomeChatSteps items={items} renderCard={renderRow} oneLine={false} />
        </div>
      );
      const steps = () => Array.from(container.firstElementChild!.children) as HTMLElement[];
      expect(steps()).toHaveLength(1);
      expect(steps()[0].querySelectorAll("[data-row]")).toHaveLength(50);
      expect(steps()[0].className).toContain("tw-gap-0.5");

      act(() => setInView(steps()[0], true));
      expect(steps().map((step) => step.querySelectorAll("[data-row]").length)).toEqual([50, 20]);

      rerender(
        <div data-recent-chat-list="">
          <HomeChatSteps items={items} renderCard={renderRow} oneLine />
        </div>
      );
      expect(steps()[0].className).toContain("tw-gap-0");
      expect(steps()[0].className).not.toContain("tw-gap-0.5");
    });
  });

  describe("useHomeChatData()", () => {
    it(`reloads the chats on mount and whenever the chat history changes (${ISSUE_1134})`, () => {
      const { manager, changeHistory } = fakeManager();
      const history = fakeHistory();
      renderHook(() => useHomeChatData(manager, fakePlugin().plugin, history));
      expect(history.loadChatHistory).toHaveBeenCalledTimes(1);

      changeHistory();

      expect(history.loadChatHistory).toHaveBeenCalledTimes(2);
    });

    it(`reloads the chats when a chat note's properties change, and not for other notes (${ISSUE_1134})`, () => {
      const { manager } = fakeManager();
      const { plugin, changeNote } = fakePlugin();
      const history = fakeHistory();
      renderHook(() => useHomeChatData(manager, plugin, history));

      changeNote({ mode: "note" });
      expect(history.loadChatHistory).toHaveBeenCalledTimes(1);
      changeNote({ mode: "agent" });
      expect(history.loadChatHistory).toHaveBeenCalledTimes(2);
    });

    it(`marks a chat read through the manager and hands the list the history's chat actions (${ISSUE_1134})`, () => {
      const { manager, markRead } = fakeManager();
      const history = fakeHistory();
      const { result } = renderHook(() => useHomeChatData(manager, fakePlugin().plugin, history));

      result.current.onMarkRead("chats/a.md");
      result.current.actions.onOpenSourceFile("chats/a.md");
      void result.current.actions.onArchiveChats(["chats/a.md"]);

      expect(markRead).toHaveBeenCalledWith("chats/a.md");
      expect(history.openSourceFile).toHaveBeenCalledWith("chats/a.md");
      expect(history.archiveChats).toHaveBeenCalledWith(["chats/a.md"]);
    });

    it("marks a chat done through the manager (https://github.com/Brevilabs/obsidian-copilot-private/issues/1187)", () => {
      const { manager, markDone } = fakeManager();
      const { result } = renderHook(() =>
        useHomeChatData(manager, fakePlugin().plugin, fakeHistory())
      );

      result.current.onMarkDone("chats/a.md");

      expect(markDone).toHaveBeenCalledWith("chats/a.md");
    });
  });
});
