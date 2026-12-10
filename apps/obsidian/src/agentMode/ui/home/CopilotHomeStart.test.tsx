import { CopilotHomeStart, GREETING_ROOM_PX } from "@/agentMode/ui/home/CopilotHomeStart";
import { act, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";
const ISSUE_1134 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1134";

const observers: Array<() => void> = [];

class FakeResizeObserver {
  constructor(private callback: () => void) {
    observers.push(() => this.callback());
  }
  observe(): void {}
  disconnect(): void {}
}

let height = 400;

function renderStart(greeting: boolean, list?: React.ReactNode, noChatsListed?: boolean) {
  return render(
    <CopilotHomeStart greeting={greeting} list={list} noChatsListed={noChatsListed}>
      <div role="group" aria-label="Row of faces" />
    </CopilotHomeStart>
  );
}

function resizeTo(next: number) {
  height = next;
  act(() => observers.forEach((notify) => notify()));
}

describe("CopilotHomeStart", () => {
  beforeEach(() => {
    observers.length = 0;
    height = 400;
    (window as { ResizeObserver?: unknown }).ResizeObserver = FakeResizeObserver;
    jest.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => height);
  });

  afterEach(() => {
    delete (window as { ResizeObserver?: unknown }).ResizeObserver;
    jest.restoreAllMocks();
  });

  describe("CopilotHomeStart()", () => {
    it(`shows the greeting What can I do for you? above the row of faces when asked to and there is room (${ISSUE})`, () => {
      renderStart(true);

      const greeting = screen.getByText("What can I do for you?");
      const row = screen.getByRole("group", { name: "Row of faces" });
      expect(greeting.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it(`sets the greeting in 16px semibold type 14px above the row of faces, as the design board does (${ISSUE})`, () => {
      renderStart(true);

      const greeting = screen.getByText("What can I do for you?");
      for (const name of ["tw-text-base", "tw-font-semibold", "tw-leading-[1.4]", "tw-pb-3.5"]) {
        expect(greeting.classList.contains(name)).toBe(true);
      }
    });

    it(`sets the greeting 18px under the top line and 10px above the row of faces once chats are listed, as the design board does (${ISSUE_1134})`, () => {
      renderStart(true, <ul aria-label="Chats" />);

      const greeting = screen.getByText("What can I do for you?");
      expect(greeting.classList.contains("tw-pt-[18px]")).toBe(true);
      expect(greeting.classList.contains("tw-pb-2.5")).toBe(true);
    });

    it(`keeps the greeting 14px above the row of faces, with no gap above it, when every chat is archived and only Archived is listed, as the design board does (${ISSUE_1134})`, () => {
      renderStart(true, <div role="group" aria-label="Archived" />, true);

      const greeting = screen.getByText("What can I do for you?");
      expect(greeting.classList.contains("tw-pb-3.5")).toBe(true);
      expect(greeting.classList.contains("tw-pt-[18px]")).toBe(false);
    });

    it(`shows only the row of faces, with no greeting, when not asked to (${ISSUE})`, () => {
      renderStart(false);

      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(screen.getByRole("group", { name: "Row of faces" })).toBeTruthy();
    });

    it(`drops the greeting first, keeping the row of faces, once the home is shorter than ${GREETING_ROOM_PX}px, and brings it back when it grows (${ISSUE})`, () => {
      renderStart(true);

      resizeTo(GREETING_ROOM_PX - 1);
      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(screen.getByRole("group", { name: "Row of faces" })).toBeTruthy();

      resizeTo(GREETING_ROOM_PX);
      expect(screen.getByText("What can I do for you?")).toBeTruthy();
    });

    it(`drops the greeting as soon as the listed chats would have to scroll under it, brings it back once they fit, and holds either way at the edge (${ISSUE})`, () => {
      const greetingPx = 50;
      let chatsPx = 300;
      jest.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (
        this: HTMLElement
      ) {
        if (this.getAttribute("aria-label") !== "Chats") return height;
        return screen.queryByText("What can I do for you?") ? 300 : 300 + greetingPx;
      });
      jest.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (
        this: HTMLElement
      ) {
        return this.textContent === "What can I do for you?" ? greetingPx : 0;
      });
      jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
        this: Element
      ) {
        const lastChat = this.parentElement?.getAttribute("aria-label") === "Chats";
        return { top: 0, bottom: lastChat ? chatsPx : 0 } as DOMRect;
      });
      const start = () => (
        <CopilotHomeStart
          greeting
          list={
            <div>
              <ul aria-label="Chats" data-recent-chat-list="">
                <li />
              </ul>
              <button type="button">Archived</button>
            </div>
          }
        >
          <div role="group" aria-label="Row of faces" />
        </CopilotHomeStart>
      );
      const greetingShown = () => screen.queryByText("What can I do for you?") !== null;
      const { rerender } = render(start());
      expect(greetingShown()).toBe(true);

      chatsPx = 301;
      rerender(start());
      expect(greetingShown()).toBe(false);
      rerender(start());
      expect(greetingShown()).toBe(false);

      chatsPx = 300;
      rerender(start());
      expect(greetingShown()).toBe(true);
      rerender(start());
      expect(greetingShown()).toBe(true);
    });

    it(`lists the chats below the row of faces and keeps the greeting at the top instead of centering it (${ISSUE_1134})`, () => {
      renderStart(true, <ul aria-label="Chats" />);

      const row = screen.getByRole("group", { name: "Row of faces" });
      const list = screen.getByRole("list", { name: "Chats" });
      expect(row.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.getByText("What can I do for you?").parentElement!.className).not.toContain(
        "tw-my-auto"
      );
    });

    it(`centers the row of faces in the room above Archived when every chat is archived, 16px under the top and 14px over Archived once Archived opens and takes that room, and starts the faces at the top when chats are listed (${ISSUE_1134})`, () => {
      const { unmount } = renderStart(false, <div role="group" aria-label="Archived" />, true);
      const faces = screen.getByRole("group", { name: "Row of faces" }).parentElement!;
      for (const name of ["tw-my-auto", "tw-pt-4", "tw-pb-3.5"]) {
        expect(faces.classList.contains(name)).toBe(true);
      }
      expect(faces.previousElementSibling).toBeNull();
      unmount();

      renderStart(false, <div role="group" aria-label="Archived" />, false);
      const listed = screen.getByRole("group", { name: "Row of faces" }).parentElement!;
      expect(listed.classList.contains("tw-my-auto")).toBe(false);
      expect(listed.previousElementSibling).toBeNull();
    });

    it(`centers the greeting and the row of faces when there is no chat list (${ISSUE})`, () => {
      renderStart(true);

      expect(screen.getByText("What can I do for you?").parentElement!.className).toContain(
        "tw-my-auto"
      );
    });
  });
});
