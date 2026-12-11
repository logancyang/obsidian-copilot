import {
  CopilotHomeArchived,
  type CopilotHomeArchivedProps,
} from "@/agentMode/ui/home/CopilotHomeArchived";
import type { ChatHistoryItem } from "@/components/chat-components/ChatHistoryPopover";
import { fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";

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

function renderArchived(props: Partial<CopilotHomeArchivedProps> = {}) {
  const handlers = {
    onOpen: jest.fn(),
    onUnarchive: jest.fn(),
    onUnarchiveProject: jest.fn(),
  };
  const all: CopilotHomeArchivedProps = {
    list: <button type="button">Regular chat</button>,
    chats: [],
    projects: [],
    getTeammate: () => undefined,
    ...handlers,
    ...props,
  };
  const view = render(<CopilotHomeArchived {...all} />);
  return {
    ...view,
    ...handlers,
    rerender: (next: Partial<CopilotHomeArchivedProps>) =>
      view.rerender(<CopilotHomeArchived {...all} {...next} />),
  };
}

function history(): HTMLElement {
  return screen.getAllByRole("button", { name: "History" })[0];
}

function backRow(): HTMLElement {
  return screen.getAllByRole("button", { name: "History" })[1];
}

function unseen(element: HTMLElement): boolean {
  return element.closest(".tw-invisible") !== null;
}

function openHistory(): void {
  fireEvent.click(history());
}

function archivedView(): HTMLElement {
  return backRow().nextElementSibling as HTMLElement;
}

function buttonNames(): string[] {
  return within(archivedView())
    .queryAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent ?? "");
}

describe("CopilotHomeArchived", () => {
  describe("CopilotHomeArchived()", () => {
    it(`shows History as the row after the list, with no count, and keeps the archived chats out of reach until it opens (${ISSUE_1134})`, () => {
      const { container } = renderArchived({
        chats: [archivedChat("Roadmap pushback notes", 48)],
      });
      const regular = screen.getByRole("button", { name: "Regular chat" });

      expect(history().textContent).toBe("History");
      expect(regular.nextElementSibling).toBe(history());
      expect(screen.queryByText("Roadmap pushback notes")).toBeNull();
      expect(screen.queryByText("What can I do for you?")).toBeNull();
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
      expect(row.closest("[data-recent-chat-card]")!.parentElement!.className).toContain(
        "tw-px-2 tw-pb-0.5"
      );
    });

    it(`lets the list's place shrink to 78px in a short pane, the board's 120px less the top row above it, so a pane under 322px keeps the input below it whole (https://github.com/Brevilabs/obsidian-copilot-private/issues/1140)`, () => {
      const { rerender } = renderArchived({ chats: [archivedChat("Roadmap pushback notes", 48)] });
      const place = () => history().parentElement!.parentElement!;
      expect(place().className).toContain("tw-min-h-[120px]");

      rerender({ oneLine: true });
      expect(place().className).toContain("tw-min-h-[78px]");
      expect(place().className).not.toContain("tw-min-h-[120px]");
    });

    it(`opens in the list's place with a back row named History that has the keyboard, and the back row returns to the list with the keyboard on History (${ISSUE_1134})`, () => {
      renderArchived({ chats: [archivedChat("Roadmap pushback notes", 48)] });

      openHistory();

      expect(unseen(screen.getByRole("button", { name: "Regular chat" }))).toBe(true);
      expect(unseen(history())).toBe(true);
      expect(document.activeElement).toBe(backRow());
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

      fireEvent.keyDown(screen.getByText("Roadmap pushback notes"), { key: "Escape" });

      expect(screen.getByTestId("list")).toBe(list);
      expect(list.scrollTop).toBe(900);
      expect(unseen(list)).toBe(false);
    });

    it(`returns to the list on Escape from anywhere in History and puts the keyboard on the History row (${ISSUE_1134})`, () => {
      renderArchived({ chats: [archivedChat("Roadmap pushback notes", 48)] });
      openHistory();
      const row = screen.getByRole("button", { name: /Roadmap pushback notes/ });
      row.focus();

      const notPrevented = fireEvent.keyDown(row, { key: "Escape", cancelable: true });

      expect(notPrevented).toBe(false);
      expect(screen.getByRole("button", { name: "Regular chat" })).toBeTruthy();
      expect(document.activeElement).toBe(history());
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

    it(`shows History as the one row, with the greeting under it, when every chat is archived, and stays closed until it is opened (${ISSUE_1134})`, () => {
      renderArchived({ list: false, chats: [archivedChat("Roadmap pushback notes", 48)] });

      expect(screen.getByText("What can I do for you?")).toBeTruthy();
      expect(history().nextElementSibling!.textContent).toBe("What can I do for you?");
      expect(screen.queryByText("Roadmap pushback notes")).toBeNull();

      openHistory();

      expect(screen.getByText("Roadmap pushback notes")).toBeTruthy();
      expect(unseen(screen.getByText("What can I do for you?"))).toBe(true);
    });

    it(`renders the first 50 archived chats and holds the rest for scrolling (${ISSUE_1134})`, () => {
      (window as { IntersectionObserver?: unknown }).IntersectionObserver = class {
        observe(): void {}
        disconnect(): void {}
      };
      const chats = Array.from({ length: 60 }, (_, index) =>
        archivedChat(`Archived ${index}`, index + 1)
      );
      renderArchived({ chats });
      openHistory();

      expect(within(archivedView()).getAllByText(/^Archived \d+$/)).toHaveLength(50);
      expect(archivedView().querySelector('[aria-hidden="true"].tw-h-1')).toBeTruthy();
      delete (window as { IntersectionObserver?: unknown }).IntersectionObserver;
    });
  });
});
