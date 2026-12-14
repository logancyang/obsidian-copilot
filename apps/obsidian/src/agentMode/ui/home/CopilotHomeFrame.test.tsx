import { CopilotHomeFrame, CopilotHomeGreeting } from "@/agentMode/ui/home/CopilotHomeFrame";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1132";

function renderFrame(showTopLine: boolean) {
  const onOpenSettings = jest.fn();
  render(
    <CopilotHomeFrame showTopLine={showTopLine} onOpenSettings={onOpenSettings}>
      <div data-testid="chat" />
    </CopilotHomeFrame>
  );
  return { onOpenSettings };
}

describe("CopilotHomeFrame", () => {
  describe("CopilotHomeFrame()", () => {
    it(`shows a top row that ends with Copilot settings above the chat, with no Copilot logo, name or note search (${ISSUE})`, () => {
      renderFrame(true);

      expect(
        screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))
      ).toEqual(["Copilot settings"]);
      expect(screen.queryByText("Copilot")).toBeNull();
      expect(screen.getByTestId("chat")).toBeTruthy();
    });

    it("starts the top row with the search it is given, before Copilot settings, for https://github.com/Brevilabs/obsidian-copilot-private/issues/1142", () => {
      render(
        <CopilotHomeFrame
          showTopLine
          onOpenSettings={jest.fn()}
          search={<button type="button">Search chats, notes, actions</button>}
        >
          <div />
        </CopilotHomeFrame>
      );

      expect(
        screen
          .getAllByRole("button")
          .map((button) => button.getAttribute("aria-label") ?? button.textContent)
      ).toEqual(["Search chats, notes, actions", "Copilot settings"]);
    });

    it("puts Relevant notes in the top row just before Copilot settings (https://github.com/Brevilabs/obsidian-copilot-private/issues/1139)", () => {
      render(
        <CopilotHomeFrame
          showTopLine
          onOpenSettings={() => {}}
          relevantNotes={<button type="button">Relevant notes</button>}
        >
          <div data-testid="chat" />
        </CopilotHomeFrame>
      );

      expect(
        screen
          .getAllByRole("button")
          .map((button) => button.getAttribute("aria-label") ?? button.textContent)
      ).toEqual(["Relevant notes", "Copilot settings"]);
    });

    it("opens Copilot settings in the top row's window", () => {
      const { onOpenSettings } = renderFrame(true);

      fireEvent.click(screen.getByRole("button", { name: "Copilot settings" }));

      expect(onOpenSettings).toHaveBeenCalledWith(window);
    });

    it("puts the filter in the top row just before Copilot settings", () => {
      render(
        <CopilotHomeFrame
          showTopLine
          onOpenSettings={jest.fn()}
          filter={<button type="button" aria-label="Filter chats" />}
        >
          <div data-testid="chat" />
        </CopilotHomeFrame>
      );

      expect(
        screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))
      ).toEqual(["Filter chats", "Copilot settings"]);
    });

    it("orders the top row as the search, the filter, Relevant notes, then Copilot settings", () => {
      render(
        <CopilotHomeFrame
          showTopLine
          onOpenSettings={jest.fn()}
          search={<button type="button" aria-label="Search chats, notes, actions" />}
          filter={<button type="button" aria-label="Filter chats" />}
          relevantNotes={<button type="button" aria-label="Relevant notes" />}
        >
          <div data-testid="chat" />
        </CopilotHomeFrame>
      );

      expect(
        screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))
      ).toEqual([
        "Search chats, notes, actions",
        "Filter chats",
        "Relevant notes",
        "Copilot settings",
      ]);
    });

    it("shows only the chat when the top row is off", () => {
      renderFrame(false);

      expect(screen.queryByRole("button", { name: "Copilot settings" })).toBeNull();
      expect(screen.getByTestId("chat")).toBeTruthy();
    });
  });

  describe("CopilotHomeGreeting()", () => {
    it(`asks What can I do for you? in 16px semibold type, centered in the room it is given (${ISSUE})`, () => {
      render(<CopilotHomeGreeting />);

      const greeting = screen.getByText("What can I do for you?");
      for (const name of ["tw-text-base", "tw-font-semibold", "tw-leading-[1.4]"]) {
        expect(greeting.classList.contains(name)).toBe(true);
      }
      for (const name of ["tw-flex-1", "tw-items-center", "tw-justify-center"]) {
        expect(greeting.parentElement?.classList.contains(name)).toBe(true);
      }
    });

    it(`shows the greeting only when its room is at least one line tall, so a short pane never shows it cut off (https://github.com/Brevilabs/obsidian-copilot-private/issues/1140)`, () => {
      render(<CopilotHomeGreeting />);

      const greeting = screen.getByText("What can I do for you?");
      expect(greeting.parentElement?.classList.contains("[container-type:size]")).toBe(true);
      expect(greeting.classList.contains("tw-invisible")).toBe(true);
      expect(greeting.classList.contains("[@container(min-height:1.4em)]:tw-visible")).toBe(true);
    });
  });
});
