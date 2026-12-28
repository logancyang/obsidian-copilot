import { CopilotHomeSearchField } from "@/agentMode/ui/home/CopilotHomeSearchField";
import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";

const ISSUE = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1142";
const ISSUE_1146 = "https://github.com/Brevilabs/obsidian-copilot-private/issues/1146";

describe("CopilotHomeSearchField", () => {
  describe("CopilotHomeSearchField()", () => {
    it(`is a 34px button in 14px type named by its visible words Search chats, with no shortcut, tooltip or text box (${ISSUE_1146})`, () => {
      render(<CopilotHomeSearchField onOpen={jest.fn()} />);

      const field = screen.getByRole("button", { name: "Search chats" });
      expect(field.textContent).toBe("Search chats");
      expect(field.className.split(" ")).toEqual(
        expect.arrayContaining(["tw-h-[34px]", "tw-text-sm"])
      );
      expect(field.hasAttribute("aria-label")).toBe(false);
      expect(field.hasAttribute("title")).toBe(false);
      expect(screen.queryByRole("textbox")).toBeNull();
    });

    it(`opens Copilot search when clicked (${ISSUE})`, () => {
      const onOpen = jest.fn();
      render(<CopilotHomeSearchField onOpen={onOpen} />);

      fireEvent.click(screen.getByRole("button", { name: "Search chats" }));

      expect(onOpen).toHaveBeenCalledTimes(1);
    });
  });
});
