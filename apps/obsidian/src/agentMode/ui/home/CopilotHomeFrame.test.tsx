import { CopilotHomeFrame, CopilotHomeGreeting } from "@/agentMode/ui/home/CopilotHomeFrame";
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

      expect(container.querySelector("[data-copilot-home]")!.children).toHaveLength(1);
      expect(screen.getByTestId("chat")).toBeTruthy();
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
