import { CopilotHomeSearchField } from "@/agentMode/ui/home/CopilotHomeSearchField";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1142";

describe("CopilotHomeSearchField", () => {
  describe("CopilotHomeSearchField()", () => {
    it(`is a button named by its visible words Search chats, notes, actions, with no shortcut, tooltip or text box (${ISSUE})`, () => {
      render(<CopilotHomeSearchField onOpen={jest.fn()} />);

      const field = screen.getByRole("button", { name: "Search chats, notes, actions" });
      expect(field.textContent).toBe("Search chats, notes, actions");
      expect(field.hasAttribute("aria-label")).toBe(false);
      expect(field.hasAttribute("title")).toBe(false);
      expect(screen.queryByRole("textbox")).toBeNull();
    });

    it(`opens Copilot search when clicked (${ISSUE})`, () => {
      const onOpen = jest.fn();
      render(<CopilotHomeSearchField onOpen={onOpen} />);

      fireEvent.click(screen.getByRole("button", { name: "Search chats, notes, actions" }));

      expect(onOpen).toHaveBeenCalledTimes(1);
    });
  });
});
