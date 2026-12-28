import {
  ChatsSidebarToggle,
  CopilotHomeFrame,
  CopilotHomeGreeting,
  CopilotHomeLayout,
  CopilotHomeSidebar,
} from "@/agentMode/ui/home/CopilotHomeFrame";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";

describe("CopilotHomeFrame", () => {
  describe("CopilotHomeFrame()", () => {
    it(`draws the header it is given across the pane above the chat, as the home's Copilot header (https://github.com/Brevilabs/obsidian-copilot-private/issues/1146)`, () => {
      render(
        <CopilotHomeFrame header={<div data-testid="header" />}>
          <div data-testid="chat" />
        </CopilotHomeFrame>
      );

      expect(
        screen.getByTestId("header").compareDocumentPosition(screen.getByTestId("chat")) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it(`shows only the chat when it is given no header, as inside a chat (${ISSUE})`, () => {
      const { container } = render(
        <CopilotHomeFrame header={false}>
          <div data-testid="chat" />
        </CopilotHomeFrame>
      );

      expect(screen.getByTestId("chat").parentElement!.parentElement!.children).toHaveLength(1);
      expect(container.querySelector("[data-copilot-home]")!.children).toHaveLength(1);
    });

    it("puts the sidebar it is given at the pane's left edge, full height, beside the header and the chat (https://github.com/Brevilabs/obsidian-copilot-private/issues/1182)", () => {
      const { container } = render(
        <CopilotHomeFrame
          header={<div data-testid="header" />}
          sidebar={<nav data-testid="side" />}
        >
          <div data-testid="chat" />
        </CopilotHomeFrame>
      );
      const root = container.querySelector("[data-copilot-home]")!;

      expect(root.firstElementChild).toBe(screen.getByTestId("side"));
      expect(root.lastElementChild!.contains(screen.getByTestId("header"))).toBe(true);
      expect(root.lastElementChild!.contains(screen.getByTestId("chat"))).toBe(true);
      expect(root.lastElementChild!.className).toContain("tw-flex-1");
    });

    it(`hands keys pressed anywhere in the home, header included, to the handler it is given, so Escape can leave All chats (https://github.com/Brevilabs/obsidian-copilot-private/issues/1146)`, () => {
      const onKeyDown = jest.fn();
      render(
        <CopilotHomeFrame header={<button type="button">Back</button>} onKeyDown={onKeyDown}>
          <div />
        </CopilotHomeFrame>
      );

      fireEvent.keyDown(screen.getByRole("button", { name: "Back" }), { key: "Escape" });

      expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: "Escape" }));
    });
  });

  describe("CopilotHomeSidebar()", () => {
    it("is a 256px navigation named by its Chats heading, on the sidebar background with a border on its right, holding the list it is given under the heading (https://github.com/Brevilabs/obsidian-copilot-private/issues/1182)", () => {
      render(
        <CopilotHomeSidebar toggle={<button type="button">Hide chats sidebar</button>}>
          <button type="button">Launch plan</button>
        </CopilotHomeSidebar>
      );
      const sidebar = screen.getByRole("navigation", { name: "Chats" });

      for (const name of ["tw-w-64", "tw-shrink-0", "tw-bg-secondary", "tw-border-r"]) {
        expect(sidebar.classList.contains(name)).toBe(true);
      }
      expect(
        screen
          .getByRole("heading", { name: "Chats" })
          .compareDocumentPosition(screen.getByRole("button", { name: "Launch plan" })) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it("puts the toggle it is given before the Chats heading (https://github.com/Brevilabs/obsidian-copilot-private/issues/1184)", () => {
      render(
        <CopilotHomeSidebar toggle={<button type="button">Hide chats sidebar</button>}>
          <div />
        </CopilotHomeSidebar>
      );

      expect(screen.getByRole("heading", { name: "Chats" }).previousElementSibling).toBe(
        screen.getByRole("button", { name: "Hide chats sidebar" })
      );
    });
  });

  describe("ChatsSidebarToggle()", () => {
    it("is Hide chats sidebar while the sidebar shows and Show chats sidebar while it is hidden, calling the handler it is given when pressed (https://github.com/Brevilabs/obsidian-copilot-private/issues/1184)", () => {
      const onToggle = jest.fn();
      const { rerender } = render(<ChatsSidebarToggle shown onToggle={onToggle} />);

      fireEvent.click(screen.getByRole("button", { name: "Hide chats sidebar" }));
      rerender(<ChatsSidebarToggle shown={false} onToggle={onToggle} />);
      fireEvent.click(screen.getByRole("button", { name: "Show chats sidebar" }));

      expect(onToggle).toHaveBeenCalledTimes(2);
    });
  });

  describe("CopilotHomeGreeting()", () => {
    it(`asks What can I do for you? in 24px semibold type at the column's left edge, with 14px under it (https://github.com/Brevilabs/obsidian-copilot-private/issues/1146)`, () => {
      render(<CopilotHomeGreeting />);

      const greeting = screen.getByText("What can I do for you?");
      for (const name of ["tw-text-2xl", "tw-font-semibold", "tw-pb-3.5"]) {
        expect(greeting.classList.contains(name)).toBe(true);
      }
      expect(greeting.classList.contains("tw-text-center")).toBe(false);
    });
  });

  describe("CopilotHomeLayout()", () => {
    const ISSUE_1146 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";

    it(`stacks the greeting, the teammate and project pickers on one line, the input and what goes below it in one column at most 680px wide, 12px from the pane's edges, centred in the pane's width and, on the home, in its height with at least 16px above and below, shrinking so what goes below can scroll (${ISSUE_1146})`, () => {
      const { container } = render(
        <CopilotHomeLayout
          who={
            <>
              <div data-testid="teammate" />
              <div data-testid="project" />
            </>
          }
          input={<div data-testid="input" />}
          below={<div data-testid="below" />}
          centered
        />
      );
      const column = screen.getByTestId("input").parentElement!.parentElement!;
      const root = container.firstElementChild!;

      expect(
        Array.from(column.children).map(
          (child) =>
            child.textContent ||
            child.getAttribute("data-testid") ||
            child.firstElementChild?.getAttribute("data-testid")
        )
      ).toEqual(["What can I do for you?", "teammate", "input", "below"]);
      expect(screen.getByTestId("teammate").parentElement!.className).toContain(
        "tw-justify-between"
      );
      expect(column.className).toEqual(expect.stringContaining("tw-max-w-[680px]"));
      expect(column.className).toEqual(expect.stringContaining("tw-min-h-0"));
      expect(root.className).toEqual(expect.stringContaining("tw-items-center"));
      expect(root.className).toEqual(expect.stringContaining("-tw-mx-2"));
      expect(column.className).toEqual(expect.stringContaining("tw-px-3"));
      expect(column.previousElementSibling!.className).toContain("tw-flex-1");
      expect(column.nextElementSibling!.className).toContain("tw-flex-1");
      expect(column.previousElementSibling!.className).toContain("tw-min-h-4");
      expect(column.nextElementSibling!.className).toContain("tw-min-h-4");
    });

    it(`in a short pane drops the greeting and keeps the teammate line 14px under the header, with the chats taking every line below the input and no room kept under them (${ISSUE_1146})`, () => {
      render(
        <CopilotHomeLayout
          compact
          centered
          who={<div data-testid="teammate" />}
          input={<div data-testid="input" />}
          below={null}
        />
      );
      const column = screen.getByTestId("input").parentElement!.parentElement!;

      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(column.previousElementSibling!.className).toContain("tw-h-3.5");
      expect(column.previousElementSibling!.className).not.toContain("tw-flex-1");
      expect(column.nextElementSibling).toBeNull();
      expect(screen.getByTestId("teammate").parentElement!.className).toContain("tw-h-[38px]");
    });

    it(`lets the column fill the height with no greeting and no room above or below it when not centred, as All chats whose list scrolls inside it (${ISSUE_1146})`, () => {
      render(<CopilotHomeLayout input={<div data-testid="input" />} below={null} />);
      const column = screen.getByTestId("input").parentElement!.parentElement!;

      expect(screen.queryByText("What can I do for you?")).toBeNull();
      expect(column.previousElementSibling).toBeNull();
      expect(column.nextElementSibling).toBeNull();
      expect(column.className).toEqual(expect.stringContaining("tw-flex-1"));
      expect(column.className).toEqual(expect.stringContaining("tw-min-h-0"));
    });
  });
});
