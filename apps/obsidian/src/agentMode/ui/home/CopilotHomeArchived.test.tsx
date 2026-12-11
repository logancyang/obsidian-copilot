import {
  CopilotHomeArchived,
  type CopilotHomeArchivedProps,
} from "@/agentMode/ui/home/CopilotHomeArchived";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import React, { useRef, useState } from "react";

const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";
const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-10T12:00:00Z");

function archivedChat(title: string, hoursAgo: number, overrides: Partial<ChatHistoryItem> = {}) {
  return {
    id: `chats/${title}.md`,
    title,
    createdAt: new Date(NOW - 1000 * HOUR),
    lastAccessedAt: new Date(NOW),
    lastMessageAt: NOW - hoursAgo * HOUR,
    archivedAt: NOW - HOUR,
    ...overrides,
  } satisfies ChatHistoryItem;
}

const SPRING = { id: "spring", name: "Spring campaign", archivedAt: NOW - HOUR };
const WEBSITE = { id: "website", name: "Website redesign", archivedAt: NOW - 2 * HOUR };
const TRIP = { id: "trip", name: "Trip notes", archivedAt: NOW - 3 * HOUR };

type ArchivedViewProps = Omit<CopilotHomeArchivedProps, "opened" | "onOpenArchive" | "onFocusLost">;

function OpenableArchived(props: ArchivedViewProps): React.ReactElement {
  const [opened, setOpened] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={backRef} type="button" onClick={() => setOpened(false)}>
        Back
      </button>
      <CopilotHomeArchived
        {...props}
        opened={opened}
        onOpenArchive={() => setOpened(true)}
        onFocusLost={() => backRef.current?.focus()}
      />
    </>
  );
}

function renderArchived(props: Partial<ArchivedViewProps> = {}) {
  const handlers = {
    onOpen: jest.fn(),
    onUnarchive: jest.fn(),
    onUnarchiveProject: jest.fn(),
  };
  const all: ArchivedViewProps = {
    list: <button type="button">Regular chat</button>,
    chats: [],
    projects: [],
    getTeammate: () => undefined,
    ...handlers,
    ...props,
  };
  const view = render(<OpenableArchived {...all} />);
  return {
    ...view,
    ...handlers,
    rerender: (next: Partial<ArchivedViewProps>) =>
      view.rerender(<OpenableArchived {...all} {...next} />),
  };
}

function history(): HTMLElement {
  return screen.getByRole("button", { name: "History" });
}

function backRow(): HTMLElement {
  return screen.getByRole("button", { name: "Back" });
}

function unseen(element: HTMLElement): boolean {
  return element.closest(".tw-invisible") !== null;
}

function openHistory(): void {
  fireEvent.click(history());
}

function archivedView(): HTMLElement {
  return document.querySelector<HTMLElement>(".tw-absolute[data-recent-chat-list]")!;
}

function buttonNames(): string[] {
  return within(archivedView())
    .queryAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent ?? "");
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
          [{ isIntersecting: true } as IntersectionObserverEntry],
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
    entry.callback([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver);
  }
}

function archivedSteps(): HTMLElement[] {
  const row = archivedView().querySelector("[data-recent-chat-card]");
  return Array.from(row?.parentElement?.parentElement?.children ?? []) as HTMLElement[];
}

function rowTitles(element: HTMLElement): string[] {
  return within(element)
    .queryAllByText(/^Archived \d+$/)
    .map((title) => title.textContent ?? "");
}

function manyArchived(count: number): ChatHistoryItem[] {
  return Array.from({ length: count }, (_, index) => archivedChat(`Archived ${index}`, index + 1));
}

describe("CopilotHomeArchived", () => {
  beforeEach(() => {
    observed = [];
    listEndStaysInView = false;
    window.IntersectionObserver = jest.fn(
      fakeIntersectionObserver
    ) as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    window.IntersectionObserver = RealIntersectionObserver;
  });

  describe("CopilotHomeArchived()", () => {
    it(`shows History as the row after the list, with no count, and keeps the archived chats out of reach until it opens (${ISSUE_1134})`, () => {
      const { container } = renderArchived({
        chats: [archivedChat("Roadmap pushback notes", 48)],
      });
      const regular = screen.getByRole("button", { name: "Regular chat" });

      expect(history().textContent).toBe("History");
      expect(regular.nextElementSibling).toBe(history());
      expect(screen.queryByText("Roadmap pushback notes")).toBeNull();
      expect(container.textContent).not.toMatch(/\d/);
    });

    it(`draws History as a 30px row with a bare clock in a short pane, and opens it with the archived rows inset 8px so their faces keep the list's left edge (https://github.com/Brevilabs/obsidian-copilot-private/issues/1140)`, () => {
      const { rerender } = renderArchived({ chats: [archivedChat("Roadmap pushback notes", 48)] });
      expect(history().className).toContain("tw-p-2");
      expect(history().firstElementChild!.className).toContain("tw-size-7");

      rerender({ oneLine: true });
      expect(history().className).toEqual(expect.stringMatching(/tw-h-\[30px\].*tw-py-0/));
      expect(history().firstElementChild!.className).toContain("tw-size-5 tw-bg-transparent");

      openHistory();
      const row = screen.getByRole("button", { name: /Roadmap pushback notes/ });
      expect(
        row.closest("[data-recent-chat-card]")!.parentElement!.parentElement!.className
      ).toContain("tw-px-2 tw-pb-0.5");
    });

    it(`draws the archive's rows 44px tall with a 24px face and a 15px title in a tall pane, and 30px in a short one (https://github.com/Brevilabs/obsidian-copilot-private/issues/1146)`, () => {
      const { rerender } = renderArchived({ chats: [archivedChat("Roadmap pushback notes", 48)] });
      openHistory();
      const row = () => screen.getByRole("button", { name: /Roadmap pushback notes/ });
      expect(row().className.split(" ")).toEqual(
        expect.arrayContaining(["tw-h-11", "tw-text-ui-medium"])
      );
      expect(row().firstElementChild!.className.split(" ")).toContain("tw-size-6");

      rerender({ oneLine: true });
      expect(row().className.split(" ")).toContain("tw-h-[30px]");
      expect(row().firstElementChild!.className.split(" ")).toContain("tw-size-5");
    });

    it(`lets the list's place shrink to 78px in a short pane, the board's 120px less the top row above it, so a pane under 322px keeps the input below it whole (https://github.com/Brevilabs/obsidian-copilot-private/issues/1140)`, () => {
      const { rerender } = renderArchived({ chats: [archivedChat("Roadmap pushback notes", 48)] });
      const place = () => history().parentElement!.parentElement!;
      expect(place().className).toContain("tw-min-h-[120px]");

      rerender({ oneLine: true });
      expect(place().className).toContain("tw-min-h-[78px]");
      expect(place().className).not.toContain("tw-min-h-[120px]");
    });

    it(`opens in the list's place once History is clicked, and closing it returns to the list with the keyboard on History (${ISSUE_1134})`, () => {
      renderArchived({ chats: [archivedChat("Roadmap pushback notes", 48)] });

      openHistory();

      expect(unseen(screen.getByRole("button", { name: "Regular chat" }))).toBe(true);
      expect(unseen(history())).toBe(true);
      expect(archivedView().contains(screen.getByText("Roadmap pushback notes"))).toBe(true);

      fireEvent.click(backRow());

      expect(unseen(screen.getByRole("button", { name: "Regular chat" }))).toBe(false);
      expect(screen.queryByText("Roadmap pushback notes")).toBeNull();
      expect(document.activeElement).toBe(history());
    });

    it(`keeps the list laid out and unseen under History, so going back finds it scrolled where the user left it (${ISSUE_1134})`, () => {
      renderArchived({
        list: <div data-testid="list">Regular chat</div>,
        chats: [archivedChat("Roadmap pushback notes", 48)],
      });
      const list = screen.getByTestId("list");
      list.scrollTop = 900;

      openHistory();

      expect(list.isConnected).toBe(true);
      expect(unseen(list)).toBe(true);
      expect(unseen(screen.getByText("Roadmap pushback notes"))).toBe(false);

      fireEvent.click(backRow());

      expect(screen.getByTestId("list")).toBe(list);
      expect(list.scrollTop).toBe(900);
      expect(unseen(list)).toBe(false);
    });

    it(`lists archived projects first, the two most recently archived with Unarchive, and a plain Show more opens the rest with the keyboard on the first one revealed (${ISSUE_1134})`, () => {
      const { onUnarchiveProject } = renderArchived({
        projects: [TRIP, WEBSITE, SPRING],
        chats: [archivedChat("Roadmap pushback notes", 48)],
      });
      openHistory();

      expect(within(archivedView()).getByText("Projects")).toBeTruthy();
      expect(screen.getByText("Spring campaign")).toBeTruthy();
      expect(screen.getByText("Website redesign")).toBeTruthy();
      expect(screen.queryByText("Trip notes")).toBeNull();
      expect(buttonNames()).toEqual([
        "Unarchive",
        "Unarchive",
        "Show more",
        "Roadmap pushback notes2d",
        "Unarchive",
      ]);

      const showMore = screen.getByRole("button", { name: "Show more" });
      showMore.focus();
      fireEvent.click(showMore);

      expect(screen.getByText("Trip notes")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
      const tripRow = screen.getByText("Trip notes").parentElement as HTMLElement;
      expect(document.activeElement).toBe(within(tripRow).getByRole("button"));

      fireEvent.click(within(tripRow).getByRole("button", { name: "Unarchive" }));
      expect(onUnarchiveProject).toHaveBeenCalledWith("trip");
    });

    it(`lists archived chats as one-line rows after the projects, ordered by their last message, newest first, whoever they are with (${ISSUE_1134})`, () => {
      const { onOpen } = renderArchived({
        projects: [SPRING],
        chats: [
          archivedChat("Draft the Q4 goals", 24 * 21),
          archivedChat("Pricing FAQ draft", 72, { agent: "coco", projectId: "spring" }),
          archivedChat("Roadmap pushback notes", 48, { agent: "maya" }),
        ],
        getTeammate: (item) =>
          item.agent ? { name: item.agent, faceSrc: `app://${item.agent}` } : undefined,
      });
      openHistory();

      const chatsHeading = within(archivedView()).getByText("Chats");
      expect(buttonNames().slice(1)).toEqual([
        "Roadmap pushback notes2d",
        "Unarchive",
        "Pricing FAQ draft3d",
        "Unarchive",
        "Draft the Q4 goals3w",
        "Unarchive",
      ]);
      const rows = ["Roadmap pushback notes", "Pricing FAQ draft"].map((title) =>
        screen.getByRole("button", { name: new RegExp(title) })
      );
      expect(chatsHeading.compareDocumentPosition(rows[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      );
      expect(rows[0].querySelector("img")?.getAttribute("src")).toBe("app://maya");

      fireEvent.click(rows[1]);
      expect(onOpen).toHaveBeenCalledWith("chats/Pricing FAQ draft.md");
    });

    it(`puts no section headings over the archived chats when no project is archived (${ISSUE_1134})`, () => {
      renderArchived({ chats: [archivedChat("Roadmap pushback notes", 48)] });
      openHistory();

      expect(within(archivedView()).queryByText("Chats")).toBeNull();
      expect(within(archivedView()).queryByText("Projects")).toBeNull();
    });

    it(`offers Unarchive on every archived chat row, beside the title instead of over it, and hands the keyboard to the next row when the chat leaves (${ISSUE_1134})`, () => {
      const first = archivedChat("Roadmap pushback notes", 48);
      const second = archivedChat("Pricing FAQ draft", 72);
      const { onUnarchive, rerender } = renderArchived({ chats: [first, second] });
      openHistory();

      const row = screen
        .getByText("Roadmap pushback notes")
        .closest("[data-recent-chat-card]") as HTMLElement;
      const unarchive = within(row).getByRole("button", { name: "Unarchive" });
      expect(unarchive.parentElement).toBe(row);
      expect(unarchive.className).toMatch(/group-hover:tw-static/);
      unarchive.focus();
      fireEvent.click(unarchive);
      expect(onUnarchive).toHaveBeenCalledWith(first.id);

      rerender({ chats: [second] });

      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: /Pricing FAQ draft/ })
      );
    });

    it(`keeps an archived chat row's Unarchive in the tab order while the row is at rest, out of the row's flow and unseen, so Shift+Tab from the next row reaches it, and puts it beside the title while the row is pointed at or focused (${ISSUE_1134})`, () => {
      renderArchived({ chats: [archivedChat("Roadmap pushback notes", 48)] });
      openHistory();

      const unarchive = within(archivedView()).getByRole("button", { name: "Unarchive" });
      const classes = unarchive.className.split(" ");

      expect(classes).not.toContain("tw-hidden");
      expect(classes).toEqual(
        expect.arrayContaining([
          "tw-absolute",
          "tw-opacity-0",
          "tw-pointer-events-none",
          "group-focus-within:tw-static",
          "group-focus-within:tw-opacity-100",
          "group-focus-within:tw-pointer-events-auto",
          "group-hover:tw-static",
          "group-hover:tw-opacity-100",
          "group-hover:tw-pointer-events-auto",
        ])
      );
      expect(unarchive.tabIndex).toBe(0);
    });

    it(`puts the keyboard on the back row once the last archived row leaves, and says Nothing archived (${ISSUE_1134})`, () => {
      const only = archivedChat("Roadmap pushback notes", 48);
      const { rerender } = renderArchived({ chats: [only] });
      openHistory();
      within(archivedView()).getByRole("button", { name: "Unarchive" }).focus();

      rerender({ chats: [] });

      expect(document.activeElement).toBe(backRow());
      expect(within(archivedView()).getByText("Nothing archived")).toBeTruthy();
    });

    it(`shows History as the one row when every chat is archived, and keeps the archived chats out of reach until it opens (https://github.com/Brevilabs/obsidian-copilot-private/issues/1146)`, () => {
      renderArchived({ list: false, chats: [archivedChat("Roadmap pushback notes", 48)] });

      expect(history().nextElementSibling).toBeNull();
      expect(screen.queryByText("Roadmap pushback notes")).toBeNull();

      openHistory();

      expect(screen.getByText("Roadmap pushback notes")).toBeTruthy();
    });

    it(`lists the first 50 archived chats and loads the next 50 as the end of History nears the view (${ISSUE_1134})`, () => {
      renderArchived({ chats: manyArchived(120) });
      openHistory();
      expect(rowTitles(archivedView())).toHaveLength(50);

      act(() => setInView(archivedSteps()[0], true));

      expect(archivedSteps().map((step) => rowTitles(step).length)).toEqual([50, 50]);
    });

    it(`loads every next step of archived chats while the end of History stays in view, as after the user jumps to the end (${ISSUE_1134})`, () => {
      renderArchived({ chats: manyArchived(133) });
      openHistory();

      listEndStaysInView = true;
      act(() => setInView(archivedSteps()[0], true));

      expect(rowTitles(archivedView())).toHaveLength(133);
      expect(rowTitles(archivedView()).at(-1)).toBe("Archived 132");
    });

    it(`keeps only the height of a step of 50 archived chats that is far out of view, unless it or the step beside it holds the keyboard, and lists its rows again as it nears the view, so thousands of archived chats scroll without a stall (${ISSUE_1134})`, () => {
      renderArchived({ chats: manyArchived(150) });
      openHistory();
      act(() => setInView(archivedSteps()[0], true));
      act(() => setInView(archivedSteps()[1], true));
      const [first, second, third] = archivedSteps();

      act(() => setInView(first, false));
      expect(rowTitles(first)).toEqual([]);
      expect(first.style.height).toBe("0px");
      expect(rowTitles(second)).toHaveLength(50);

      act(() => setInView(first, true));
      expect(rowTitles(first)[0]).toBe("Archived 0");

      screen.getByRole("button", { name: /^Archived 60/ }).focus();
      act(() => setInView(first, false));
      act(() => setInView(third, false));
      expect(rowTitles(first)).toHaveLength(50);
      expect(rowTitles(third)).toHaveLength(50);
    });

    it(`puts the keyboard on the next row when the focused row leaves from the end of a step and the next row moves up into that step (${ISSUE_1134})`, () => {
      const chats = manyArchived(60);
      const { rerender } = renderArchived({ chats });
      openHistory();
      act(() => setInView(archivedSteps()[0], true));
      screen.getByRole("button", { name: /^Archived 49/ }).focus();

      rerender({ chats: chats.filter((item) => item.title !== "Archived 49") });

      expect(document.activeElement).toBe(screen.getByRole("button", { name: /^Archived 50/ }));
    });
  });
});
